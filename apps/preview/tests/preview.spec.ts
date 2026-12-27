import { describe, expect, test, beforeAll, afterAll } from 'bun:test';
import { cpSync, existsSync, readFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { request, type IncomingHttpHeaders } from 'node:http';
import { compileAsync } from 'sass';
import { BRAND_ASSET_DIRECTORY, brandLogoSrcSet } from '../../../libs/app-shell/brand-assets.constant.ts';
import { buildBrandLogoVariants } from '../../../libs/app-shell/brand-variants.service.ts';
import { NATIVE_AUX_OUTPUT_BYTES, NativeError, nativeExecute, runNativeAuxiliary } from '../../../libs/native/native.helper.ts';
import { observeScopedEngineExit } from '../../../libs/native/engine-process.helper.ts';
import { createPreviewServer, type PreviewServer } from '../src/server/preview.script.ts';
import { PREVIEW_VERSION } from '../src/server/version.constant.ts';
import { LANGUAGE_FLAG_PATHS, TECHNOLOGY_ICON_PATHS } from '../src/client/icons.ui.ts';
import { BUILTIN_EXAMPLES } from '../src/client/examples.ui.ts';
import { parseMediaArchive, resolveMediaSourceReferences } from '../src/client/media.ui.ts';
import { createPublicationIdentity } from '../src/client/publication-identity.model.ts';
import { DOTNET_SDK_LAUNCHER } from '../src/server/projection-resource.service.ts';
import type { SessionGeneration } from '../src/domain/document-publication.model.ts';
import { readPreviewViewSource } from './view-source.helper.ts';

const root = join(import.meta.dir, '../../..');
const ENGINE = join(root, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');
const ENGINE_MANAGER = join(root, 'product/yampdf/core/target/release/yampdf-engine');
const ENGINE_SCOPE = `preview-server-${process.pid}-${randomUUID()}`;
let previousEngineScope: string | undefined;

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

interface CdpEvaluation { result?: { result?: { value?: unknown }; exceptionDetails?: { text?: string; exception?: { description?: string } } } }

async function evaluatePreviewInBrowser(expression: string, route = '/'): Promise<unknown> {
	const profile = mkdtempSync(join(root, '.cache/yampdf/preview-export-browser-'));
	const debugPort = 41000 + Math.floor(Math.random() * 1000);
	const browser = Bun.spawn([
		ENGINE,
		'--headless',
		'--no-sandbox',
		'--disable-dev-shm-usage',
		`--remote-debugging-port=${debugPort}`,
		`--user-data-dir=${profile}`,
		new URL(route, server.url).href,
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
	previousEngineScope = process.env.YAMPDF_TEST_ENGINE_SCOPE;
	process.env.YAMPDF_TEST_ENGINE_SCOPE = ENGINE_SCOPE;
	if (!existsSync(ENGINE)) {
		const r = spawnSync('bun', [join(root, 'tools/scripts/engine/fetch-engine.script.ts')], { cwd: root, stdio: 'inherit', timeout: 180000 });
		if (r.status !== 0) throw new Error('engine fetch failed');
	}
	server = await createPreviewServer({ port: 0 });
	dir = mkdtempSync(join(root, '.cache/yampdf/preview-test-'));
}, 200000);

afterAll(async () => {
	try {
		server?.stop();
		if (dir) rmSync(dir, { recursive: true, force: true });
		await observeScopedEngineExit(ENGINE_SCOPE);
	} finally {
		if (previousEngineScope === undefined) delete process.env.YAMPDF_TEST_ENGINE_SCOPE;
		else process.env.YAMPDF_TEST_ENGINE_SCOPE = previousEngineScope;
	}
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
		const dotnet = sdkArtifacts.installations.dotnet;
		if (dotnet) {
			const directory = join(testConfig, 'dotnet');
			cpSync(dotnet.directory, directory, { recursive: true });
			dotnet.directory = directory;
		}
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
			const installed: [string, 'ts' | 'python' | 'php' | 'dotnet', 'node' | 'python' | 'php' | 'dotnet'][] = [
				['ts', 'ts', 'node'], ['js', 'ts', 'node'], ['python', 'python', 'python'], ['php', 'php', 'php'],
			];
			if (dotnet) installed.push(['dotnet', 'dotnet', 'dotnet']);
			for (const [language, binding, runtime] of installed) {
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
			if (dotnet) {
				const projection = await post('/api/projection', {
					sdkExecution: 'dotnet', runtime: 'server-js', code: 'return { html: "<p>Projected</p>" };',
					data: [{}], baseDocument: job, final: true, stageFinal: true,
				});
				expect(projection.status).toBe(400);
				expect(await projection.json()).toMatchObject({ code: 'UNSUPPORTED_SDK_OPERATION' });
				const launcher = join(dotnet.directory, DOTNET_SDK_LAUNCHER);
				writeFileSync(launcher, Buffer.concat([readFileSync(launcher), Buffer.from([0])]));
				const tampered = await post('/api/render?staged=1', { job, sdkExecution: 'dotnet' });
				expect(tampered.status).toBe(503);
				expect(await tampered.json()).toMatchObject({ code: 'RUNTIME_UNAVAILABLE', message: 'The installed .NET launcher did not match its provenance' });
				expect((await session()).generation).toEqual(lastGeneration);
			}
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
				message: `worker resolve stdout exceeded ${NATIVE_AUX_OUTPUT_BYTES} bytes`,
			},
			{
				operation: 'worker.inspect',
				script: (marker: string) => `(setsid sh -c 'trap "" TERM; sleep 5') & echo $! > ${marker}; head -c ${NATIVE_AUX_OUTPUT_BYTES + 1} /dev/zero >&2; sleep 5`,
				timeoutMs: 2_000,
				message: `worker inspect stderr exceeded ${NATIVE_AUX_OUTPUT_BYTES} bytes`,
			},
			{
				operation: 'engine.status',
				script: (marker: string) => `echo $$ > ${marker}; trap '' TERM; sleep 5`,
				timeoutMs: 150,
				message: 'engine status exceeded 150 ms',
			},
			{
				operation: 'engine.status',
				script: (marker: string) => `(setsid sh -c 'trap "" TERM; sleep 5') & echo $! > ${marker}; sleep 5`,
				timeoutMs: 150,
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
				const returnedInMs = performance.now() - started;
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
				expect(returnedInMs).toBeLessThan(1_500);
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
				['-c', `
					setsid sh -c 'trap "" TERM; echo $$ > "$1"; echo "$YAMPDF_AUX_OWNER" > "$2"; exec sleep 30' aux-child "$1" "$2" &
					while [ ! -s "$1" ] || [ ! -s "$2" ]; do sleep 0.01; done
				`, 'aux-parent', marker, owner],
				{ timeoutMs: 1_000 },
			);
			const returnedInMs = performance.now() - started;
			descendant = Number(readFileSync(marker, 'utf8').trim());
			const cleanupDeadline = performance.now() + 1_000;
			while (processIsRunning(descendant) && performance.now() < cleanupDeadline) await Bun.sleep(10);
			expect(readFileSync(owner, 'utf8').trim().length).toBeGreaterThan(0);
			expect(result.stdout).toEqual(Buffer.alloc(0));
			expect(result.stderr).toEqual(Buffer.alloc(0));
			expect(processIsRunning(descendant)).toBe(false);
			expect(returnedInMs).toBeLessThan(1_500);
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
		expect(htmlText).toContain('id="preview-chrome"');
		expect((htmlText.match(/class="topbar app-bar/g) ?? []).length).toBe(1);
		expect((htmlText.match(/id="lang"/g) ?? []).length).toBe(1);
		expect((htmlText.match(/id="theme"/g) ?? []).length).toBe(1);
		expect(htmlText.indexOf('<header')).toBeLessThan(htmlText.indexOf('<main'));
		expect(htmlText.indexOf('<main')).toBeLessThan(htmlText.indexOf('<footer'));
		expect(htmlText).toContain('class="workspace app-shell__workspace"');
		expect(htmlText).toContain('/app.js');
		const js = await fetch(`${server.url}/app.js`);
		expect(js.status).toBe(200);
		expect(js.headers.get('content-type')).toContain('javascript');
		const cssR = await fetch(`${server.url}/style.css`);
		expect(cssR.status).toBe(200);
	});
	test('localizes direct Preview shell links before JavaScript executes', async () => {
		const route = (query: string) => fetch(`${server.url}/${query}`).then((response) => response.text());
		const spanish = await route('?locale=es');
		expect(spanish).toContain('<html lang="es"');
		expect(spanish).toContain('<title>Vista previa YamPdf</title>');
		expect(spanish).toContain('aria-label="Vista previa YamPdf"');
		expect(spanish).toContain('Estudio de vista previa');
		expect(spanish).toContain('PDF real · medidas reales · descarga directa');
		expect(spanish).toContain('src="/assets/branding/logo.png"');
		expect(spanish).toContain('src="/assets/branding/banner.png"');
		expect((spanish.match(/<title>/g) ?? []).length).toBe(1);
		for (const query of ['', '?locale=en', '?locale=fr', '?locale=es&locale=en']) {
			const html = await route(query);
			expect(html).toContain('<html lang="en"');
			expect(html).toContain('<title>YamPdf Preview</title>');
			expect(html).toContain('Preview studio');
		}
	});
	test('applies explicit Preview themes to the initial document and shared selector', async () => {
		const cases = [
			['theme=brand', 'brand'],
			['theme=light', 'light'],
			['theme=dark', 'dark'],
			['theme=', 'brand'],
			['theme=system', 'brand'],
			['theme=dark&theme=light', 'brand'],
			['theme=dark&theme=dark', 'brand'],
		];
		for (const [query, expected] of cases) {
			const html = await fetch(`${server.url}/?locale=es&${query}`).then((response) => response.text());
			const options = html.match(/<select\b[^>]*\bid="theme"[^>]*>(.*?)<\/select>/su)?.[1];
			expect(html).toContain(`<html lang="es" data-theme="${expected}">`);
			const selected = options?.match(/<option\b[^>]*\bselected(?:="[^"]*")?[^>]*>/gu) ?? [];
			expect(selected).toHaveLength(1);
			expect(selected[0]).toContain(`value="${expected}"`);
		}
	});
	test('keeps explicit Preview language and theme after the editor mounts', async () => {
		expect(await evaluatePreviewInBrowser(`(async () => {
			const deadline = Date.now() + 10000;
			while (!document.getElementById('render') && Date.now() < deadline) {
				await new Promise((resolve) => setTimeout(resolve, 25));
			}
			return {
				mounted: Boolean(document.getElementById('render')),
				locale: document.documentElement.lang,
				title: document.title,
				selected: document.getElementById('lang')?.value,
				theme: document.documentElement.dataset.theme,
				selectedTheme: document.getElementById('theme')?.value,
				storedTheme: localStorage.getItem('yampdf-theme'),
			};
		})()`, '/?locale=es&theme=dark')).toEqual({
			mounted: true,
			locale: 'es',
			title: 'Vista previa YamPdf',
			selected: 'es',
			theme: 'dark',
			selectedTheme: 'dark',
			storedTheme: null,
		});
	}, 60000);
	test('opens a private local PDF in the reader and returns to the preserved final without network writes', async () => {
		const fixture = readFileSync(join(root, 'product/yampdf/core/tests/fixtures/signatures/certification.pdf')).toString('base64');
		const generated = await fetch(`${server.url}/api/render`, {
			method: 'POST', headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify({ html: '<main>LOCAL READER RETURN</main>', styles: [{ type: 'css', content: '@page{size:100mm 50mm;margin:0}*{margin:0}' }], size: ['100mm', '50mm'] }),
		});
		if (generated.status !== 200) throw new Error(`Could not prepare the generated return PDF: ${await generated.text()}`);
		expect(generated.status).toBe(200);
		const result = await evaluatePreviewInBrowser(`(async () => {
			const waitFor = async (check, label = 'reader state') => {
				const deadline = Date.now() + 15000;
				while (Date.now() < deadline) {
					const value = check();
					if (value) return value;
					await new Promise((resolve) => setTimeout(resolve, 25));
				}
				throw new Error('Timed out waiting for ' + label);
			};
			const root = document.documentElement;
			const pages = await waitFor(() => document.getElementById('pages'));
			const links = ['openPdf', 'downloadPdf'].map((id) => document.getElementById(id));
			const exportsEnabled = () => links.every((link) => link.getAttribute('aria-disabled') === 'false' && link.hasAttribute('href'));
			await waitFor(() => root.dataset.committedPublicationId && pages.dataset.renderedPublicationId === root.dataset.committedPublicationId, 'initial generated reader');
			await waitFor(exportsEnabled, 'initial final export affordance');
			const committedPublication = root.dataset.committedPublicationId;
			const committedDigest = root.dataset.committedPdfSha256;
			const beforePublication = pages.dataset.renderedPublicationId;
			// Pause the studio's automatic draft before observing reader network activity.
			const livePreview = document.getElementById('livePreview');
			livePreview.checked = false;
			livePreview.dispatchEvent(new Event('change', { bubbles: true }));
			const writes = [];
			const fetchBefore = window.fetch.bind(window);
			window.fetch = (input, init = {}) => {
				const method = init.method ?? (input instanceof Request ? input.method : 'GET');
				if (!['GET', 'HEAD'].includes(method.toUpperCase())) writes.push(method.toUpperCase());
				return fetchBefore(input, init);
			};
			const input = document.getElementById('localPdfFile');
			const bytes = Uint8Array.from(atob(${JSON.stringify(fixture)}), (value) => value.charCodeAt(0));
			const supersededTransfer = new DataTransfer();
			supersededTransfer.items.add(new File([bytes], 'superseded.pdf', { type: 'application/pdf' }));
			input.files = supersededTransfer.files;
			input.dispatchEvent(new Event('change', { bubbles: true }));
			await new Promise((resolve) => setTimeout(resolve, 0));
			const invalidTransfer = new DataTransfer();
			invalidTransfer.items.add(new File([new Uint8Array([1, 2, 3])], 'invalid.pdf', { type: 'application/pdf' }));
			input.files = invalidTransfer.files;
			input.dispatchEvent(new Event('change', { bubbles: true }));
			await waitFor(() => document.getElementById('localPdfStatus').textContent.includes('current document remains open'), 'invalid PDF rejection');
			const invalidPreserved = pages.dataset.renderedPublicationId === beforePublication && document.getElementById('viewerSource').hidden;
			const transfer = new DataTransfer();
			transfer.items.add(new File([bytes], 'private-local.pdf', { type: 'application/pdf' }));
			input.files = transfer.files;
			input.dispatchEvent(new Event('change', { bubbles: true }));
			await waitFor(() => !document.getElementById('viewerSource').hidden && pages.dataset.renderedPublicationId?.startsWith('local:'), 'local PDF publication');
			const localPageCount = Number(document.getElementById('pageJumpTotal').textContent);
			const localSourceVisible = !document.getElementById('viewerSource').hidden;
			const localExportsDisabled = links.every((link) => link.getAttribute('aria-disabled') === 'true' && !link.hasAttribute('href'));
			const preservedPublication = root.dataset.committedPublicationId === committedPublication;
			document.getElementById('returnToPreview').click();
			if (!exportsEnabled()) throw new Error('Final exports must be restored before raster work completes');
			await waitFor(() => document.getElementById('viewerSource').hidden && pages.dataset.renderedPublicationId === committedPublication, 'return to final publication');
			const exportDigests = await Promise.all(links.map(async (link) => {
				const response = await fetch(link.href);
				if (!response.ok) throw new Error('Final export failed with HTTP ' + response.status);
				const digest = await crypto.subtle.digest('SHA-256', await response.arrayBuffer());
				return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
			}));
			return {
				localPageCount,
				localSourceVisible,
				invalidPreserved,
				localExportsDisabled,
				returnedToFinal: pages.dataset.renderedPublicationId === committedPublication,
				exportsMatchFinal: exportDigests.every((digest) => digest === committedDigest),
				preservedPublication,
				writes,
			};
		})()`, '/?locale=en');
		expect(result).toEqual({ localPageCount: expect.any(Number), localSourceVisible: true, invalidPreserved: true, localExportsDisabled: true, returnedToFinal: true, exportsMatchFinal: true, preservedPublication: true, writes: [] });
		expect((result as { localPageCount: number }).localPageCount).toBeGreaterThan(0);
	}, 120000);
	test('serves the shared responsive logo derivatives and canonical fallback', async () => {
		const html = await fetch(server.url).then((response) => response.text());
		expect(html).toContain(`srcset="${brandLogoSrcSet('/')}"`);
		expect(html).toContain(`src="/${BRAND_ASSET_DIRECTORY}/logo.png"`);
		for (const { filename, bytes } of await buildBrandLogoVariants(root)) {
			const response = await fetch(`${server.url}/${BRAND_ASSET_DIRECTORY}/${filename}`);
			expect(response.status).toBe(200);
			expect(response.headers.get('content-type')).toBe('image/png');
			expect(Buffer.from(await response.arrayBuffer()).equals(bytes)).toBe(true);
		}
		const source = await fetch(`${server.url}/${BRAND_ASSET_DIRECTORY}/logo.png`);
		expect(Buffer.from(await source.arrayBuffer()).equals(readFileSync(join(root, BRAND_ASSET_DIRECTORY, 'logo.png')))).toBe(true);
		expect((await fetch(`${server.url}/${BRAND_ASSET_DIRECTORY}/logo-208.png`)).status).toBe(404);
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
	test('renders all 19 canonical templates through the real core with self-contained media', async () => {
		expect(BUILTIN_EXAMPLES).toHaveLength(19);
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
		const dropdownText = readFileSync(join(import.meta.dir, '../../../libs/app-shell/dropdown.ui.ts'), 'utf8');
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
		expect(appText).toContain('h(AppShellContent, null)');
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
