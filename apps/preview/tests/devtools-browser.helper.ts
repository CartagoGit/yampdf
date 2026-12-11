import { closeSync, mkdirSync, mkdtempSync, openSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { findDevToolsPage } from './devtools-target.helper.ts';

export interface CdpReply {
	id?: number;
	result?: { result?: { value?: unknown }; exceptionDetails?: { text?: string; exception?: { description?: string } } };
	error?: { message?: string };
}

export interface CdpClientOptions {
	readonly defaultEvaluateTimeoutMs: number;
	readonly evaluateTimeoutMessage: (expression: string, timeoutMs: number) => string;
}

/** Minimal CDP Runtime.evaluate transport shared by browser-backed preview suites. */
export class PreviewCdpClient {
	private nextId = 1;
	private readonly pending = new Map<number, {
		resolve: (value: CdpReply['result']) => void;
		reject: (error: Error) => void;
		timer: ReturnType<typeof setTimeout>;
	}>();

	constructor(readonly socket: WebSocket, private readonly options: CdpClientOptions) {
		socket.addEventListener('message', (event) => {
			const message = JSON.parse(String(event.data)) as CdpReply;
			if (!message.id) return;
			const request = this.pending.get(message.id);
			if (!request) return;
			this.pending.delete(message.id);
			clearTimeout(request.timer);
			if (message.error) request.reject(new Error(message.error.message ?? 'CDP request failed'));
			else request.resolve(message.result);
		});
	}

	async ready(timeoutMs = 10_000): Promise<void> {
		if (this.socket.readyState === WebSocket.OPEN) return;
		await new Promise<void>((resolve, reject) => {
			const timeout = setTimeout(() => reject(new Error(`CDP WebSocket did not open within ${timeoutMs} ms`)), timeoutMs);
			const opened = () => { clearTimeout(timeout); resolve(); };
			const failed = () => { clearTimeout(timeout); reject(new Error('CDP WebSocket failed')); };
			this.socket.addEventListener('open', opened, { once: true });
			this.socket.addEventListener('error', failed, { once: true });
		});
	}

	async evaluate(expression: string, timeoutMs = this.options.defaultEvaluateTimeoutMs): Promise<unknown> {
		const result = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, timeoutMs, expression);
		if (result?.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text ?? 'Browser evaluation failed');
		return result?.result?.value;
	}

	async send(method: string, params: Record<string, unknown> = {}, timeoutMs = this.options.defaultEvaluateTimeoutMs, timeoutContext = method): Promise<CdpReply['result']> {
		const id = this.nextId++;
		return new Promise((resolve, reject) => {
			const timer = setTimeout(() => {
				this.pending.delete(id);
				reject(new Error(this.options.evaluateTimeoutMessage(timeoutContext, timeoutMs)));
			}, timeoutMs);
			this.pending.set(id, { resolve, reject, timer });
			this.socket.send(JSON.stringify({ id, method, params }));
		});
	}

	close(): void { this.socket.close(); }
}

export interface OpenOwnedBrowserOptions extends CdpClientOptions {
	readonly root: string;
	readonly enginePath: string;
	readonly url: string;
	readonly profilePrefix: string;
	readonly width: number;
	readonly height: number;
	readonly readyExpression?: string;
	readonly readyEvaluationTimeoutMs?: number;
	readonly readyTimeoutMs?: number;
	readonly startupStderr: 'capture' | 'ignore';
	readonly startupError: (error: unknown, width: number, height: number, diagnostic: string) => string;
}

export interface OwnedPreviewBrowser {
	readonly client: PreviewCdpClient;
	readonly process: ReturnType<typeof Bun.spawn>;
	readonly profile: string;
	close(): Promise<void>;
}

async function waitFor<T>(
	read: () => Promise<T | null>,
	timeoutMs: number,
	checkProcess: () => void,
): Promise<T> {
	const deadline = Date.now() + timeoutMs;
	let lastError: unknown;
	while (Date.now() < deadline) {
		checkProcess();
		try {
			const value = await read();
			if (value !== null) return value;
		} catch (error) { lastError = error; }
		await new Promise((resolve) => setTimeout(resolve, 25));
	}
	throw new Error(`Preview browser wait timed out: ${String(lastError ?? '')}`);
}

function exitedWithin(process: ReturnType<typeof Bun.spawn>, timeoutMs: number): Promise<boolean> {
	return new Promise((resolve) => {
		const timer = setTimeout(() => resolve(false), timeoutMs);
		const observed = () => { clearTimeout(timer); resolve(true); };
		void process.exited.then(observed, observed);
	});
}

async function stopOwnedBrowser(process: ReturnType<typeof Bun.spawn> | undefined): Promise<void> {
	if (!process || process.exitCode !== null) return;
	process.kill('SIGTERM');
	if (await exitedWithin(process, 3_000)) return;
	process.kill('SIGKILL');
	await exitedWithin(process, 3_000);
}

/** Owns one headless profile/process and cleans both on setup failure or close. */
export async function openOwnedPreviewBrowser(options: OpenOwnedBrowserOptions): Promise<OwnedPreviewBrowser> {
	const profileRoot = join(options.root, '.cache/yampdf');
	mkdirSync(profileRoot, { recursive: true });
	const profile = mkdtempSync(join(profileRoot, options.profilePrefix));
	const startupLog = join(profile, 'headless-shell.stderr');
	let browserProcess: ReturnType<typeof Bun.spawn> | undefined;
	let client: PreviewCdpClient | undefined;
	try {
		let stderr: number | 'ignore' = 'ignore';
		if (options.startupStderr === 'capture') stderr = openSync(startupLog, 'w');
		try {
			browserProcess = Bun.spawn([
				options.enginePath,
				'--headless',
				'--no-sandbox',
				'--disable-dev-shm-usage',
				'--remote-debugging-port=0',
				`--window-size=${options.width},${options.height}`,
				`--user-data-dir=${profile}`,
				options.url,
			], { stdout: 'ignore', stderr });
		} finally {
			if (typeof stderr === 'number') closeSync(stderr);
		}
		const stillRunning = () => {
			if (browserProcess?.exitCode !== null) throw new Error(`headless shell exited with code ${browserProcess?.exitCode}`);
		};
		const target = await waitFor(
			() => findDevToolsPage(profile, (page) => page.url.startsWith(options.url)),
			30_000,
			stillRunning,
		);
		client = new PreviewCdpClient(new WebSocket(target), options);
		await client.ready(10_000);
		if (options.readyExpression !== undefined) {
			await waitFor(async () => {
				const ready = await client!.evaluate(options.readyExpression!, options.readyEvaluationTimeoutMs);
				return ready === true ? true : null;
			}, options.readyTimeoutMs ?? 15_000, stillRunning);
		}
		let closed = false;
		return {
			client,
			process: browserProcess,
			profile,
			async close() {
				if (closed) return;
				closed = true;
				client?.close();
				await stopOwnedBrowser(browserProcess);
				rmSync(profile, { recursive: true, force: true });
			},
		};
	} catch (error) {
		client?.close();
		await stopOwnedBrowser(browserProcess);
		const diagnostic = options.startupStderr === 'capture'
			? await Bun.file(startupLog).slice(0, 4_096).text().catch(() => '')
			: '';
		rmSync(profile, { recursive: true, force: true });
		throw new Error(options.startupError(error, options.width, options.height, diagnostic));
	}
}
