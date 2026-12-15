import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstat, readdir, readFile, realpath, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { nativeTargetForCurrentRuntime } from '../../../libs/native/platform-package.service.ts';
import { compileCapabilityCatalog } from '../../../libs/capabilities/capability-compiler.service.ts';
import { selectSdkExecution } from '../../../libs/capabilities/sdk-execution.model.ts';
import { authorizeSdkRenderJob, DOTNET_SDK_FILES, executeSdkRender, type SdkRenderEnvironment } from '../src/server/sdk-execution.service.ts';
import { parseFrames } from '../../../product/yampdf/bindings/ts/src/worker-frame.service.ts';
import { prepareProjectionEngine } from '../src/server/projection-engine.service.ts';
import { PROJECTION_MOUNT_POLICY } from '../src/server/projection-boundary.model.ts';
import { dotnetSdkProofTests } from './sdk-proof.helper.ts';
import { CONTAINER_PROJECTION_INPUT, runProjectionContainer, withProjectionRunDirectory } from '../src/server/projection-resource.service.ts';

const repositoryPath = resolve(import.meta.dir, '../../..');
const catalog = await compileCapabilityCatalog(repositoryPath);

test('selects only catalog-backed public SDK entrypoints for neutral rendering', () => {
	for (const [language, binding, runtime, neutralEntrypoint] of [
		['ts', 'ts', 'node', 'renderJob'],
		['js', 'ts', 'node', 'renderJob'],
		['php', 'php', 'php', 'renderJob'],
		['python', 'python', 'python', 'render_job'],
	] as const) {
		const operations = ['render', 'repeat', 'renderBatch'] as const;
		for (const operation of operations) {
			expect(selectSdkExecution(catalog, language, operation)).toEqual({
				ok: true, target: { language, binding, runtime, neutralEntrypoint, operations },
			});
		}
	}
});

test('explicitly refuses example-only, browser and C options and non-render operations', () => {
	for (const language of ['go', 'java', 'web-ts', 'web-js', 'c', 'unknown']) {
		expect(selectSdkExecution(catalog, language, 'render')).toEqual({ ok: false, code: 'UNSUPPORTED_SDK_EXECUTION' });
	}
	for (const operation of ['merge', 'signPdf', 'constructor', 'unknown']) {
		expect(selectSdkExecution(catalog, 'ts', operation)).toEqual({ ok: false, code: 'UNSUPPORTED_SDK_OPERATION' });
	}
});

test('selects .NET only for neutral SDK render without enabling authoring projection', () => {
	expect(selectSdkExecution(catalog, 'dotnet', 'render')).toEqual({ ok: true, target: {
		language: 'dotnet', binding: 'dotnet', runtime: 'dotnet', neutralEntrypoint: 'RenderAsync', operations: ['render'],
	} });
	for (const operation of ['renderBatch', 'repeat', 'merge']) {
		expect(selectSdkExecution(catalog, 'dotnet', operation)).toEqual({ ok: false, code: 'UNSUPPORTED_SDK_OPERATION' });
	}
	expect(catalog.languages.find(({ id }) => id === 'dotnet')).toMatchObject({ transport: 'local-worker', purpose: 'code-example' });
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
		worker: { path: '/missing-worker', sha256: 'unverified', version: '0.1.0', origin: 'workspace' },
		engine: { path: '/missing-engine', sha256: 'unverified', version: '0.1.0' },
	};
	await expect(executeSdkRender(catalog, 'go', base, environment)).rejects.toThrow('UNSUPPORTED_SDK_EXECUTION');
	await expect(executeSdkRender(catalog, 'ts', base, environment)).rejects.toThrow('worker did not match its provenance');
	await expect(executeSdkRender(catalog, 'ts', base, { ...environment, signal: AbortSignal.abort() })).rejects.toThrow('RUNTIME_CANCELLED');
});

