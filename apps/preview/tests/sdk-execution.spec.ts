import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { compileCapabilityCatalog } from '../../../libs/capabilities/capability-compiler.service.ts';
import { selectSdkExecution } from '../src/domain/sdk-execution.model.ts';
import { authorizeSdkRenderJob, executeSdkRender, type SdkRenderEnvironment } from '../src/server/sdk-execution.service.ts';
import { parseFrames } from '../../../product/yampdf/bindings/ts/src/worker-frame.service.ts';

const repositoryPath = resolve(import.meta.dir, '../../..');
const catalog = await compileCapabilityCatalog(repositoryPath);

test('selects only catalog-backed public SDK entrypoints for neutral rendering', () => {
	for (const [language, binding, runtime, neutralEntrypoint] of [
		['ts', 'ts', 'node', 'renderJob'],
		['js', 'ts', 'node', 'renderJob'],
		['php', 'php', 'php', 'renderJob'],
		['python', 'python', 'python', 'render_job'],
	] as const) {
		for (const operation of ['render', 'renderBatch', 'repeat']) {
			expect(selectSdkExecution(catalog, language, operation)).toEqual({ ok: true, target: { language, binding, runtime, neutralEntrypoint } });
		}
	}
});

test('explicitly refuses example-only, browser and C options and non-render operations', () => {
	for (const language of ['go', 'dotnet', 'java', 'web-ts', 'web-js', 'c', 'unknown']) {
		expect(selectSdkExecution(catalog, language, 'render')).toEqual({ ok: false, code: 'UNSUPPORTED_SDK_EXECUTION' });
	}
	for (const operation of ['merge', 'signPdf', 'constructor', 'unknown']) {
		expect(selectSdkExecution(catalog, 'ts', operation)).toEqual({ ok: false, code: 'UNSUPPORTED_SDK_OPERATION' });
	}
});

const base = { contractVersion: 0, operation: 'render', html: '<main>SDK parity</main>', size: ['100mm', '50mm'] };
const repeat = { ...base, operation: 'repeat', repeat: { count: 2 } };

test('guard rejects caller-supplied paths, process controls and unbounded output', () => {
	expect(authorizeSdkRenderJob(base)).toBe(base);
	expect(authorizeSdkRenderJob(repeat)).toBe(repeat);
	for (const options of [{ sdkPath: '/private/sdk' }, { outputPath: '/private/output' }, { env: {} },
		{ baseDir: '/private/input' }, { network: true }, { styles: [{ type: 'css', file: '/private/style' }] }]) {
		expect(() => authorizeSdkRenderJob({ ...base, ...options })).toThrow();
	}
	expect(() => authorizeSdkRenderJob({ ...repeat, repeat: { count: 2, allowLargeOutput: true } })).toThrow('bounded buffered output');
});

test('fails closed on unavailable execution provenance and pre-aborted owned jobs', async () => {
	const environment: SdkRenderEnvironment = {
		repositoryPath,
		installation: { directory: '/missing-installation', version: '0.1.0', revision: '0'.repeat(40), origin: 'workspace' },
		worker: { path: '/missing-worker', sha256: 'unverified', version: '0.1.0' },
		engine: { path: '/missing-engine', sha256: 'unverified', version: '0.1.0' },
	};
	await expect(executeSdkRender(catalog, 'go', base, environment)).rejects.toThrow('UNSUPPORTED_SDK_EXECUTION');
	await expect(executeSdkRender(catalog, 'ts', base, environment)).rejects.toThrow('worker did not match its provenance');
	await expect(executeSdkRender(catalog, 'ts', base, { ...environment, signal: AbortSignal.abort() })).rejects.toThrow('RUNTIME_CANCELLED');
});

const planPath = process.env.YAMPDF_SDK_EXECUTION_TEST_PLAN;
interface IntegrationPlan {
	worker: SdkRenderEnvironment['worker'];
	engine: SdkRenderEnvironment['engine'];
	installations: Record<'ts' | 'php' | 'python', SdkRenderEnvironment['installation']>;
}

