import { describe, expect, test, beforeAll, afterAll } from 'bun:test';
import { cpSync, existsSync, readFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { request, type IncomingHttpHeaders } from 'node:http';
import { compileAsync } from 'sass';
import { NATIVE_AUX_OUTPUT_BYTES, NativeError, nativeExecute, runNativeAuxiliary } from '../../../libs/native/native.helper.ts';
import { createPreviewServer, type PreviewServer } from '../src/server/preview.script.ts';
import { PREVIEW_VERSION } from '../src/server/version.constant.ts';
import { STRINGS, LANGS, t } from '../src/client/i18n.ui.ts';
import { footerHtml, PROFILE_LINKS } from '../src/client/footer.ui.ts';
import { LANGUAGE_FLAG_PATHS, profileIcon, TECHNOLOGY_ICON_PATHS, uiIcon } from '../src/client/icons.ui.ts';
import { SDK_LANGUAGES, sdkExample } from '../src/client/sdk-examples.ui.ts';
import { buildSdkSourceSet, type NeutralJob } from '../src/client/sdk-source.registry.ts';
import { buildSdkSourceSet as sharedSdkSourceSet } from '../../../libs/capabilities/sdk-source.registry.ts';
import { calculatePdfPageScales } from '../src/client/pdfview.ui.ts';
import { formatByteSize } from '../src/client/file-size.ui.ts';
import { BUILTIN_EXAMPLES } from '../src/client/examples.ui.ts';
import { parseMediaArchive, resolveMediaSourceReferences } from '../src/client/media.ui.ts';
import { createPublicationIdentity } from '../src/client/publication-identity.model.ts';
import type { SessionGeneration } from '../src/domain/document-publication.model.ts';
import { readPreviewStyleSource, readPreviewViewSource } from './view-source.helper.ts';

const root = join(import.meta.dir, '../../..');
const ENGINE = join(root, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');
const ENGINE_MANAGER = join(root, 'product/yampdf/core/target/release/yampdf-engine');

function processIsRunning(pid: number): boolean {
	try {
		const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
		const fields = stat.slice(stat.lastIndexOf(') ') + 2).trim().split(/\s+/u);
		return fields[0] !== 'Z' && fields[0] !== 'X';
	} catch {
		return false;
	}
}
const PREVIEW_SEMANTIC_PUBLICATION_HELPERS = `
	const semanticPublication = async (expectedTemplateId, requireExpectedIdentity = true, requireRenderedPublication = true) => {
		const root = document.documentElement;
		const session = await fetch('/api/session', { cache: 'no-store' }).then((response) => response.json());
		const generation = session.generation;
		if (!generation
			|| session.revision !== generation.generationRevision
			|| generation.publicationId !== root.dataset.committedPublicationId
			|| generation.templateId !== (root.dataset.committedTemplateId || null)
			|| generation.applicationIntentId !== (root.dataset.committedTemplateApplicationId || null)
			|| generation.publicationIndependentToken !== root.dataset.committedPublicationToken
			|| (requireRenderedPublication && generation.publicationId !== document.getElementById('pages')?.dataset.renderedPublicationId)
			|| generation.byteLength !== Number(root.dataset.committedPdfByteLength)
			|| generation.finalPageCount !== session.info?.pages) return null;
		if (expectedTemplateId !== undefined && generation.templateId !== expectedTemplateId) return null;
		if (requireExpectedIdentity
			&& (generation.templateId !== (root.dataset.expectedTemplateId || null)
				|| generation.applicationIntentId !== (root.dataset.expectedTemplateApplicationId || null)
				|| generation.publicationIndependentToken !== root.dataset.expectedPublicationToken)) return null;
		const pdfResponse = await fetch('/api/pdf', { cache: 'no-store' });
		if (!pdfResponse.ok) return null;
		const pdf = await pdfResponse.arrayBuffer();
		const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', pdf))]
			.map((byte) => byte.toString(16).padStart(2, '0')).join('');
		if (pdf.byteLength !== generation.byteLength || digest !== generation.pdfSha256) return null;
		return session;
	};
`;
let server: PreviewServer;
let dir: string;

interface AssetResponse {
	status: number | undefined;
	headers: IncomingHttpHeaders;
	body: Buffer<ArrayBuffer>;
}

// Bun fetch decodes content codings automatically. Use the HTTP body as sent on the wire.
function requestAsset(path: string, method = 'GET', headers: Record<string, string> = {}): Promise<AssetResponse> {
	return new Promise((resolve, reject) => {
		const requestStream = request(server.url + path, { method, headers }, (response) => {
			const chunks: Buffer[] = [];
			response.on('data', (chunk: Buffer) => chunks.push(chunk));
			response.on('error', reject);
			response.on('end', () => resolve({
				status: response.statusCode,
				headers: response.headers,
				body: Buffer.concat(chunks),
			}));
		});
		requestStream.on('error', reject);
		requestStream.end();
	});
}

describe('byte size formatting', () => {
	test('scales B through TB with trimmed precision', () => {
		const cases = [
			[0, '0 B'],
			[1023, '1023 B'],
			[1024, '1 KB'],
			[1536, '1.5 KB'],
			[109640, '107.1 KB'],
			[1024 ** 2, '1 MB'],
			[1024 ** 3, '1 GB'],
			[1024 ** 4, '1 TB'],
		] as const;
		for (const [bytes, expected] of cases) expect(formatByteSize(bytes)).toBe(expected);
	});

	test('normalizes negative and non-finite values', () => {
		for (const bytes of [-1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
			expect(formatByteSize(bytes)).toBe('0 B');
		}
	});

	test('formats both generated PDF status paths without replacing localized status copy', () => {
		const commandSource = readFileSync(join(root, 'apps/preview/src/application/preview-command.service.ts'), 'utf8');
		expect(commandSource).toContain('humanByteLength: formatByteSize(committed.generation.byteLength)');
		expect(commandSource).toContain('publication.generation.humanByteLength');
		expect(commandSource).toContain("` (${formatByteSize(byteLength)}${duration === undefined ? '' : ` · ${formatRenderDuration(duration)}`})`");
	});
});

interface CdpEvaluation { result?: { result?: { value?: unknown }; exceptionDetails?: { text?: string; exception?: { description?: string } } } }

async function evaluatePreviewInBrowser(expression: string): Promise<unknown> {
	const profile = mkdtempSync(join(root, '.cache/yampdf/preview-export-browser-'));
	const debugPort = 41000 + Math.floor(Math.random() * 1000);
	const browser = Bun.spawn([
		ENGINE,
		'--headless',
		'--no-sandbox',
		'--disable-dev-shm-usage',
		`--remote-debugging-port=${debugPort}`,
		`--user-data-dir=${profile}`,
		server.url,
	], { stdout: 'ignore', stderr: 'ignore' });
	let socket: WebSocket | null = null;
	try {
		const deadline = Date.now() + 20000;
		let target = '';
		while (Date.now() < deadline) {
			try {
				const response = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
				const pages = await response.json() as { type: string; url: string; webSocketDebuggerUrl: string }[];
				target = pages.find((page) => page.type === 'page' && page.url.startsWith(server.url))?.webSocketDebuggerUrl ?? '';
				if (target) break;
			} catch { /* browser is still starting */ }
			await new Promise((resolve) => setTimeout(resolve, 25));
		}
		if (!target) throw new Error('Preview browser did not expose a CDP page');
		socket = new WebSocket(target);
		await new Promise<void>((resolve, reject) => {
			socket!.addEventListener('open', () => resolve(), { once: true });
			socket!.addEventListener('error', () => reject(new Error('Preview CDP socket failed')), { once: true });
		});
		let reply: CdpEvaluation['result'] | undefined;
		for (let attempt = 0; attempt < 5; attempt++) {
			const id = attempt + 1;
			const evaluated = await new Promise<{ result?: CdpEvaluation['result']; error?: { message?: string } }>((resolve, reject) => {
				const timer = setTimeout(() => reject(new Error('Preview browser evaluation timed out')), 60000);
				const onMessage = (event: MessageEvent) => {
					const value = JSON.parse(String(event.data)) as { id?: number; result?: CdpEvaluation['result']; error?: { message?: string } };
					if (value.id !== id) return;
					clearTimeout(timer);
					socket!.removeEventListener('message', onMessage);
					resolve(value);
				};
				socket!.addEventListener('message', onMessage);
				socket!.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
			});
			if (evaluated.error?.message?.includes('Execution context was destroyed')) {
				await new Promise((resolve) => setTimeout(resolve, 100));
				continue;
			}
			if (evaluated.error) throw new Error(evaluated.error.message ?? 'Preview browser evaluation failed');
			reply = evaluated.result;
			break;
		}
		const exception = reply?.exceptionDetails;
		if (exception) throw new Error(exception.exception?.description ?? exception.text ?? 'Preview browser evaluation failed');
		return reply?.result?.value;
	} finally {
		socket?.close();
		browser.kill();
		await browser.exited.catch(() => undefined);
		rmSync(profile, { recursive: true, force: true });
	}
}

beforeAll(async () => {
	if (!existsSync(ENGINE)) {
		const r = spawnSync('bun', [join(root, 'tools/scripts/engine/fetch-engine.script.ts')], { cwd: root, stdio: 'inherit', timeout: 180000 });
		if (r.status !== 0) throw new Error('engine fetch failed');
	}
	server = await createPreviewServer({ port: 0 });
	dir = mkdtempSync(join(root, '.cache/yampdf/preview-test-'));
}, 200000);

afterAll(() => {
	server?.stop();
	rmSync(dir, { recursive: true, force: true });
	const r = spawnSync('pgrep', ['-af', 'chrome-headless-shell'], { encoding: 'utf8' });
	const ownEngine = join(root, '.cache/yampdf/engine/chrome-headless-shell');
	const ownProcesses = (r.stdout ?? '').split('\n').filter((line) => line.includes(ownEngine));
	expect(ownProcesses).toEqual([]);
});

describe('preview server (localhost only, real core)', () => {
	test('selected SDK publication refuses unavailable, incompatible, and draft selections', async () => {
		const post = (path: string, body: unknown) => fetch(server.url + path, {
			method: 'POST',
			headers: { origin: server.url, 'content-type': 'application/json' },
			body: JSON.stringify(body),
		});
		const previous = await fetch(server.url + '/api/session').then((response) => response.json());
		const job = { operation: 'render', html: '<main>SDK selection must remain explicit</main>' };
		const cases = [
			['/api/render?staged=1', { job, sdkExecution: 'ts' }, 503, 'RUNTIME_UNAVAILABLE'],
			['/api/render?staged=1', { job, sdkExecution: 'web-ts' }, 400, 'UNSUPPORTED_SDK_EXECUTION'],
			['/api/render?staged=1', { job: { operation: 'inspect' }, sdkExecution: 'ts' }, 400, 'UNSUPPORTED_SDK_OPERATION'],
			['/api/render?largeRepeat=1', { job: { ...job, operation: 'repeat' }, sdkExecution: 'ts' }, 400, 'UNSUPPORTED_SDK_OPERATION'],
			['/api/projection', { sdkExecution: 'ts', runtime: 'server-js', code: 'return rows;', data: [{}], baseDocument: job }, 400, 'INVALID_INPUT'],
		] as const;
		for (const [path, body, status, code] of cases) {
			const response = await post(path, body);
			expect(response.status).toBe(status);
			expect(await response.json()).toMatchObject({ ok: false, code });
		}
		expect(await fetch(server.url + '/api/session').then((response) => response.json())).toEqual(previous);
	});

	const sdkManifestPath = process.env.YAMPDF_PREVIEW_SDK_TEST_MANIFEST;
	test.skipIf(sdkManifestPath === undefined)('selected SDK publication binds the real PDF to its normalized job and measured renderer', async () => {
		const sdkArtifacts = await Bun.file(sdkManifestPath!).json() as {
			installations: Record<string, { directory: string; revision: string; version: string; sha256: string }>;
			worker: { version: string; sha256: string; origin: 'package' | 'workspace' };
			engine: { version: string; sha256: string };
			observedRuntimes: Record<string, { runtimeVersion: string; architecture: string; system: string }>;
		};
		const testConfig = mkdtempSync(join(dir, 'selected-sdk-'));
		const php = join(testConfig, 'php');
		cpSync(sdkArtifacts.installations.php!.directory, php, { recursive: true });
		sdkArtifacts.installations.php!.directory = php;
		const config = join(testConfig, 'manifest.json');
		writeFileSync(config, JSON.stringify(sdkArtifacts));
		const configured = await createPreviewServer({ port: 0, sdkManifestPath: config });
		try {
			const job = {
				operation: 'render',
				html: '<main>Verified SDK publication</main>',
				size: ['100mm', '50mm'],
				styles: [{ type: 'css', content: '@page{size:100mm 50mm;margin:0}' }],
			};
			const read = (path: string) => fetch(configured.url + path, { cache: 'no-store' });
			const post = (path: string, body: unknown) => fetch(configured.url + path, {
				method: 'POST',
				headers: { origin: configured.url, 'content-type': 'application/json' },
				body: JSON.stringify(body),
			});
			const session = async () => await read('/api/session').then((response) => response.json()) as {
				revision: number;
				generation: SessionGeneration;
			};
			let lastGeneration: SessionGeneration | undefined;
			for (const [language, binding, runtime] of [
				['ts', 'ts', 'node'], ['js', 'ts', 'node'], ['python', 'python', 'python'], ['php', 'php', 'php'],
			] as const) {
				const stage = await post('/api/render?staged=1&imageEvidence=1', { job, sdkExecution: language });
				expect(stage.status).toBe(200);
				const pdf = Buffer.from(await stage.arrayBuffer());
				const token = stage.headers.get('x-yampdf-staged-token');
				expect(token).toBeTruthy();
				const metadata = await read(`/api/session/stage?token=${token}`).then((response) => response.json()) as {
					job: Record<string, unknown>;
					execution: NonNullable<SessionGeneration['execution']>;
					imageEvidence: unknown;
				};
				const pdfSha256 = createHash('sha256').update(pdf).digest('hex');
				const jobSha256 = createHash('sha256').update(JSON.stringify(metadata.job)).digest('hex');
				expect(metadata.imageEvidence).toBeNull();
				expect(metadata.execution).toMatchObject({
					language,
					binding,
					runtime,
					sdkVersion: sdkArtifacts.installations[binding]!.version,
					sdkRevision: sdkArtifacts.installations[binding]!.revision,
					packageSha256: sdkArtifacts.installations[binding]!.sha256,
					worker: { version: sdkArtifacts.worker.version, sha256: sdkArtifacts.worker.sha256,
						versionSource: sdkArtifacts.worker.origin === 'package' ? 'native-package-manifest' : 'workspace-core-manifest' },
					engine: { version: sdkArtifacts.engine.version, sha256: sdkArtifacts.engine.sha256 },
					...sdkArtifacts.observedRuntimes[runtime],
					jobSha256,
					pdfSha256,
				});
				expect(sdkArtifacts.observedRuntimes[runtime]?.runtimeVersion).toMatch(/^\d+\.\d+\.\d+/u);
				expect((await session()).revision).toBe(lastGeneration?.generationRevision ?? 0);
				const commit = await post('/api/session/commit', { token });
				expect(commit.status).toBe(200);
				const { generation } = await commit.json() as { generation: SessionGeneration };
				expect(generation.execution).toEqual({ ...metadata.execution, publicationId: generation.publicationId, revision: generation.generationRevision });
				expect(generation.pdfSha256).toBe(pdfSha256);
				expect(generation.finalPageCount).toBe(1);
				const publication = `/api/pdf?publicationId=${encodeURIComponent(generation.publicationId)}`;
				expect((await read('/')).status).toBe(200);
				expect((await session()).generation).toEqual(generation);
				const [open, download] = await Promise.all([read(publication), read(publication + '&download=1')]);
				expect(open.headers.get('content-disposition')).toContain('inline');
				expect(download.headers.get('content-disposition')).toContain('attachment');
				for (const response of [open, download]) {
					expect(response.status).toBe(200);
					expect(createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex')).toBe(pdfSha256);
				}
				lastGeneration = generation;
			}
			if (!lastGeneration) throw new Error('SDK proof did not produce any final PDFs');
			const earlier = await post('/api/render?staged=1', { job, sdkExecution: 'js' });
			expect(earlier.status).toBe(200);
			const earlierToken = earlier.headers.get('x-yampdf-staged-token');
			await earlier.arrayBuffer();
			const rejected = await post('/api/render?staged=1', { job, sdkExecution: 'web-ts' });
			expect(rejected.status).toBe(400);
			const stale = await post('/api/session/commit', { token: earlierToken });
			expect(stale.status).toBe(409);
			expect(await stale.json()).toMatchObject({ code: 'STALE_RENDER' });
			expect((await session()).generation).toEqual(lastGeneration);
			const projection = await post('/api/projection', {
				sdkExecution: 'python',
				runtime: 'server-js',
				code: 'return { html: "<h1>" + item.name + "</h1>" };',
				data: [{ name: 'First' }, { name: 'Second' }],
				baseDocument: job,
				final: true,
				stageFinal: true,
			});
			expect(projection.status).toBe(200);
			const projected = await projection.json() as { stagedToken: string; job: Record<string, unknown> };
			expect(projected.job.operation).toBe('renderBatch');
			const committed = await post('/api/session/commit', { token: projected.stagedToken });
			expect(committed.status).toBe(200);
			const { generation } = await session();
			expect(generation.finalPageCount).toBe(2);
			expect(generation.execution).toMatchObject({
				language: 'python',
				jobSha256: createHash('sha256').update(JSON.stringify(projected.job)).digest('hex'),
			});
			const phpEntry = join(php, 'src/functions.php');
			writeFileSync(phpEntry, Buffer.concat([readFileSync(phpEntry), Buffer.from('\n')]));
			const tampered = await post('/api/render?staged=1', { job, sdkExecution: 'php' });
			expect(tampered.status).toBe(503);
			expect(await tampered.json()).toMatchObject({ code: 'RUNTIME_UNAVAILABLE', message: 'The selected SDK install did not match its provenance' });
			expect((await session()).generation).toEqual(generation);
			const health = await read('/api/health').then((response) => response.json());
			expect(health).toMatchObject({ host: { system: process.platform, architecture: process.arch }, sdkExecution: { final: generation.execution } });
			expect(JSON.stringify(health)).not.toContain(testConfig);
		} finally {
			configured.stop();
		}
	}, 120_000);

	test.skipIf(sdkManifestPath === undefined)('newer selected SDK final cancels the running owner and publishes only its PDF', async () => {
		const configured = await createPreviewServer({ port: 0, sdkManifestPath });
		const request = new AbortController();
		const signal = AbortSignal.any([request.signal, AbortSignal.timeout(30_000)]);
		const read = (path: string) => fetch(configured.url + path, { signal, cache: 'no-store' });
		const post = (path: string, body: unknown) => fetch(configured.url + path, {
			method: 'POST',
			headers: { origin: configured.url, 'content-type': 'application/json' },
			body: JSON.stringify(body),
			signal,
		});
		const runDirectories = () => readdirSync(tmpdir(), { withFileTypes: true })
			.filter((entry) => entry.isDirectory() && entry.name.startsWith('yampdf-projection-'))
			.map((entry) => join(tmpdir(), entry.name));
		const job = (html: string) => ({ contractVersion: 0, operation: 'render', html, size: ['100mm', '50mm'] });
		const marker = crypto.randomUUID();
		const staged = '/api/render?staged=1';
		const seen = new Set(runDirectories());
		const first = post(staged, {
			job: { contractVersion: 0, operation: 'renderBatch', documents: Array.from({ length: 8 }, (_, index) =>
				job(`<main>Superseded ${marker} page ${index}</main>`)) },
			sdkExecution: 'python',
		}).then((response) => response, (error: unknown) => error);
		let settled = false;
		void first.then(() => { settled = true; });
		try {
			// The older inline-only job uses a real SDK. Wait for its owned Docker
			// run to start instead of relying on request ordering or a fixed delay.
			const ownedCidPrefix = `container-yampdf-projection-${process.pid}-`;
			let olderRun: { directory: string; container: string } | undefined;
			while (!olderRun && !settled) {
				signal.throwIfAborted();
				for (const candidate of runDirectories()) {
					if (seen.has(candidate)) continue;
					try {
						const cid = readdirSync(candidate).find((name) => name.startsWith(ownedCidPrefix) && name.endsWith('.id'));
						if (!cid || !readFileSync(join(candidate, 'input.json'), 'utf8').includes(marker)) continue;
						const container = readFileSync(join(candidate, cid), 'utf8').trim();
						if (!/^[a-f0-9]{64}$/u.test(container)) continue;
						const processes = spawnSync('/usr/bin/docker', ['top', container, '-eo', 'pid,comm'], { encoding: 'utf8', timeout: 1_000 });
						if (processes.status === 0 && /\byampdf-worker\s*$/mu.test(processes.stdout)) {
							olderRun = { directory: candidate, container };
							break;
						}
					} catch (error) {
						if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
					}
				}
				if (!olderRun) await Bun.sleep(15);
			}
			expect(olderRun).toBeDefined();
			expect(settled).toBe(false);
			const latest = await post(staged, { job: job('<main>Latest JavaScript SDK final</main>'), sdkExecution: 'js' });
			expect(latest.status, latest.ok ? '' : await latest.text()).toBe(200);
			const older = await first;
			if (!(older instanceof Response)) throw new Error('Older SDK render did not return HTTP', { cause: older });
			expect(older.status).toBe(409);
			expect(await older.json()).toMatchObject({ code: 'STALE_RENDER' });
			if (!olderRun) throw new Error('Older SDK render never started an owned container');
			expect(existsSync(olderRun.directory)).toBe(false);
			const inspect = spawnSync('/usr/bin/docker', ['container', 'inspect', olderRun.container], { encoding: 'utf8', timeout: 1_000 });
			expect(inspect.status).toBe(1);
			expect(inspect.stderr).toMatch(/No such (?:container|object)/u);
			expect(await read('/api/session').then((response) => response.json())).toMatchObject({ hasPdf: false, generation: null });
			const pdfSha256 = createHash('sha256').update(Buffer.from(await latest.arrayBuffer())).digest('hex');
			const commit = await post('/api/session/commit', { token: latest.headers.get('x-yampdf-staged-token') });
			expect(commit.status).toBe(200);
			const { generation } = await commit.json() as { generation: SessionGeneration };
			expect(generation).toMatchObject({ finalPageCount: 1, pdfSha256, execution: { language: 'js', pdfSha256 } });
			expect(await read('/api/session').then((response) => response.json())).toMatchObject({ generation });
		} finally {
			request.abort();
			await first;
			await configured.stop();
		}
	}, 45_000);

	test('file-backed repeat cannot write through raw Preview HTTP', async () => {
		const destination = join(dir, 'retained-repeat.pdf');
		const previous = Buffer.from('retained destination');
		writeFileSync(destination, previous);
		const missing = join(dir, 'forbidden-new-repeat.pdf');
		const job = {
			operation: 'repeat',
			html: '<main>A local file must never be published through Preview</main>',
			repeat: { count: 200_000, allowLargeOutput: true },
			outputPath: destination,
			overwrite: true,
		};
		for (const [path, body] of [
			['/api/preview', job],
			['/api/render', { ...job, outputPath: missing }],
			['/api/render?staged=1', { job }],
		] as const) {
			const response = await fetch(server.url + path, {
				method: 'POST',
				headers: { origin: server.url, 'content-type': 'application/json' },
				body: JSON.stringify(body),
			});
			expect(response.status).toBe(400);
			expect(await response.json()).toMatchObject({
				code: 'INVALID_INPUT',
				message: 'file-backed repeat requires the local worker',
			});
			expect(readFileSync(destination)).toEqual(previous);
			expect(existsSync(missing)).toBe(false);
		}
	});
	test('binds 127.0.0.1', () => {
		expect(server.url.startsWith('http://127.0.0.1:')).toBe(true);
	});
	test('health reports the released Preview version and engine status', async () => {
		const r = await fetch(`${server.url}/api/health`);
		const j = await r.json() as { ok: boolean; version: string; engine: { available: boolean } };
		expect(r.status).toBe(200);
		expect(j.ok).toBe(true);
		expect(j.engine.available).toBe(true);
		expect(j.version).toBe(PREVIEW_VERSION);
	});
	test('native auxiliary output and deadlines stay bounded and kill descendants', async () => {
		const cases = [
			{
				operation: 'worker.resolve',
				script: (marker: string) => `(setsid sh -c 'trap "" TERM; sleep 5') & echo $! > ${marker}; head -c ${NATIVE_AUX_OUTPUT_BYTES + 1} /dev/zero; sleep 5`,
				timeoutMs: 2_000,
				elapsedUpperMs: 1_500,
				message: `worker resolve stdout exceeded ${NATIVE_AUX_OUTPUT_BYTES} bytes`,
			},
			{
				operation: 'worker.inspect',
				script: (marker: string) => `(setsid sh -c 'trap "" TERM; sleep 5') & echo $! > ${marker}; head -c ${NATIVE_AUX_OUTPUT_BYTES + 1} /dev/zero >&2; sleep 5`,
				timeoutMs: 2_000,
				elapsedUpperMs: 1_500,
				message: `worker inspect stderr exceeded ${NATIVE_AUX_OUTPUT_BYTES} bytes`,
			},
			{
				operation: 'engine.status',
				script: (marker: string) => `echo $$ > ${marker}; trap '' TERM; sleep 5`,
				timeoutMs: 150,
				elapsedUpperMs: 750,
				message: 'engine status exceeded 150 ms',
			},
			{
				operation: 'engine.status',
				script: (marker: string) => `(setsid sh -c 'trap "" TERM; sleep 5') & echo $! > ${marker}; sleep 5`,
				timeoutMs: 150,
				elapsedUpperMs: 750,
				message: 'engine status exceeded 150 ms',
			},
		];
		for (const fixture of cases) {
			const marker = join(tmpdir(), `yampdf-preview-aux-${process.pid}-${crypto.randomUUID()}`);
			let descendant = 0;
			try {
				const started = performance.now();
				let failure: unknown;
				try {
					runNativeAuxiliary(fixture.operation, '/bin/sh', ['-c', fixture.script(marker)], { timeoutMs: fixture.timeoutMs });
				} catch (error) {
					failure = error;
				}
				descendant = Number(readFileSync(marker, 'utf8').trim());
				const cleanupDeadline = performance.now() + 1_000;
				while (processIsRunning(descendant) && performance.now() < cleanupDeadline) {
					await Bun.sleep(10);
				}
				expect(failure).toBeInstanceOf(NativeError);
				expect(failure).toMatchObject({ diagnostic: {
					code: 'ENGINE_UNAVAILABLE',
					operation: fixture.operation,
					message: fixture.message,
				} });
				expect(processIsRunning(descendant)).toBe(false);
				expect(performance.now() - started).toBeLessThan(fixture.elapsedUpperMs);
			} finally {
				if (descendant > 0 && processIsRunning(descendant)) {
					try { process.kill(descendant, 'SIGKILL'); } catch {}
				}
				rmSync(marker, { force: true });
			}
		}
	}, 10_000);
	test('native auxiliary claims a detached pipe holder after the root exits', async () => {
		const marker = join(tmpdir(), `yampdf-preview-aux-reparented-${process.pid}-${crypto.randomUUID()}`);
		const owner = `${marker}.owner`;
		let descendant = 0;
		try {
			const started = performance.now();
			const result = runNativeAuxiliary(
				'engine.status',
				'/bin/sh',
				['-c', `(setsid sh -c 'trap "" TERM; echo $$ > ${marker}; echo "$YAMPDF_AUX_OWNER" > ${owner}; sleep 30') & exit 0`],
				{ timeoutMs: 1_000 },
			);
			const markerDeadline = performance.now() + 1_000;
			while ((!existsSync(marker) || !existsSync(owner)) && performance.now() < markerDeadline) await Bun.sleep(10);
			descendant = Number(readFileSync(marker, 'utf8').trim());
			const cleanupDeadline = performance.now() + 1_000;
			while (processIsRunning(descendant) && performance.now() < cleanupDeadline) await Bun.sleep(10);
			expect(readFileSync(owner, 'utf8').trim().length).toBeGreaterThan(0);
			expect(result.stdout).toEqual(Buffer.alloc(0));
			expect(result.stderr).toEqual(Buffer.alloc(0));
			expect(processIsRunning(descendant)).toBe(false);
			expect(performance.now() - started).toBeLessThan(750);
		} finally {
			if (descendant > 0 && processIsRunning(descendant)) {
				try { process.kill(descendant, 'SIGKILL'); } catch {}
			}
			rmSync(marker, { force: true });
			rmSync(owner, { force: true });
		}
	}, 5_000);
	test('a projection render batch cannot enter FFI before worker and engine checks pass', () => {
		const previous = process.env.YAMPDF_ENGINE_DIGEST_TIMEOUT_MS;
		const previousHome = process.env.YAMPDF_HOME;
		const previousEngine = process.env.YAMPDF_ENGINE;
		const previousChrome = process.env.YAMPDF_CHROME;
		const fixtureHome = mkdtempSync(join(tmpdir(), 'yampdf-preview-unverified-engine-'));
		const pinResult = spawnSync(ENGINE_MANAGER, ['pin'], { cwd: root, encoding: 'utf8' });
		expect(pinResult.status).toBe(0);
		const pin = JSON.parse(pinResult.stdout) as { version: string; sha256: string };
		const engineDirectory = join(fixtureHome, '.cache/yampdf/engine');
		const binaryDirectory = join(engineDirectory, 'chrome-headless-shell-linux64');
		const fakeBinary = join(binaryDirectory, 'chrome-headless-shell');
		mkdirSync(join(fixtureHome, 'core'), { recursive: true });
		mkdirSync(binaryDirectory, { recursive: true });
		writeFileSync(fakeBinary, '');
		// A sparse large candidate keeps the one-millisecond digest budget deterministic;
		// this unique cache has no verified status from earlier tests.
		truncateSync(fakeBinary, 256 * 1024 * 1024);
		writeFileSync(join(engineDirectory, 'engine.lock.json'), JSON.stringify({
			version: pin.version,
			sha256: pin.sha256,
			binarySha256: '0'.repeat(64),
		}));
		process.env.YAMPDF_HOME = fixtureHome;
		delete process.env.YAMPDF_ENGINE;
		delete process.env.YAMPDF_CHROME;
		process.env.YAMPDF_ENGINE_DIGEST_TIMEOUT_MS = '1';
		try {
			let failure: unknown;
			try {
				nativeExecute({
					contractVersion: 0,
					operation: 'renderBatch',
					documents: [{
						contractVersion: 0,
						operation: 'render',
						html: '<main>must not render</main>',
						size: ['100mm', '50mm'],
					}],
				});
			} catch (error) {
				failure = error;
			}
			expect(failure).toBeInstanceOf(NativeError);
			expect(failure).toMatchObject({ diagnostic: {
				code: 'ENGINE_UNAVAILABLE',
				operation: 'engine.status',
				message: 'engine status is unverified',
			} });
		} finally {
			if (previous === undefined) delete process.env.YAMPDF_ENGINE_DIGEST_TIMEOUT_MS;
			else process.env.YAMPDF_ENGINE_DIGEST_TIMEOUT_MS = previous;
			if (previousHome === undefined) delete process.env.YAMPDF_HOME;
			else process.env.YAMPDF_HOME = previousHome;
			if (previousEngine === undefined) delete process.env.YAMPDF_ENGINE;
			else process.env.YAMPDF_ENGINE = previousEngine;
			if (previousChrome === undefined) delete process.env.YAMPDF_CHROME;
			else process.env.YAMPDF_CHROME = previousChrome;
			rmSync(fixtureHome, { recursive: true, force: true });
		}
	}, 30_000);
	test('POST /api/templates/export returns a JSON attachment without persisting templates', async () => {
		const archive = JSON.stringify({ format: 'yampdf-templates', version: 1, templates: [{ id: 'u1', name: { en: 'Card', es: 'Tarjeta' }, html: '<main>Card</main>', css: 'main{}', styleType: 'css', size: 'A5' }] });
		const body = new URLSearchParams({ archive });
		const response = await fetch(`${server.url}/api/templates/export`, { method: 'POST', headers: { origin: server.url }, body });
		expect(response.status).toBe(200);
		expect(response.headers.get('content-disposition')).toBe('attachment; filename="yampdf-templates.json"');
		expect(response.headers.get('cache-control')).toBe('no-store');
		expect(await response.text()).toBe(archive);
		const invalid = await fetch(`${server.url}/api/templates/export`, { method: 'POST', headers: { origin: server.url }, body: new URLSearchParams({ archive: JSON.stringify({ format: 'other', templates: [] }) }) });
		expect(invalid.status).toBe(400);
		const malformed = await fetch(`${server.url}/api/templates/export`, { method: 'POST', headers: { origin: server.url }, body: new URLSearchParams({ archive: '{broken' }) });
		expect(malformed.status).toBe(400);
	});
	test('POST /api/preview returns a draft PDF without replacing the final session', async () => {
		const before = await (await fetch(`${server.url}/api/session`)).json() as { revision: number; hasPdf: boolean; info: unknown };
		expect(before).toMatchObject({ revision: 0, hasPdf: false, info: null });
		const r = await fetch(`${server.url}/api/preview`, {
			method: 'POST', headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify({ html: '<main>DRAFT</main>', styles: [{ type: 'css', content: '@page{size:100mm 50mm;margin:0}' }], size: ['100mm', '50mm'] }),
		});
		expect(r.status).toBe(200);
		expect(r.headers.get('x-yampdf-draft')).toBe('1');
		expect(Buffer.from(await r.arrayBuffer()).subarray(0, 5).toString()).toBe('%PDF-');
		const session = await (await fetch(`${server.url}/api/session`)).json();
		const inspect = await fetch(`${server.url}/api/inspect`);
		const pdf = await fetch(`${server.url}/api/pdf`);
		expect(session).toMatchObject(before);
		expect(inspect.status).toBe(400);
		expect(pdf.status).toBe(400);
	}, 60000);
	test('POST /api/render returns real PDF bytes and advances the final session', async () => {
		const r = await fetch(`${server.url}/api/render`, {
			method: 'POST', headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify({ html: '<main style="width:100mm;height:50mm">PREVIEW</main>', styles: [{ type: 'css', content: '@page{size:100mm 50mm;margin:0}*{margin:0}' }], size: ['100mm', '50mm'] }),
		});
		expect(r.status).toBe(200);
		expect(r.headers.get('content-type')).toBe('application/pdf');
		expect(r.headers.get('x-yampdf-revision')).toBe('1');
		const buf = Buffer.from(await r.arrayBuffer());
		expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
		const session = await (await fetch(`${server.url}/api/session`)).json() as { revision: number; hasPdf: boolean; info: { pages: number } };
		expect(session).toMatchObject({ revision: 1, hasPdf: true, info: { pages: 1 } });
	}, 60000);
	test('staged final PDFs stay private until the current browser commits them', async () => {
		const before = await (await fetch(`${server.url}/api/session`)).json() as { revision: number; hasPdf: boolean };
		const staged = await fetch(`${server.url}/api/render?staged=1`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify({ html: '<main>STAGED</main>', styles: [{ type: 'css', content: '@page{size:100mm 50mm;margin:0}' }], size: ['100mm', '50mm'] }),
		});
		const stagedBytes = Buffer.from(await staged.arrayBuffer());
		const token = staged.headers.get('x-yampdf-staged-token');
		expect(staged.status).toBe(200);
		expect(token).toBeTruthy();
		const uncommitted = await (await fetch(`${server.url}/api/session`)).json() as { revision: number; hasPdf: boolean };
		expect(uncommitted.revision).toBe(before.revision);
		expect(uncommitted.hasPdf).toBe(before.hasPdf);
		const commit = await fetch(`${server.url}/api/session/commit`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify({ token }),
		});
		expect(commit.status).toBe(200);
		const committed = await commit.json() as { revision: number };
		expect(committed.revision).toBe(before.revision + 1);
		const exported = Buffer.from(await (await fetch(`${server.url}/api/pdf`)).arrayBuffer());
		expect(exported.equals(stagedBytes)).toBe(true);
		const replay = await fetch(`${server.url}/api/session/commit`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify({ token }),
		});
		expect(replay.status).toBe(409);
	}, 60_000);
	test('selected stylesheet source is bound to the staged generation and survives stale replacement', async () => {
		const jobFor = (text: string) => ({
			contractVersion: 0,
			operation: 'render',
			html: `<main>${text}</main>`,
			styles: [{ type: 'css', content: '@page{size:40mm 30mm;margin:0}main{color:#123456}' }],
			size: ['40mm', '30mm'],
		});
		const sourceA = { language: 'less', content: '@ink: #123456; main { color: @ink; }' } as const;
		const sourceB = { language: 'sass', content: 'main\n  color: #E63946' } as const;
		const sourceC = { language: 'scss', content: 'main { color: #3FE0D0; }' } as const;
		const stage = async (text: string, selectedStyleSource: { language: 'css' | 'scss' | 'sass' | 'less'; content: string }) => fetch(`${server.url}/api/render?staged=1`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify({ job: jobFor(text), selectedStyleSource }),
		});
		const first = await stage('source A', sourceA);
		const firstToken = first.headers.get('x-yampdf-staged-token');
		expect(first.status).toBe(200);
		const firstMetadata = await fetch(`${server.url}/api/session/stage?token=${encodeURIComponent(firstToken!)}`).then((response) => response.json()) as {
			selectedStyleSource: unknown;
		};
		expect(firstMetadata.selectedStyleSource).toEqual(sourceA);
		const identityA = createPublicationIdentity(null, null, 'style-source-a');
		const firstCommit = await fetch(`${server.url}/api/session/commit`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify({ token: firstToken, publicationIdentity: identityA, selectedStyleSource: sourceB }),
		});
		expect(firstCommit.status).toBe(200);
		const committedA = await firstCommit.json() as { generation: { selectedStyleSource: unknown } };
		expect(committedA.generation.selectedStyleSource).toEqual(sourceA);

		const older = await stage('stale source B', sourceB);
		const olderToken = older.headers.get('x-yampdf-staged-token');
		const newer = await stage('current source C', sourceC);
		const newerToken = newer.headers.get('x-yampdf-staged-token');
		const staleCommit = await fetch(`${server.url}/api/session/commit`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify({ token: olderToken, publicationIdentity: createPublicationIdentity(null, null, 'style-source-b') }),
		});
		expect(staleCommit.status).toBe(409);
		const afterStale = await fetch(`${server.url}/api/session`).then((response) => response.json()) as {
			generation: { publicationIndependentToken: string; selectedStyleSource: unknown };
		};
		expect(afterStale.generation.publicationIndependentToken).toBe('style-source-a');
		expect(afterStale.generation.selectedStyleSource).toEqual(sourceA);
		const latestCommit = await fetch(`${server.url}/api/session/commit`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify({ token: newerToken, publicationIdentity: createPublicationIdentity(null, null, 'style-source-c') }),
		});
		expect(latestCommit.status).toBe(200);
		expect((await latestCommit.json() as { generation: { selectedStyleSource: unknown } }).generation.selectedStyleSource).toEqual(sourceC);
	}, 60_000);
	test('superseded stage metadata is bounded while stale tokens and the latest PDF stay coherent', async () => {
		async function stage(text: string, styleContent: string) {
			const response = await fetch(`${server.url}/api/render?staged=1`, {
				method: 'POST', headers: { 'content-type': 'application/json', origin: server.url },
				body: JSON.stringify({
					job: { contractVersion: 0, operation: 'render', html: `<main>${text}</main>`, size: 'A5' },
					selectedStyleSource: { language: 'css', content: styleContent },
				}),
			});
			expect(response.status).toBe(200);
			const token = response.headers.get('x-yampdf-staged-token');
			expect(token).not.toBeNull();
			return { token: token!, pdf: Buffer.from(await response.arrayBuffer()) };
		}
		const metadata = (token: string) => fetch(`${server.url}/api/session/stage?token=${encodeURIComponent(token)}`);
		const commit = (token: string) => fetch(`${server.url}/api/session/commit`, {
			method: 'POST', headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify({ token }),
		});
		async function committedPdf() {
			const response = await fetch(`${server.url}/api/pdf`);
			return Buffer.from(new Uint8Array(await response.arrayBuffer()));
		}
		const large = `/*${'a'.repeat(9 * 1024 * 1024)}*/`;
		const baseline = await stage('baseline', 'main { color: black }');
		expect((await commit(baseline.token)).status).toBe(200);
		const oldest = await stage('evicted metadata', large);
		const recent = await stage('retained metadata', large);
		const latest = await stage('latest PDF', 'main { color: blue }');
		const evictedMetadata = await metadata(oldest.token);
		expect(evictedMetadata.status).toBe(409);
		const retainedMetadata = await metadata(recent.token);
		expect(retainedMetadata.status).toBe(200);
		const retained = await retainedMetadata.json() as { job: { html: string }; selectedStyleSource: { content: string } };
		expect(retained.job.html).toBe('<main>retained metadata</main>');
		expect(retained.selectedStyleSource.content).toBe(large);
		const staleCommit = await commit(oldest.token);
		expect(staleCommit.status).toBe(409);
		expect(await staleCommit.json()).toMatchObject({ code: 'STALE_RENDER' });
		expect((await committedPdf()).equals(baseline.pdf)).toBe(true);
		expect((await commit(latest.token)).status).toBe(200);
		expect((await committedPdf()).equals(latest.pdf)).toBe(true);
	}, 60_000);

	test('stale and invalid semantic commits preserve the exact previous final snapshot', async () => {
		const before = await fetch(`${server.url}/api/session`).then((response) => response.json()) as {
			revision: number;
			info: { pages: number };
			generation: {
				byteLength: number;
				finalPageCount: number;
				publicationId: string;
				pdfSha256: string;
			};
		};
		const beforeInline = Buffer.from(new Uint8Array(await fetch(`${server.url}/api/pdf`).then((response) => response.arrayBuffer()) as ArrayBuffer));
		const beforeDownload = Buffer.from(new Uint8Array(await fetch(`${server.url}/api/pdf?download=1`).then((response) => response.arrayBuffer()) as ArrayBuffer));
		expect(beforeInline.equals(beforeDownload)).toBe(true);
		const stage = async (label: string) => {
			const response = await fetch(`${server.url}/api/render?staged=1`, {
				method: 'POST',
				headers: { 'content-type': 'application/json', origin: server.url },
				body: JSON.stringify({
					html: `<main>${label}</main>`,
					styles: [{ type: 'css', content: '@page{size:40mm 30mm;margin:0}main{font:8pt sans-serif}' }],
					size: ['40mm', '30mm'],
				}),
			});
			return {
				token: response.headers.get('x-yampdf-staged-token'),
				pdf: Buffer.from(await response.arrayBuffer()),
			};
		};
		const older = await stage('STALE OLDER TEMPLATE');
		const newer = await stage('LATEST TEMPLATE');
		expect(older.token).toBeTruthy();
		expect(newer.token).toBeTruthy();
		const staleMetadata = await fetch(`${server.url}/api/session/stage?token=${encodeURIComponent(older.token!)}`);
		expect(staleMetadata.status).toBe(200);
		expect(await staleMetadata.json()).toMatchObject({ ok: true, info: { pages: 1 }, job: { html: '<main>STALE OLDER TEMPLATE</main>' } });
		const olderIdentity = createPublicationIdentity(
			'catalog',
			'template-application:older-render:catalog',
			'older-render',
		);
		const staleCommit = await fetch(`${server.url}/api/session/commit`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify({ token: older.token, publicationIdentity: olderIdentity }),
		});
		expect(staleCommit.status).toBe(409);
		expect(await staleCommit.json()).toEqual({
			ok: false,
			code: 'STALE_RENDER',
			operation: 'session.commit',
			message: 'a newer final PDF superseded this staged render',
		});
		const afterStale = await fetch(`${server.url}/api/session`).then((response) => response.json());
		expect(afterStale).toEqual(before);
		expect(Buffer.from(new Uint8Array(await fetch(`${server.url}/api/pdf`).then((response) => response.arrayBuffer()) as ArrayBuffer)).equals(beforeInline)).toBe(true);

		const invalidCommit = await fetch(`${server.url}/api/session/commit`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify({
				token: newer.token,
				publicationIdentity: {
					templateId: 'recipe',
					applicationIntentId: null,
					publicationIndependentToken: 'invalid-recipe-intent',
				},
			}),
		});
		expect(invalidCommit.status).toBe(400);
		expect(await invalidCommit.json()).toMatchObject({ code: 'INVALID_INPUT' });
		expect(await fetch(`${server.url}/api/session`).then((response) => response.json())).toEqual(before);
		expect(Buffer.from(new Uint8Array(await fetch(`${server.url}/api/pdf?download=1`).then((response) => response.arrayBuffer()) as ArrayBuffer)).equals(beforeDownload)).toBe(true);

		const latestIdentity = createPublicationIdentity(
			'recipe',
			'template-application:latest-render:recipe',
			'latest-render',
		);
		const latestCommit = await fetch(`${server.url}/api/session/commit`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify({ token: newer.token, publicationIdentity: latestIdentity }),
		});
		expect(latestCommit.status).toBe(200);
		const committed = await latestCommit.json() as {
			revision: number;
			info: { pages: number };
			generation: {
				byteLength: number;
				finalPageCount: number;
				renderDurationMs: number;
				publicationId: string;
				templateId: string;
				applicationIntentId: string;
				publicationIndependentToken: string;
				generationRevision: number;
				pdfSha256: string;
			};
		};
		const session = await fetch(`${server.url}/api/session`).then((response) => response.json());
		const inlineResponse = await fetch(`${server.url}/api/pdf`);
		const downloadResponse = await fetch(`${server.url}/api/pdf?download=1`);
		const inlinePdf = Buffer.from(await inlineResponse.arrayBuffer());
		const downloadPdf = Buffer.from(await downloadResponse.arrayBuffer());
		expect(session.revision).toBe(before.revision + 1);
		expect(session.generation).toEqual(committed.generation);
		expect(committed.generation).toMatchObject(latestIdentity);
		expect(committed.generation.generationRevision).toBe(committed.revision);
		expect(committed.generation.byteLength).toBe(newer.pdf.byteLength);
		expect(committed.generation.finalPageCount).toBe(committed.info.pages);
		expect(committed.generation.renderDurationMs).toBeGreaterThanOrEqual(0);
		expect(committed.generation.pdfSha256).toBe(createHash('sha256').update(newer.pdf).digest('hex'));
		expect(inlinePdf.equals(newer.pdf)).toBe(true);
		expect(downloadPdf.equals(inlinePdf)).toBe(true);
		expect(inlineResponse.headers.get('x-yampdf-publication-id')).toBe(committed.generation.publicationId);
		expect(inlineResponse.headers.get('x-yampdf-application-intent-id')).toBe(latestIdentity.applicationIntentId);
		expect(downloadResponse.headers.get('x-yampdf-pdf-sha256')).toBe(committed.generation.pdfSha256);
		const restored = await fetch(`${server.url}/api/render`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify({
				html: '<main>RESTORED INSPECTION BASELINE</main>',
				styles: [{ type: 'css', content: '@page{size:100mm 50mm;margin:0}' }],
				size: ['100mm', '50mm'],
			}),
		});
		expect(restored.status).toBe(200);
	}, 60_000);
	test('GET /api/inspect reports qpdf measurements of last render', async () => {
		const r = await fetch(`${server.url}/api/inspect`);
		const j = await r.json() as { pages: number; boxesMm: { w: number; h: number }[] };
		expect(j.pages).toBe(1);
		expect(j.boxesMm[0]!.w).toBeCloseTo(100, 0);
	}, 30000);
	test('POST /api/save writes explicitly; refuses overwrite by default', async () => {
		const p = join(dir, 'out.pdf');
		const r1 = await fetch(`${server.url}/api/save`, { method: 'POST', headers: { 'content-type': 'application/json', origin: server.url }, body: JSON.stringify({ path: p }) });
		const j1 = await r1.json() as { ok: boolean; path: string };
		expect(j1.ok).toBe(true);
		expect(existsSync(p)).toBe(true);
		const r2 = await fetch(`${server.url}/api/save`, { method: 'POST', headers: { 'content-type': 'application/json', origin: server.url }, body: JSON.stringify({ path: p }) });
		const j2 = await r2.json() as { ok: boolean; code: string };
		expect(j2.ok).toBe(false);
		expect(j2.code).toBe('IO_ERROR');
		const r3 = await fetch(`${server.url}/api/save`, { method: 'POST', headers: { 'content-type': 'application/json', origin: server.url }, body: JSON.stringify({ path: p, overwrite: true }) });
		expect(((await r3.json()) as { ok: boolean }).ok).toBe(true);
	}, 30000);
	test('invalid render job -> stable error code, no crash', async () => {
		const r = await fetch(`${server.url}/api/render`, { method: 'POST', headers: { 'content-type': 'application/json', origin: server.url }, body: JSON.stringify({ operation: 'render' }) });
		expect(r.status).toBe(400);
		const j = await r.json() as { code: string };
		expect(j.code).toBe('INVALID_INPUT');
	});
	test('exact generation bytes survive a source error and change only after retry', async () => {
		const render = async (label: string) => {
			const job = {
				contractVersion: 0,
				operation: 'render',
				html: `<main>${label}</main>`,
				styles: [{ type: 'css', content: '@page{size:40mm 30mm;margin:0}main{font:8pt sans-serif}' }],
				size: ['40mm', '30mm'],
			};
			const response = await fetch(`${server.url}/api/render`, {
				method: 'POST',
				headers: { 'content-type': 'application/json', origin: server.url },
				body: JSON.stringify(job),
			});
			return { job, response, pdf: Buffer.from(await response.arrayBuffer()) };
		};
		const first = await render('FIRST EXACT GENERATION');
		expect(first.response.status).toBe(200);
		const firstSession = await fetch(`${server.url}/api/session`).then((response) => response.json()) as {
			generation: { byteLength: number; sourceByteLength: number; renderDurationMs: number; publicationId: string };
		};
		expect(firstSession.generation).toMatchObject({
			byteLength: first.pdf.byteLength,
			sourceByteLength: Buffer.byteLength(JSON.stringify(first.job), 'utf8'),
		});
		expect(firstSession.generation.renderDurationMs).toBeGreaterThanOrEqual(0);

		const invalid = await fetch(`${server.url}/api/render`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify({ operation: 'render' }),
		});
		expect(invalid.status).toBe(400);
		const afterError = await fetch(`${server.url}/api/session`).then((response) => response.json()) as {
			generation: typeof firstSession.generation;
		};
		expect(afterError.generation).toEqual(firstSession.generation);

		const retry = await render('RETRY EXACT GENERATION');
		expect(retry.response.status).toBe(200);
		const retrySession = await fetch(`${server.url}/api/session`).then((response) => response.json()) as {
			generation: typeof firstSession.generation;
		};
		expect(retrySession.generation).toMatchObject({
			byteLength: retry.pdf.byteLength,
			sourceByteLength: Buffer.byteLength(JSON.stringify(retry.job), 'utf8'),
		});
		expect(retrySession.generation.publicationId).not.toBe(firstSession.generation.publicationId);
		expect(await fetch(`${server.url}/api/pdf`).then((response) => response.arrayBuffer()).then((bytes) => Buffer.from(bytes).equals(retry.pdf))).toBe(true);
	}, 60000);
	test('serves UI shell, bundle and css', async () => {
		const idx = await fetch(`${server.url}/`);
		expect(idx.status).toBe(200);
		const htmlText = await idx.text();
		expect(htmlText).toContain('data-i18n');
		expect(htmlText).toContain('/app.js');
		const js = await fetch(`${server.url}/app.js`);
		expect(js.status).toBe(200);
		expect(js.headers.get('content-type')).toContain('javascript');
		const cssR = await fetch(`${server.url}/style.css`);
		expect(cssR.status).toBe(200);
	});
	test('serves canonical branding assets and the exact Cartago logo variants', async () => {
		const color = await fetch(`${server.url}/branding/cartago.svg`);
		const current = await fetch(`${server.url}/branding/cartago-current.svg`);
		expect(color.status).toBe(200);
		expect(current.status).toBe(200);
		expect(color.headers.get('content-type')).toContain('svg');
		expect(current.headers.get('content-type')).toContain('svg');
		const colorText = await color.text();
		const currentText = await current.text();
		expect(colorText).toContain('viewBox="0 0 1095 1095"');
		expect(colorText).toContain('#33f1fb');
		expect((colorText.match(/<path\b/g) ?? []).length).toBe(29);
		expect(currentText).toContain('viewBox="117.285 73.79 859.95 933.83"');
		expect(currentText).toContain('width="859.95"');
		expect(currentText).toContain('height="933.83"');
		expect(currentText).toContain('currentColor');
		expect(currentText).toContain('M318.06 204.99');
		expect(currentText).toContain('M541.49 215.35');
		expect(currentText).toContain('M161.71 428.5');
		expect(currentText).toContain('M812.5 847.16');
		expect(currentText).not.toContain('M223.94 0.17');
		expect(currentText).not.toContain('M1060.19 907.42');
		expect(currentText).not.toContain('M143.38 1043.94');
		expect(currentText).not.toMatch(/fill="#[0-9a-f]{6}"/i);
		expect(currentText).not.toMatch(/stroke="#[0-9a-f]{6}"/i);
		expect((currentText.match(/<path\b/g) ?? []).length).toBe(5);
	});
	test('serves local selector assets through a whitelisted SVG route', async () => {
		for (const asset of ['flags/en.svg', 'flags/es.svg', 'icons/typescript.svg', 'icons/css3.svg']) {
			const response = await fetch(`${server.url}/assets/preview/${asset}`);
			expect(response.status).toBe(200);
			expect(response.headers.get('content-type')).toContain('svg');
			expect(await response.text()).toContain('viewBox');
		}
		const traversal = await fetch(`${server.url}/assets/preview/flags/%2e%2e%2fsecret.svg`);
		expect(traversal.status).toBe(400);
	});
	test('serves allowlisted template assets in WebP format only', async () => {
		for (const asset of ['architecture.webp', 'botanical.webp', 'objects.webp', 'people.webp', 'product.webp', 'workspace.webp']) {
			const response = await fetch(`${server.url}/template-assets/${asset}`);
			expect(response.status).toBe(200);
			expect(response.headers.get('content-type')).toBe('image/webp');
			expect((await response.arrayBuffer()).byteLength).toBeGreaterThan(100);
		}
		expect((await fetch(`${server.url}/template-assets/architecture.png`)).status).toBe(400);
		expect((await fetch(`${server.url}/template-assets/missing.webp`)).status).toBe(404);
		expect((await fetch(`${server.url}/template-assets/%2e%2e%2fsecret.webp`)).status).toBe(400);
	});
	test('renders all 18 canonical templates through the real core with self-contained media', async () => {
		expect(BUILTIN_EXAMPLES).toHaveLength(18);
		for (const template of BUILTIN_EXAMPLES) {
			const assets = await parseMediaArchive(template.mediaArchive ?? '{"format":"yampdf-media","version":1,"assets":[]}');
			const html = resolveMediaSourceReferences(template.html, assets);
			const css = resolveMediaSourceReferences(template.css, assets);
			expect(`${html}\n${css}`).not.toContain('asset:');
			const response = await fetch(`${server.url}/api/render`, {
				method: 'POST',
				headers: { 'content-type': 'application/json', origin: server.url },
				body: JSON.stringify({
					contractVersion: 0,
					operation: 'render',
					html,
					styles: [{ type: template.styleType ?? 'css', content: css }],
					size: template.size,
				}),
			});
			const pdf = Buffer.from(await response.arrayBuffer());
			expect({ id: template.id, status: response.status, diagnostic: response.status === 200 ? '' : pdf.toString('utf8').slice(0, 400) }).toEqual({ id: template.id, status: 200, diagnostic: '' });
			expect(pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
			expect(pdf.byteLength).toBeGreaterThan(2_000);
			expect(pdf.byteLength).toBeLessThanOrEqual(5 * 1024 * 1024);
			const inspected = await (await fetch(`${server.url}/api/inspect`)).json() as { ok: boolean; pages: number; boxesMm: { w: number; h: number }[]; encrypted: boolean };
			expect(inspected.ok).toBe(true);
			expect(inspected.encrypted).toBe(false);
			expect(inspected.pages).toBeGreaterThan(0);
			expect(inspected.boxesMm).toHaveLength(inspected.pages);
			for (const box of inspected.boxesMm) {
				expect(box.w).toBeGreaterThan(0);
				expect(box.h).toBeGreaterThan(0);
				expect(box.w).toBeLessThan(2_000);
				expect(box.h).toBeLessThan(2_000);
			}
		}
	}, 300000);
	test('preloads every technology mark while flags remain native image assets', async () => {
		const appText = readFileSync(join(import.meta.dir, '../src/application/studio-controller.service.ts'), 'utf8');
		const iconsText = readFileSync(join(import.meta.dir, '../src/client/icons.ui.ts'), 'utf8');
		const dropdownText = readFileSync(join(import.meta.dir, '../src/client/dropdown.ui.ts'), 'utf8');
		for (const source of [...Object.values(TECHNOLOGY_ICON_PATHS), LANGUAGE_FLAG_PATHS.en, LANGUAGE_FLAG_PATHS.es]) {
			const response = await fetch(`${server.url}${source}`);
			expect(response.status).toBe(200);
			expect(await response.text()).toContain('viewBox');
		}
		expect(appText.indexOf('preloadTechnologyIcons();')).toBeLessThan(appText.indexOf('dds.push(enhanceDropdown'));
		expect(iconsText).toContain('root.createElement(\'img\')');
		expect(iconsText).toContain('preloadedTechnologyImages.set(source, image)');
		expect(iconsText).toContain('root.documentElement.dataset.technologyPreloads');
		expect(iconsText).not.toContain('link.rel = \'preload\'');
		expect(iconsText).toContain('Object.values(TECHNOLOGY_ICON_PATHS)');
		expect(dropdownText).toContain("option.iconSrc.includes('/assets/preview/icons/')");
		expect(dropdownText).toContain("image.dataset.iconKind = 'flag'");
		expect(dropdownText).toContain('applyTechnologyIcon(icon, option.iconSrc)');
	});
	test('serves pdf.js worker same-origin and canonical favicon (no copies)', async () => {
		const w = await fetch(`${server.url}/pdf.worker.js`);
		expect(w.status).toBe(200);
		expect(w.headers.get('content-type')).toContain('javascript');
		expect((await w.text()).length).toBeGreaterThan(10000);
		const f = await fetch(`${server.url}/favicon.svg`);
		expect(f.status).toBe(200);
		expect(f.headers.get('content-type')).toContain('svg');
	});
	test('negotiates asset content coding and validators for the selected representation', async () => {
		const [identity, gzip] = await Promise.all([
			requestAsset('/app.js'),
			requestAsset('/app.js', 'GET', { 'accept-encoding': 'gzip' }),
		]);
		expect(identity.status).toBe(200);
		expect(identity.headers['content-encoding']).toBeUndefined();
		expect(gzip.status).toBe(200);
		expect(gzip.headers['content-encoding']).toBe('gzip');
		expect(identity.body.byteLength).toBeLessThan(3_200_000);
		expect(gzip.body.byteLength).toBeLessThan(1_600_000);
		expect(Buffer.from(Bun.gunzipSync(gzip.body)).equals(identity.body)).toBe(true);
		for (const { body, headers } of [identity, gzip]) {
			expect(headers.vary).toBe('Accept-Encoding');
			expect(headers.etag).toBe(`"${createHash('sha256').update(body).digest('hex')}"`);
			expect(Number(headers['content-length'])).toBe(body.byteLength);
		}
		expect(gzip.headers.etag).not.toBe(identity.headers.etag);
		const codingCases = [
			['', 200, undefined],
			['identity', 200, undefined],
			['br, deflate', 200, undefined],
			['gzip;q=0', 200, undefined],
			['GZIP; Q=1', 200, 'gzip'],
			['*', 200, 'gzip'],
			['gzip;q=0, *', 200, undefined],
			['identity;q=0, *;q=0.1', 200, 'gzip'],
			['*;q=0, identity;q=0.1', 200, undefined],
			['*;q=0, gzip;q=0.1', 200, 'gzip'],
			['gzip;q=0.3, identity;q=0.9', 200, undefined],
			['gzip;q=0.9, identity;q=0.3', 200, 'gzip'],
			['*;q=0', 406, undefined],
			['gzip;q=0, identity;q=0', 406, undefined],
			['br, identity;q=0', 406, undefined],
		] as const;
		for (const [encoding, status, contentEncoding] of codingCases) {
			const response = await requestAsset('/style.css', 'GET', { 'accept-encoding': encoding });
			expect(response.status).toBe(status);
			expect(response.headers['content-encoding']).toBe(contentEncoding);
			expect(response.headers.vary).toBe('Accept-Encoding');
		}

		for (const method of ['GET', 'HEAD']) {
			const encoding = { 'accept-encoding': 'gzip' };
			const [sameVariant, anyVariant, otherVariant] = await Promise.all([
				requestAsset('/app.js', method, { ...encoding, 'if-none-match': `"unrelated", W/${gzip.headers.etag}` }),
				requestAsset('/app.js', method, { ...encoding, 'if-none-match': '*' }),
				requestAsset('/app.js', method, { ...encoding, 'if-none-match': identity.headers.etag! }),
			]);
			for (const response of [sameVariant, anyVariant]) {
				expect(response.status).toBe(304);
				expect(response.body.byteLength).toBe(0);
				expect(response.headers.etag).toBe(gzip.headers.etag);
				expect(response.headers.vary).toBe('Accept-Encoding');
			}
			expect(otherVariant.status).toBe(200);
			expect(otherVariant.headers.etag).toBe(gzip.headers.etag);
			expect(otherVariant.headers.vary).toBe('Accept-Encoding');
			expect(otherVariant.headers['content-length']).toBe(gzip.headers['content-length']);
			expect(otherVariant.body.byteLength).toBe(method === 'HEAD' ? 0 : gzip.body.byteLength);
		}

		const workers = await Promise.all([
			requestAsset('/pdf.worker.js', 'GET', { 'accept-encoding': 'identity' }),
			requestAsset('/pdf.worker.js', 'GET', { 'accept-encoding': 'gzip' }),
		]);
		expect(workers[1]!.headers['content-encoding']).toBe('gzip');
		expect(Buffer.from(Bun.gunzipSync(workers[1]!.body)).equals(workers[0]!.body)).toBe(true);
	});

	test('serves bundled modules from canonical manifest paths', async () => {
		const js = await (await fetch(`${server.url}/app.js`)).text();
		expect(js).toContain('pdfjs');
		expect(js).not.toContain('https://cdn.');
		expect(js).not.toContain('unpkg.com');
		const optionalChunks = [...new Set(js.match(/\/preview-chunks\/(?:standalone|html|estree|postcss|less)-[a-z0-9]+\.js/gu))];
		expect(optionalChunks).toHaveLength(5);
		for (const path of optionalChunks) {
			const chunk = await requestAsset(path, 'GET', { 'accept-encoding': 'gzip' });
			expect(chunk.status).toBe(200);
			expect(chunk.headers['content-type']).toContain('javascript');
			expect(chunk.headers['content-encoding']).toBe('gzip');
			expect(Bun.gunzipSync(chunk.body).byteLength).toBeGreaterThan(0);
		}
		const chunkPath = optionalChunks[0]!;
		for (const path of [
			'/preview-chunks/standalone-unlisted.js',
			chunkPath.replace('/preview-chunks/', '/preview-chunks//'),
			chunkPath.replace('.js', '%2ejs'),
			`/preview-chunks/${encodeURIComponent(chunkPath.slice(1))}`,
		]) {
			expect((await requestAsset(path)).status).toBe(404);
		}
	});
	test('Preact owns the app surfaces and Sass is the only committed style source', async () => {
		const appText = readFileSync(join(import.meta.dir, '../src/application/studio-controller.service.ts'), 'utf8');
		const serverText = readFileSync(join(import.meta.dir, '../src/server/preview.script.ts'), 'utf8');
		const shellText = readFileSync(join(import.meta.dir, '../public/index.html'), 'utf8');
		const viewText = readPreviewViewSource();
		const shellComponent = readFileSync(join(import.meta.dir, '../src/client/components/app-shell.component.tsx'), 'utf8');
		const appPackage = JSON.parse(readFileSync(join(import.meta.dir, '../package.json'), 'utf8')) as { dependencies: Record<string, string>; devDependencies: Record<string, string> };
		expect(appPackage.dependencies.preact).toBeTruthy();
		expect(appPackage.dependencies.sass).toBeTruthy();
		expect(appPackage.devDependencies.sass).toBeUndefined();
		expect(appText).toContain("from 'preact'");
		expect(appText).toContain('h(AppShellComponent, null)');
		expect(appText).toContain('h(TemplateWorkspaceComponent, null)');
		expect(appText).toContain('h(DataPresetDialog, null)');
		expect(shellComponent).toContain('<EditorComponent />');
		expect(shellComponent).toContain('<PdfViewerComponent />');
		for (const component of ['editor.component.tsx', 'template-workspace.component.tsx', 'data-workspace.component.tsx', 'pdf-viewer.component.tsx', 'modal-actions.component.tsx']) {
			expect(existsSync(join(import.meta.dir, '../src/client/components', component))).toBe(true);
		}
		const modalActionsText = readFileSync(join(import.meta.dir, '../src/client/components/modal-actions.component.tsx'), 'utf8');
		expect(modalActionsText).toContain('modal-actions-start');
		expect(modalActionsText).toContain('modal-action-cancel');
		expect(modalActionsText).toContain('modal-action-confirm');
		expect(viewText).toContain('data-modal-actions=');
		expect(shellText).not.toContain('data-modal-actions=');
		expect(shellText).not.toContain('id="render"');
		expect(shellText).not.toContain('id="sdkLang"');
		expect(shellText).not.toContain('id="dataFields"');
		const stylesheet = await compileAsync(join(import.meta.dir, '../src/client/styles/style.scss'), { style: 'compressed' });
		expect((await requestAsset('/style.css')).body.equals(Buffer.from(stylesheet.css))).toBe(true);
		expect(serverText).toContain("join(APP_ROOT, 'node_modules/pdfjs-dist/build/pdf.worker.min.mjs')");
		expect(serverText).toContain("join(APP_ROOT, 'node_modules/pdfjs-dist')");
		expect(serverText).not.toContain("join(ROOT, 'node_modules/pdfjs-dist");
		expect(existsSync(join(import.meta.dir, '../src/client/styles/style.scss'))).toBe(true);
		expect(existsSync(join(import.meta.dir, '../src/client/styles/style.css'))).toBe(false);
		expect(existsSync(join(import.meta.dir, '../src/client/app.js'))).toBe(false);
	});
	test('browser restores the final session, stays immediate, and keeps exports independent', async () => {
		const seed = await fetch(`${server.url}/api/render`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify({ html: '<main>RESTORE</main>', styles: [{ type: 'css', content: '@page{size:100mm 50mm;margin:0}main{color:#0A1E5E}' }], size: ['100mm', '50mm'] }),
		});
		expect(seed.status).toBe(200);
		const sessionBefore = await (await fetch(`${server.url}/api/session`)).json() as { revision: number };
		const result = await evaluatePreviewInBrowser(`(async () => {
			const waitFor = async (predicate, timeout = 30000) => {
				const deadline = Date.now() + timeout;
				while (Date.now() < deadline) {
					if (await predicate()) return;
					await new Promise((resolve) => setTimeout(resolve, 25));
				}
				throw new Error('Preview browser condition timed out');
			};
			const byId = (id) => document.getElementById(id);
			${PREVIEW_SEMANTIC_PUBLICATION_HELPERS}
			const canvasSignature = async (canvas) => [...new Uint8Array(await crypto.subtle.digest(
				'SHA-256', canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data,
			))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
			const committedUiSignature = async () => {
				const publication = await semanticPublication(null, true, false);
				if (!publication) throw new Error('Committed publication is unavailable');
				const canvas = document.querySelector('#pages canvas');
				return {
					publicationId: publication.generation.publicationId,
					viewerPublicationId: byId('pages').dataset.pdfPublicationId,
					summary: byId('summarySource').textContent,
					measurementState: byId('measurementState').textContent,
					measurements: [...document.querySelectorAll('#measures tr')].map((row) => row.textContent).join('|'),
					canvasHash: await canvasSignature(canvas),
					canvasSize: [canvas.width, canvas.height].join('x'),
				};
			};
			await waitFor(() => document.readyState === 'complete' && byId('render'));
			await waitFor(async () => await semanticPublication(undefined, false)
				&& !byId('openPdf').classList.contains('disabled')
				&& !byId('downloadPdf').classList.contains('disabled')
				&& document.querySelector('#pages canvas'));
			const revisionAtRestore = (await fetch('/api/session').then((response) => response.json())).revision;
			const restoredOnLoad = !byId('openPdf').classList.contains('disabled')
				&& !byId('downloadPdf').classList.contains('disabled')
				&& !byId('measurementState').hidden;
			const canvas = document.querySelector('#pages canvas');
			const frameBefore = byId('viewer').getBoundingClientRect();
			const widthBefore = canvas.getBoundingClientRect().width;
			const zoomStart = performance.now();
			byId('zoomIn').click();
			await waitFor(() => document.querySelector('#pages canvas').getBoundingClientRect().width > widthBefore + 0.5, 240);
			const widthAfter = document.querySelector('#pages canvas').getBoundingClientRect().width;
			const zoomMs = performance.now() - zoomStart;
			const frameAfter = byId('viewer').getBoundingClientRect();
			const immediateCanvas = document.querySelector('#pages canvas');
			const pixels = immediateCanvas.getContext('2d').getImageData(0, 0, Math.min(100, immediateCanvas.width), Math.min(100, immediateCanvas.height)).data;
			let nonWhite = 0;
			for (let index = 0; index < pixels.length; index += 40) if (pixels[index] < 248 || pixels[index + 1] < 248 || pixels[index + 2] < 248) nonWhite++;
			const immediateZoom = widthAfter > widthBefore && zoomMs < 250 && immediateCanvas === canvas && nonWhite > 0;
			const stableFrame = Math.abs(frameAfter.left - frameBefore.left) < 0.5
				&& Math.abs(frameAfter.top - frameBefore.top) < 0.5
				&& Math.abs(frameAfter.width - frameBefore.width) < 0.5
				&& Math.abs(frameAfter.height - frameBefore.height) < 0.5;
			const publicationBeforeManual = document.documentElement.dataset.committedPublicationId;
			byId('render').click();
			await waitFor(() => byId('render').disabled);
			await waitFor(async () => {
				const publication = await semanticPublication(null);
				return !byId('render').disabled
					&& publication && publication.generation.publicationId !== publicationBeforeManual;
			});
			const css = byId('css');
			const browserFetch = window.fetch.bind(window);
			const interceptedTargets = [];
			let previewRequests = 0;
			let staleHeld = false;
			let staleResponseReleased = false;
			let secondPreviewReturned = false;
			let releaseStale;
			window.fetch = async (input, init) => {
				const target = typeof input === 'string' ? input : input.url;
				interceptedTargets.push(String(target));
				if (String(target).endsWith('/api/preview')) {
					const response = await browserFetch(input, init);
					previewRequests++;
					if (previewRequests === 1) {
						staleHeld = true;
						await new Promise((resolve) => { releaseStale = resolve; });
						staleResponseReleased = true;
					} else {
						secondPreviewReturned = true;
					}
					return response;
				}
				return browserFetch(input, init);
			};
			byId('livePreview').checked = true;
			byId('livePreview').dispatchEvent(new Event('change', { bubbles: true }));
			css.value += '\\nmain{outline:1px solid #E63946}';
			css.dispatchEvent(new Event('input', { bubbles: true }));
			try {
				await waitFor(() => staleHeld, 30000);
			} catch {
				throw new Error('No stale preview request: ' + JSON.stringify({
					livePreview: byId('livePreview').checked,
					interceptedTargets,
					projectionRuntime: byId('sdkLang').value,
					status: byId('status').textContent,
				}));
			}
			const draftReady = !byId('openPdf').classList.contains('disabled') && !byId('downloadPdf').classList.contains('disabled');
			css.value += '\\nmain{background:#F7F0E3}';
			css.dispatchEvent(new Event('input', { bubbles: true }));
			byId('livePreview').dispatchEvent(new Event('change', { bubbles: true }));
			await waitFor(() => secondPreviewReturned
				&& byId('pages').dataset.pdfPublicationId?.startsWith('draft:')
				&& byId('pages').dataset.renderedPublicationId === byId('pages').dataset.pdfPublicationId, 30000);
			const pages = byId('pages');
			let previousCanvas;
			let stableSince = performance.now();
			await waitFor(() => {
				const canvas = pages.querySelector('canvas');
				const ready = canvas && pages.dataset.renderedPublicationId === pages.dataset.pdfPublicationId;
				if (!ready || canvas !== previousCanvas) stableSince = performance.now();
				previousCanvas = canvas;
				return ready && performance.now() - stableSince >= 250;
			}, 10000);
			const beforeStaleRelease = await committedUiSignature();
			const replacedViewer = [];
			const observer = new MutationObserver((records) => {
				for (const record of records) {
					if (record.oldValue !== beforeStaleRelease.viewerPublicationId) replacedViewer.push(record.oldValue);
				}
			});
			observer.observe(pages, { attributes: true, attributeOldValue: true, attributeFilter: ['data-pdf-publication-id'] });
			releaseStale();
			await waitFor(() => staleResponseReleased);
			await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
			const afterStaleRelease = await committedUiSignature();
			observer.disconnect();
			const staleDifferences = Object.keys(beforeStaleRelease).filter((key) => beforeStaleRelease[key] !== afterStaleRelease[key]);
			if (staleDifferences.length > 0 || replacedViewer.length > 0) {
				throw new Error('Stale draft changed visible or committed state: ' + JSON.stringify({ staleDifferences, replacedViewer, beforeStaleRelease, afterStaleRelease }));
			}
			byId('livePreview').checked = false;
			byId('livePreview').dispatchEvent(new Event('change', { bubbles: true }));
			const beforeCanceledFinal = await committedUiSignature();
			let stagedFinalReady = false;
			let canceledFinalResponseReleased = false;
			let releaseCanceledFinal;
			window.fetch = async (input, init) => {
				const target = typeof input === 'string' ? input : input.url;
				if (new URL(String(target), location.href).pathname === '/api/render') {
					const response = await browserFetch(input, init);
					stagedFinalReady = true;
					await new Promise((resolve) => { releaseCanceledFinal = resolve; });
					canceledFinalResponseReleased = true;
					return response;
				}
				return browserFetch(input, init);
			};
			byId('render').click();
			await waitFor(() => stagedFinalReady, 30000);
			css.value += '\\nmain{border:1px solid #3FE0D0}';
			css.dispatchEvent(new Event('input', { bubbles: true }));
			await waitFor(() => !byId('render').disabled, 1000);
			releaseCanceledFinal();
			await waitFor(() => canceledFinalResponseReleased);
			await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
			const afterCanceledFinal = await committedUiSignature();
			const cancelledFinalStable = beforeCanceledFinal.publicationId === afterCanceledFinal.publicationId
				&& beforeCanceledFinal.viewerPublicationId === afterCanceledFinal.viewerPublicationId
				&& beforeCanceledFinal.summary === afterCanceledFinal.summary
				&& beforeCanceledFinal.measurementState === afterCanceledFinal.measurementState
				&& beforeCanceledFinal.measurements === afterCanceledFinal.measurements
				&& beforeCanceledFinal.canvasHash === afterCanceledFinal.canvasHash;
			window.fetch = async (input, init) => {
				const target = typeof input === 'string' ? input : input.url;
				if (String(target).endsWith('/api/session/commit')) return new Response('{}', { status: 500, headers: { 'content-type': 'application/json' } });
				return browserFetch(input, init);
			};
			const beforeCommitFailure = await committedUiSignature();
			byId('render').click();
			await waitFor(() => byId('render').disabled);
			await waitFor(() => !byId('render').disabled);
			const afterCommitFailure = await committedUiSignature();
			window.fetch = browserFetch;
			const commitFailureReady = beforeCommitFailure.publicationId === afterCommitFailure.publicationId
				&& beforeCommitFailure.viewerPublicationId === afterCommitFailure.viewerPublicationId
				&& beforeCommitFailure.summary === afterCommitFailure.summary
				&& beforeCommitFailure.measurementState === afterCommitFailure.measurementState
				&& beforeCommitFailure.measurements === afterCommitFailure.measurements
				&& beforeCommitFailure.canvasHash === afterCommitFailure.canvasHash
				&& !byId('openPdf').classList.contains('disabled')
				&& !byId('downloadPdf').classList.contains('disabled');
			const inline = await fetch('/api/pdf');
			const download = await fetch('/api/pdf?download=1');
			const inlineBytes = new Uint8Array(await inline.arrayBuffer());
			const downloadBytes = new Uint8Array(await download.arrayBuffer());
			let identical = inlineBytes.length === downloadBytes.length;
			for (let index = 0; identical && index < inlineBytes.length; index++) identical = inlineBytes[index] === downloadBytes[index];
			return {
				revisionAtRestore,
				restoredOnLoad,
				immediateZoom,
				stableFrame,
				draftReady,
				cancelledFinalStable,
				commitFailureReady,
				statuses: [inline.status, download.status],
				pdfHeaders: [String.fromCharCode(...inlineBytes.slice(0, 4)), String.fromCharCode(...downloadBytes.slice(0, 4))],
				identical,
				attachment: download.headers.get('content-disposition'),
			};
		})()` ) as { revisionAtRestore: number; restoredOnLoad: boolean; immediateZoom: boolean; stableFrame: boolean; draftReady: boolean; cancelledFinalStable: boolean; commitFailureReady: boolean; statuses: number[]; pdfHeaders: string[]; identical: boolean; attachment: string };
		expect(result.revisionAtRestore).toBe(sessionBefore.revision);
		expect(result).toMatchObject({
			restoredOnLoad: true,
			immediateZoom: true,
			stableFrame: true,
			draftReady: true,
			cancelledFinalStable: true,
			commitFailureReady: true,
			statuses: [200, 200],
			pdfHeaders: ['%PDF', '%PDF'],
			identical: true,
		});
		expect(result.attachment).toContain('attachment');
	}, 90000);

	test('header template selection is formatted, automatic, dirty-stable and last-selection-wins', async () => {
		const result = await evaluatePreviewInBrowser(`(async () => {
			const waitFor = async (predicate, timeout = 30000) => {
				const deadline = Date.now() + timeout;
				while (Date.now() < deadline) {
					if (await predicate()) return;
					await new Promise((resolve) => setTimeout(resolve, 25));
				}
				const session = await fetch('/api/session').then((response) => response.json()).catch(() => null);
				throw new Error('Template header browser condition timed out: ' + JSON.stringify({
					selected: document.getElementById('examples')?.value,
					expectedTemplateId: document.documentElement.dataset.expectedTemplateId,
					expectedApplicationId: document.documentElement.dataset.expectedTemplateApplicationId,
					committedPublicationId: document.documentElement.dataset.committedPublicationId,
					committedTemplateId: document.documentElement.dataset.committedTemplateId,
					committedApplicationId: document.documentElement.dataset.committedTemplateApplicationId,
					viewerPublicationId: document.getElementById('pages')?.dataset.pdfPublicationId,
					renderDisabled: document.getElementById('render')?.disabled,
					status: document.getElementById('status')?.textContent,
					session,
				}));
			};
			const byId = (id) => document.getElementById(id);
			${PREVIEW_SEMANTIC_PUBLICATION_HELPERS}
			await waitFor(() => document.readyState === 'complete' && byId('examples')?.closest('.dd'));
			const selector = byId('examples');
			const firstPublication = document.documentElement.dataset.committedPublicationId;
			selector.value = 'invoice';
			selector.dispatchEvent(new Event('change', { bubbles: true }));
			await waitFor(async () => {
				const publication = await semanticPublication('invoice');
				return publication && !byId('render').disabled && selector.value === 'invoice'
					&& publication.generation.publicationId !== firstPublication;
			});
			await waitFor(() => {
				const open = byId('openPdf');
				const download = byId('downloadPdf');
				return !open.classList.contains('disabled') && !download.classList.contains('disabled');
			});
			const invoiceName = selector.selectedOptions[0].textContent;
			const formatted = byId('html').value.includes('\\n  ');
			const renderRectBeforeDirty = byId('render').getBoundingClientRect();
			const dirtyHtml = byId('html');
			dirtyHtml.value += '\\n<!-- modified -->';
			dirtyHtml.dispatchEvent(new Event('input', { bubbles: true }));
			await waitFor(() => !byId('templateDirtyBadge').hidden);
			const dirty = !byId('templateDirtyBadge').hidden && /modified|modific/i.test(byId('templateDirtyBadge').title);
			const renderRectAfterDirty = byId('render').getBoundingClientRect();
			const stable = Math.abs(renderRectBeforeDirty.left - renderRectAfterDirty.left) < 0.5
				&& Math.abs(renderRectBeforeDirty.top - renderRectAfterDirty.top) < 0.5;
			const rapidPublication = document.documentElement.dataset.committedPublicationId;
			selector.value = 'catalog';
			selector.dispatchEvent(new Event('change', { bubbles: true }));
			selector.value = 'badge';
			selector.dispatchEvent(new Event('change', { bubbles: true }));
			await waitFor(async () => {
				const publication = await semanticPublication('badge');
				return publication && selector.value === 'badge' && !byId('render').disabled
					&& publication.generation.publicationId !== rapidPublication;
			}, 30000);
			const latestWon = selector.value === 'badge'
				&& (await semanticPublication('badge'))?.generation.templateId === 'badge';
			const dirtyCleared = byId('templateDirtyBadge').hidden;
			const inline = await fetch('/api/pdf').then(async (response) => new Uint8Array(await response.arrayBuffer()));
			const download = await fetch('/api/pdf?download=1').then(async (response) => new Uint8Array(await response.arrayBuffer()));
			let identical = inline.length === download.length;
			for (let index = 0; identical && index < inline.length; index++) identical = inline[index] === download[index];
			selector.value = 'invoice';
			selector.dispatchEvent(new Event('change', { bubbles: true }));
			const typedDuringLoad = '<main>Typed during template load</main>';
			byId('html').value = typedDuringLoad;
			byId('html').dispatchEvent(new Event('input', { bubbles: true }));
			await waitFor(() => selector.value === '' && byId('html').value === typedDuringLoad);
			const typedWon = byId('templateDirtyBadge').hidden && Boolean(selector.selectedOptions[0].textContent.match(/empty|vacío/i));
			const headerAdjacent = selector.closest('.editor-header-actions').contains(byId('render'));
			return { invoiceName, formatted, dirty, stable, latestWon, dirtyCleared, identical, typedWon, headerAdjacent };
		})()`) as Record<string, unknown>;
		expect(result).toMatchObject({
			formatted: true,
			dirty: true,
			stable: true,
			latestWon: true,
			dirtyCleared: true,
			identical: true,
			typedWon: true,
			headerAdjacent: true,
		});
		expect(String(result.invoiceName)).toMatch(/invoice|factura/i);
	}, 90000);
});

