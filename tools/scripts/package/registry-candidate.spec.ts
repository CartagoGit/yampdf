import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SURFACES } from '../ci/certification.script.ts';
import { nativePlatformTargets } from '../../../libs/native/platform-package.service.ts';
import { workerAssetFilename } from '../../../libs/native/worker-assets.service.ts';
import type { CommandRunner } from '../release/release.script.ts';
import { formatManifestVersion, parseVersion } from '../release/engine/version.helper.ts';
import registry from '../../../releases/components.json';
import support from '../../../docs/planning/support-matrix.json';
import { verifyRegistryCandidateProvenance } from './registry-candidate-provenance.script.ts';
import { hasPackageSourceLink, packageSourceUrl, projectPackageReadme, projectPythonPackageManifest, verifyPythonPackageMetadata } from './package-source-link.service.ts';
import { mavenArchiveTimestamp, mavenBundleLayout, planRegistryReleaseAssets, prepareMavenBundle, previewExactWorkerInput, projectMavenCandidatePom, stagePreviewExactWorker, verifyRegistryReceipt } from './registry-candidate.script.ts';

const identity = { component: 'ts', commit: 'a'.repeat(40), version: '0.19.0-alpha.1' };
const sdk = Buffer.from('synthetic SDK archive');
const worker = Buffer.from('synthetic native archive');
const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const sdkArchive = { file: 'sdk.tgz', bytes: sdk.length, sha256: sha256(sdk) };
const workerArchive = { file: 'worker.tgz', bytes: worker.length, sha256: sha256(worker) };

test('reusing the npm engine preserves attached workers and offline candidate verification', () => {
	const workflow = Bun.YAML.parse(readFileSync(new URL('../../../.github/workflows/registry-candidate.yml', import.meta.url), 'utf8')) as {
		jobs: Record<string, { steps: { run?: string }[] }>;
	};
	const run = workflow.jobs['stage-candidate']?.steps.find(step => step.run?.includes('--worker-engine-artifact='))?.run ?? '';
	const download = run.indexOf(`gh release download "$tag" --dir "$worker_inputs" --pattern 'worker-assets.json' --pattern 'yampdf-worker-*'`);
	const staged = run.indexOf('bun tools/scripts/package/prepare-preview-npm-candidate.script.ts');
	const cold = run.indexOf('bun tools/scripts/package/prepare-npm-candidate.script.ts');
	const offline = run.search(/docker run "\$\{docker_args\[@\]\}" --network none yampdf-toolbox \\\n\s+bun tools\/scripts\/package\/registry-candidate\.script\.ts "--verify-component=\$component"/);
	expect(download).toBeGreaterThan(-1);
	expect(staged).toBeGreaterThan(download);
	expect(cold).toBeGreaterThan(staged);
	expect(offline).toBeGreaterThan(cold);
	for (const start of [staged, cold]) {
		expect(run.slice(start - 200, start)).toContain('env -u GH_TOKEN YAMPDF_RELEASE_WORKER_DIR="$worker_inputs"');
	}
	expect(run).toContain('"--worker-engine-artifact=$RUNNER_TEMP/npm-engine-manager" "$commit" "$tag" "$NPM_TS_TAG" "$NPM_PROMOTION"');
});

