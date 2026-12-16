import { afterEach, beforeEach, expect, test } from 'bun:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { nativePlatformTargets, nativeTargetForCurrentRuntime } from '../../../libs/native/platform-package.service.ts';
import { workerAssetFilename } from '../../../libs/native/worker-assets.service.ts';
import { DOTNET_SDK_LAUNCHER } from '../../../apps/preview/src/server/projection-resource.service.ts';
import { DOTNET_SDK_FILES } from '../../../apps/preview/src/server/sdk-execution.service.ts';
import { previewSdkExecution } from '../../../apps/preview/src/server/sdk-execution-config.service.ts';
import { buildSdkProof, type SdkProofServices } from './preview-sdk-proof.service.ts';

const root = join(import.meta.dir, '../../..');
const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const coreVersion = (JSON.parse(await readFile(join(root, 'releases/compatibility.json'), 'utf8')) as {
	components: { core: { version: string } };
}).components.core.version;
const target = nativeTargetForCurrentRuntime();
if (!target) throw new Error('Tests require a supported native target');
const fixtureTarget = target;
const dotnetImage = `sha256:${'d'.repeat(64)}`;
const dotnetRuntime = { runtimeVersion: '10.0.16', architecture: 'x64', system: 'linux' };

let fixtureRoot = '';
let receipts = '';
let workers = '';
let output = '';
let engine = '';

async function writeZip(directory: string, archive: string, members: readonly string[]): Promise<void> {
	const result = spawnSync('zip', ['-q', '-r', archive, ...members], { cwd: directory, encoding: 'utf8', timeout: 10_000 });
	if (result.status !== 0 || result.error) throw new Error(`Could not create synthetic archive: ${result.stderr}`);
}
async function artifact(path: string, bytes: Buffer) {
	await writeFile(path, bytes);
	return { file: basename(path), bytes: bytes.length, sha256: hash(bytes) };
}

