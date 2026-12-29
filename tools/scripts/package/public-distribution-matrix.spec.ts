import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { afterEach, expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { git } from '../release/engine/git.helper.ts';
import { inspectAlphaDocumentation, updateDistributionEvidenceLedger } from '../release/engine/record-alpha-distribution.script.ts';
import { alphaSourceDocumentation, assertLifecyclePublicDistributionAt, projectAlphaDistributionEvidence } from '../release/engine/alpha-distribution-gate.service.ts';
import { matchesPublicConsumer, planPublicDistribution, provePublicDistribution, provePublicNativeSdk, checkRecordedPublicDistribution } from './public-distribution-matrix.script.ts';

import distributionCatalog from '../../../releases/distribution.json';
import { nativeCoreSbom } from './native-sbom.service.ts';
import { nativeSdkEvidence } from './native-sdk-release.script.ts';
import { releaseAssetChecksum } from './release-asset-plan.service.ts';

const roots = new Set<string>();
afterEach(() => {
	for (const root of roots) rmSync(root, { recursive: true, force: true });
	roots.clear();
});

function fixture(annotated = true, nativeEnabled = false, coverage: 'all' | 'npm' | 'native' | 'ruby' = 'all', stagedRuby = false) {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-distribution-plan-'));
	roots.add(root);
	const run = (...args: string[]) => git(args, root).trim();
	const put = (path: string, value: string | object) => {
		const target = join(root, path);
		mkdirSync(dirname(target), { recursive: true });
		writeFileSync(target, typeof value === 'string' ? value : JSON.stringify(value));
	};
	const tag = (name: string) => annotated ? run('tag', '-a', name, '-m', name) : run('tag', name);
	const commit = (message: string) => { run('add', '.'); run('commit', '-m', message); return run('rev-parse', 'HEAD'); };
	run('init', '-b', 'develop');
	run('config', 'user.name', 'YamPdf test');
	run('config', 'user.email', 'test@example.invalid');
	const definitions = {
		core: { title: 'Rust', path: 'core', kind: 'rust', dependsOn: [], manifest: 'core/Cargo.toml', registry: 'crates.io', tagPrefix: 'core/v', publishable: true },
		ts: { title: 'JS', path: 'ts', kind: 'typescript', dependsOn: [], manifest: 'ts/package.json', registry: 'npm', tagPrefix: 'ts/v', publishable: true },
		java: { title: 'Java', path: 'java', kind: 'java', dependsOn: [], manifest: 'java/pom.xml', registry: 'maven-central', tagPrefix: 'java/v', publishable: true },
		preview: { title: 'Preview', path: 'apps/preview', kind: 'internal', dependsOn: [], manifest: null, registry: null, tagPrefix: 'preview/v', publishable: false },
	};
	const versions = { core: '0.2.0', ts: '0.7.0', java: '0.1.0', ...(coverage === 'ruby' ? { ruby: '0.1.1-alpha.1' } : {}) };
	const ruby = { title: 'Ruby', kind: 'ruby', path: 'ruby', dependsOn: [], manifest: 'ruby/yampdf.gemspec', registry: 'rubygems', tagPrefix: 'ruby/v', publishable: true };
	put('package.json', { version: '0.11.0' });
	put('releases/components.json', { components: coverage === 'npm' ? { ts: definitions.ts } : coverage === 'native' ? { core: definitions.core } : coverage === 'ruby' ? { ruby } : definitions });
	put('releases/distribution.json', { candidateFormats: { core: { format: 'crate' }, ts: { format: 'npm-tarball' }, java: { format: 'maven' }, ...(coverage === 'ruby' ? { ruby: { format: 'rubygems-gem' } } : {}) }, publishers: {},
		...(nativeEnabled ? { releaseAssets: distributionCatalog.releaseAssets } : {}),
		...(stagedRuby ? { stagedPublishers: distributionCatalog.stagedPublishers } : {}) });
	if (nativeEnabled) {
		put('.github/workflows/publish-native-sdk.yml', 'name: fixture');
		put('docs/packaging.md', 'Native SDK packaging');
	}
	put('releases/compatibility.json', { abiVersion: 0, components: Object.fromEntries(Object.entries(versions).map(([id, version]) => [id, { version }])) });
	put('docs/planning/support-matrix.json', { bindings: coverage === 'npm' || coverage === 'ruby' ? [] : [{ id: 'c', registry: 'native-archive' }, { id: 'cpp', registry: 'native-archive' }] });
	put('core/Cargo.toml', '[package]\nname = "yampdf"\n');
	put('ts/package.json', { name: 'yampdf', repository: 'https://github.com/CartagoGit/yampdf.git' });
	put('java/pom.xml', '<project><groupId>io.yampdf</groupId><artifactId>yampdf-java</artifactId></project>');
	if (coverage === 'ruby') put('ruby/yampdf.gemspec', "spec.name = 'yampdf'\n");
	const componentCommit = commit('Certified component versions');
	for (const [id, version] of Object.entries(versions)) tag(`${id}/v${version}`);
	tag('v0.11.0');
	put('package.json', { version: '0.12.0' });
	const projectCommit = commit('Next project carries existing package versions');
	tag('v0.12.0');
	run('update-ref', 'refs/remotes/origin/main', projectCommit);
	const publication = { registry: 'npm', package: 'yampdf', version: '0.7.0', sha256: 'a'.repeat(64), integrity: 'sha512-exact',
		componentTag: 'ts/v0.7.0', projectTag: 'v0.11.0', commit: componentCommit };
	const state = { lastRelease: { tag: 'v0.12.0', revision: projectCommit, versions }, versions,
		components: Object.fromEntries(Object.entries(versions).map(([id, version]) => [id,
			{ releasedVersion: version, releasedCommit: componentCommit, ...(id === 'ts' ? { publishedVersion: publication.version } : {}) }])),
		published: { ts: publication.version }, publicationReceipts: { ts: publication } };
	put('releases/state.json', state);
	commit('Record public distribution receipts');
	return { root, run, put, commit, state, projectCommit, componentCommit };
}

test('pins the carried source and version to tags, with publication separate from certification', () => {
	const f = fixture();
	f.put('ts/package.json', { name: 'different-in-next-draft', repository: 'https://github.com/CartagoGit/yampdf.git' });
	f.put('releases/compatibility.json', { abiVersion: 10, components: { ts: { version: '99.0.0' } } });
	f.put('releases/state.json', {...f.state,lastRelease:{...f.state.lastRelease,tag:'v99.0.0'}});
	const plan = planPublicDistribution('v0.12.0', f.root);
	expect(plan.complete).toBe(false);
	expect(plan.release).toEqual({ tag: 'v0.12.0', commit: f.projectCommit, version: '0.12.0', abiVersion: 0 });
	expect(plan.lanes.map(lane => lane.id)).toEqual(['core', 'ts', 'java', 'c', 'cpp']);
	expect(plan.lanes.find(lane => lane.id === 'ts')).toMatchObject({ packageName: 'yampdf', version: '0.7.0',
		componentCommit: f.componentCommit, availability: 'verified-publication', consumerCertification: 'pending',
		installation: { command: 'npm install yampdf@0.7.0', url: 'https://www.npmjs.com/package/yampdf/v/0.7.0' } });
	expect(plan.lanes.find(lane => lane.id === 'java')).toMatchObject({ availability: 'pending-publication', installation: null });
	for (const id of ['c', 'cpp']) {
		expect(plan.lanes.find(lane => lane.id === id)).toMatchObject({ availability: 'pending-native-distribution', componentTag: 'core/v0.2.0', installation: null });
	}
});

test('observes exact native availability and documentation while fresh consumers remain pending', async () => {
	const f = fixture(true, true);
	const target = 'linux-x64-glibc';
	const name = `yampdf-native-sdk-${target}-0.2.0.tar.gz`;
	const digest = 'a'.repeat(64);
	const receipt = {
		schemaVersion: 1, kind: 'verified-native-sdk-publication', version: '0.2.0',
		commit: f.componentCommit, componentTag: 'core/v0.2.0', projectTag: 'v0.11.0', promotion: 42, target,
		archive: { name, bytes: 42, sha256: digest }, sbomSha256: digest, publicEvidenceSha256: digest,
		attestationBundleSha256: { [name]: digest, [`${name}.sha256`]: digest, [`${name}.evidence.json`]: digest },
		consumers: ['c99', 'c++11'],
	};
	const record = (candidate: object) => {
		f.put('releases/state.json', { ...f.state, nativeSdkPublications: { '0.2.0': candidate } });
		f.commit('Record native publication fixture');
		const plan = planPublicDistribution('v0.12.0', f.root);
		return { ...plan, lanes: plan.lanes.filter(lane => lane.registry === 'native-archive') };
	};
	const plan = record(receipt);
	const url = `https://github.com/CartagoGit/yampdf/releases/download/core/v0.2.0/${name}`;
	expect(plan.complete).toBeFalse();
	for (const lane of plan.lanes) {
		expect(lane).toMatchObject({ availability: 'verified-publication', consumerCertification: 'pending',
			nativeArchive: receipt.archive, recordedReceiptSha256: digest, installation: { url } });
	}
	const documentation = await inspectAlphaDocumentation(plan, f.root, undefined, async input => {
		expect(input.nativeProof).toEqual({ archiveUrl: url, archive: receipt.archive });
		return { sourceSha256: createHash('sha256').update(input.sourceDocumentation).digest('hex'),
			registryProofSha256: digest, origin: url, pagesUrl: 'https://cartagogit.github.io/yampdf/distribution/', sourceUrl: url };
	});
	expect(documentation.lanes.map(({ status }) => status)).toEqual(['verified', 'verified']);
	for (const defect of [
		{ commit: f.projectCommit }, { projectTag: 'v0.12.0' }, { promotion: 0 },
		{ archive: { ...receipt.archive, sha256: 'invalid' } }, { consumers: ['c99'] },
	]) {
		for (const lane of record({ ...receipt, ...defect }).lanes) {
			expect(lane).toMatchObject({ availability: 'pending-native-distribution', installation: null, consumerCertification: 'pending' });
		}
	}
});

test('wrong public receipt version, commit or archive integrity never admits publication', () => {
	const f = fixture();
	const exact = { ...f.state.publicationReceipts.ts };
	for (const change of [{ version: '0.6.0' }, { commit: f.projectCommit }, { sha256: 'invalid' }]) {
		f.state.publicationReceipts.ts = { ...exact, ...change };
		f.put('releases/state.json', f.state);
		f.commit('Exercise incorrect recorded public receipt');
		expect(planPublicDistribution('v0.12.0', f.root).lanes.find(lane => lane.id === 'ts')).toMatchObject({
			availability: 'pending-publication', installation: null, recordedReceiptSha256: null, consumerCertification: 'pending',
		});
	}
});

test('rejects lightweight or wrong project tags and wrong component source', () => {
	const lightweight = fixture(false);
	expect(() => planPublicDistribution('v0.12.0', lightweight.root)).toThrow('annotated release tag');
	const f = fixture();
	expect(() => planPublicDistribution('v0.11.0', f.root)).toThrow('latest recorded project release');
	f.run('tag', '-f', '-a', 'ts/v0.7.0', '-m', 'wrong source', f.projectCommit);
	expect(() => planPublicDistribution('v0.12.0', f.root)).toThrow('Recorded component commit differs');
});


test('live matrix runs only admitted lanes, binds registry bytes and cleans intermediate receipts', async () => {
 const f = fixture();
 const checkout = join(f.root, '.cache/yampdf/checkpoints');
 mkdirSync(checkout, { recursive: true });
 const output = join(checkout, 'matrix.json');
 const attempted: string[] = [];
 const result = await provePublicDistribution('v0.12.0', { output }, f.root, async (lane, _receipt, proofPath) => {
  attempted.push(lane.id);
  expect(lane.id).toBe('ts');
  writeFileSync(proofPath, 'owned scratch evidence');
  return { proof: { protocol: 'public-installed-default-render-v1', kind: 'npm', result: 'passed',
   expectedVersion: lane.version, expectedCommit: lane.componentCommit, network: {cold:'bridge',warm:'none'},
   scratchRemoved: true, cold: {qpdf:'passed'}, warm: {qpdf:'passed'}, registry: {installed:lane.version,integrity:'sha512-exact'} } };
 });
 expect(attempted).toEqual(['ts']);
 expect(result.complete).toBe(false);
 expect(result.lanes.find(lane => lane.id === 'ts')).toMatchObject({ consumerCertification: 'passed', proofSha256: expect.any(String) });
 expect(result.lanes.find(lane => lane.id === 'java')).toMatchObject({ consumerCertification: 'unavailable' });
 expect(JSON.parse(readFileSync(output, 'utf8'))).toEqual(result);
 expect(readdirSync(checkout)).toEqual(['matrix.json']);
});

test('overlaps independent consumers, preserves report order and waits before removing scratch', async () => {
	const f = fixture(true, true);
	f.put('releases/state.json', { ...f.state, published: { ...f.state.published, core: '0.2.0' },
		publicationReceipts: { ...f.state.publicationReceipts, core: {
			schemaVersion: 1, kind: 'verified-crates-publication', registry: 'crates.io', package: 'yampdf',
			componentTag: 'core/v0.2.0', version: '0.2.0', commit: f.componentCommit, archiveSha256: 'a'.repeat(64),
		} },
	});
	f.commit('Record exact crate publication fixture');
	const checkpoint = join(f.root, '.cache/yampdf/checkpoints');
	mkdirSync(checkpoint, { recursive: true });
	const finished: string[] = [];
	let active = 0;
	let highestActive = 0;
	let nativeAttempts = 0;
	const observe = async (id: string, path: string, milliseconds: number) => {
		active++;
		highestActive = Math.max(highestActive, active);
		try {
			writeFileSync(path, id);
			await new Promise<void>(resolve => setTimeout(resolve, milliseconds));
			expect(readFileSync(path, 'utf8')).toBe(id);
		} finally {
			active--;
			finished.push(id);
		}
	};
	const result = await provePublicDistribution('v0.12.0', { output: join(checkpoint, 'parallel.json') }, f.root,
		async (lane, _receipt, proofPath) => {
			await observe(lane.id, proofPath, lane.id === 'core' ? 45 : 5);
			if (lane.id === 'ts') throw new Error('npm consumer failed');
			return { unavailable: 'Crate consumer fixture unavailable' };
		},
		async (_source, scratch) => {
			nativeAttempts++;
			await observe('native', join(scratch, 'native-marker'), 5);
			return { unavailable: 'Native fixture unavailable' };
		});
	expect(highestActive).toBe(2);
	expect(active).toBe(0);
	expect(nativeAttempts).toBe(1);
	expect(finished[0]).toBe('ts');
	expect(result.lanes.map(({ id, consumerCertification }) => [id, consumerCertification])).toEqual([
		['core', 'unavailable'], ['ts', 'failed'], ['java', 'unavailable'], ['c', 'unavailable'], ['cpp', 'unavailable'],
	]);
	expect(readdirSync(checkpoint)).toEqual(['parallel.json']);
});

test('the default worker returns a real verifier result without leaving child scratch', async () => {
	const f = fixture();
	const version = '0.1.0';
	const sha256 = 'a'.repeat(64);
	const archives = ['.jar', '.pom', '-sources.jar', '-javadoc.jar'].map(suffix => ({ name: `yampdf-java-${version}${suffix}`, sha256 }));
	f.put('releases/state.json', { ...f.state, published: { ...f.state.published, java: version },
		publicationReceipts: { ...f.state.publicationReceipts, java: {
			schemaVersion: 1, kind: 'verified-maven-publication', registry: 'maven-central', package: 'io.yampdf:yampdf-java',
			componentTag: `java/v${version}`, projectTag: 'v0.11.0', version, commit: f.componentCommit, archives,
			publicConsumer: { protocol: 'maven-public-installed-default-render-v1', version, commit: f.componentCommit,
				jarSha256: sha256, pomSha256: sha256, archiveSource: 'central', result: 'passed', scratchRemoved: true },
		} },
	});
	f.commit('Record exact Maven publication fixture');
	const checkpoint = join(f.root, '.cache/yampdf/checkpoints');
	mkdirSync(checkpoint, { recursive: true });

	const result = await provePublicDistribution('v0.12.0', { output: join(checkpoint, 'worker.json'), component: 'java' }, f.root);

	expect(result.lanes.find(lane => lane.id === 'java')).toMatchObject({
		availability: 'verified-publication', consumerCertification: 'unavailable',
		reason: 'Exact Maven candidate bundle and receipt required',
	});
	expect(result.complete).toBe(false);
	expect(readdirSync(checkpoint)).toEqual(['worker.json']);
});

test('reports required staged channels even when every enrolled lane passes', async () => {
	const f = fixture(true, false, 'npm', true);
	const checkpoint = join(f.root, '.cache/yampdf/checkpoints');
	mkdirSync(checkpoint, { recursive: true });
	const report = await provePublicDistribution('v0.12.0', { output: join(checkpoint, 'matrix.json') }, f.root, async lane => ({
		proof: { protocol: 'public-installed-default-render-v1', kind: 'npm', result: 'passed',
			expectedVersion: lane.version, expectedCommit: lane.componentCommit, network: { cold: 'bridge', warm: 'none' },
			scratchRemoved: true, cold: { qpdf: 'passed' }, warm: { qpdf: 'passed' }, registry: { installed: lane.version, integrity: 'sha512-exact' } },
	}));
	expect(planPublicDistribution('v0.12.0', f.root).pendingBootstrap).toEqual(['ruby']);
	expect(report).toMatchObject({ complete: false, pendingBootstrap: ['ruby'], lanes: [{ consumerCertification: 'passed' }] });
	expect(() => checkRecordedPublicDistribution({ ...report, complete: true, pendingBootstrap: undefined }, f.root))
		.toThrow('requires staged channels: ruby');
});

test('replays complete public consumer report checks against the exact release and ledger', async () => {
	const f = fixture(true, false, 'npm');
	const checkpoint = join(f.root, '.cache/yampdf/checkpoints');
	mkdirSync(checkpoint, { recursive: true });
	const report = await provePublicDistribution('v0.12.0', { output: join(checkpoint, 'complete.json') }, f.root, async lane => ({
		proof: { protocol: 'public-installed-default-render-v1', kind: 'npm', result: 'passed',
			expectedVersion: lane.version, expectedCommit: lane.componentCommit, network: { cold: 'bridge', warm: 'none' },
			scratchRemoved: true, cold: { qpdf: 'passed' }, warm: { qpdf: 'passed' }, registry: { installed: lane.version, integrity: 'sha512-exact' } },
	}));
	expect(report.complete).toBe(true);
	const [lane] = report.lanes;
	if (lane?.consumerCertification !== 'passed') throw new Error('Public consumer fixture must pass');
	expect(checkRecordedPublicDistribution(report, f.root).release.commit).toBe(f.projectCommit);
	expect(checkRecordedPublicDistribution({ ...report, pendingBootstrap: undefined }, f.root).release.commit).toBe(f.projectCommit);
	expect(() => checkRecordedPublicDistribution({ ...report, pendingBootstrap: ['ruby'] }, f.root)).toThrow('bootstrap coverage differs');
	const stale = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
	const future = new Date(Date.now() + 120_000).toISOString();
	for (const times of [{ startedAt: stale, finishedAt: stale }, { finishedAt: future }, { startedAt: undefined }, { finishedAt: stale }]) {
		expect(() => checkRecordedPublicDistribution({ ...report, ...times }, f.root)).toThrow('observation timestamps');
	}
	expect(() => checkRecordedPublicDistribution({ ...report, complete: false }, f.root)).toThrow('complete public distribution');
	expect(() => checkRecordedPublicDistribution({ ...report, lanes: [] }, f.root)).toThrow('coverage differs');
	expect(() => checkRecordedPublicDistribution({ ...report, lanes: [lane, lane] }, f.root)).toThrow('coverage differs');
	for (const change of [{ componentCommit: f.projectCommit }, { proofSha256: 'b'.repeat(64) }]) {
		expect(() => checkRecordedPublicDistribution({ ...report, lanes: [{ ...lane, ...change }] }, f.root))
			.toThrow('identity or proof digest differs');
	}
	const privateProof = { ...lane.proof, kind: 'candidate' };
	const proofSha256 = createHash('sha256').update(JSON.stringify(privateProof)).digest('hex');
	expect(() => checkRecordedPublicDistribution({ ...report, lanes: [{ ...lane, proof: privateProof, proofSha256 }] }, f.root))
		.toThrow('differs from the committed registry receipt');
	expect(() => checkRecordedPublicDistribution({ ...report, lanes: [{ ...lane, recordedReceiptSha256: 'b'.repeat(64) }] }, f.root))
		.toThrow('differs from the committed registry receipt');

	f.put('releases/state.json', f.state);
	f.put('confirmation.txt', 'A different ledger commit');
	f.commit('Advance the exact ledger commit');
	expect(() => checkRecordedPublicDistribution(report, f.root)).toThrow('different project release or ledger commit');
});

test('live matrix rejects source substitutes, altered archives and a connected warm cache', async () => {
 const f = fixture();
 const checkout = join(f.root, '.cache/yampdf/checkpoints');
 mkdirSync(checkout, { recursive: true });
 for (const [index, defect] of [
  {scratchRemoved:false}, {network:{cold:'bridge',warm:'bridge'}}, {registry:{installed:'0.7.0',integrity:'sha512-other'}},
  {expectedCommit:f.projectCommit}, {kind:'candidate'}, {registryWrites:1},
 ].entries()) {
  const output = join(checkout, `matrix-${index}.json`);
  const result = await provePublicDistribution('v0.12.0', { output, component: 'ts' }, f.root, async (lane) => ({
   proof: { protocol: 'public-installed-default-render-v1', kind: 'npm', result: 'passed',
    expectedVersion: lane.version, expectedCommit: lane.componentCommit, network: {cold:'bridge',warm:'none'},
    scratchRemoved: true, cold: {qpdf:'passed'}, warm: {qpdf:'passed'}, registry: {installed:lane.version,integrity:'sha512-exact'}, ...defect },
  }));
  expect(result.complete).toBe(false);
  expect(result.lanes.find(lane => lane.id === 'ts')).toMatchObject({ consumerCertification: 'failed' });
  expect(result.lanes.find(lane => lane.id === 'java')).toMatchObject({ consumerCertification: 'not-selected' });
 }
 const invalid = join(checkout, 'invalid.json');
 await expect(provePublicDistribution('v0.12.0', {output: invalid, component: 'missing'}, f.root)).rejects.toThrow('Unknown distribution component');
 expect(existsSync(invalid)).toBe(false);
});


test('a CLI-enabled Cargo lane needs both recorded and fresh standalone proof', () => {
	const f = fixture();
	const lane = planPublicDistribution('v0.12.0', f.root).lanes.find(item => item.id === 'core')!;
	expect(lane.requiresNativeCli).toBe(false);
	const digest = 'a'.repeat(64);
	const proof = { kind: 'crates-public-default-consumer', registry: 'crates.io', package: 'yampdf',
		version: lane.version, commit: lane.componentCommit, archiveSha256: digest, defaultRender: true,
		inspectPages: 1, mergedPages: 2, save: true, geometry: 'A5', oracle: 'qpdf+pdftotext', cleanup: true, scratchRemoved: true,
		cold: { network: 'bridge', sha256: digest, mergedSha256: digest },
		warm: { network: 'none', sha256: digest, mergedSha256: digest }, warmNetwork: 'none',
		cargoLockSha256: digest, engineRecordSha256: digest, engineBinarySha256: digest,
		coldPdfSha256: digest, warmPdfSha256: digest, mergedPdfSha256: digest };
	const nativeCli = { binarySha256: digest, pdfSha256: digest, version: lane.version, network: 'none',
		inspectPages: 1, geometry: 'A5', oracle: 'qpdf+pdftotext', installMilliseconds: 10, renderMilliseconds: 1 };
	const receipt = { archiveSha256: digest, publicConsumer: proof };
	const withCli = { ...proof, nativeCli };
	const enabled = { ...lane, requiresNativeCli: true };
	expect(matchesPublicConsumer(lane, receipt, proof)).toBe(true);
	expect(matchesPublicConsumer(enabled, receipt, withCli)).toBe(false);
	expect(matchesPublicConsumer(enabled, { ...receipt, publicConsumer: withCli }, proof)).toBe(false);
	expect(matchesPublicConsumer(enabled, { ...receipt, publicConsumer: withCli }, withCli)).toBe(true);
});

test('provider checks reject private .NET and Python archive substitutes', () => {
 const f = fixture();
 const lane = planPublicDistribution('v0.12.0', f.root).lanes.find(item => item.id === 'ts')!;
 const nuget = {...lane, id:'dotnet'};
 const sha256 = 'a'.repeat(64);
 const worker = {sha256,revision:lane.componentCommit};
 const engine = {archiveSha256:sha256,binarySha256:sha256,recordSha256:sha256,version:'engine'};
 const receipt = {publicArchive:{sha256},publicConsumer:{manifestSha256:sha256,worker,engine},repositorySignaturesVerified:true};
 const dotnetProof = {kind:'dotnet-public-installed-default-render-v1',status:'passed',version:lane.version,source:lane.componentCommit,origin:'https://api.nuget.org/v3/index.json',
  packageSha256:sha256,manifestSha256:sha256,worker,engine,scratchRemoved:true,
  cold:{mergedPages:2,network:'bridge',bytes:100,sha256,mergedSha256:sha256,log:'managed cold passed: 100 bytes'},
  warm:{mergedPages:2,network:'none',bytes:100,sha256,mergedSha256:sha256,log:'managed warm passed: 100 bytes'}};
 expect(matchesPublicConsumer(nuget, receipt, dotnetProof)).toBe(true);
 expect(matchesPublicConsumer(nuget, receipt, {...dotnetProof, source:'0'.repeat(40)})).toBe(false);
 expect(matchesPublicConsumer(nuget, receipt, {...dotnetProof, origin:'/proof/feed'})).toBe(false);
 expect(matchesPublicConsumer(nuget, receipt, {...dotnetProof, manifestSha256:'different'})).toBe(false);
 expect(matchesPublicConsumer(nuget, {...receipt, repositorySignaturesVerified:false}, dotnetProof)).toBe(false);
 expect(matchesPublicConsumer(nuget, receipt, {...dotnetProof, warm:{network:'none',mergedPages:2}})).toBe(false);
 expect(matchesPublicConsumer(nuget, receipt, {...dotnetProof,engine:{}})).toBe(false);
 const python = {...lane,id:'python'};
 const files = ['yampdf-0.7.0-py3-none-any.whl','yampdf-0.7.0.tar.gz'].map(file => ({file,bytes:100,sha256}));
 const pythonReceipt = {files,pep440Version:lane.version};
 const pythonProof = {protocol:'python-public-installed-default-render-v1',result:'passed',origin:'public',expectedVersion:lane.version,
  expectedCommit:lane.componentCommit,scratchRemoved:true,network:{cold:'bridge',warm:'none'},cold:{qpdf:'passed'},warm:{qpdf:'passed'},
  registry:{index:'https://pypi.org/simple',installed:lane.version,files}};
 expect(matchesPublicConsumer(python, pythonReceipt, pythonProof)).toBe(true);
 expect(matchesPublicConsumer(python, pythonReceipt, {...pythonProof,origin:'candidate'})).toBe(false);
 expect(matchesPublicConsumer(python, pythonReceipt, {...pythonProof,registry:{...pythonProof.registry,files:[files[0],files[0]]}})).toBe(false);
});


test('Ruby enters the public matrix only with an exact ordinary public gem and offline warm proof', async () => {
	const f = fixture(true, false, 'ruby');
	const version = '0.1.1-alpha.1';
	const gemVersion = '0.1.1.alpha.1';
	const sha256 = 'a'.repeat(64);
	const origin = 'https://rubygems.org';
	const worker = { sha256, releaseTag: 'v0.11.0', revision: f.componentCommit };
	const browser = { archiveSha256: sha256, binarySha256: sha256, version: '158.0.0.1' };
	const documents = [['render.pdf', 1], ['repeat.pdf', 3], ['batch.pdf', 2], ['merge.pdf', 4]]
		.map(([file, pages]) => ({ file, pages, sha256 }));
	const phase = (name: string, network: string, runtime: string) => ({
		phase: name, network, runtime, documents,
		stdout: `Installed YamPdf ${gemVersion} passed render, repeat, renderBatch, merge`,
	});
	const proof = {
		schemaVersion: 1, kind: 'ruby-public-managed-consumer', origin, version: gemVersion, commit: f.componentCommit,
		scratchRemoved: true, packageSha256: sha256, manifestSha256: sha256, worker, browser,
		publicMetadata: { url: `${origin}/api/v2/rubygems/yampdf/versions/${gemVersion}.json?platform=ruby`,
			sha256, source: `https://github.com/CartagoGit/yampdf/tree/${f.componentCommit}/product/yampdf/bindings/ruby`,
			metadataSha256: sha256 },
		acquisition: { network: 'bridge' }, install: { network: 'none' },
		importProof: { network: 'none', stdout: 'Import did not provision assets' },
		phases: [phase('cold', 'bridge', '4.1.0'), phase('warm', 'none', '3.1.2')],
	};
	const receipt = {
		schemaVersion: 1, kind: 'verified-rubygems-publication', registry: 'rubygems', package: 'yampdf', version,
		commit: f.componentCommit, componentTag: `ruby/v${version}`, projectTag: 'v0.11.0',
		publicArchive: { sha256, bytes: 13_312 },
		publicProofSha256: createHash('sha256').update(JSON.stringify(proof)).digest('hex'), publicConsumer: proof,
	};
	const putReceipt = (value: typeof receipt) => {
		f.put('releases/state.json', { ...f.state, publicationReceipts: { ruby: value }, published: { ruby: version } });
		f.commit('Record candidate Ruby evidence');
	};
	expect(planPublicDistribution('v0.12.0', f.root).lanes[0]?.availability).toBe('pending-publication');
	const privateProof = { ...proof, kind: 'ruby-private-managed-consumer', origin: 'private-qualified-gem' };
	putReceipt({ ...receipt, publicConsumer: privateProof,
		publicProofSha256: createHash('sha256').update(JSON.stringify(privateProof)).digest('hex') });
	expect(planPublicDistribution('v0.12.0', f.root).lanes[0]?.availability).toBe('pending-publication');
	putReceipt({ ...receipt, publicProofSha256: 'b'.repeat(64) });
	expect(planPublicDistribution('v0.12.0', f.root).lanes[0]?.availability).toBe('pending-publication');

	putReceipt(receipt);
	const lane = planPublicDistribution('v0.12.0', f.root).lanes[0]!;
	expect(lane).toMatchObject({ id: 'ruby', availability: 'verified-publication', installation: {
		url: `${origin}/gems/yampdf/versions/${gemVersion}`, command: `gem install yampdf --version ${gemVersion}`,
	} });
	expect(matchesPublicConsumer(lane, receipt, proof)).toBe(true);
	for (const alternate of [
		{ ...proof, origin: 'private-qualified-gem' },
		{ ...proof, packageSha256: 'b'.repeat(64) },
		{ ...proof, publicMetadata: { ...proof.publicMetadata, source: 'https://other.invalid/source' } },
		{ ...proof, phases: [proof.phases[0], { ...proof.phases[1], network: 'bridge' }] },
		{ ...proof, phases: [proof.phases[0], { ...proof.phases[1], documents: documents.slice(1) }] },
	]) expect(matchesPublicConsumer(lane, receipt, alternate)).toBe(false);

	const output = join(f.root, '.cache/yampdf/checkpoints/ruby-matrix.json');
	mkdirSync(dirname(output), { recursive: true });
	const run = await provePublicDistribution('v0.12.0', { output }, f.root, async () => ({ proof }));
	expect(run.complete).toBe(true);
	expect(() => checkRecordedPublicDistribution(run, f.root)).not.toThrow();

	const alphaVersion = '0.12.0-alpha.1';
	const alphaTag = `v${alphaVersion}`;
	f.put('package.json', { version: alphaVersion });
	f.put('ruby/README.md', 'Exact alpha Ruby documentation');
	const alphaCommit = f.commit('Certified alpha release');
	f.run('tag', '-a', alphaTag, '-m', 'Certified alpha release');
	f.run('update-ref', 'refs/remotes/origin/main', alphaCommit);
	f.put('releases/state.json', { ...f.state, lastRelease: { ...f.state.lastRelease, tag: alphaTag, revision: alphaCommit },
		publicationReceipts: { ruby: receipt }, published: { ruby: version } });
	const candidate = f.commit('Prepare candidate with the exact alpha ledger');
	expect(() => assertLifecyclePublicDistributionAt(candidate, 'beta', f.root))
		.toThrow('Missing verified distribution evidence for the exact alpha release');
	const alphaMatrix = await provePublicDistribution(alphaTag, { output: join(dirname(output), 'alpha-matrix.json') },
		f.root, async () => ({ proof }));
	const alphaPlan = checkRecordedPublicDistribution(alphaMatrix, f.root);
	const source = alphaSourceDocumentation(alphaPlan, candidate, f.root);
	const evidence = projectAlphaDistributionEvidence(alphaPlan, alphaMatrix, source, {
		ruby: { sourceSha256: source.ruby!, registryProofSha256: sha256 },
	});
	expect(updateDistributionEvidenceLedger(alphaPlan, evidence, f.root)).toBe(true);
	const qualified = f.commit('Record exact beta distribution evidence');
	expect(() => assertLifecyclePublicDistributionAt(qualified, 'beta', f.root)).not.toThrow();
	f.put('ruby/README.md', 'Changed beta Ruby documentation');
	const changed = f.commit('Change published documentation after qualification');
	expect(() => assertLifecyclePublicDistributionAt(changed, 'beta', f.root))
		.toThrow('Missing current public documentation evidence for ruby');
});

test('matching Maven archive hashes cannot substitute for successful cold and warm PDF evidence', () => {
 const f = fixture();
 const lane = planPublicDistribution('v0.12.0', f.root).lanes.find(item => item.id === 'java')!;
 const sha256 = 'c'.repeat(64);
 const publicConsumer = {certifiedCandidate:'a'.repeat(40),workerManifestSha256:sha256,workerSha256:sha256,engineVersion:'engine',engineArchiveSha256:sha256};
 const archives = ['jar','pom'].map(ext => ({name:`yampdf-java-${lane.version}.${ext}`,sha256}));
 const receipt = {archives,publicConsumer,packagePromotion:1};
 const phase = {sha256,bytes:1024,pages:1,size:'A5',mergedPages:2,noRuntimeProcessRemained:true};
 const proof = {schemaVersion:1,protocol:'maven-public-installed-default-render-v1',kind:'java',origin:'public',archiveSource:'central',
  package:lane.packageName,version:lane.version,commit:lane.componentCommit,promotion:1,jarSha256:sha256,pomSha256:sha256,
  ...publicConsumer,engineSha256:sha256,platform:'linux-x64-glibc',scratchRemoved:true,result:'passed',importInert:true,runtime:'JDK',
  network:{cold:'bridge',warm:'none'},cold:{...phase,pdfOnlyBeforeBrowser:true},warm:phase};
 expect(matchesPublicConsumer(lane, receipt, proof)).toBe(true);
 expect(matchesPublicConsumer(lane, receipt, {...proof,result:'failed'})).toBe(false);
 expect(matchesPublicConsumer(lane, receipt, {...proof,warm:{}})).toBe(false);
 expect(matchesPublicConsumer(lane, receipt, {...proof,engineSha256:undefined})).toBe(false);
});

const nativeDigest = (bytes: string | Buffer) => createHash('sha256').update(bytes).digest('hex');

function nativeFixture(directory: string, source: Parameters<typeof provePublicNativeSdk>[0]) {
	const stem = `yampdf-native-sdk-linux-x64-glibc-${source.version}`;
	const archive = `${stem}.tar.gz`;
	const sdk = join(directory, stem);
	const members = new Map([
		['LICENSE', 'BSD-3-Clause'], ['README.md', 'SDK'], ['THIRD-PARTY.md', 'Notices'], ['THIRD-PARTY-NATIVE.md', 'Native notices'],
		['THIRD-PARTY-NATIVE.json', '{"schemaVersion":1,"notices":[]}'],
		['yampdf-engine', 'engine helper'], ['libyampdf.so', 'library'], ['include/yampdf.h', 'header'],
		['lib/cmake/YamPdf/YamPdfConfig.cmake', 'config'], ['lib/cmake/YamPdf/YamPdfConfigVersion.cmake', 'version'],
		['core/contract/job.schema.json', '{}'], ['core/contract/compatibility.json', '{}'],
		['core/toolchain/chrome-headless-shell.json', JSON.stringify({
			version: '1.0.0', targets: { 'linux-x64-glibc': { sha256: 'e'.repeat(64) } },
		})],
		['core/toolchain/dart-sass.json', '{}'],
		['native-sdk.json', JSON.stringify({
			schemaVersion: 1, kind: 'yampdf-native-sdk', target: 'linux-x64-glibc', version: source.version,
			source: { commit: source.commit, tree: source.tree }, abiVersion: source.abiVersion,
		})],
	]);
	for (const [family, filenames] of [['jpeg-decoder', ['MIT', 'APACHE']], ['jpeg-encoder', ['MIT', 'APACHE', 'IJG']]] as const) {
		for (const license of filenames) members.set(`licenses/${family}/LICENSE-${license}`, 'notice');
	}
	const manifest = join(directory, 'Cargo.toml');
	writeFileSync(join(directory, 'Cargo.lock'), '');
	members.set('native-core.cdx.json', JSON.stringify(nativeCoreSbom(manifest, {
		packages: [{ id: 'yampdf', name: 'yampdf', version: source.version, license: 'BSD-3-Clause', source: null, manifest_path: manifest }],
		resolve: { root: 'yampdf', nodes: [{ id: 'yampdf', deps: [] }] },
	}, { version: source.version, target: 'x86_64-unknown-linux-gnu', librarySha256: nativeDigest(members.get('libyampdf.so')!) })));
	const hashes = Object.fromEntries([...members].map(([file, value]) => [file, nativeDigest(value)]));
	members.set('SHA256SUMS', Object.entries(hashes).map(([file, digest]) => `${digest}  ${file}\n`).join(''));
	for (const [file, contents] of members) {
		const destination = join(sdk, file);
		mkdirSync(dirname(destination), { recursive: true });
		writeFileSync(destination, contents);
	}
	const archivePath = join(directory, archive);
	execFileSync('tar', ['-czf', archivePath, '-C', directory, stem]);
	const consumer = {
		schemaVersion: 2, kind: 'native-sdk-private-consumer', target: 'linux-x64-glibc', version: source.version,
		engineVersion: '1.0.0', engineArchiveSha256: 'e'.repeat(64), engineSha256: 'f'.repeat(64), engineActivationSha256: 'd'.repeat(64),
		archiveEvidence: { source: { commit: source.commit, tree: source.tree }, abiVersion: source.abiVersion,
			manifestSha256: hashes['native-sdk.json'], engineHelperSha256: hashes['yampdf-engine'],
			runtimePins: Object.fromEntries(Object.entries(hashes).filter(([file]) => file.startsWith('core/toolchain/'))) },
		librarySha256: hashes['libyampdf.so'], headerSha256: hashes['include/yampdf.h'],
		cmakeConfigSha256: hashes['lib/cmake/YamPdf/YamPdfConfig.cmake'],
		cmakeVersionConfigSha256: hashes['lib/cmake/YamPdf/YamPdfConfigVersion.cmake'], nativeCoreSbomSha256: hashes['native-core.cdx.json'],
		nativeCoreDependencyCount: 0, cmakeLink: 'YamPdf::YamPdf', consumerIsolation: 'docker', buildNetwork: 'none', consumerNetwork: 'none',
		oracle: 'qpdf+pdftotext', incompatibleVersionRejected: true, scratchRemoved: true,
		consumers: [['C', 'c99'], ['CXX', 'c++11']].map(([language, standard]) => ({
			language, standard, invalidJobRejected: true, emptyOfflineCacheError: 'ENGINE_UNAVAILABLE',
			invocations: [['cold', 'explicit'], ['warm', 'verified-user-cache']].map(([phase, engineSource]) => ({
				phase, engineSource, postContainerEngineExit: { finalPids: [] },
				documents: [1, 2].map(pages => ({ pages, geometry: 'A5', sha256: 'f'.repeat(64) })),
			})),
		})),
	};
	const evidence = nativeSdkEvidence(archivePath, consumer, { ...source, promotion: 93, certifiedCandidate: 'd'.repeat(40) });
	const checksum = releaseAssetChecksum(archive, evidence.archive.sha256);
	const files = new Map([
		[archive, readFileSync(archivePath)], [checksum.name, Buffer.from(checksum.text)],
		[`${archive}.evidence.json`, Buffer.from(JSON.stringify(evidence, null, 2) + '\n')],
	]);
	return { files, consumer };
}

function nativeGitHub(source: Parameters<typeof provePublicNativeSdk>[0], files: Map<string, Buffer>,
	defect?: 'absent' | 'digest' | 'anchor' | 'signature' | 'redirect') {
	const coreUrl = `/repos/CartagoGit/yampdf/releases/tags/${encodeURIComponent(source.coreTag)}`;
	const tagId = 'c'.repeat(40);
	const metadata = [...files].map(([name, bytes]) => ({
		name, size: bytes.length, state: 'uploaded', digest: `sha256:${nativeDigest(bytes)}`,
		browser_download_url: `https://github.com/CartagoGit/yampdf/releases/download/${source.coreTag}/${name}`,
	}));
	const requests: string[] = [];
	const request = ((input: string | URL | Request, options: RequestInit) => {
		const url = new URL(String(input));
		requests.push(url.href);
		expect(options.credentials).toBe('omit');
		expect(new Headers(options.headers).has('Authorization')).toBe(false);
		expect(options.method).toBeUndefined();
		if (url.pathname === coreUrl) return Promise.resolve(Response.json({ id: 8, tag_name: source.coreTag, draft: false }));
		if (url.pathname === '/repos/CartagoGit/yampdf/git/ref/' + encodeURIComponent(`tags/${source.coreTag}`)) {
			return Promise.resolve(Response.json({ ref: `refs/tags/${source.coreTag}`, object: { type: 'tag', sha: tagId } }));
		}
		if (url.pathname === '/repos/CartagoGit/yampdf/git/tags/' + tagId) {
			return Promise.resolve(Response.json({
				tag: source.coreTag, sha: tagId, object: { type: 'commit', sha: defect === 'anchor' ? tagId : source.commit },
			}));
		}
		if (url.pathname === '/repos/CartagoGit/yampdf/releases/8/assets') {
			return Promise.resolve(Response.json(defect === 'absent' ? metadata.slice(0, 2) : metadata));
		}
		if (url.pathname.startsWith('/repos/CartagoGit/yampdf/attestations/')) {
			return Promise.resolve(Response.json({ attestations: defect === 'signature' ? [] : [{ bundle: { test: 'fixture' } }] }));
		}
		const name = url.pathname.split('/').at(-1)!;
		const asset = files.get(name);
		if (!asset) throw new Error(`Unexpected fixture request ${url}`);
		if (url.hostname === 'github.com') return Promise.resolve(new Response(null, { status: 302, headers: {
			location: `https://${defect === 'redirect' ? 'unknown.example.invalid' : 'release-assets.githubusercontent.com'}/fixture/${name}`,
		} }));
		expect(url.hostname).toBe('release-assets.githubusercontent.com');
		return Promise.resolve(new Response(defect === 'digest' ? 'substituted bytes' : new Uint8Array(asset)));
	}) as typeof fetch;
	return { request, requests };
}

test('live native proof uses the carried annotated core release once and projects independent C99 and C++11 results', async () => {
	const f = fixture(true, true, 'native');
	const digest = 'a'.repeat(64);
	const proof = { kind: 'crates-public-default-consumer', registry: 'crates.io', package: 'yampdf',
		version: '0.2.0', commit: f.componentCommit, archiveSha256: digest, defaultRender: true,
		inspectPages: 1, mergedPages: 2, save: true, geometry: 'A5', oracle: 'qpdf+pdftotext', cleanup: true, scratchRemoved: true,
		cold: { network: 'bridge', sha256: digest, mergedSha256: digest },
		warm: { network: 'none', sha256: digest, mergedSha256: digest }, warmNetwork: 'none',
		cargoLockSha256: digest, engineRecordSha256: digest, engineBinarySha256: digest,
		coldPdfSha256: digest, warmPdfSha256: digest, mergedPdfSha256: digest };
	f.put('releases/state.json', { ...f.state, published: { core: proof.version }, publicationReceipts: {
		core: { schemaVersion: 1, kind: 'verified-crates-publication', registry: 'crates.io',
			package: 'yampdf', componentTag: 'core/v0.2.0', version: proof.version, commit: f.componentCommit,
			archiveSha256: digest, publicConsumer: proof },
	} });
	f.commit('Record exact certified Rust consumer evidence');
	const checkpoint = join(f.root, '.cache/yampdf/checkpoints');
	mkdirSync(checkpoint, { recursive: true });
	const fixtures = mkdtempSync(join(f.root, 'sdk-'));
	let calls = 0;
	const result = await provePublicDistribution('v0.12.0', { output: join(checkpoint, 'native.json') }, f.root,
		async () => ({ proof }),
		async (source, scratch, root) => {
			calls++;
			expect(source.projectTag).toBe('v0.11.0');
			expect(source.commit).toBe(f.componentCommit);
			const fixture = nativeFixture(fixtures, source);
			const github = nativeGitHub(source, fixture.files);
			return provePublicNativeSdk(source, scratch, root, github.request, (_workdir, identity, subjects) => {
				expect(identity.commit).toBe(f.componentCommit);
				expect(subjects.size).toBe(3);
				for (const bundle of subjects.values()) expect(readFileSync(bundle, 'utf8')).toBe('{"test":"fixture"}\n');
			}, (extracted) => {
				expect(readFileSync(join(extracted, 'include/yampdf.h'), 'utf8')).toBe('header');
				return fixture.consumer;
			});
		});
	expect(calls).toBe(1);
	const c = result.lanes.find(lane => lane.id === 'c')!;
	const cpp = result.lanes.find(lane => lane.id === 'cpp')!;
	if (c.consumerCertification !== 'passed' || cpp.consumerCertification !== 'passed') {
		throw new Error('Both native consumer fixtures must pass');
	}
	expect(c.recordedReceiptSha256).toBe(cpp.recordedReceiptSha256);
	expect(c.proofSha256).not.toBe(cpp.proofSha256);
	expect(c).toMatchObject({ availability: 'verified-publication', consumerCertification: 'passed', proof: { standard: 'c99' } });
	expect(cpp).toMatchObject({ availability: 'verified-publication', consumerCertification: 'passed', proof: { standard: 'c++11' } });
	expect(c.installation?.url).toBe(cpp.installation?.url);
	expect(c.installation?.command).toContain('sha256sum --check');
	expect(result.complete).toBe(true);
	expect(checkRecordedPublicDistribution(result, f.root).release.commit).toBe(f.projectCommit);
	const mixed = { ...result, lanes: result.lanes.map(lane =>
		lane.id === 'cpp' ? { ...lane, recordedReceiptSha256: 'b'.repeat(64) } : lane) };
	expect(() => checkRecordedPublicDistribution(mixed, f.root)).toThrow('same certified archive');
	expect(readdirSync(checkpoint)).toEqual(['native.json']);
});

test('public native proof fails closed for missing subjects, changed bytes or tags, and untrusted redirects', async () => {
	const f = fixture(true, true);
	const checkout = join(f.root, '.cache/yampdf/checkpoints');
	mkdirSync(checkout, { recursive: true });
	const fixtureRoot = mkdtempSync(join(f.root, 'public-fixture-'));
	const source = { projectTag: 'v0.11.0', coreTag: 'core/v0.2.0', commit: f.componentCommit,
		version: '0.2.0', abiVersion: 0, tree: f.run('rev-parse', `${f.componentCommit}^{tree}`) };
	const assets = nativeFixture(fixtureRoot, source);
	for (const [index, defect] of ['absent', 'digest', 'anchor', 'signature', 'redirect', 'rejected-attestation'].entries()) {
		const github = nativeGitHub(source, assets.files, defect as Parameters<typeof nativeGitHub>[2]);
		const result = await provePublicDistribution('v0.12.0', { output: join(checkout, `case-${index}.json`), component: 'cpp' }, f.root,
			async () => { throw new Error('Unselected registry'); },
			(source, scratch, root) => provePublicNativeSdk(source, scratch, root, github.request,
				() => {
					if (defect === 'rejected-attestation') throw new Error('Signature verification rejected the fixture');
					throw new Error('Defect must be rejected before attestation verification');
				},
				() => { throw new Error('Defect must be rejected before running CMake'); }));
		const lane = result.lanes.find(item => item.id === 'cpp')!;
		expect(lane).toMatchObject({ availability: 'pending-native-distribution', installation: null, recordedReceiptSha256: null });
		expect(lane.consumerCertification).toBe(defect === 'absent' || defect === 'signature' ? 'unavailable' : 'failed');
		if (defect === 'rejected-attestation') expect(lane).toMatchObject({ reason: 'Signature verification rejected the fixture' });
		expect(result.complete).toBe(false);
	}
	expect(readdirSync(checkout).sort()).toEqual(['case-0.json', 'case-1.json', 'case-2.json', 'case-3.json', 'case-4.json', 'case-5.json']);
});

test('one selected lane still requires both language receipts in the same signed evidence', async () => {
	const f = fixture(true, true);
	const checkpoint = join(f.root, '.cache/yampdf/checkpoints');
	mkdirSync(checkpoint, { recursive: true });
	const fixtureRoot = mkdtempSync(join(f.root, 'joint-proof-'));
	const source = { projectTag: 'v0.11.0', coreTag: 'core/v0.2.0', commit: f.componentCommit,
		version: '0.2.0', abiVersion: 0, tree: f.run('rev-parse', `${f.componentCommit}^{tree}`) };
	const assets = nativeFixture(fixtureRoot, source);
	const evidenceName = [...assets.files.keys()].find(name => name.endsWith('.evidence.json'))!;
	const published = JSON.parse(assets.files.get(evidenceName)!.toString());
	for (const [component, index] of [['c', 0], ['cpp', 1]] as const) {
		const files = new Map(assets.files);
		files.set(evidenceName, Buffer.from(JSON.stringify({
			...published, consumer: { ...published.consumer, consumers: [published.consumer.consumers[index]] },
		})));
		const github = nativeGitHub(source, files);
		let verifiedSubjects = 0;
		const result = await provePublicDistribution('v0.12.0', { output: join(checkpoint, `${component}.json`), component }, f.root,
			async () => { throw new Error('Unselected registry'); },
			(source, scratch, root) => provePublicNativeSdk(source, scratch, root, github.request,
				(_workdir, _identity, subjects) => { verifiedSubjects = subjects.size; },
				() => { throw new Error('CMake must not run with an incomplete published proof'); }));
		expect(verifiedSubjects).toBe(3);
		expect(result.lanes.find(lane => lane.id === component)).toMatchObject({
			availability: 'pending-native-distribution', installation: null, consumerCertification: 'failed',
			reason: 'Expected both C99 and C++11 consumer proofs',
		});
	}
});
