import { afterEach, expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { git } from '../release/engine/git.helper.ts';
import { matchesPublicConsumer, planPublicDistribution, provePublicDistribution } from './public-distribution-matrix.script.ts';

const roots = new Set<string>();
afterEach(() => {
	for (const root of roots) rmSync(root, { recursive: true, force: true });
	roots.clear();
});

function fixture(annotated = true) {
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
		core: { title: 'Rust', manifest: 'core/Cargo.toml', registry: 'crates.io', tagPrefix: 'core/v', publishable: true },
		ts: { title: 'JS', manifest: 'ts/package.json', registry: 'npm', tagPrefix: 'ts/v', publishable: true },
		java: { title: 'Java', manifest: 'java/pom.xml', registry: 'maven-central', tagPrefix: 'java/v', publishable: true },
		preview: { title: 'Preview', manifest: null, registry: null, tagPrefix: 'preview/v', publishable: false },
	};
	const versions = { core: '0.2.0', ts: '0.7.0', java: '0.1.0' };
	put('package.json', { version: '0.11.0' });
	put('releases/components.json', { components: definitions });
	put('releases/distribution.json', { candidateFormats: { core: { format: 'crate' }, ts: { format: 'npm-tarball' }, java: { format: 'maven' } }, publishers: {} });
	put('releases/compatibility.json', { abiVersion: 0, components: Object.fromEntries(Object.entries(versions).map(([id, version]) => [id, { version }])) });
	put('docs/planning/support-matrix.json', { bindings: [{ id: 'c', registry: 'native-archive' }, { id: 'cpp', registry: 'native-archive' }] });
	put('core/Cargo.toml', '[package]\nname = "yampdf"\n');
	put('ts/package.json', { name: 'yampdf', repository: 'https://github.com/CartagoGit/yampdf.git' });
	put('java/pom.xml', '<project><groupId>io.yampdf</groupId><artifactId>yampdf-java</artifactId></project>');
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
 const dotnetProof = {kind:'dotnet-public-installed-default-render-v1',status:'passed',version:lane.version,origin:'https://api.nuget.org/v3/index.json',
  packageSha256:sha256,manifestSha256:sha256,worker,engine,scratchRemoved:true,
  cold:{mergedPages:2,network:'bridge',bytes:100,sha256,mergedSha256:sha256,log:'managed cold passed: 100 bytes'},
  warm:{mergedPages:2,network:'none',bytes:100,sha256,mergedSha256:sha256,log:'managed warm passed: 100 bytes'}};
 expect(matchesPublicConsumer(nuget, receipt, dotnetProof)).toBe(true);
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