beforeEach(async () => {
	fixtureRoot = await mkdtemp(join(tmpdir(), 'yampdf-sdk-proof-'));
	receipts = join(fixtureRoot, 'receipts');
	workers = join(fixtureRoot, 'workers');
	output = join(fixtureRoot, 'output');
	engine = join(fixtureRoot, 'engine');
	await Promise.all([mkdir(receipts), mkdir(workers), writeFile(engine, 'synthetic pinned engine')]);
	await chmod(engine, 0o700);
	const workerAssets = await Promise.all(nativePlatformTargets().map(async (entry) => {
		const bytes = Buffer.from(`synthetic worker ${entry.id}`);
		const filename = workerAssetFilename(entry.id);
		await writeFile(join(workers, filename), bytes, { mode: 0o700 });
		return { target: entry.id, filename, bytes: bytes.length, sha256: hash(bytes) };
	}));
	const manifest = { schemaVersion: 1, releaseTag: 'v0.1.0', revision: commit, coreVersion, assets: workerAssets };
	await writeFile(join(workers, 'worker-assets.json'), JSON.stringify(manifest));
	await writeFile(join(workers, 'worker-builds.json'), JSON.stringify(workerAssets.map((entry) => ({
		...entry, revision: commit, coreVersion, inspectionPages: 1,
	}))));
	const noticeRoot = join(fixtureRoot, 'notices');
	await mkdir(noticeRoot);
	await writeFile(join(noticeRoot, 'LICENSE'), 'synthetic notice');
	execFileSync('tar', ['-czf', join(workers, 'worker-notices.tar.gz'), '-C', fixtureRoot, 'notices']);
	const workerFiles = ['worker-assets.json', 'worker-builds.json', 'worker-notices.tar.gz', ...workerAssets.map(({ filename }) => filename)];
	const sums = await Promise.all(workerFiles.map(async (name) => `${hash(await readFile(join(workers, name)))}  ${name}\n`));
	await writeFile(join(workers, 'SHA256SUMS'), sums.join(''));

	const work = join(fixtureRoot, 'archive-input');
	await mkdir(join(work, 'package/dist'), { recursive: true });
	await writeFile(join(work, 'package/package.json'), JSON.stringify({ name: 'yampdf', version: '0.1.0' }));
	await writeFile(join(work, 'package/dist/index.cjs'), 'module.exports = {};');
	await writeFile(join(work, 'package/dist/worker-assets.json'), JSON.stringify(manifest));
	const tsArchive = join(receipts, 'ts/yampdf-0.1.0.tgz');
	await mkdir(join(receipts, 'ts'), { recursive: true });
	execFileSync('tar', ['-czf', tsArchive, '-C', work, 'package']);
	const pyRoot = join(work, 'python');
	await mkdir(join(pyRoot, 'yampdf'), { recursive: true });
	await mkdir(join(pyRoot, 'yampdf-0.1.0.dist-info'), { recursive: true });
	await writeFile(join(pyRoot, 'yampdf/__init__.py'), 'def render_job(job): return b""');
	await writeFile(join(pyRoot, 'yampdf-0.1.0.dist-info/METADATA'), 'Metadata-Version: 2.1\nName: yampdf\nVersion: 0.1.0\n');
	const pyArchive = join(receipts, 'python/yampdf-0.1.0-py3-none-any.whl');
	await mkdir(join(receipts, 'python'), { recursive: true });
	await writeZip(pyRoot, pyArchive, ['yampdf', 'yampdf-0.1.0.dist-info']);
	const phpRoot = join(work, 'php');
	await mkdir(join(phpRoot, 'src'), { recursive: true });
	await writeFile(join(phpRoot, 'composer.json'), JSON.stringify({ name: 'yampdf/yampdf', version: '0.1.0' }));
	await writeFile(join(phpRoot, 'src/functions.php'), '<?php function renderJob($job) { return ""; }');
	const phpArchive = join(receipts, 'php/yampdf-0.1.0.zip');
	await mkdir(join(receipts, 'php'), { recursive: true });
	await writeZip(phpRoot, phpArchive, ['composer.json', 'src']);
	const dotnetRoot = join(work, 'dotnet');
	await mkdir(join(dotnetRoot, 'lib/net8.0'), { recursive: true });
	await writeFile(join(dotnetRoot, 'YamPdf.nuspec'), '<package><metadata><id>YamPdf</id><version>0.1.0</version></metadata></package>');
	await writeFile(join(dotnetRoot, 'lib/net8.0/YamPdf.dll'), 'synthetic NuGet assembly');
	const dotnetArchive = join(receipts, 'dotnet/YamPdf.0.1.0.nupkg');
	await mkdir(join(receipts, 'dotnet'));
	await writeZip(dotnetRoot, dotnetArchive, ['YamPdf.nuspec', 'lib']);
	for (const [component, path] of [['ts', tsArchive], ['python', pyArchive], ['php', phpArchive], ['dotnet', dotnetArchive]] as const) {
		const item = await artifact(path, await readFile(path));
		await writeFile(join(receipts, component, 'receipt.json'), JSON.stringify({ schemaVersion: 1, component, commit, version: '0.1.0',
			artifacts: [item], consumers: [{ platform: fixtureTarget.id, archives: [item.sha256] }], }));
		await writeFile(join(receipts, component, 'provenance.json'), JSON.stringify({ schemaVersion: 1, component,
			tag: `${component}/v0.1.0`, pullRequest: 1, commit, version: '0.1.0', certifiedCandidate: commit }));
	}
});

afterEach(async () => { await rm(fixtureRoot, { recursive: true, force: true }); });