function workerFrame(worker: string, engine: string, job: object): unknown {
	const call = spawnSync(worker, [], {
		input: `${JSON.stringify(job)}\n`, env: { ...process.env, YAMPDF_CHROME: engine },
		maxBuffer: 8 * 1024 * 1024, timeout: 20_000,
	});
	if (call.error || call.status !== 0) throw new Error(call.error?.message ?? call.stderr.toString());
	const [frame] = parseFrames(call.stdout, 1);
	return frame;
}

const rasterScript = String.raw`
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const pdfModule = createRequire(process.argv[1]).resolve('pdfjs-dist/legacy/build/pdf.mjs');
const { createCanvas } = createRequire(pdfModule)('@napi-rs/canvas');
const { getDocument } = await import(pathToFileURL(pdfModule));
const task = getDocument({ data: new Uint8Array(await readFile('/dev/stdin')), isEvalSupported: false });
try {
	const pdf = await task.promise;
	const hashes = [];
	for (let index = 1; index <= pdf.numPages; index++) {
		const viewportPage = await pdf.getPage(index);
		const viewport = viewportPage.getViewport({ scale: 1 });
		const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
		const context = canvas.getContext('2d');
		await viewportPage.render({ canvasContext: context, viewport }).promise;
		const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
		if (!pixels.some((value, index) => index % 4 !== 3 && value < 32)) throw new Error('Empty fixture raster');
		hashes.push(createHash('sha256').update(pixels).digest('hex'));
	}
	console.log(JSON.stringify(hashes));
} finally {
	await task.destroy();
}
`;

function rasterHashes(pdf: Buffer): string[] {
	const call = spawnSync('node', ['--input-type=module', '--eval', rasterScript, resolve(repositoryPath, 'apps/preview/package.json')], {
		input: pdf, encoding: 'utf8', maxBuffer: 128 * 1024, timeout: 15_000,
	});
	if (call.error || call.status !== 0) throw new Error(call.error?.message ?? call.stderr);
	return JSON.parse(call.stdout.trim().split('\n').at(-1)!) as string[];
}

test.skipIf(!planPath)('executes real SDK entrypoints in the offline bounded toolbox', async () => {
	const { worker, engine, installations } = await Bun.file(planPath!).json() as IntegrationPlan;
	for (const [job, pages] of [[base, 1], [repeat, 2]] as const) {
		const native = workerFrame(worker.path, engine.path, job);
		expect(native).toBeInstanceOf(Buffer);
		const inspect = (pdf: Buffer) => workerFrame(worker.path, engine.path, { contractVersion: 0, operation: 'inspect', bytesBase64: pdf.toString('base64') });
		const expected = inspect(native as Buffer);
		const expectedRaster = rasterHashes(native as Buffer);
		expect(expected).toMatchObject({ pages });
		for (const language of ['ts', 'js', 'php', 'python'] as const) {
			const installation = installations[language === 'js' ? 'ts' : language];
			const result = await executeSdkRender(catalog, language, job, { worker, engine, installation, repositoryPath });
			expect(inspect(result.pdf)).toEqual(expected);
			const raster = rasterHashes(result.pdf);
			expect(raster).toEqual(expectedRaster);
			expect(result.execution).toMatchObject({ sdkVersion: installation.version, source: installation.origin, sdkRevision: installation.revision, system: 'linux',
				worker: { version: worker.version, sha256: worker.sha256 }, engine: { version: engine.version, sha256: engine.sha256 } });
			expect(result.execution.runtimeVersion).toMatch(/^[0-9]+\.[0-9]+\.[0-9]+/u);
			console.log(JSON.stringify({ operation: job.operation, pages, bytes: result.pdf.byteLength, raster, ...result.execution }));
		}
	}
}, 120_000);