test('the certified workspace is seeded by the real shell path before offline candidate packaging', () => {
	const workflow = Bun.YAML.parse(readFileSync(new URL('../../../.github/workflows/registry-candidate.yml', import.meta.url), 'utf8')) as {
		jobs: Record<string, { steps: { run?: string }[] }>;
	};
	const run = workflow.jobs['stage-candidate']!.steps.find((step) => step.run?.includes('docker_args=('))?.run ?? '';
	const start = run.indexOf('docker_args=(');
	const end = run.indexOf('if [[ "$python_worker_release" == true ]]; then', start);
	expect(start).toBeGreaterThan(-1);
	expect(end).toBeGreaterThan(start);
	expect(end).toBeLessThan(run.indexOf('--network none'));
	const seed = run.slice(start, end);
	const fixture = [
		'candidate=/certified seed=/local-seed component="$1" python_worker_release="$2"',
		'export YAMPDF_MAVEN_LOCAL_REPOSITORY=/dependency-seed/maven',
		'docker() {',
		'  [[ " $* " == *" -v /certified:/work "* && " $* " == *" -w /work "* ]] || return 21',
		'  while [[ "$1" != yampdf-toolbox ]]; do shift; done',
		'  shift',
		'  "$@"',
		'}',
		'bun() { [[ "$*" == "install --frozen-lockfile" ]] && printf "%s\\n" bun; }',
		'cargo() { [[ "$*" == "fetch --locked --manifest-path product/yampdf/core/Cargo.toml" ]] && printf "%s\\n" cargo; }',
		'mvn() { [[ "$*" == *"product/yampdf/bindings/java/pom.xml install" ]] && printf "%s\\n" maven; }',
		'git() { [[ "$*" == "-C /certified diff --quiet HEAD --" ]] && printf "%s\\n" exact; }',
		'export -f bun cargo mvn',
		seed,
	].join('\n');
	for (const [component, managedPython, expected] of [
		['core', 'false', ['bun', 'cargo', 'exact']],
		['dotnet', 'false', ['bun', 'cargo', 'exact']],
		['go', 'false', ['bun', 'cargo', 'exact']],
		['java', 'false', ['bun', 'cargo', 'maven', 'exact']],
		['python', 'true', ['bun', 'exact']],
		['python', 'false', ['bun', 'cargo', 'exact']],
		['ts', 'false', ['cargo', 'exact']],
	] as const) {
		const result = spawnSync('bash', ['-euc', fixture, 'seed-test', component, managedPython], { encoding: 'utf8' });
		expect(result.status, result.stderr).toBe(0);
		expect(result.stdout.trim().split('\n')).toEqual([...expected]);
	}
});

function receipt() {
	return {
		schemaVersion: 1 as const,
		...identity,
		artifacts: [sdkArchive, workerArchive],
		consumers: [{ platform: 'linux-x64-gnu', archives: [sdkArchive.sha256, workerArchive.sha256] }],
	};
}