function syntheticServices(): SdkProofServices {
	return {
		verifyEngine: (path) => ({ version: '1.2.3', sha256: hash(readFileSync(path)) }),
		observeRuntimes: () => ({
		node: { runtimeVersion: '24.0.0', architecture: fixtureTarget.cpu === 'x64' ? 'x64' : 'arm64', system: 'linux' },
		python: { runtimeVersion: '3.12.0', architecture: fixtureTarget.cpu === 'x64' ? 'x86_64' : 'aarch64', system: 'linux' },
		php: { runtimeVersion: '8.4.0', architecture: fixtureTarget.cpu === 'x64' ? 'x86_64' : 'aarch64', system: 'linux' },
		}),
		verifyCandidateReceipt: async (directory, identity, value) => {
			const receipt = JSON.parse(await readFile(join(directory, 'receipt.json'), 'utf8')) as {
				component: typeof identity.component; commit: string; version: string; artifacts: Array<{ file: string; bytes: number; sha256: string }>;
			};
			if (receipt.component !== identity.component || receipt.commit !== commit || receipt.version !== identity.version
				|| receipt.artifacts.length !== 1 || JSON.stringify(receipt) !== JSON.stringify(value)) throw new Error('Synthetic receipt identity mismatch');
			const current = receipt.artifacts[0]!;
			const path = join(directory, current.file);
			const bytes = await readFile(path);
			if (bytes.length !== current.bytes || hash(bytes) !== current.sha256) throw new Error('Synthetic receipt digest mismatch');
			return receipt as never;
		},
		installDotnet: async (archive, version, destination, revision) => {
			expect(revision).toBe(commit);
			expect(version).toBe('0.1.0');
			await mkdir(destination);
			const assembly = execFileSync('unzip', ['-p', archive, 'lib/net8.0/YamPdf.dll']);
			for (const name of DOTNET_SDK_FILES) {
				await writeFile(join(destination, name), name === 'YamPdf.dll' ? assembly : `synthetic ${name}`);
			}
			return {
				provenance: { archivePath: archive, archiveSha256: hash(await readFile(archive)),
					launcherSha256: hash(await readFile(join(destination, DOTNET_SDK_LAUNCHER))), toolboxImageId: dotnetImage },
				runtime: dotnetRuntime,
			};
		},
		verifyTaggedProvenance: () => undefined,
		verifyManifestIdentity: (manifest, revision) => {
			if (manifest.revision !== revision || manifest.coreVersion !== coreVersion) throw new Error('Synthetic worker manifest identity mismatch');
		},
	};
}

function input(outputPath = output) {
	return { receipts, workerBundle: workers, enginePath: engine, output: outputPath, repositoryRoot: root };
}

test('builds package and Preview proof manifests from one verified, mutually consistent fixture', async () => {
	const result = await buildSdkProof(input(), syntheticServices());
	expect(result.plan.installations.ts.version).toBe('0.1.0');
	expect(result.plan.installations.python.revision).toBe(commit);
	expect(result.preview.installations.php.sha256).toMatch(/^[a-f0-9]{64}$/u);
	expect(result.plan.worker.sha256).toBe(result.preview.worker.sha256);
	expect(result.plan.worker.releaseTag).toBe('v0.1.0');
	expect(result.preview.observedRuntimes.node.runtimeVersion).toBe('24.0.0');
	const savedPlan = JSON.parse(await readFile(join(output, 'plan.json'), 'utf8')) as typeof result.plan;
	const savedPreview = JSON.parse(await readFile(join(output, 'preview-publication.json'), 'utf8')) as typeof result.preview;
	await previewSdkExecution(root, join(output, 'preview-publication.json'));
	expect(savedPlan.worker).toEqual(savedPreview.worker);
	expect(savedPlan.engine).toEqual(savedPreview.engine);
	expect(savedPlan.observedRuntimes).toEqual(savedPreview.observedRuntimes);
	const installedDotnet = savedPlan.installations.dotnet!;
	expect(installedDotnet.dotnet).toMatchObject({
		archivePath: installedDotnet.archive.path,
		archiveSha256: installedDotnet.archive.sha256,
		launcherSha256: hash(await readFile(join(installedDotnet.directory, DOTNET_SDK_LAUNCHER))),
		toolboxImageId: dotnetImage,
	});
	expect(await readFile(join(installedDotnet.directory, 'YamPdf.dll'), 'utf8')).toBe('synthetic NuGet assembly');
	expect(savedPreview.observedRuntimes.dotnet).toEqual(dotnetRuntime);
	expect(savedPlan.installations.ts.directory).toBe(savedPreview.installations.ts.directory);
	const stagedArchive = savedPlan.installations.ts.archive.path;
	expect(hash(await readFile(stagedArchive))).toBe(savedPlan.installations.ts.archive.sha256);
	expect((await readFile(join(output, 'provenance/ts/receipt.json'), 'utf8')).length).toBeGreaterThan(0);
});