const planPath = process.env.YAMPDF_SDK_EXECUTION_TEST_PLAN;
const proof = process.env.YAMPDF_SDK_EXECUTION_PROOF;
interface ProofArchive { path: string; sha256: string }
type ProofInstallation = SdkRenderEnvironment['installation'] & { archive?: ProofArchive };
interface IntegrationPlan {
	worker: SdkRenderEnvironment['worker'] & { releaseTag: string; manifestPath: string; manifestSha256: string; revision: string };
	engine: SdkRenderEnvironment['engine'];
	installations: Record<'ts' | 'php' | 'python', ProofInstallation> & Partial<Record<'dotnet', ProofInstallation>>;
	observedRuntimes: Record<'node' | 'python' | 'php', { runtimeVersion: string; architecture: string; system: string }>
		& Partial<Record<'dotnet', { runtimeVersion: string; architecture: string; system: string }>>;
}

async function verifyArchive(archive: ProofArchive | undefined): Promise<ProofArchive> {
	if (!archive || !isAbsolute(archive.path) || !/^[a-f0-9]{64}$/u.test(archive.sha256)) {
		throw new Error('Packaged SDK proof requires an exact local archive and SHA-256 from the registry receipt');
	}
	const meta = await stat(archive.path);
	if (!meta.isFile() || meta.size > 16 * 1024 * 1024
		|| createHash('sha256').update(await readFile(archive.path)).digest('hex') !== archive.sha256) {
		throw new Error('Packaged SDK archive did not match its registry receipt');
	}
	return archive;
}

async function verifyInstalledFile(archive: ProofArchive, member: string, installedPath: string): Promise<void> {
	const tar = archive.path.endsWith('.tgz');
	const result = spawnSync(tar ? 'tar' : 'unzip', [tar ? '-xOf' : '-p', archive.path, member], {
		maxBuffer: 8 * 1024 * 1024, timeout: 5_000,
	});
	if (result.error || result.status !== 0 || !result.stdout.equals(await readFile(installedPath))) {
		throw new Error(`Installed SDK file does not match the verified archive: ${member}`);
	}
}

async function ownedProofPath(value: string, proofRoot: string, kind: 'file' | 'directory'): Promise<void> {
	if (!isAbsolute(value)) throw new Error('Packaged SDK proof paths must be absolute');
	const lexical = relative(proofRoot, resolve(value));
	if (!lexical || lexical === '..' || lexical.startsWith(`..${sep}`) || isAbsolute(lexical)) {
		throw new Error('Packaged SDK proof path leaves its owned staging directory');
	}
	const info = await lstat(value);
	if (info.isSymbolicLink() || (kind === 'file' ? !info.isFile() : !info.isDirectory())) {
		throw new Error('Packaged SDK proof path is not a regular staged artifact');
	}
	const canonical = await realpath(value);
	const canonicalRelative = relative(proofRoot, canonical);
	if (!canonicalRelative || canonicalRelative === '..' || canonicalRelative.startsWith(`..${sep}`) || isAbsolute(canonicalRelative)) {
		throw new Error('Packaged SDK proof path resolves outside its owned staging directory');
	}
}