describe('local registry candidate evidence', () => {
	let directory: string;

	beforeEach(async () => {
		directory = await mkdtemp(join(tmpdir(), 'yampdf-registry-receipt-'));
		await Promise.all([
			writeFile(join(directory, sdkArchive.file), sdk),
			writeFile(join(directory, workerArchive.file), worker),
		]);
	});

	afterEach(async () => {
		await rm(directory, { recursive: true, force: true });
	});

	test('verifies exact archive bytes and the named clean consumer target', async () => {
		expect(await verifyRegistryReceipt(directory, identity, receipt(), ['linux-x64-gnu'])).toEqual(receipt());
	});

	test('preserves the injected Preview worker evidence in a private Composer receipt', async () => {
		const base = receipt();
		const previewWorker = { releaseTag: 'v0.60.0', manifestSha256: sha256(sdk), workerSha256: sha256(worker), workerBytes: worker.length };
		const withWorker = { ...base, component: 'php', consumers: [{
			...base.consumers[0]!, platform: 'linux-x64-glibc', previewWorker,
		}] };
		await expect(verifyRegistryReceipt(directory, { ...identity, component: 'php' }, withWorker)).resolves.toEqual(withWorker);
		await expect(verifyRegistryReceipt(directory, identity, { ...withWorker, component: identity.component }))
			.rejects.toThrow('Unexpected packaged Preview worker');
	});

	test.each([
		{ ...identity, component: 'python' },
		{ ...identity, commit: 'b'.repeat(40) },
		{ ...identity, version: '0.19.0-alpha.2' },
	])('rejects a receipt for a conflicting identity', async (other) => {
		await expect(verifyRegistryReceipt(directory, other, receipt())).rejects.toThrow('identity mismatch');
	});

	test.each([
		['0.11.0', '0.11.0'],
		['0.11.0-alpha.1', '0.11.0a1'],
		['0.11.0-beta.2', '0.11.0b2'],
	])('keeps canonical Python receipt version %s separate from installed version %s', async (version, installedVersion) => {
		const expected = { ...identity, component: 'python', version };
		const candidate = { ...receipt(), ...expected };
		expect(formatManifestVersion(parseVersion(version), 'python')).toBe(installedVersion);
		expect((await verifyRegistryReceipt(directory, expected, candidate)).version).toBe(version);
		if (version !== installedVersion) {
			await expect(verifyRegistryReceipt(directory, expected, { ...candidate, version: installedVersion })).rejects.toThrow();
		}
	});

	test('rejects byte substitutions even if the size is unchanged', async () => {
		await writeFile(join(directory, workerArchive.file), Buffer.alloc(worker.length, 32));
		await expect(verifyRegistryReceipt(directory, identity, receipt())).rejects.toThrow('hash mismatch');
	});

	test('requires the receipt and every artifact to be covered', async () => {
		await expect(verifyRegistryReceipt(directory, identity, { ...receipt(), consumers: [] })).rejects.toThrow('Missing');
		const partial = { ...receipt(), consumers: [{ platform: 'linux-x64-gnu', archives: [sdkArchive.sha256] }] };
		await expect(verifyRegistryReceipt(directory, identity, partial)).rejects.toThrow('Missing consumer proof');
		await expect(verifyRegistryReceipt(directory, identity, receipt(), ['win32-x64'])).rejects.toThrow('win32-x64');
	});

	test.each([
		['go', support.runtimeVersions.go.tested.map((version) => `go${version}`), 'go1.1.0'],
		['dotnet', support.runtimeVersions.dotnet.tested.map((version) => `.NET ${version}`), '.NET 1.0.0'],
	] as const)('requires the catalog runtime proofs on the same %s archives', async (component, runtimes, unrelatedRuntime) => {
		const expected = { ...identity, component };
		const candidate = { ...receipt(), ...expected };
		const consumer = { ...candidate.consumers[0]!, runtimes };
		const verify = (proof: typeof consumer) => verifyRegistryReceipt(directory, expected, { ...candidate, consumers: [proof] });

		await expect(verify(consumer)).resolves.toMatchObject({ consumers: [consumer] });
		await expect(verify({ ...consumer, runtimes: runtimes.slice(1) })).rejects.toThrow('Missing expected runtime proofs');
		await expect(verify({ ...consumer, runtimes: [unrelatedRuntime, ...runtimes.slice(1)] })).rejects.toThrow('Missing expected runtime proofs');
		await expect(verify({ ...consumer, archives: consumer.archives.slice(1) })).rejects.toThrow('Missing expected runtime proofs');
	});

	test.each([
		['go', ['v0.1.9.info', 'v0.1.9.mod', 'v0.1.9.zip'], support.runtimeVersions.go.tested.map((version) => `go${version}`)],
		['dotnet', ['YamPdf.0.1.9.nupkg'], support.runtimeVersions.dotnet.tested.map((version) => `.NET ${version}`)],
	] as const)('rejects mismatched %s archive measurements in any clean consumer', async (component, files, runtimes) => {
		const expected = { ...identity, component, version: '0.1.9' };
		const version = `v${expected.version}`;
		const time = '2026-12-13T09:28:49Z';
		const ref = `refs/tags/product/yampdf/bindings/go/${version}`;
		const info = { Version: version, Time: time, Origin: { Hash: identity.commit, Ref: ref } };
		const infoBytes = Buffer.from(JSON.stringify(info));
		const storedInfo = Buffer.from(JSON.stringify({ ...info, Origin: { Ref: ref, Hash: identity.commit } }));
		const artifacts = await Promise.all(files.map(async (file) => {
			const bytes = file.endsWith('.info') ? infoBytes : Buffer.from(`synthetic archive ${file}`);
			await writeFile(join(directory, file), bytes);
			return { file, bytes: bytes.length, sha256: sha256(bytes) };
		}));
		const archives = artifacts.map(({ sha256 }) => sha256);
		const payloads = artifacts.filter(({ file }) => !file.endsWith('.info')).map(({ sha256 }) => sha256);
		const goModuleInfo = { version, time, servedSha256: sha256(infoBytes), storedSha256: sha256(storedInfo) };
		const runtimeArchives = runtimes.map((runtime) => ({
			runtime, archives: payloads, ...(component === 'go' && { goModuleInfo }),
		}));
		const candidate = { ...receipt(), ...expected, artifacts };
		const consumer = { platform: 'linux-x64-glibc', runtimes, archives };
		const verify = (measurements: typeof runtimeArchives) =>
			verifyRegistryReceipt(directory, expected, { ...candidate, consumers: [{ ...consumer, runtimeArchives: measurements }] });

		await expect(verify(runtimeArchives)).resolves.toMatchObject({ consumers: [{ ...consumer, runtimeArchives }] });
		await expect(verifyRegistryReceipt(directory, expected, { ...candidate, consumers: [consumer] }))
			.resolves.toMatchObject({ consumers: [consumer] });
		await expect(verify(runtimeArchives.slice(1))).rejects.toThrow('Missing or duplicate runtime archive measurements');
		await expect(verify([runtimeArchives[1]!, ...runtimeArchives.slice(1)]))
			.rejects.toThrow('Missing or duplicate runtime archive measurements');
		for (const runtime of runtimes) {
			const wrongDigest = runtimeArchives.map((item) => item.runtime === runtime
				? { ...item, archives: ['9'.repeat(64), ...payloads.slice(1)] }
				: item);
			await expect(verify(wrongDigest)).rejects.toThrow(`Archive digest mismatch for consumer runtime ${runtime}`);
		}
		if (component === 'go') {
			const [first, ...others] = runtimeArchives;
			expect(goModuleInfo.storedSha256).not.toBe(goModuleInfo.servedSha256);
			for (const badInfo of [
				{ ...goModuleInfo, servedSha256: '9'.repeat(64) },
				{ ...goModuleInfo, version: 'v0.1.8' },
				{ ...goModuleInfo, time: '2026-12-14T09:28:49Z' },
			]) {
				await expect(verify([{ ...first!, goModuleInfo: badInfo }, ...others])).rejects.toThrow('Go module info proof mismatch');
			}
		}
	});

	test('rejects consumer references to archives that are absent from the receipt', async () => {
		const unrelated = { ...receipt(), consumers: [{ platform: 'linux-x64-gnu', archives: ['9'.repeat(64)] }] };
		await expect(verifyRegistryReceipt(directory, identity, unrelated)).rejects.toThrow('unlisted archive');
	});

	test('rejects archive paths outside the candidate directory', async () => {
		const outside = await mkdtemp(join(tmpdir(), 'yampdf-registry-outside-'));
		try {
			const outsideFile = join(outside, 'outside.tgz');
			await writeFile(outsideFile, sdk);
			await symlink(outsideFile, join(directory, 'elsewhere.tgz'), 'file');
			await expect(verifyRegistryReceipt(directory, identity, {
				...receipt(), artifacts: [{ ...sdkArchive, file: 'elsewhere.tgz' }],
			})).rejects.toThrow('leaves the candidate directory');
		} finally {
			await rm(outside, { recursive: true, force: true });
		}
	});

	test('rejects excessive receipt entries before reading any archive', async () => {
		await expect(verifyRegistryReceipt(directory, identity, {
			...receipt(), artifacts: Array.from({ length: 65 }, () => sdkArchive),
		})).rejects.toThrow('excessive registry receipt entries');
	});

	for (const group of ['io.yampdf', 'io.github.cartagogit']) test.skipIf(['jar', 'unzip', 'gpg', 'gpgv', 'gpgconf'].some((tool) => !Bun.which(tool)))(
		`verifies the Maven rehearsal bundle for ${group} and rejects missing classifiers, corrupt checksums and wrong signatures`,
		async () => {
			const java = { ...identity, component: 'java' };
			const packageName = `${group}:yampdf-java`;
			const { files, coordinate } = mavenBundleLayout(java.version, packageName);
			const pom = `<project><groupId>${group}</groupId><artifactId>yampdf-java</artifactId><version>${java.version}</version></project>`;
			for (const file of files) await writeFile(join(directory, file), file.endsWith('.pom') ? pom : `fixture for ${file}`);
			const [bundle, keyring] = await prepareMavenBundle(directory, directory, java.version, packageName);
			const createReceipt = async (names: readonly string[], used: readonly string[] = files.slice(0, 2)) => {
				const artifacts = await Promise.all(names.map(async (file) => {
					const bytes = await readFile(join(directory, file));
					return { file, bytes: bytes.length, sha256: sha256(bytes) };
				}));
				return { ...java, schemaVersion: 1, artifacts, consumers: [{ platform: 'linux-x64-glibc',
					archives: artifacts.filter(({ file }) => used.includes(file)).map(({ sha256 }) => sha256) }] };
			};
			const names = [...files, bundle, keyring];
			const receipt = await createReceipt(names);
			const verified = await verifyRegistryReceipt(directory, java, receipt);
			expect(verified.artifacts).toHaveLength(6);
			expect(verified.consumers[0]?.archives).toHaveLength(2);
			const tag = `java/v${java.version}`;
			await writeFile(join(directory, 'provenance.json'), JSON.stringify({
				schemaVersion: 1, ...java, tag, pullRequest: 50, certifiedCandidate: 'b'.repeat(40),
			}));
			await writeFile(join(directory, 'receipt.json'), JSON.stringify(receipt));
			const plan = await planRegistryReleaseAssets(directory, { ...java, tag, promotion: 50 });
			expect(plan.assets.map(({ name }) => name)).toEqual(files.flatMap((file) => [file, `${file}.sha256`]));
			await expect(verifyRegistryReceipt(directory, java, await createReceipt(names, [files[0], bundle])))
				.rejects.toThrow('claimed a bundle-only artifact');
			await expect(verifyRegistryReceipt(directory, java, await createReceipt(names, [files[0]])))
				.rejects.toThrow('Missing consumer proof');
			await expect(verifyRegistryReceipt(directory, java, await createReceipt(names.filter((file) => file !== files[2]))))
				.rejects.toThrow('Missing or unexpected Maven Central rehearsal artifacts');

			const entry = `${coordinate}/${files[0]}`;
			const staged = join(directory, 'central-bundle');
			const update = (suffix: string) => execFileSync('jar', ['--update', '--file', join(directory, bundle), entry + suffix], { cwd: staged });
			const checksumPath = join(staged, entry + '.md5');
			const checksum = await readFile(checksumPath);
			await writeFile(checksumPath, '0'.repeat(32));
			update('.md5');
			await expect(verifyRegistryReceipt(directory, java, await createReceipt(names))).rejects.toThrow('Invalid Maven bundle checksum');

			await writeFile(checksumPath, checksum);
			update('.md5');
			await writeFile(join(staged, entry + '.asc'), await readFile(join(staged, `${coordinate}/${files[1]}.asc`)));
			update('.asc');
			await expect(verifyRegistryReceipt(directory, java, await createReceipt(names))).rejects.toThrow('Invalid Maven rehearsal signature');
		}, 30_000,
	);
});