test('rejects package version, worker architecture, digest and missing evidence mismatches', async () => {
	const services = syntheticServices();
	const tsArchive = join(receipts, 'ts/yampdf-0.1.0.tgz');
	const changedTar = join(fixtureRoot, 'bad-version.tgz');
	const badPackage = join(fixtureRoot, 'bad-package');
	await mkdir(join(badPackage, 'package/dist'), { recursive: true });
	await writeFile(join(badPackage, 'package/package.json'), JSON.stringify({ name: 'yampdf', version: '9.9.9' }));
	await writeFile(join(badPackage, 'package/dist/index.cjs'), 'module.exports = {};');
	await writeFile(join(badPackage, 'package/dist/worker-assets.json'), await readFile(join(fixtureRoot, 'archive-input/package/dist/worker-assets.json')));
	const result = spawnSync('tar', ['-czf', changedTar, '-C', badPackage, 'package']);
	expect(result.status).toBe(0);
	const receiptPath = join(receipts, 'ts/receipt.json');
	const previousReceipt = await readFile(receiptPath, 'utf8');
	const originalTarBytes = await readFile(tsArchive);
	const currentReceipt = JSON.parse(previousReceipt) as { artifacts: Array<{ file: string; bytes: number; sha256: string }> };
	const stagedBad = join(receipts, 'ts/bad.tgz');
	await writeFile(stagedBad, await readFile(changedTar));
	currentReceipt.artifacts[0] = { file: 'bad.tgz', bytes: (await readFile(stagedBad)).length, sha256: hash(await readFile(stagedBad)) };
	await writeFile(receiptPath, JSON.stringify(currentReceipt));
	await expect(buildSdkProof(input(), services)).rejects.toThrow('npm package identity');
	await writeFile(receiptPath, previousReceipt);
	await writeFile(tsArchive, Buffer.alloc((await readFile(tsArchive)).length, 65));
	await expect(buildSdkProof(input(), services)).rejects.toThrow('Synthetic receipt digest mismatch');
	await writeFile(tsArchive, originalTarBytes);

	const workerReceiptPath = join(workers, 'worker-builds.json');
	const buildReceipts = JSON.parse(await readFile(workerReceiptPath, 'utf8')) as Array<Record<string, unknown>>;
	const validBuildReceipts = JSON.stringify(buildReceipts);
	buildReceipts.find((entry) => entry.target === fixtureTarget.id)!.target = `${fixtureTarget.id}-wrong-architecture`;
	await writeFile(workerReceiptPath, JSON.stringify(buildReceipts));
	await expect(buildSdkProof(input(), services)).rejects.toThrow('Worker build evidence does not match');
	await writeFile(workerReceiptPath, validBuildReceipts);
	const binary = join(workers, workerAssetFilename(fixtureTarget.id));
	const exactWorker = await readFile(binary);
	await writeFile(binary, Buffer.alloc(exactWorker.length, 1));
	await expect(buildSdkProof(input(), services)).rejects.toThrow('Worker release checksum mismatch');
	await writeFile(binary, exactWorker);
	await rm(join(workers, 'worker-builds.json'));
	await expect(buildSdkProof(input(), services)).rejects.toThrow('Invalid or missing worker build receipts');
	await writeFile(workerReceiptPath, validBuildReceipts);
	const pythonProvenancePath = join(receipts, 'python/provenance.json');
	const validPythonProvenance = await readFile(pythonProvenancePath, 'utf8');
	await writeFile(pythonProvenancePath, JSON.stringify({ ...JSON.parse(validPythonProvenance), pullRequest: 2 }));
	await expect(buildSdkProof(input(), services)).rejects.toThrow('share one promotion PR');
	await writeFile(pythonProvenancePath, validPythonProvenance);
	await rm(join(receipts, 'php/receipt.json'));
	await expect(buildSdkProof(input(), services)).rejects.toThrow();
	await writeFile(receiptPath, previousReceipt);
});

test('requires a valid .NET receipt when the candidate declares installed .NET', async () => {
	const services = syntheticServices();
	const receiptPath = join(receipts, 'dotnet/receipt.json');
	const original = await readFile(receiptPath, 'utf8');
	await rm(receiptPath);
	await expect(buildSdkProof(input(), services)).rejects.toThrow('Invalid or missing dotnet receipt');
	expect(await Bun.file(join(output, 'plan.json')).exists()).toBe(false);
	const mismatch = { ...JSON.parse(original), version: '0.1.1' };
	await writeFile(receiptPath, JSON.stringify(mismatch));
	await expect(buildSdkProof(input(), services)).rejects.toThrow('dotnet registry receipt differs from its certified candidate provenance');
	expect(await Bun.file(join(output, 'plan.json')).exists()).toBe(false);
});