async function loadExecutionPlan(): Promise<IntegrationPlan> {
	if (!planPath) throw new Error('Explicit SDK proof requires YAMPDF_SDK_EXECUTION_TEST_PLAN');
	const absolutePlanPath = resolve(planPath);
	const proofRoot = await realpath(dirname(absolutePlanPath));
	const allowedRoot = resolve(repositoryPath, '.cache/yampdf');
	const relativeProofRoot = relative(allowedRoot, proofRoot);
	if (basename(absolutePlanPath) !== 'plan.json' || !relativeProofRoot || relativeProofRoot === '..'
		|| relativeProofRoot.startsWith(`..${sep}`) || isAbsolute(relativeProofRoot)) {
		throw new Error('Packaged SDK execution plans must come from an owned .cache/yampdf proof directory');
	}
	await ownedProofPath(absolutePlanPath, proofRoot, 'file');
	await ownedProofPath(join(proofRoot, 'preview-publication.json'), proofRoot, 'file');
	const plan = await Bun.file(absolutePlanPath).json() as IntegrationPlan;
	if (proof !== 'package' && proof !== 'workspace') throw new Error('Set YAMPDF_SDK_EXECUTION_PROOF=package or workspace');
	for (const [component, installation] of Object.entries(plan.installations)) {
		if (installation.origin !== proof) throw new Error(`SDK proof origin differs for ${component}`);
		if (installation.origin !== 'package') continue;
		await ownedProofPath(installation.directory, proofRoot, 'directory');
		await ownedProofPath(installation.archive?.path ?? '', proofRoot, 'file');
		const archive = await verifyArchive(installation.archive);
		if (component === 'dotnet') {
			if (!installation.dotnet || installation.dotnet.archivePath !== archive.path || installation.dotnet.archiveSha256 !== archive.sha256) {
				throw new Error('The .NET proof does not identify its installed archive');
			}
			for (const name of DOTNET_SDK_FILES) await ownedProofPath(join(installation.directory, name), proofRoot, 'file');
			const members = spawnSync('unzip', ['-Z1', archive.path], { encoding: 'utf8', timeout: 5_000 });
			const assemblies = members.stdout.split('\n').filter((name) => /^lib\/net[0-9.]+\/YamPdf\.dll$/u.test(name));
			if (members.status !== 0 || assemblies.length !== 1) throw new Error('The .NET proof requires one SDK assembly');
			await verifyInstalledFile(archive, assemblies[0]!, join(installation.directory, 'YamPdf.dll'));
			continue;
		}
		const directory = component === 'php' ? 'src' : 'yampdf';
		const members = component === 'ts' ? ['package.json', 'dist/index.cjs']
			: (await readdir(join(installation.directory, directory)))
				.filter((file) => file.endsWith(component === 'php' ? '.php' : '.py'))
				.map((file) => join(directory, file));
		if (members.length === 0 || members.some((member) => !/^[a-zA-Z0-9._/-]+$/u.test(member))) throw new Error('Invalid installed SDK layout');
		for (const member of members) {
			await verifyInstalledFile(archive, component === 'ts' ? `package/${member}` : member, join(installation.directory, member));
		}
	}
	if (proof === 'package') {
		await ownedProofPath(plan.worker.path, proofRoot, 'file');
		await ownedProofPath(plan.worker.manifestPath, proofRoot, 'file');
		await ownedProofPath(plan.engine.path, proofRoot, 'file');
		const manifestBytes = await readFile(plan.worker.manifestPath);
		const manifest = JSON.parse(manifestBytes.toString('utf8')) as {
			releaseTag?: string; revision?: string; coreVersion?: string;
			assets?: Array<{ target: string; filename: string; bytes: number; sha256: string }>;
		};
		const asset = manifest.assets?.find(({ target }) => target === nativeTargetForCurrentRuntime()?.id);
		const workerBytes = await readFile(plan.worker.path);
		if (createHash('sha256').update(manifestBytes).digest('hex') !== plan.worker.manifestSha256
			|| manifest.releaseTag !== plan.worker.releaseTag || manifest.revision !== plan.worker.revision
			|| manifest.coreVersion !== plan.worker.version || !asset
			|| asset.bytes !== workerBytes.length || asset.sha256 !== plan.worker.sha256
			|| createHash('sha256').update(workerBytes).digest('hex') !== asset.sha256) {
			throw new Error('Packaged worker did not match its exact project release manifest');
		}
		const packageManifest = JSON.parse(await readFile(join(dirname(plan.worker.path), 'package.json'), 'utf8')) as { name?: string; version?: string };
		const target = nativeTargetForCurrentRuntime();
		if (!target || basename(plan.worker.path) !== target.binaryFilename
			|| packageManifest.name !== target.packageName || packageManifest.version !== manifest.coreVersion) {
			throw new Error('Packaged worker proof does not match the current native target identity');
		}
	}
	return plan;
}

const directWorkerDriver = String.raw`
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const request = fs.readFileSync(${JSON.stringify(CONTAINER_PROJECTION_INPUT)});
const worker = process.env.YAMPDF_WORKER;
if (worker !== ${JSON.stringify(PROJECTION_MOUNT_POLICY.worker.containerPath)}) throw new Error('The plan worker is not mounted in the toolbox');
const result = spawnSync(worker, [], {
  input: request,
  maxBuffer: 8 * 1024 * 1024,
  timeout: 20_000,
});
if (result.error) throw result.error;
if (result.status !== 0) throw new Error((result.stderr ?? Buffer.alloc(0)).toString('utf8').slice(0, 4096) || 'The direct worker failed');
process.stdout.write(result.stdout);
`;