describe('UI policy §4: en/es parity + brand-only multi-theme', () => {
	test('every key has BOTH en and es non-empty', () => {
		for (const key of Object.keys(STRINGS) as (keyof typeof STRINGS)[]) {
			for (const lang of LANGS) {
				expect(typeof STRINGS[key][lang], `${key}.${lang}`).toBe('string');
				expect(STRINGS[key][lang].length, `${key}.${lang}`).toBeGreaterThan(0);
			}
		}
		expect(t('title', 'es')).not.toBe(t('title', 'en'));
	});
	test('every data-i18n key in index.html exists in dictionaries', () => {
		const htmlText = readPreviewViewSource();
		const keys = [...htmlText.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]!);
		expect(keys.length).toBeGreaterThan(15);
		for (const k of keys) expect(k in STRINGS, `missing key ${k}`).toBe(true);
	});
	test('CSS: brand PRIMARY theme preserves all 5 canonical tokens + uses softened derivatives (policy §4)', () => {
		const cssText = readPreviewStyleSource();
		expect(cssText).toContain("[data-theme='brand']");
		expect(cssText).toContain("[data-theme='light']");
		expect(cssText).toContain("[data-theme='dark']");
		const brandStart = cssText.indexOf("[data-theme='brand']");
		const rootBlock = cssText.slice(0, brandStart);
		const brandBlock = cssText.slice(brandStart, cssText.indexOf("[data-theme='light']"));
		for (const hex of ['#0A1E5E', '#3FE0D0', '#F7F0E3', '#2E6FD8', '#E63946']) {
			expect(rootBlock.toUpperCase(), `canonical brand token missing ${hex}`).toContain(hex);
		}
		expect(brandBlock.toUpperCase()).toContain('--ACCENT: #7FD6CC');
		expect(brandBlock.toUpperCase()).toContain('--ACCENT-2: #7898C8');
		expect(brandBlock.toUpperCase()).not.toContain('--ACCENT: #3FE0D0');
		expect(brandBlock.toUpperCase()).not.toContain('--DANGER: #E63946');
		// Token-based: themes define custom properties consumed elsewhere.
		expect(brandBlock).toContain('--surface:');
		expect(brandBlock).toContain('--accent:');
		expect(cssText).toContain('var(--accent)');
	});
        test('CSS: every theme text token clears WCAG AA (4.5:1) on its surfaces', () => {
                // The muted ink used to sit at 4.41:1 on the light surface and
                // 3.78:1 on the PDF viewer background — below AA. This gate
                // keeps every theme's ink and muted legible on every surface
                // they can land on, so a future palette tweak cannot
                // silently regress legibility.
                const cssText = readPreviewStyleSource();
                const lum = (hex: string): number => {
                        const v = hex.replace('#', '');
                        const ch = [0, 2, 4]
                                .map((i) => parseInt(v.slice(i, i + 2), 16) / 255)
                                .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
                        return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
                };
                const ratio = (a: string, b: string): number => {
                        const l1 = lum(a);
                        const l2 = lum(b);
                        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
                };
                const blockOf = (theme: string): string => {
                        const start = cssText.indexOf(`[data-theme='${theme}']`);
                        expect(start, `theme ${theme}`).toBeGreaterThan(-1);
                        const rest = cssText.slice(start + 1);
                        const end = rest.indexOf('\n}');
                        return cssText.slice(start, start + 1 + end);
                };
                const token = (block: string, name: string): string => {
                        const m = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(block);
                        expect(m, `${name} not declared`).not.toBeNull();
                        return m![1]!;
                };
                for (const theme of ['brand', 'light', 'dark']) {
                        const block = blockOf(theme);
                        const muted = token(block, 'muted');
                        const ink = token(block, 'ink');
                        for (const surfaceName of ['surface', 'panel', 'panel-soft', 'surface-deep']) {
                                const surface = token(block, surfaceName);
                                expect(ratio(muted, surface), `${theme} muted ${muted} on ${surfaceName} ${surface}`)
                                        .toBeGreaterThanOrEqual(4.5);
                                expect(ratio(ink, surface), `${theme} ink ${ink} on ${surfaceName} ${surface}`)
                                        .toBeGreaterThanOrEqual(4.5);
                        }
                }
        });
		test('CSS: the primary button clears WCAG AA on BOTH gradient stops', () => {
				// A gradient between two unrelated mid-tones can NEVER carry a
				// 4.5:1 ink: the light end rejects dark ink and the dark end
				// rejects white. The button gradient must therefore stay inside
				// the accent family (accent -> a darker accent), and the ink
				// must be the theme's own --accent-ink token. This gate proves
				// both, per theme, at both stops.
				const cssText = readPreviewStyleSource();
				const lum = (hex: string): number => {
						const v = hex.replace('#', '');
						const ch = [0, 2, 4]
								.map((i) => parseInt(v.slice(i, i + 2), 16) / 255)
								.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
						return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
				};
				const ratio = (a: string, b: string): number => {
						const l1 = lum(a);
						const l2 = lum(b);
						return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
				};
				const blockOf = (theme: string): string => {
						const start = cssText.indexOf(`[data-theme='${theme}']`);
						expect(start, `theme ${theme}`).toBeGreaterThan(-1);
						const rest = cssText.slice(start + 1);
						return cssText.slice(start, start + 1 + rest.indexOf('\n}'));
				};
				const token = (block: string, name: string): string => {
						const m = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(block);
						expect(m, `${name} not declared`).not.toBeNull();
						return m![1]!;
				};
				// The base button declaration starts at a line boundary; nested
				// .panel-actions button rules are intentionally compact overrides.
				const btn = /(?:^|\n)button\s*\{([^}]*)\}/.exec(cssText);
				expect(btn, 'button rule missing').not.toBeNull();
				const btnCss = btn![1]!;
				expect(btnCss, 'the button must use the --accent-ink token').toContain('color: var(--accent-ink)');
				expect(btnCss, 'the button gradient must stay in the accent family')
						.toMatch(/linear-gradient\(\s*135deg,\s*var\(--accent\)/);
				// Parse the accent-family mix: color-mix(in srgb, var(--accent) N%, #000).
				const mix = /color-mix\(in srgb,\s*var\(--accent\)\s*(\d+)%,\s*#000\)/.exec(btnCss);
				expect(mix, 'the accent mix percentage must be explicit').not.toBeNull();
				const pct = Number(mix![1]) / 100;
				const darken = (hex: string): string => {
						const v = hex.replace('#', '');
						const ch = [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16));
						const out = ch.map((c) => Math.round(c * pct));
						return `#${out.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
				};
				for (const theme of ['brand', 'light', 'dark']) {
						const block = blockOf(theme);
						const accent = token(block, 'accent');
						const ink = token(block, 'accent-ink');
						const stops = [accent, darken(accent)];
						for (const stop of stops) {
								expect(ratio(ink, stop), `${theme} ink ${ink} on stop ${stop}`)
										.toBeGreaterThanOrEqual(4.5);
						}
				}
		});
	test('CSS: transitions on interactive elements + reduced-motion respected', () => {
		const cssText = readPreviewStyleSource();
		expect(cssText).toMatch(/button\s*\{[^}]*transition:/);
		expect(cssText).toContain('button:hover');
		expect(cssText).toContain('button:active');
		expect(cssText).toContain(':focus-visible');
		expect(cssText).toContain('prefers-reduced-motion');
		expect(cssText).toContain('--speed');
	});
	test('index.html wires lang/theme (3 themes), examples, format buttons, highlight overlays', () => {
		const htmlText = readPreviewViewSource();
		expect(htmlText).toContain('id="lang"');
		expect(htmlText).toContain('id="theme"');
		expect(htmlText).toContain('value="es"');
		expect(htmlText).toContain('value="brand"');
		expect(htmlText).toContain('value="light"');
		expect(htmlText).toContain('value="dark"');
		expect(htmlText).toContain('id="examples"');
		expect(htmlText).toContain('id="formatHtml"');
		expect(htmlText).toContain('id="formatCss"');
		expect(htmlText).toContain('id="htmlHl"');
		expect(htmlText).toContain('id="cssHl"');
		expect(htmlText).toContain('id="saveExample"');
		expect(htmlText).toContain('data-theme="brand"'); // primary default
		expect(htmlText).toContain('/favicon.svg'); // canonical asset referenced
	});
	test('visual shell uses the branded S7 workspace and reusable local SVG controls', () => {
		const htmlText = readPreviewViewSource();
		const appText = readFileSync(join(import.meta.dir, '../src/application/studio-controller.service.ts'), 'utf8');
		const cssText = readPreviewStyleSource();
		const shellText = readFileSync(join(import.meta.dir, '../public/index.html'), 'utf8');
		expect(htmlText).toContain('class="app-shell"');
		expect(htmlText).toContain('brand-wordmark');
		expect(htmlText).toContain('viewer-workspace');
		expect(htmlText).toContain('data-ui-icon="code"');
		expect(htmlText).toContain('data-ui-icon="eye"');
		expect(htmlText).not.toContain('class="panel-index"');
		expect(htmlText).not.toContain('id="health"');
		expect(htmlText).not.toContain('id="codeStateGroup"');
		expect(htmlText).not.toMatch(/>0[12]<\/span>/);
		expect((htmlText.match(/data-foldout-toggle/g) ?? []).length).toBe(0);
		expect(htmlText).toContain('className="foldout data-foldout data-projections-panel data-workspace is-open"');
		for (const id of ['editorTabHtml', 'editorTabStyles', 'editorTabData', 'editorTabOptions', 'editorHtmlPanel', 'editorStylesPanel', 'editorDataPanel', 'editorOptionsPanel']) {
			expect(htmlText).toContain(`id="${id}"`);
		}
		for (const removed of ['editorTabExport', 'editorExportPanel']) expect(htmlText).not.toContain(`id="${removed}"`);
		expect(htmlText).not.toContain('id="codeFoldoutContent"');
		expect(htmlText).not.toContain('id="cssFoldoutContent"');
		expect(htmlText).toContain("localStorage.setItem('yampdf-editor-tab'");
		expect(htmlText).toContain("localStorage.getItem('yampdf-editor-tab')");
		for (const panel of ['editorHtmlPanel', 'editorStylesPanel', 'editorDataPanel', 'editorOptionsPanel']) {
			expect(htmlText).toContain(`aria-controls="${panel}"`);
		}
		for (const removed of ['exportSave', 'exportOpen', 'exportDownload', 'saveDialog', 'sdkModeTabs', 'sdkExampleTitle', 'sdkExample']) {
			expect(htmlText).not.toContain(`id="${removed}"`);
		}
		expect(shellText).not.toContain('id="examples"');
		const templateStart = htmlText.indexOf('id="examples"');
		const optionsPanelStart = htmlText.indexOf('id="editorOptionsPanel"');
		const renderStart = htmlText.indexOf('id="render"');
		expect(templateStart).toBeGreaterThan(-1);
		expect(templateStart).toBeLessThan(optionsPanelStart);
		expect(templateStart).toBeLessThan(renderStart);
		expect(htmlText).toContain('id="templateDirtyBadge"');
		expect(appText).toContain('footerStatusMount');
		expect(appText).toContain("sessionStatus?.append(footerStatusMount)");
		expect(appText).toContain('viewerProgressMount');
		expect(cssText).toContain('.editor-tabs');
		expect(cssText).toContain('.footer-status-mount');
		expect(cssText).toContain('.viewer-progress-mount');
		expect(cssText).toContain('@media (min-width: 961px) and (max-height: 559px)');
		expect(cssText).not.toContain('.header-identity .code-state-group');
		expect(htmlText).toMatch(/class(?:Name)?="[^"]*template-library-workspace[^"]*"/);
		expect(htmlText).toContain('id="templateQuickList"');
		expect(htmlText).toMatch(/id="renderLabel" class(?:Name)?="sr-only"/);
		expect(htmlText).toContain('id="styleType"');
		expect(htmlText).toContain('value="scss"');
		expect(htmlText).toContain('value="less"');
		expect(htmlText).toContain('value="sass"');
		const editorStart = shellText.indexOf('class="panel editor-panel"');
		const resultStart = shellText.indexOf('class="panel result-panel"');
		expect(shellText.slice(editorStart, resultStart)).not.toContain('id="save"');
		expect(shellText.slice(resultStart)).not.toContain('id="save"');
		for (const id of ['exampleDialog', 'templateQuickList', 'templateHtmlPreview', 'templateStylePreview', 'templateDataPreview', 'templateProjectionPreview', 'templateRuntimeLabel', 'exportTemplates', 'importTemplates', 'importTemplatesFile']) {
			expect(htmlText).toContain(`id="${id}"`);
		}
		expect(htmlText).toMatch(/select id="examples"[^>]*data-i18n-aria-label="templateSelectorLabel"[^>]*aria-label="Starting template"/);
		expect(htmlText).not.toMatch(/select id="examples"[^>]*hidden/);
		expect(htmlText).toContain('data-i18n="manageTemplates"');
		expect(htmlText).toContain('className="field data-runtime-field data-workspace__runtime"');
		expect(htmlText).toContain('id="sdkLang"');
		expect(htmlText).toMatch(/<label class(?:Name)?="file-button">\s*<span data-i18n="importImages">[\s\S]*?<\/span>\s*<input[^>]*id="mediaFile"[^>]*\s*\/?\s*>/);
		expect(htmlText).not.toMatch(/label class(?:Name)?="file-button" data-i18n=/);
		expect(htmlText).toMatch(/class(?:Name)?="[^"]*result-body[^"]*"/);
		expect(htmlText).toMatch(/class(?:Name)?="[^"]*measure-rail[^"]*"/);
		for (const id of ['zoomOut', 'zoomIn', 'fitWidth', 'fitPageHeight', 'fitAllPages', 'resetView', 'fullscreen', 'openPdf', 'downloadPdf']) {
			expect(htmlText, `${id} lost its local icon slot`).toMatch(new RegExp(`id="${id}"[^>]*>[\\s\\S]*?data-ui-icon=`));
		}
		expect(htmlText).toContain('data-ui-icon="zoom-out"');
		expect(htmlText).toContain('data-ui-icon="external-link"');
		expect(htmlText).toContain('data-i18n-aria-label="viewerToolsLabel"');
		const brandMark = /&__mark\s*\{([^}]*)\}/.exec(cssText);
		expect(brandMark, 'brand mark rule missing').not.toBeNull();
		expect(brandMark![1]).not.toContain('border:');
		expect(brandMark![1]).not.toContain('background:');
		expect(brandMark![1]).not.toContain('box-shadow:');
	});
	test('local icon vocabulary renders profile marks with the official Docker 2026 symbol', () => {
		for (const name of ['zoom-in', 'zoom-out', 'fit-width', 'fit-page-height', 'fit-all-pages', 'reset-view', 'refresh', 'template-save', 'upload', 'fullscreen', 'external-link', 'download'] as const) {
			const svg = uiIcon(name);
			expect(svg).toContain('<svg');
			expect(svg).toContain('aria-hidden="true"');
		}
		const docker = profileIcon('docker');
		expect(docker).toContain('viewBox="0 0 1252 757.78"');
		expect(docker).toContain('fill="currentColor"');
		expect(docker).toContain('M1077.76,0c-75.81');
		expect(docker).not.toContain('M13.983 11.078');
		expect(docker).not.toContain('#2496ed');
		expect(docker).not.toContain('#6172FF');
		expect(docker).not.toContain('undefined');
		const footer = footerHtml('es');
		expect((footer.match(/<svg/g) ?? []).length).toBe(PROFILE_LINKS.length - 1);
		expect(footer).toContain('profile-icon--cartago');
		expect(footer).not.toContain('f-link--docker');
		expect(footer).toContain('Vista previa local · descarga directa');
		expect(footer).toContain('id="health"');
		expect(footer).toContain('f-session-status');
		expect(footer).toContain('Perfiles del autor');
		const portfolio = profileIcon('portfolio');
		expect(portfolio).toContain('profile-icon--cartago');
		expect(portfolio).toContain('aria-hidden="true"');
		expect(portfolio).not.toContain('<svg');
	});
	test('CSS exposes reusable responsive and theme-transition primitives without text tracking drift', () => {
		const cssText = readPreviewStyleSource();
		expect(cssText).toContain("data-theme-transition='1'");
		expect(cssText).toContain('@media (max-width: 640px)');
		expect(cssText).toContain('.viewer-workspace');
		expect(cssText).toContain('.app-footer');
		expect(cssText).toContain('.f-session-status');
		expect(cssText).toMatch(/\.template-code-summary\s*\{[\s\S]*?&__head\s*\{[^}]*>\s*span,\s*>\s*strong\s*\{[^}]*letter-spacing:\s*0;/);
		expect(cssText).not.toContain('.template-code-summary span, .template-code-summary strong');
		expect(cssText).not.toContain('.f-link--docker');
		expect(cssText).toMatch(/\.f-link .profile-icon\s*\{[^}]*width:\s*19px;[^}]*height:\s*19px;/s);
		expect(cssText).toMatch(/&__controls[\s\S]*&--compact\s*\{\s*grid-template-columns:\s*repeat\(2, 132px\);/);
		expect(cssText).toMatch(/\.workspace\s*\{[^}]*align-items:\s*stretch;/s);
		expect(cssText).toMatch(/&__logo\s*\{[^}]*width:\s*52px;[^}]*height:\s*52px;/s);
		expect(cssText).toMatch(/\.foldout-content\s*\{[^}]*grid-template-rows:\s*0fr;[^}]*transition:/s);
		expect(cssText).toMatch(/\.foldout\.is-open \.foldout-content\s*\{[^}]*grid-template-rows:\s*1fr;/s);
		expect(cssText).toMatch(/\.result-viewer\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\) var\(--measurement-rail-column\);/s);
		expect(cssText).toMatch(/&__measurements\s*\{[^}]*position:\s*relative;[^}]*grid-column:\s*2;[^}]*width:\s*100%;/s);
		expect(cssText).toMatch(/\.editor-panel-body\s*\{[^}]*overflow-y:\s*auto;/s);
		expect(cssText).not.toContain('radial-gradient');
		const nonZeroTracking = [...cssText.matchAll(/letter-spacing:\s*([^;]+);/g)]
			.map((match) => match[1]!.trim())
			.filter((value) => value !== '0');
		expect(nonZeroTracking).toEqual([]);
	});
	test('i18n covers visual shell and footer strings (format/examples/serverDown)', () => {
		for (const k of ['formatBtn', 'examplesLabel', 'serverDown', 'themeBrand', 'formatError', 'exampleSaved', 'brandMode', 'viewerToolsLabel', 'footerLocalNote', 'allRights', 'authorProfiles', 'emptyHtml', 'viewerError', 'editorTabsLabel', 'editorTabStyles', 'editorTabData', 'editorTabOptions'] as const) {
			expect(STRINGS[k].en.length).toBeGreaterThan(0);
			expect(STRINGS[k].es.length).toBeGreaterThan(0);
			expect(STRINGS[k].en).not.toBe(STRINGS[k].es);
		}
		expect(STRINGS.editorTabHtml.en).toBe('HTML');
		expect(STRINGS.editorTabHtml.es).toBe('HTML');
		expect(STRINGS.serverDown.en).toContain('bun run preview');
		expect(STRINGS.serverDown.es).toContain('bun run preview');
	});
	test('draft edits retain and honestly label the last final measurements', () => {
		const appText = readFileSync(join(import.meta.dir, '../src/application/studio-controller.service.ts'), 'utf8');
		const commandText = readFileSync(join(import.meta.dir, '../src/application/preview-command.service.ts'), 'utf8');
		const htmlText = readPreviewViewSource();
		const dirty = appText.slice(appText.indexOf('function markPreviewDirty'), appText.indexOf('async function renderLivePreview'));
		expect(dirty).toContain('previewCommand.cancelPending()');
		expect(dirty).toContain('previewCommand.isFinalReady');
		expect(dirty).not.toContain('saveBtn');
		expect(dirty).toContain('renderMeasures()');
		expect(dirty).not.toContain('lastMeasures = null');
		expect(dirty).not.toContain("measures.innerHTML = ''");
		expect(appText).toContain("measurementsCurrent ? 'measurementsFinal' : 'measurementsPreviousFinal'");
		expect(commandText).toContain('publishMeasurements(committed.info, imageEvidence)');
		expect(htmlText).toContain('id="measurementState"');
		expect(STRINGS.measurementsPreviousFinal.en).toContain('Previous final');
	});
	test('app validates empty HTML before fetch and separates transport from viewer failures', () => {
		const appText = readFileSync(join(import.meta.dir, '../src/application/studio-controller.service.ts'), 'utf8');
		const commandText = readFileSync(join(import.meta.dir, '../src/application/preview-command.service.ts'), 'utf8');
		const viewerText = readFileSync(join(import.meta.dir, '../src/client/components/pdf-viewer.controller.ts'), 'utf8');
		const templateText = readFileSync(join(import.meta.dir, '../src/features/templates/template-feature.service.ts'), 'utf8');
		expect(appText).toContain('friendlyError');
		expect(appText).toContain("e instanceof TypeError && /fetch|network|connection|load failed/i.test(message)");
		expect(appText).toContain("t('viewerError', lang)");
		expect(commandText).toContain("if (mode !== 'data' && !state.html.trim())");
		expect(commandText.indexOf('const job = serverFinal ? null : await this.buildRepeatJob()')).toBeLessThan(commandText.indexOf('this.renderButton.disabled = true'));
		expect(appText).toContain("fetch('/api/preview'");
		const renderHandler = commandText.slice(commandText.indexOf('async renderFinalDocument'), commandText.indexOf('async bootstrapFinalSession'));
		const prepare = renderHandler.indexOf('const stagedViewer = await this.prepareFinalViewer({');
		const commit = renderHandler.indexOf('commitStagedPdf(stagedToken');
		const publish = renderHandler.indexOf('pdfViewer.publish({');
		const showFinal = renderHandler.indexOf('this.finalReady = true', publish);
		const enableExports = renderHandler.indexOf('pdfViewer.setFinalPdf(committedPdf)', showFinal);
		expect(prepare).toBeGreaterThanOrEqual(0);
		expect(prepare).toBeLessThan(commit);
		expect(commit).toBeLessThan(publish);
		expect(publish).toBeLessThan(showFinal);
		expect(showFinal).toBeLessThan(enableExports);
		expect(commandText).toContain('pdfViewer.setEnabled(true, this.finalReady)');
		expect(commandText).not.toContain('if (!lastPdf || !finalPdfReady)');
		expect(commandText).not.toContain("zoom = 1;\n\t\tfitMode = 'width';\n\t\tawait renderViewer();");
		expect(appText).toContain("setCodeState('previewWaiting', 'idle')");
		expect(viewerText).toContain("this.applyFitMode('page-height')");
		expect(viewerText).toContain("this.applyFitMode('document-height')");
		expect(viewerText).toContain("this.applyFitMode('width')");
		expect(templateText).toContain('this.htmlPreview.innerHTML = highlightHtml(snapshot.html)');
		expect(templateText).toContain('this.stylePreview.innerHTML = highlightCss(snapshot.css)');
		expect(templateText).not.toContain('this.htmlPreview.textContent = this.html.value');
		expect(templateText).not.toContain('this.stylePreview.textContent = this.css.value');
	});
	test('template and data managers keep Actual independent and apply imports explicitly', () => {
		const templateText = readFileSync(join(import.meta.dir, '../src/features/templates/template-feature.service.ts'), 'utf8');
		const dataText = readFileSync(join(import.meta.dir, '../src/features/data/data-feature.service.ts'), 'utf8');
		expect(templateText).toContain('applyRepeatPreset(suggested, false)');
		expect(templateText).not.toContain('applyRepeatPreset(suggested, true)');
		expect(templateText).toContain('templateManagerEntries(this.actualSnapshot, allExamples(this.dependencies.storage))');
		expect(dataText).toContain('dataPresetManagerEntries(actualData, loadUserDataPresets(this.dependencies.storage), this.examplesSelect.value || null, this.dependencies.selectedOperation())');
		expect(templateText).toContain('this.applyTemplateToActual(actual)');
		expect(templateText).toContain('this.dialog.close()');
		expect(dataText).toContain('this.dialog.close()');
		expect(dataText).toContain('this.repeatData.value = JSON.stringify(actual.data');
		expect(dataText).toContain('this.repeatProjection.value = actual.callback');
		expect(dataText).toContain('this.repeatData.value = this.editorData.value');
		expect(dataText).toContain('this.repeatProjection.value = this.editorProjection.value');
		const dataSave = dataText.slice(dataText.indexOf('private savePreset'), dataText.indexOf('private exportPresets'));
		expect(dataSave).not.toContain('this.repeatData.value');
		expect(dataSave).not.toContain('this.repeatProjection.value');
	});
	test('SDK source sets remain truthful without mounting an integrations UI', () => {
		const appText = readFileSync(join(import.meta.dir, '../src/application/studio-controller.service.ts'), 'utf8');
		const sourceFiles = readFileSync(join(import.meta.dir, '../src/client/sdk-files.ui.ts'), 'utf8');
		expect(buildSdkSourceSet).toBe(sharedSdkSourceSet);
		expect(sourceFiles).toContain('sdkSourceSet');
		expect(appText).not.toContain('renderSdkFileTabs');
		expect(appText).not.toContain('sdkMode');
		expect(appText).not.toContain('sdkExampleEl');
	});
	test('SDK examples expose real import/use code in every selectable language', () => {
		const source = { contractVersion: 0, html: '<main>Hi</main>', styles: [{ type: 'css', content: '@page{size:A4}' }], size: 'A4' } as const;
		const jobs: NeutralJob[] = [
			{ ...source, operation: 'render' },
			{ ...source, operation: 'repeat', repeat: { count: 3 } },
			{ contractVersion: 0, operation: 'renderBatch', documents: [{ ...source, operation: 'render' }] },
		];
		for (const lang of SDK_LANGUAGES) {
			for (const job of jobs) {
				const sample = sdkExample(lang, job);
				expect(sample.length).toBeGreaterThan(80);
				if (lang === 'ts' || lang === 'js') expect(sample).toContain("from 'yampdf'");
				if (lang === 'web-ts' || lang === 'web-js') expect(sample).toContain("fetch('/api/render'");
				if (lang === 'php') {
					expect(sample).toContain('\\YamPdf\\renderJob($job)');
					expect(sample).toContain('\\YamPdf\\save($pdf,');
				}
				if (lang === 'python') expect(sample).toContain('from yampdf import');
				if (lang === 'c') expect(sample).toContain('#include "yampdf.h"');
			}
		}
	});
	test('PDF fit scales support width, one-page height, and the complete document height', () => {
		const pages = [
			{ width: 600, height: 800 },
			{ width: 420, height: 595 },
			{ width: 300, height: 900 },
		];
		const width = calculatePdfPageScales(pages, { maxWidthPx: 500, maxHeightPx: 600, fitMode: 'width' });
		const pageHeight = calculatePdfPageScales(pages, { maxWidthPx: 500, maxHeightPx: 600, fitMode: 'page-height', pageLabelHeightPx: 18 });
		const documentHeight = calculatePdfPageScales(pages, { maxWidthPx: 500, maxHeightPx: 600, fitMode: 'document-height', pageLabelHeightPx: 18, pageGapPx: 16 });
		expect(width.every((scale) => scale > 0)).toBe(true);
		for (let i = 0; i < pages.length; i++) {
			expect(pageHeight[i]! * pages[i]!.height + 18).toBeLessThanOrEqual(600.01);
			expect(documentHeight[i]! * pages[i]!.width).toBeLessThanOrEqual(500.01);
		}
		const totalHeight = documentHeight.reduce((total, scale, index) => total + scale * pages[index]!.height + 18, 0) + 2 * 16;
		expect(totalHeight).toBeLessThanOrEqual(600.01);
		expect(new Set(documentHeight).size).toBe(1);
	});
	test('PDF viewer caches one PDF.js task per content identity and cleans it up explicitly', () => {
		const viewerText = readFileSync(join(import.meta.dir, '../src/client/pdfview.ui.ts'), 'utf8');
		expect(viewerText).toContain('pdfDocumentCacheKey(bytes, revision, publicationId, knownPdfSha256, signal)');
		expect(viewerText).toContain('assertNotAborted(signal)');
		expect(viewerText).toContain('cachedDocument?.cacheKey === cacheKey || cachedDocument?.contentSha256 === contentSha256');
		expect(viewerText).toContain('new BoundedLruPageCache<Promise<PDFPageProxy>>()');
		expect(viewerText).toContain('boundPdfRasterScales(bounds, scalesForBounds(bounds), rasterBudget.perPagePixels, rasterBudget.totalPixels)');
		expect(viewerText).toMatch(/'fetchRange' in bytes\s*\? createRangedTask\(bytes, signal\)/);
		expect(viewerText).toContain('pdfjs.getDocument({ data: bytes.slice(0)');
		expect(viewerText).toContain('previous.loadingTask.destroy()');
		expect(viewerText).toContain('export async function destroyPdfRenderCache()');
		expect(viewerText).toContain('page.render({ canvas, viewport, intent:');
		expect(viewerText).not.toContain('doc.destroy()');
	});
	test('session bootstrap and stale viewer replacements are revision-gated', () => {
		const appText = readFileSync(join(import.meta.dir, '../src/application/studio-controller.service.ts'), 'utf8');
		const commandText = readFileSync(join(import.meta.dir, '../src/application/preview-command.service.ts'), 'utf8');
		const viewerText = readFileSync(join(import.meta.dir, '../src/client/components/pdf-viewer.controller.ts'), 'utf8');
		const bootstrapInit = appText.slice(appText.indexOf('/* ---------- init ---------- */'));
		expect(commandText).toContain("const request = { cache: 'no-store' as const");
		expect(commandText).toContain("fetch('/api/session', request)");
		expect(commandText).toContain("fetch('/api/pdf', request)");
		expect(viewerText).toContain('const publicationId = candidate?.publicationId ?? this.publicationId');
		expect(commandText).toContain('`stage:${stagedToken}`');
		expect(commandText).toContain('confirmed.generation.publicationId !== generation.publicationId');
		expect(commandText).toContain('session.revision < this.displayedRevision');
		expect(bootstrapInit.indexOf('await previewCommand.bootstrapFinalSession()')).toBeLessThan(bootstrapInit.indexOf('void health();'));
		expect(viewerText).toContain('documentRevision !== this.documentRevision');
		expect(viewerText).toContain('renderRevision !== this.renderRevision');
		expect(viewerText.indexOf('renderRevision !== this.renderRevision')).toBeLessThan(viewerText.indexOf('this.pages.replaceChildren'));
		expect(viewerText).toContain('VIEWER_CRISP_DELAY_MS = 140');
		expect(viewerText).toContain('this.layout.restoreAnchor(anchor)');
		expect(viewerText).toContain('this.render(geometryAnchor)');
		expect(viewerText).not.toContain('zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));\n\t}\n\tvoid this.render()');
	});
});
