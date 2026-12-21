import { expect, test } from 'bun:test';
import { executeMatrixLanes, planMatrixLanes, pythonArtifactInventory, mavenArtifactInventory, type MatrixLane } from './public-distribution-matrix.script.ts';
import { mavenBundleLayout } from './registry-candidate.script.ts';
import type { PackageDistribution } from '../../../libs/package-downloads/downloads.model.ts';

const commit = 'a'.repeat(40);
const digest = 'b'.repeat(64);
const catalog = { components: { ts: { tagPrefix: 'ts/v', registry: 'npm' }, go: { tagPrefix: 'go/v', registry: null } } };
const distribution = { candidateFormats: { ts: {}, go: { plannedRegistry: 'go-modules' } } };
const release = { versions: { ts: '0.1.0', go: '0.2.0' } };
const packageReceipt = { identity: { componentId: 'ts', published: true, registry: 'npm' }, verifiedPublishedVersion: '0.1.0', releasedCommit: commit,
	installation: { kind: 'published', version: '0.1.0', url: 'https://www.npmjs.com/package/yampdf/v/0.1.0', command: 'npm install yampdf@0.1.0' } } as PackageDistribution;

test('includes planned registries and only admits an exact verified public listing', () => {
	const lanes = planMatrixLanes(catalog, distribution, release, [packageReceipt], () => commit);
	expect(lanes).toMatchObject([{ component: 'ts', status: 'ready', componentTag: 'ts/v0.1.0', commit },
		{ component: 'go', status: 'unverified', registry: 'go-modules', publicUrl: null, componentTag: 'go/v0.2.0' }]);
	const wrong = { ...packageReceipt, verifiedPublishedVersion: '0.3.0' };
	expect(planMatrixLanes(catalog, distribution, release, [wrong], () => commit)[0]!.status).toBe('unverified');
	expect(planMatrixLanes(catalog, distribution, release, [packageReceipt], () => 'c'.repeat(40))[0]!.status).toBe('unverified');
	expect(() => planMatrixLanes(catalog, distribution, { versions: {} }, [], () => commit)).toThrow('Missing matrix release identity');
});

test('live matrix is sequential and refuses missing, invalid and failed proof lanes', async () => {
	const lanes = planMatrixLanes(catalog, distribution, release, [packageReceipt], () => commit);
	const visited: string[] = [];
	const proof = await executeMatrixLanes(lanes, async lane => { visited.push(lane.component); return { receiptSha256: digest, receiptFile: 'proof.json' }; });
	expect(visited).toEqual(['ts']);
	expect(proof.complete).toBe(false);
	expect(proof.results.map(item => item.result)).toEqual(['passed', 'pending']);
	const ready = lanes.map(lane => ({ ...lane, status: 'ready' } satisfies MatrixLane));
	expect((await executeMatrixLanes(ready, async () => ({ receiptSha256: digest, receiptFile: 'proof.json' }))).complete).toBe(true);
	expect((await executeMatrixLanes(ready, async () => null)).complete).toBe(false);
	expect((await executeMatrixLanes(ready, async () => ({ receiptSha256: 'invalid', receiptFile: 'proof.json' }))).complete).toBe(false);
	expect((await executeMatrixLanes(ready, async () => ({ receiptSha256: digest, receiptFile: '../proof.json' }))).complete).toBe(false);
	expect((await executeMatrixLanes(ready, async () => { throw Error('failed'); })).results.map(item => item.result)).toEqual(['failed', 'failed']);
});

test('Python replay only admits the exact wheel and sdist inventory', () => {
	const receipt = { kind: 'verified-pypi-publication', version: '0.1.0', commit, workflowCommit: commit, run: 1, attempt: 1, packagePromotion: 1,
		files: [{ file: 'yampdf-0.1.0-py3-none-any.whl' }, { file: 'yampdf-0.1.0.tar.gz' }] };
	expect(pythonArtifactInventory(receipt)).toEqual(['SHA256SUMS', 'provenance.json', 'receipt.json', 'yampdf-0.1.0-py3-none-any.whl', 'yampdf-0.1.0.tar.gz']);
	expect(() => pythonArtifactInventory({ ...receipt, files: [{ file: '../evil.whl' }, receipt.files[1]!] })).toThrow();
	expect(() => pythonArtifactInventory({ ...receipt, files: [receipt.files[0]!, receipt.files[0]!] })).toThrow();
});

test('Maven replay binds all public archive bytes while admitting the exact private rehearsal inventory', () => {
	const version = '0.3.2';
	const layout = mavenBundleLayout(version);
	const archives = layout.files.map(name => ({ name, bytes: 42, sha256: digest }));
	const receipt = { kind: 'verified-maven-publication', version, commit, workflowCommit: commit, run: 1, attempt: 1, packagePromotion: 1, archives };
	const artifacts = [...archives.map(({ name, ...identity }) => ({ file: name, ...identity })),
		{ file: layout.zip, bytes: 43, sha256: digest }, { file: 'rehearsal-signing-key.gpg', bytes: 44, sha256: digest }];
	const candidate = { schemaVersion: 1, component: 'java', commit, version, artifacts, consumers: [{ platform: "linux-x64-glibc", archives: [digest] }] };
	expect(mavenArtifactInventory(receipt, candidate)).toEqual(['SHA256SUMS', 'provenance.json', 'receipt.json', ...artifacts.map(file => file.file)].sort());
	expect(() => mavenArtifactInventory(receipt, { ...candidate, commit: 'b'.repeat(40) })).toThrow();
	expect(() => mavenArtifactInventory(receipt, { ...candidate, artifacts: artifacts.slice(1) })).toThrow();
	expect(() => mavenArtifactInventory(receipt, { ...candidate, artifacts: [{ ...artifacts[0]!, bytes: 43 }, ...artifacts.slice(1)] })).toThrow();
	expect(() => mavenArtifactInventory(receipt, { ...candidate, artifacts: [...artifacts.slice(0, -1), { ...artifacts.at(-1)!, file: '../evil.gpg' }] })).toThrow();
	expect(() => mavenArtifactInventory(receipt, { ...candidate, artifacts: [...artifacts.slice(0, -1), artifacts[0]!] })).toThrow();
});

test('native package managers are separate required channels tied to the same core identity', () => {
	const nativeCatalog = { components: { core: { tagPrefix: 'core/v', registry: 'crates.io' } } };
	const channels = [{ id: 'conan', registry: 'conan-center', packageName: 'yampdf', format: 'conan-recipe', status: 'planned' },
		{ id: 'vcpkg', registry: 'vcpkg', packageName: 'yampdf', format: 'vcpkg-port', status: 'planned' }];
	const lanes = planMatrixLanes(nativeCatalog, { candidateFormats: { core: { additionalChannels: channels } } }, { versions: { core: '0.15.0' } }, [], () => commit);
	expect(lanes.map(lane => [lane.registry, lane.version, lane.commit, lane.status])).toEqual(['crates.io', 'conan-center', 'vcpkg'].map(registry => [registry, '0.15.0', commit, 'unverified']));
	expect(() => planMatrixLanes(nativeCatalog, { candidateFormats: { core: { additionalChannels: [channels[0]!, channels[0]!] } } }, { versions: { core: '0.15.0' } }, [], () => commit)).toThrow('duplicate');
});