function inspectFrame(worker: string, engine: string, job: object): unknown {
	const call = spawnSync(worker, [], {
		input: `${JSON.stringify(job)}\n`, env: { ...process.env, YAMPDF_CHROME: engine },
		maxBuffer: 8 * 1024 * 1024, timeout: 20_000,
	});
	if (call.error || call.status !== 0) throw new Error(call.error?.message ?? call.stderr.toString());
	const [frame] = parseFrames(call.stdout, 1);
	return frame;
}

async function workerFrame(worker: string, engine: string, job: object): Promise<unknown> {
	return await withProjectionRunDirectory(repositoryPath, async (runDirectory) => {
		const selectedEngine = prepareProjectionEngine(undefined, engine, runDirectory);
		const scriptPath = join(runDirectory, 'direct-worker-reference.js');
		await writeFile(join(runDirectory, 'input.json'), `${JSON.stringify(job)}\n`, { mode: 0o600 });
		await writeFile(scriptPath, directWorkerDriver, { mode: 0o600 });
		const result = await runProjectionContainer({
			runtime: 'server-js', repositoryPath, workerPath: worker,
			enginePath: selectedEngine.hostPath, engineBundle: selectedEngine.bundle,
			runDirectory, scriptPath,
		}, { timeoutMs: 30_000, preserveStdoutBytes: true });
		if (!result.stdoutBytes) throw new Error('The direct worker reference returned no binary frame');
		const [frame] = parseFrames(Buffer.from(result.stdoutBytes), 1);
		return frame;
	});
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

async function checkParity(plan: IntegrationPlan, job: object, pages: number, expectedWidthOrder?: readonly number[]): Promise<void> {
	const { worker, engine, installations } = plan;
	const native = await workerFrame(worker.path, engine.path, job);
	expect(native).toBeInstanceOf(Buffer);
	const inspect = (pdf: Buffer) => inspectFrame(worker.path, engine.path, { contractVersion: 0, operation: 'inspect', bytesBase64: pdf.toString('base64') });
	const expected = inspect(native as Buffer) as { pages: number; boxesMm: { w: number; h: number }[] };
	const expectedRaster = rasterHashes(native as Buffer);
	expect(expected).toMatchObject({ pages });
	if (expectedWidthOrder) {
		expect(expected.boxesMm.map(({ w }) => Math.round(w))).toEqual([...expectedWidthOrder]);
	}
	for (const language of ['ts', 'js', 'php', 'python'] as const) {
		const installation = installations[language === 'js' ? 'ts' : language];
		const result = await executeSdkRender(catalog, language, job, { worker, engine, installation, repositoryPath });
		expect(inspect(result.pdf)).toEqual(expected);
		const raster = rasterHashes(result.pdf);
		expect(raster).toEqual(expectedRaster);
		expect(result.execution).toMatchObject({ sdkVersion: installation.version, source: installation.origin, sdkRevision: installation.revision, system: 'linux',
			worker: { version: worker.version, sha256: worker.sha256 }, engine: { version: engine.version, sha256: engine.sha256 } });
		const runtime = language === 'php' ? 'php' : language === 'python' ? 'python' : 'node';
		expect(result.execution).toMatchObject(plan.observedRuntimes[runtime]);
		console.log(JSON.stringify({ operation: (job as { operation: string }).operation, pages, bytes: result.pdf.byteLength, raster, ...result.execution }));
	}
}

if (proof === 'package' && planPath && (await Bun.file(planPath).json() as IntegrationPlan).installations.dotnet) {
	test(dotnetSdkProofTests.worker, async () => {
		const plan = await loadExecutionPlan();
		const installation = plan.installations.dotnet;
		if (!installation?.dotnet || !plan.observedRuntimes.dotnet) throw new Error('The packaged .NET proof is incomplete');
		const { worker, engine } = plan;
		const environment = { worker, engine, installation, repositoryPath };
		const reference = await workerFrame(worker.path, engine.path, base);
		expect(reference).toBeInstanceOf(Buffer);
		const result = await executeSdkRender(catalog, 'dotnet', base, environment);
		const inspect = (pdf: Buffer) => inspectFrame(worker.path, engine.path, { contractVersion: 0, operation: 'inspect', bytesBase64: pdf.toString('base64') });
		expect(inspect(result.pdf)).toEqual(inspect(reference as Buffer));
		expect(rasterHashes(result.pdf)).toEqual(rasterHashes(reference as Buffer));
		expect(result.execution).toMatchObject({ ...plan.observedRuntimes.dotnet, binding: 'dotnet', sdkVersion: installation.version,
			archiveSha256: installation.dotnet.archiveSha256, launcherSha256: installation.dotnet.launcherSha256,
			toolboxImageId: installation.dotnet.toolboxImageId, worker: { sha256: worker.sha256 }, engine: { sha256: engine.sha256 } });
		await expect(executeSdkRender(catalog, 'dotnet', repeat, environment)).rejects.toThrow('UNSUPPORTED_SDK_OPERATION');
		const invalid = { ...environment, installation: { ...installation, dotnet: { ...installation.dotnet, launcherSha256: '0'.repeat(64) } } };
		await expect(executeSdkRender(catalog, 'dotnet', base, invalid)).rejects.toThrow('launcher did not match its provenance');
		await writeFile(join(dirname(planPath), 'dotnet-execution.json'), `${JSON.stringify(result.execution, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
	}, 60_000);
}

test.skipIf(!planPath && !proof)('executes real SDK entrypoints in the offline bounded toolbox', async () => {
	const plan = await loadExecutionPlan();
	const { worker, engine, installations } = plan;
	const negative = { repositoryPath, worker, engine, installation: installations.ts };
	await expect(executeSdkRender(catalog, 'ts', base, { ...negative, worker: { ...worker, version: '9.9.9' } }))
		.rejects.toThrow('worker did not match its independently recorded version');
	await expect(executeSdkRender(catalog, 'ts', base, { ...negative, engine: { ...engine, version: '9.9.9.9' } }))
		.rejects.toThrow('engine did not match its measured version');
	await checkParity(plan, base, 1);
	await checkParity(plan, repeat, 2);
}, 120_000);

test.skipIf(!planPath && !proof)('preserves heterogeneous interleaved renderBatch through each real SDK', async () => {
	const plan = await loadExecutionPlan();
	await checkParity(plan, {
		contractVersion: 0,
		operation: 'renderBatch',
		repeatOrder: 'interleaved',
		documents: [
			{ ...base, html: '<section style="break-after: page">Group A first</section><section>Group A second</section>' },
			{ ...base, html: '<section>Group B</section>', size: ['70mm', '90mm'] },
		],
	}, 3, [100, 70, 100]);
}, 120_000);

function ownedContainers(): string[] {
	const docker = spawnSync('/usr/bin/docker', ['ps', '--all', '--format', '{{.Names}}'], {
		env: {}, encoding: 'utf8', maxBuffer: 128 * 1024, timeout: 2_000,
	});
	if (docker.error || docker.status !== 0) throw new Error(docker.error?.message ?? docker.stderr);
	return docker.stdout.split('\n').filter((name) => name.startsWith(`yampdf-projection-${process.pid}-`));
}

test.skipIf(!planPath && !proof)('cancels the owned SDK container and removes it', async () => {
	const { worker, engine, installations } = await loadExecutionPlan();
	const controller = new AbortController();
	const rendering = executeSdkRender(catalog, 'ts', repeat, {
		repositoryPath, worker, engine, installation: installations.ts, signal: controller.signal,
	});
	// Observe completion even if provisioning failed before the container appeared.
	const observed = rendering.then(() => null, (error: unknown) => error);
	try {
		const expires = performance.now() + 10_000;
		let containers = ownedContainers();
		while (containers.length === 0 && performance.now() < expires) {
			await Bun.sleep(50);
			containers = ownedContainers();
		}
		expect(containers).toHaveLength(1);
		controller.abort();
		const error = await observed;
		expect(error).toMatchObject({ diagnostic: { code: 'RUNTIME_CANCELLED' } });
		expect(ownedContainers()).toEqual([]);
	} finally {
		controller.abort();
		await observed;
	}
}, 25_000);