describe('hosted registry candidate provenance', () => {
	let directory: string;
	let promotion: { number: number; state: string; baseRefName: string; headRefName: string; headRefOid: string; mergeCommit: { oid: string } };
	const component = 'ts';
	const version = '0.19.0-alpha.1';
	const tag = `ts/v${version}`;
	const pullRequest = 42;
	const jobs = ['ci', 'gate'].map((name) => ({ name, conclusion: 'success' }));
	const args = (argv: readonly string[], flag: string) => argv[argv.indexOf(flag) + 1];
	const json = (value: unknown) => ({ status: 0, stdout: JSON.stringify(value), stderr: '' });

	function gitResult(argv: readonly string[]) {
		const result = spawnSync('git', ['-c', `core.hooksPath=${join(directory, 'no-hooks')}`,
			'-c', 'user.name=Registry fixture', '-c', 'user.email=fixture@example.invalid', ...argv], { cwd: directory, encoding: 'utf8' });
		return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? String(result.error ?? '') };
	}

	function git(...argv: string[]): string {
		const result = gitResult(argv);
		if (result.status !== 0) throw new Error(result.stderr);
		return result.stdout.trim();
	}

	const run: CommandRunner = (command, argv) => {
		if (command === 'git') return gitResult(argv);
		const event = args(argv, '--event');
		const successfulRun = { databaseId: event === 'pull_request' ? 101 : 102, attempt: 1,
			workflowName: 'pr', headBranch: 'develop', headSha: promotion.headRefOid,
			event, status: 'completed', conclusion: 'success' };
		if (argv[0] === 'pr' && argv[1] === 'view') return json(promotion);
		if (argv[0] === 'pr' && argv[1] === 'checks') return json(jobs.map(({ name }) =>
			({ name, state: 'SUCCESS', link: 'https://github.com/example/yampdf/actions/runs/101/job/1' })));
		if (argv[0] === 'run' && argv[1] === 'list') return json([successfulRun]);
		if (argv[0] === 'run' && argv[1] === 'view') return json({ ...successfulRun, event: 'push', jobs });
		if (argv[0] === 'run' && argv[1] === 'download') {
			writeFileSync(join(args(argv, '--dir')!, 'yampdf-certification.json'), JSON.stringify({
				candidateSha: promotion.headRefOid, covered: true,
				surfaces: SURFACES.filter(({ name }) => name !== 'docs').map(({ name }) => ({ name, covered: true })),
			}));
			return json(null);
		}
		throw new Error(`Unexpected ${command} command ${argv.join(' ')}`);
	};

	beforeEach(async () => {
		directory = await mkdtemp(join(tmpdir(), 'yampdf-registry-promotion-'));
		await mkdir(join(directory, 'releases'));
		await mkdir(join(directory, '.github/workflows'), { recursive: true });
		await writeFile(join(directory, '.github/workflows/pr.yml'), 'jobs:\n  gate: {}\n  ci:\n    needs: [gate]\n');
		await mkdir(join(directory, 'product/yampdf/bindings/ts'), { recursive: true });
		await writeFile(join(directory, 'releases/components.json'), JSON.stringify(registry));
		await writeFile(join(directory, 'releases/state.json'), JSON.stringify({ versions: { ts: version, core: '0.19.0' } }));
		await writeFile(join(directory, 'product/yampdf/bindings/ts/package.json'), JSON.stringify({ version }));
		git('init', '-b', 'main');
		git('add', '.');
		git('commit', '-m', 'Certified candidate');
		const headRefOid = git('rev-parse', 'HEAD');
		git('commit', '--allow-empty', '-m', 'Promote certified tree');
		const oid = git('rev-parse', 'HEAD');
		git('update-ref', 'refs/remotes/origin/main', oid);
		git('tag', '-a', tag, '-m', 'Certified package');
		promotion = { number: pullRequest, state: 'MERGED', baseRefName: 'main', headRefName: 'develop', headRefOid, mergeCommit: { oid } };
	});

	afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

	test('exact Preview input verifies the annotated tag, committed Core version, all build receipts and actual native bytes', async () => {
		const releaseTag = 'v0.60.0';
		const commit = promotion.mergeCommit.oid;
		const coreVersion = '0.19.0';
		git('tag', '-a', releaseTag, '-m', 'Certified project');
		git('tag', 'v0.59.0');
		const assetsDir = join(directory, 'release-workers');
		await mkdir(assetsDir);
		const bytes = Buffer.from('synthetic certified worker');
		const assets = nativePlatformTargets().map(({ id: target }) => ({
			target, filename: workerAssetFilename(target), bytes: bytes.length, sha256: sha256(bytes),
		}));
		const manifest = { schemaVersion: 1, releaseTag, revision: commit, coreVersion, assets };
		const buildReceipts = assets.map((asset) => ({ ...asset, revision: commit, coreVersion, inspectionPages: 1 }));
		const manifestPath = join(assetsDir, 'worker-assets.json');
		const buildsPath = join(assetsDir, 'worker-builds.json');
		const nativeWorker = join(assetsDir, workerAssetFilename('linux-x64-glibc'));
		const env = { YAMPDF_PREVIEW_EXACT_WORKER_TAG: releaseTag, YAMPDF_RELEASE_WORKER_DIR: assetsDir };
		await writeFile(manifestPath, JSON.stringify(manifest));
		await writeFile(buildsPath, JSON.stringify(buildReceipts));
		await writeFile(nativeWorker, bytes, { mode: 0o644 });
		const admitted = await previewExactWorkerInput(commit, env, directory);
		const linuxAsset = assets.find(({ target }) => target === 'linux-x64-glibc');
		if (!admitted || !linuxAsset) throw new Error('Expected the certified Linux worker in the fixture');
		expect(admitted).toEqual({
			worker: nativeWorker,
			asset: linuxAsset,
			proof: { releaseTag, manifestSha256: sha256(Buffer.from(JSON.stringify(manifest))), workerSha256: sha256(bytes), workerBytes: bytes.length },
		});
		const scratch = await mkdtemp(join(directory, 'owned-scratch-'));
		const staged = await stagePreviewExactWorker(admitted, scratch);
		expect(staged).toBe(join(scratch, 'preview-worker', workerAssetFilename('linux-x64-glibc')));
		expect(await readFile(staged)).toEqual(bytes);
		if (process.platform !== 'win32') {
			expect((await stat(staged)).mode & 0o777).toBe(0o700);
			expect((await stat(nativeWorker)).mode & 0o111).toBe(0);
		}
		await expect(stagePreviewExactWorker(admitted, scratch)).rejects.toThrow('EEXIST');
		await expect(previewExactWorkerInput(commit, {}, directory)).resolves.toBeUndefined();
		await expect(previewExactWorkerInput(commit, { ...env, YAMPDF_PREVIEW_EXACT_WORKER_TAG: '' }, directory)).rejects.toThrow('original exact release bundle');
		await expect(previewExactWorkerInput(commit, { ...env, YAMPDF_PREVIEW_ORIGINAL_WORKERS: assetsDir }, directory)).rejects.toThrow('original exact release bundle');
		await expect(previewExactWorkerInput(commit, { ...env, YAMPDF_PREVIEW_EXACT_WORKER_TAG: 'v0.59.0' }, directory)).rejects.toThrow('requested project release tag');
		for (const override of [{ revision: promotion.headRefOid }, { coreVersion: '0.18.0' }, { releaseTag: 'v0.59.0' }]) {
			const candidate = { ...manifest, ...override };
			await writeFile(manifestPath, JSON.stringify(candidate));
			await expect(previewExactWorkerInput(commit, { ...env, YAMPDF_PREVIEW_EXACT_WORKER_TAG: candidate.releaseTag }, directory))
				.rejects.toThrow('match the exact annotated release, source revision and core version');
		}
		await writeFile(manifestPath, JSON.stringify(manifest));
		await writeFile(buildsPath, JSON.stringify(buildReceipts.map((receipt) => ({ ...receipt, revision: promotion.headRefOid }))));
		await expect(previewExactWorkerInput(commit, env, directory)).rejects.toThrow('Worker build evidence does not match');
		await writeFile(buildsPath, JSON.stringify(buildReceipts));
		await writeFile(nativeWorker, Buffer.alloc(bytes.length));
		await expect(previewExactWorkerInput(commit, env, directory)).rejects.toThrow('Worker integrity mismatch');
		const uncheckedScratch = await mkdtemp(join(directory, 'owned-scratch-'));
		await expect(stagePreviewExactWorker(admitted, uncheckedScratch)).rejects.toThrow('Worker integrity mismatch');
	});

	test('accepts a prerelease tag only with the exact certified promotion', () => {
		expect(verifyRegistryCandidateProvenance({ component, tag, pullRequest }, directory, run)).toEqual({
			schemaVersion: 1, component, tag, pullRequest, version, commit: promotion.mergeCommit.oid, certifiedCandidate: promotion.headRefOid,
		});
	});

	test('rejects a matching version tag outside promoted main', () => {
		git('update-ref', 'refs/remotes/origin/main', promotion.headRefOid);
		expect(() => verifyRegistryCandidateProvenance({ component, tag, pullRequest }, directory, run)).toThrow('merge-base');
	});

	test('rejects a tag for a different version or a mismatched release promotion', () => {
		const wrongTag = 'ts/v0.19.0-alpha.2';
		git('tag', '-a', wrongTag, '-m', 'Unrelated version');
		expect(() => verifyRegistryCandidateProvenance({ component, tag: wrongTag, pullRequest }, directory, run)).toThrow('Expected component tag');
		promotion.mergeCommit.oid = promotion.headRefOid;
		expect(() => verifyRegistryCandidateProvenance({ component, tag, pullRequest }, directory, run)).toThrow('exact merged develop candidate');
	});
});

