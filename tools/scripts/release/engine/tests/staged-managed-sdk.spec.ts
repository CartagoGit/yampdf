import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { nativePlatformTargets } from '../../../../../libs/native/platform-package.service.ts';
import { parseWorkerAssetManifest, workerAssetFilename } from '../../../../../libs/native/worker-assets.service.ts';
import { buildCompatibility, readCoreRequirement } from '../compatibility.service.ts';
import { git } from '../git.helper.ts';
import { componentVersionAt, planRelease, type PolicyOptions } from '../planner.service.ts';
import { admitManagedWorkerManifest, adoptedCoreVersionAtRelease, managedWorkerAdoptionFromWorkingTree } from '../php-worker-adoption.service.ts';
import { preAlphaFixturePolicy } from './fixture.helper.ts';
import { loadRegistry, type ComponentDef, type Registry } from '../registry.helper.ts';

const policy: PolicyOptions = { preReleaseBumpAsMinor: false, adoptDependencyAs: 'patch', propagateBreakingToDependents: true };
const sdkIds = ['go', 'dotnet', 'java'] as const;
const sdkVersions = { go: '0.2.0', dotnet: '0.3.0', java: '0.4.0' };

function fixture() {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-staged-managed-'));
	const run = (...args: string[]) => git(args, root).trim();
	const write = (path: string, value: string) => {
		const absolute = join(root, path);
		mkdirSync(dirname(absolute), { recursive: true });
		writeFileSync(absolute, value);
	};
	const commit = (subject: string) => { run('add', '-A'); run('commit', '-qm', subject); return run('rev-parse', 'HEAD'); };
	const tag = (name: string, revision: string) => run('tag', '-a', name, revision, '-m', name);
	const core: ComponentDef = { title: 'Fixture core', path: 'core', kind: 'rust', registry: null,
		manifest: 'core/Cargo.toml', versionField: 'package.version', tagPrefix: 'core/v', dependsOn: [],
		publishable: true, publicApi: ['core/src/lib.rs'], validations: [] };
	const components: Record<string, ComponentDef> = { core };
	for (const id of sdkIds) {
		components[id] = { title: `Fixture ${id}`, path: `bindings/${id}`, kind: id, registry: null,
			manifest: null, versionField: null, versionSource: 'ledger', workerManifest: `bindings/${id}/worker-assets.json`,
			tagPrefix: `${id}/v`, dependsOn: ['core'], publishable: false, publicApi: [`bindings/${id}/api.snapshot.json`], validations: [] };
	}
	const registry: Registry = { schemaVersion: 1, components };
	const versions = { core: '0.1.0', ...sdkVersions };
	const ledger = () => write('releases/state.json', `${JSON.stringify({ versions, published: {} }, null, 2)}\n`);
	const writeRegistry = () => write('releases/components.json', `${JSON.stringify(registry, null, 2)}\n`);
	const pin = (releaseTag: string, revision: string, coreVersion: string) => `${JSON.stringify(parseWorkerAssetManifest({
		schemaVersion: 1, releaseTag, revision, coreVersion,
		assets: nativePlatformTargets().map(({ id }, index) => ({ target: id, filename: workerAssetFilename(id), bytes: index + 10, sha256: 'a'.repeat(64) })),
	}), null, 2)}\n`;
	const adopt = (manifest: string) => { for (const id of sdkIds) write(components[id]!.workerManifest!, manifest); };
	run('init', '-q', '-b', 'main');
	run('config', 'user.name', 'YamPdf fixture'); run('config', 'user.email', 'fixture@example.invalid'); run('config', 'commit.gpgsign', 'false');
	writeRegistry(); ledger();
	write('releases/policy.json', JSON.stringify(preAlphaFixturePolicy()));
	write('package.json', '{"version":"0.1.0"}\n');
	write('core/Cargo.toml', '[package]\nname = "fixture-core"\nversion = "0.1.0"\n');
	write('core/src/lib.rs', 'pub fn render() -> String { String::from("old") }\n');
	for (const id of sdkIds) write(`bindings/${id}/api.snapshot.json`, '[{"name":"render","signature":"render()","deprecated":false}]\n');
	// The development source descriptors deliberately have unrelated versions.
	write('bindings/go/go.mod', 'module example.invalid/fixture\n\ngo 1.21\n');
	write('bindings/dotnet/YamPdf.csproj', '<Project><PropertyGroup><Version>0.0.0-dev</Version></PropertyGroup></Project>\n');
	write('bindings/java/pom.xml', '<project><version>0.1.0-SNAPSHOT</version></project>\n');
	const worker = commit('fixture: certified core source');
	tag('v0.1.0', worker); tag('core/v0.1.0', worker); run('update-ref', 'refs/remotes/origin/main', worker);
	const initialManifest = pin('v0.1.0', worker, '0.1.0');
	adopt(initialManifest);
	write('package.json', '{"version":"0.1.1"}\n');
	const sdk = commit('fixture: SDKs adopt released core');
	tag('v0.1.1', sdk); for (const id of sdkIds) tag(`${id}/v${sdkVersions[id]}`, sdk);
	run('update-ref', 'refs/remotes/origin/main', sdk);
	return { root, registry, versions, sdk, worker, initialManifest, write, writeRegistry, ledger, commit, tag, run, pin, adopt,
		cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

test('staged SDK version and compatibility follow ledger and embedded admitted worker rather than development manifests', () => {
	const f = fixture();
	try {
		const registry = loadRegistry(f.root);
		const compatibility = buildCompatibility(registry, { ...f.versions, core: '0.2.0' }, f.root);
		for (const id of sdkIds) {
			const definition = registry.components[id]!;
			expect(componentVersionAt(f.sdk, id, definition, f.root)).toBe(sdkVersions[id]);
			expect(adoptedCoreVersionAtRelease(id, definition, f.sdk, f.root)).toBe('0.1.0');
			expect(compatibility.components[id]).toMatchObject({ version: sdkVersions[id], coreVersion: '0.1.0', coreVersionRange: '=0.1.0' });
			expect(readCoreRequirement(f.root, id, definition.kind, null, definition).source).toBe(definition.workerManifest!);
		}
		// The first source release had metadata but no embedded worker yet.
		expect(adoptedCoreVersionAtRelease('go', registry.components.go!, f.worker, f.root)).toBeNull();
		const legacy = { ...registry.components.go!, versionSource: undefined, workerManifest: undefined };
		expect(componentVersionAt(f.sdk, 'go', legacy, f.root)).toBe(sdkVersions.go);
		expect(() => admitManagedWorkerManifest(f.pin('v0.1.0', f.sdk, '0.1.0'), f.root, 'go')).toThrow('revision does not match');
		expect(() => admitManagedWorkerManifest(f.pin('v0.1.0', f.worker, '0.2.0'), f.root, 'go')).toThrow('disagrees with tagged core');
		expect(admitManagedWorkerManifest(JSON.stringify(JSON.parse(f.initialManifest)), f.root, 'dotnet').coreVersion).toBe('0.1.0');
		expect(() => admitManagedWorkerManifest(f.initialManifest.replace('\"schemaVersion\": 1,', '\"schemaVersion\": 1, \"schemaVersion\": 1,'), f.root, 'go')).toThrow('not in canonical release form');
		rmSync(join(f.root, registry.components.go!.workerManifest!));
		expect(managedWorkerAdoptionFromWorkingTree('go', registry.components.go!, f.root)).toBeNull();
		expect(() => managedWorkerAdoptionFromWorkingTree('go', { ...registry.components.go!, publishable: true }, f.root)).toThrow('missing managed worker manifest');
		const removed = f.commit('fixture: accidentally drop a previously admitted pin');
		const plan = planRelease(registry, { versions: f.versions, adopted: { go: '0.1.0' }, revision: f.sdk }, f.sdk, removed, policy, f.root);
		expect(plan.blockers).toContain('go would remove its admitted worker core 0.1.0');
	} finally { f.cleanup(); }
});

test('unrelated core bump leaves staged SDK releases unchanged until the exact worker pin changes', () => {
	const f = fixture();
	try {
		f.write('core/src/lib.rs', 'pub fn render() -> String { String::from("new") }\n');
		f.write('core/Cargo.toml', '[package]\nname = "fixture-core"\nversion = "0.1.1"\n');
		f.versions.core = '0.1.1'; f.ledger();
		f.write('package.json', '{"version":"0.1.2"}\n');
		const coreRelease = f.commit('fixture: unrelated core patch');
		const published = { versions: { core: '0.1.0', ...sdkVersions }, adopted: { go: '0.1.0', dotnet: '0.1.0', java: '0.1.0' }, revision: f.sdk };
		const first = planRelease(loadRegistry(f.root), published, f.sdk, coreRelease, policy, f.root);
		expect(first.blockers).toEqual([]);
		for (const id of sdkIds) {
			expect(first.components.find(plan => plan.component === id)).toMatchObject({ publish: false, nextVersion: sdkVersions[id], adoptedCoreVersion: '0.1.0', previousAdoptedCoreVersion: '0.1.0' });
		}
		f.tag('v0.1.2', coreRelease); f.tag('core/v0.1.1', coreRelease);
		f.run('update-ref', 'refs/remotes/origin/main', coreRelease);
		f.adopt(f.pin('v0.1.2', coreRelease, '0.1.1'));
		const next = f.commit('fixture: explicitly adopt certified core');
		const second = planRelease(loadRegistry(f.root), { ...published, versions: { ...published.versions, core: '0.1.1' }, revision: coreRelease }, coreRelease, next, policy, f.root);
		expect(second.blockers).toEqual([]);
		for (const id of sdkIds) {
			const plan = second.components.find(value => value.component === id)!;
			expect(plan.publish).toBe(true);
			expect(plan.currentVersion).toBe(sdkVersions[id]);
			expect(plan.nextVersion).not.toBe(sdkVersions[id]);
			expect(plan.adoptedCoreVersion).toBe('0.1.1');
			expect(plan.previousAdoptedCoreVersion).toBe('0.1.0');
		}
	} finally { f.cleanup(); }
});
