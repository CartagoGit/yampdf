import { closeSync, lstatSync, mkdtempSync, openSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { observeScopedEngineExit } from '../../../libs/native/engine-process.helper.ts';
import { openRepositoryFixture } from '../../../libs/repository-cache/repository-cache.service.ts';
import { findDevToolsBrowser, findDevToolsPages } from './devtools-target.helper.ts';
import { NavigationOwnership } from './navigation-ownership.helper.ts';

export interface CdpReply {
	id?: number;
	method?: string;
	params?: Record<string, unknown>;
	result?: { result?: { value?: unknown }; exceptionDetails?: { text?: string; exception?: { description?: string } } };
	error?: { message?: string };
}

export interface CdpClientOptions {
	readonly defaultEvaluateTimeoutMs: number;
	readonly evaluateTimeoutMessage: (expression: string, timeoutMs: number) => string;
}

/** Minimal CDP Runtime.evaluate transport shared by browser-backed preview suites. */
class CdpCommandTimeout extends Error {}

export function isPreviewContextReset(error: unknown): boolean {
	return error instanceof Error && error.message.includes('Execution context was destroyed');
}

export class PreviewCdpClient {
	private nextId = 1;
	private readonly pending = new Map<number, {
		resolve: (value: CdpReply['result']) => void;
		reject: (error: Error) => void;
		timer: ReturnType<typeof setTimeout>;
	}>();

	readonly navigation: NavigationOwnership;
	constructor(readonly socket: WebSocket, readonly targetId: string, private readonly options: CdpClientOptions) {
		this.navigation = new NavigationOwnership(targetId);
		socket.addEventListener('close', () => {
			this.navigation.detach(this.targetId);
			this.rejectPending(new Error(`CDP target ${this.targetId} detached`));
		});
		socket.addEventListener('error', () => {
			this.navigation.detach(this.targetId);
			this.rejectPending(new Error(`CDP target ${this.targetId} socket failed`));
		});
		socket.addEventListener('message', (event) => {
			const message = JSON.parse(String(event.data)) as CdpReply;
			if (message.method) {
				this.navigation.observe(this.targetId, message.method, message.params ?? {});
				if (message.method === 'Inspector.detached') this.rejectPending(new Error(`CDP target ${this.targetId} detached`));
			}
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
		if (this.socket.readyState !== WebSocket.CONNECTING) throw new Error(`CDP target ${this.targetId} is already detached`);
		await new Promise<void>((resolve, reject) => {
			const cleanup = () => {
				clearTimeout(timeout);
				this.socket.removeEventListener('open', opened);
				this.socket.removeEventListener('error', failed);
				this.socket.removeEventListener('close', closed);
			};
			const timeout = setTimeout(() => { cleanup(); reject(new Error(`CDP WebSocket did not open within ${timeoutMs} ms`)); }, timeoutMs);
			const opened = () => { cleanup(); resolve(); };
			const failed = () => { cleanup(); reject(new Error('CDP WebSocket failed')); };
			const closed = () => { cleanup(); reject(new Error(`CDP target ${this.targetId} detached before the socket opened`)); };
			this.socket.addEventListener('open', opened, { once: true });
			this.socket.addEventListener('error', failed, { once: true });
			this.socket.addEventListener('close', closed, { once: true });
		});
	}

	private rejectPending(error: Error): void {
		for (const [id, request] of this.pending) {
			this.pending.delete(id);
			clearTimeout(request.timer);
			request.reject(error);
		}
	}

	async evaluate(expression: string, timeoutMs = this.options.defaultEvaluateTimeoutMs): Promise<unknown> {
		const result = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, timeoutMs);
		if (result?.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text ?? 'Browser evaluation failed');
		return result?.result?.value;
	}

	async send(method: string, params: Record<string, unknown> = {}, timeoutMs = this.options.defaultEvaluateTimeoutMs): Promise<CdpReply['result']> {
		const id = this.nextId++;
		const result = await new Promise<CdpReply['result']>((resolve, reject) => {
			const timer = setTimeout(() => {
				this.pending.delete(id);
				reject(new CdpCommandTimeout(method === 'Runtime.evaluate' ? this.options.evaluateTimeoutMessage(String(params.expression ?? ''), timeoutMs) : `CDP ${method} timed out`));
			}, timeoutMs);
			this.pending.set(id, { resolve, reject, timer });
			this.socket.send(JSON.stringify({ id, method, params }));
		});
		return result;
	}

	async trackNavigation(deadline: number, probeTimeoutMs: number): Promise<void> {
		const remaining = (): number => {
			const timeLeft = deadline - Date.now();
			if (timeLeft <= 0) throw new Error(`CDP target ${this.targetId} navigation initialization timed out`);
			return timeLeft;
		};
		await this.send('Page.enable', {}, remaining());
		await this.send('Page.setLifecycleEventsEnabled', { enabled: true }, remaining());
		const firstTree = await this.send('Page.getFrameTree', {}, remaining()) as { frameTree?: { frame?: { id?: string; loaderId?: string; url?: string; parentId?: string } } } | undefined;
		const firstFrame = firstTree?.frameTree?.frame;
		if (!firstFrame?.id || !firstFrame.loaderId) throw new Error('CDP did not report a stable owned page main frame');
		const initialFrame = { ...firstFrame, id: firstFrame.id, loaderId: firstFrame.loaderId };
		if (!this.navigation.seed(initialFrame)) throw new Error('CDP did not report a stable owned page main frame');
		for (let attempt = 0; attempt < 3; attempt++) {
			const snapshot = this.navigation.snapshot();
			if (!snapshot) throw new Error(`CDP target ${this.targetId} detached during navigation setup`);
			const probeExpression = '({ ready: document.readyState === "complete", url: location.href })';
			const boundedProbeTimeout = Math.max(1, Math.min(probeTimeoutMs, remaining()));
			let probe: { ready?: boolean; url?: string } | undefined;
			try {
				probe = await this.evaluate(probeExpression, boundedProbeTimeout) as { ready?: boolean; url?: string } | undefined;
			} catch (error) {
				// A slow renderer or navigation may invalidate a short probe. Keep
				// checking the loader and let the readiness budget cover the retry.
				if (!(error instanceof CdpCommandTimeout) && !isPreviewContextReset(error)) throw error;
			}
			const tree = await this.send('Page.getFrameTree', {}, remaining()) as { frameTree?: { frame?: { id?: string; loaderId?: string; url?: string; parentId?: string } } } | undefined;
			const frame = tree?.frameTree?.frame;
			if (!frame?.id || !frame.loaderId) throw new Error('CDP lost the owned page main frame');
			const stableFrame = { ...frame, id: frame.id, loaderId: frame.loaderId };
			if (frame.id !== snapshot.frameId || frame.loaderId !== snapshot.loaderId || !this.navigation.isCurrent(snapshot)) {
				if (!this.navigation.rebase(stableFrame)) throw new Error(`CDP target ${this.targetId} lost its main frame`);
				continue;
			}
			const expectedUrl = snapshot.url.split('#', 1)[0];
			const evaluatedUrl = typeof probe?.url === 'string' ? probe.url.split('#', 1)[0] : '';
			if (probe?.ready === true && (expectedUrl === '' || evaluatedUrl === expectedUrl)) {
				this.navigation.confirmCurrentDocumentReady(snapshot);
			}
			return;
		}
		throw new Error(`CDP target ${this.targetId} kept navigating during ownership setup`);
	}

	async evaluateAtCurrentReadyDocument(expression: string, timeoutMs = this.options.defaultEvaluateTimeoutMs): Promise<unknown> {
		const snapshot = this.navigation.snapshot();
		if (!snapshot || !this.navigation.isReady(snapshot)) return null;
		const value = await this.evaluate(expression, timeoutMs);
		return this.navigation.isReady(snapshot) ? value : null;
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
	readonly noSandbox?: boolean;
	readonly gracefulClose?: boolean;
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

interface BrowserProcessOptions {
	readonly root: string;
	readonly profilePrefix: string;
	readonly enginePath: string;
	readonly args: readonly string[];
	readonly startupStderr?: 'capture' | 'ignore';
}

function openPreviewBrowserFixture(root: string) {
	if (process.platform !== 'win32') return openRepositoryFixture(root);

	// The shared repository cache depends on POSIX ownership and mode checks.
	// Windows profiles use an exclusively created directory in the OS temp root.
	const path = mkdtempSync(join(realpathSync(tmpdir()), 'yampdf-preview-'));
	const identity = lstatSync(path, { bigint: true });
	let disposed = false;
	return {
		path,
		dispose() {
			if (disposed) return;
			const current = lstatSync(path, { bigint: true });
			if (!current.isDirectory() || current.isSymbolicLink() || current.dev !== identity.dev || current.ino !== identity.ino) {
				throw new Error('Refusing to remove a replaced Preview browser fixture');
			}
			rmSync(path, { recursive: true, maxRetries: 3 });
			disposed = true;
		},
	};
}

export function spawnOwnedPreviewBrowserProcess(options: BrowserProcessOptions) {
	const workspace = openPreviewBrowserFixture(options.root);
	const profile = join(workspace.path, options.profilePrefix);
	const startupLog = join(workspace.path, 'headless-shell.stderr');
	const scope = basename(workspace.path);
	const detached = process.platform !== 'win32';
	let child: ReturnType<typeof Bun.spawn>;
	try {
		const stderr = options.startupStderr === 'capture' ? openSync(startupLog, 'w') : 'ignore';
		try {
			child = Bun.spawn([
				options.enginePath,
				'--headless',
				'--password-store=basic',
				'--use-mock-keychain',
				`--user-data-dir=${profile}`,
				...options.args,
			], { detached, env: { ...process.env, YAMPDF_TEST_ENGINE_SCOPE: scope }, stdout: 'ignore', stderr });
		} finally {
			if (typeof stderr === 'number') closeSync(stderr);
		}
	} catch (error) {
		workspace.dispose();
		throw error;
	}
	const signal = (name: NodeJS.Signals) => {
		try {
			if (detached) process.kill(-child.pid, name);
			else child.kill(name);
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error;
		}
	};
	let closing: Promise<void> | undefined;
	return {
		process: child,
		profile,
		startupDiagnostic: () => options.startupStderr === 'capture'
			? Bun.file(startupLog).slice(0, 4_096).text().catch(() => '')
			: Promise.resolve(''),
		close() {
			return closing ??= (async () => {
				if (child.exitCode === null) {
					signal('SIGTERM');
					if (!await exitedWithin(child, 3_000)) signal('SIGKILL');
					if (!await exitedWithin(child, 3_000)) throw new Error(`Owned browser PID ${child.pid} did not exit`);
				}
				if (detached) await observeScopedEngineExit(scope);
				workspace.dispose();
			})();
		},
	};
}

/** Owns one headless profile/process and cleans both on setup failure or close. */
export async function openOwnedPreviewBrowser(options: OpenOwnedBrowserOptions): Promise<OwnedPreviewBrowser> {
	let owned: ReturnType<typeof spawnOwnedPreviewBrowserProcess> | undefined;
	let client: PreviewCdpClient | undefined;
	try {
		owned = spawnOwnedPreviewBrowserProcess({
			...options,
			args: [
				...(options.noSandbox === false ? [] : ['--no-sandbox', '--disable-dev-shm-usage']),
				'--remote-debugging-port=0',
				`--window-size=${options.width},${options.height}`,
				options.url,
			],
		});
		const { process: browserProcess, profile } = owned;
		const stillRunning = () => {
			if (browserProcess?.exitCode !== null) throw new Error(`headless shell exited with code ${browserProcess?.exitCode}`);
		};
		const target = await waitFor(
			async () => (await findDevToolsPages(profile, (page) => page.url.startsWith(options.url)))[0] ?? null,
			30_000,
			stillRunning,
		);
		client = new PreviewCdpClient(new WebSocket(target.webSocketDebuggerUrl), target.id, options);
		await client.ready(10_000);
		const readinessDeadline = Date.now() + (options.readyTimeoutMs ?? 15_000);
		const evaluationTimeout = options.readyEvaluationTimeoutMs ?? options.defaultEvaluateTimeoutMs;
		await client.trackNavigation(readinessDeadline, evaluationTimeout);
		if (options.readyExpression !== undefined) {
			await waitFor(async () => {
				const timeLeft = readinessDeadline - Date.now();
				if (timeLeft <= 0) return null;
				const ready = await client!.evaluateAtCurrentReadyDocument(options.readyExpression!, Math.min(evaluationTimeout, timeLeft));
				return ready === true ? true : null;
			}, Math.max(1, readinessDeadline - Date.now()), () => {
				stillRunning();
				if (!client!.navigation.isAttached || client!.socket.readyState !== WebSocket.OPEN) {
					throw new Error(`CDP target ${client!.targetId} detached before Preview became ready`);
				}
			});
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
				try {
					if (options.gracefulClose) {
						const url = await findDevToolsBrowser(profile);
						if (!url) throw new Error('Owned profile has no browser-level CDP socket');
						const control = new PreviewCdpClient(new WebSocket(url), 'browser', options);
						try {
							await control.ready(3_000);
							// A browser can disconnect before replying to Browser.close.
							await control.send('Browser.close', {}, 3_000).catch(() => undefined);
						} finally {
							control.close();
						}
						if (!await exitedWithin(browserProcess!, 3_000)) {
							throw new Error(`Owned browser PID ${browserProcess!.pid} did not close through CDP`);
						}
						const status = await browserProcess!.exited;
						if (status !== 0) throw new Error(`Owned browser PID ${browserProcess!.pid} exited with code ${status} during CDP close`);
					}
				} finally {
					await owned!.close();
				}
			},
		};
	} catch (error) {
		client?.close();
		const diagnostic = await owned?.startupDiagnostic() ?? '';
		await owned?.close();
		throw new Error(options.startupError(error, options.width, options.height, diagnostic));
	}
}

/** Bun can skip afterAll when a test fails with --bail. Finish both owners before returning to the runner. */
export async function withPreviewBrowserSession<Browser extends Pick<OwnedPreviewBrowser, 'close'>>(
	server: { stopAndWaitForClientBuild(): Promise<void> },
	open: () => Promise<Browser>,
	exercise: (browser: Browser) => Promise<void>,
): Promise<void> {
	const errors: unknown[] = [];
	let browser: Browser | undefined;
	try {
		browser = await open();
		await exercise(browser);
	} catch (error) {
		errors.push(error);
	} finally {
		try { await browser?.close(); } catch (error) { errors.push(error); }
		try { await server.stopAndWaitForClientBuild(); } catch (error) { errors.push(error); }
	}
	if (errors.length > 1) throw new AggregateError(errors, 'Preview session reported multiple failures');
	if (errors.length === 1) throw errors[0];
}