test('Java archive date is UTC and bounded for the JDK ZIP writer', () => {
	expect(mavenArchiveTimestamp(1798416000)).toBe('2026-12-28T00:00:00Z');
	for (const value of [0, 315532801, Number.NaN, 1798416000.5, 4354819200]) {
		expect(() => mavenArchiveTimestamp(value)).toThrow('ZIP date range');
	}
});

describe('Java candidate POM source identity', () => {
	const source = Bun.file(new URL('../../../product/yampdf/bindings/java/pom.xml', import.meta.url));
	const commit = 'a'.repeat(40);

	test.each(['0.3.5', '0.3.5-alpha.1'])('serializes the exact component tag and source for %s', async (version) => {
		const pom = await source.text();
		const expectedTag = registry.components.java.tagPrefix + version;
		const projected = projectMavenCandidatePom(pom, { version, commit }, 1798416000);
		expect(projected).toContain(`<version>${version}</version>`);
		expect(projected).toContain(`<project.build.outputTimestamp>${mavenArchiveTimestamp(1798416000)}</project.build.outputTimestamp>`);
		expect(projected).toContain(`<tag>${expectedTag}</tag>`);
		expect(projected).toContain(`<url>https://github.com/CartagoGit/yampdf/tree/${commit}/${registry.components.java.path}</url>`);
		expect(projected).toContain('<connection>scm:git:https://github.com/CartagoGit/yampdf.git</connection>');
		expect(projected).toContain('<url>https://cartagogit.github.io/yampdf/downloads/java/</url>');
		expect(projected).toContain('<version>${jackson-core.version}</version>');
		expect(pom).toContain('<tag>HEAD</tag>');
	});

	test('rejects source metadata already carrying an external tag', async () => {
		const pom = (await source.text()).replace('<tag>HEAD</tag>', '<tag>v0.45.0</tag>');
		expect(() => projectMavenCandidatePom(pom, { version: '0.3.5', commit }, 1798416000)).toThrow('untagged HEAD');
	});
});