test('refuses idempotent overwrite and stale or partial output directories', async () => {
	await buildSdkProof(input(), syntheticServices());
	await expect(buildSdkProof(input(), syntheticServices())).rejects.toThrow('Proof output or a stale partial output already exists');
	const next = join(fixtureRoot, 'fresh-output');
	await mkdir(join(fixtureRoot, '.fresh-output.partial-stale'));
	await expect(buildSdkProof(input(next), syntheticServices())).rejects.toThrow('Proof output or a stale partial output already exists');
});

test('stages a project rehearsal without registry-publishing provenance', async () => {
	const request = { ...input(), projectRelease: { tag: 'v0.1.0', pullRequest: 1 } };
	const services: SdkProofServices = {
		...syntheticServices(),
		verifyProjectRelease: (project) => ({ ...project, kind: 'preview-project-rehearsal',
			commit, certifiedCandidate: 'a'.repeat(40), versions: { ts: '0.1.0', python: '0.1.0', php: '0.1.0' } }),
		verifyTaggedProvenance: () => { throw new Error('Registry provenance must not be used in a project rehearsal'); },
	};
	const file = join(receipts, 'php/receipt.json');
	const original = await readFile(file, 'utf8');
	await rm(join(receipts, 'php/provenance.json'));
	await expect(buildSdkProof(input(), services)).rejects.toThrow();
	await writeFile(file, JSON.stringify({ ...JSON.parse(original), commit: 'b'.repeat(40) }));
	await expect(buildSdkProof(request, services)).rejects.toThrow('certified project rehearsal revision or ledger version');
	await writeFile(file, JSON.stringify({ ...JSON.parse(original), version: '0.1.1' }));
	await expect(buildSdkProof(request, services)).rejects.toThrow('certified project rehearsal revision or ledger version');
	await writeFile(file, original);
	const result = await buildSdkProof(request, services);
	const evidence = await readFile(join(output, 'project-rehearsal.json'), 'utf8').then(JSON.parse);
	expect(evidence.kind).toBe('preview-project-rehearsal');
	expect(evidence.installations).toEqual(result.plan.installations);
	expect(evidence.installations.dotnet).toBeUndefined();
	expect(result.preview.observedRuntimes.dotnet).toBeUndefined();
	expect(evidence.worker).toEqual(result.plan.worker);
	expect(await Bun.file(join(output, 'rehearsal-receipts/php/receipt.json')).exists()).toBe(true);
	expect(await Bun.file(join(output, 'provenance/php/provenance.json')).exists()).toBe(false);
});

test('keeps the managed Chromium support files and distinguishes archive and executable hashes', async () => {
	const directory = join(fixtureRoot, 'chromium');
	const browserPath = join(directory, 'chrome-headless-shell');
	const executable = Buffer.from('synthetic pinned browser executable');
	const archiveSha256 = 'f'.repeat(64);
	await mkdir(directory);
	await writeFile(browserPath, executable, { mode: 0o700 });
	for (const file of ['headless_command_resources.pak', 'headless_lib_data.pak', 'headless_lib_strings.pak', 'icudtl.dat', 'v8_context_snapshot.bin']) {
		await writeFile(join(directory, file), 'synthetic browser companion');
	}
	for (const file of ['hyphen-data/en.hyb', 'locales/en-US.pak']) {
		await mkdir(join(directory, file.split('/')[0]!), { recursive: true });
		await writeFile(join(directory, file), 'synthetic browser companion');
	}
	const services: SdkProofServices = {
		...syntheticServices(),
		verifyEngine: () => ({ version: '1.2.3', sha256: hash(executable), archiveSha256 }),
	};
	const result = await buildSdkProof({ ...input(), enginePath: browserPath }, services);
	expect(result.plan.engine).toMatchObject({ sha256: hash(executable), archiveSha256 });
	expect(await readFile(join(output, 'engine/icudtl.dat'), 'utf8')).toBe('synthetic browser companion');
});