test('Rust and Python staging pin only the marked canonical SDK link', () => {
	for (const { path } of [registry.components.core, registry.components.python]) {
		const authored = `[SDK source](${packageSourceUrl(path)})\n[Project](https://github.com/CartagoGit/yampdf)\n`;
		const projected = projectPackageReadme(authored, path, identity.commit);
		expect(projected).toBe(`[SDK source](${packageSourceUrl(path, identity.commit)})\n[Project](https://github.com/CartagoGit/yampdf)\n`);
		expect(hasPackageSourceLink(authored, path)).toBe(true);
		expect(hasPackageSourceLink(projected, path)).toBe(false);
		expect(() => projectPackageReadme(authored.repeat(2), path, identity.commit)).toThrow('link once');
		expect(() => projectPackageReadme(authored, path, 'main')).toThrow('full source revision');
	}
});

test('Python staging and wheel verification require the same source and description bytes', () => {
	const { path } = registry.components.python;
	const manifest = `"SDK source" = "${packageSourceUrl(path)}"\n`;
	const pinned = packageSourceUrl(path, identity.commit);
	expect(projectPythonPackageManifest(manifest, path, identity.commit)).toBe(`"SDK source" = "${pinned}"\n`);
	const readme = `[SDK](${pinned})\n`;
	const header = `Project-URL: SDK source, ${pinned}\n`;
	expect(() => verifyPythonPackageMetadata(header + '\n' + readme, readme, path, identity.commit)).not.toThrow();
	const spdx = 'Metadata-Version: 2.5\nLicense-Expression: BSD-3-Clause\nLicense-File: LICENSE\n';
	expect(() => verifyPythonPackageMetadata(spdx + header + '\n' + readme + '\n', readme, path, identity.commit)).not.toThrow();
	expect(() => verifyPythonPackageMetadata(spdx.replace('BSD-3-Clause', 'MIT') + header + '\n' + readme + '\n', readme, path, identity.commit)).toThrow('metadata differs');
	expect(() => verifyPythonPackageMetadata(spdx + header + '\n' + readme + '\n\n', readme, path, identity.commit)).toThrow('metadata differs');
	for (const metadata of [
		header.replace(pinned, packageSourceUrl(path)) + '\n' + readme,
		header.repeat(2) + '\n' + readme,
		header + '\n' + readme + 'changed',
	]) {
		expect(() => verifyPythonPackageMetadata(metadata, readme, path, identity.commit)).toThrow('metadata differs');
	}
});
