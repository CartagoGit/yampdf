import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { LockedCargoGraph } from './native-notices.service.ts';
import { nativeCoreSbom, verifyNativeCoreSbom } from './native-sbom.service.ts';

const digest = 'a'.repeat(64);
const dependencyDigest = 'b'.repeat(64);
const registry = 'registry+https://github.com/rust-lang/crates.io-index';
const identity = { version: '0.2.0', target: 'x86_64-unknown-linux-gnu', librarySha256: digest };
const root = { id: 'root', name: 'yampdf', version: identity.version, license: 'BSD-3-Clause', source: null, manifest_path: 'Cargo.toml' };
const crate = (name: string) => ({ id: name, name, version: '1.0.0', license: 'MIT', source: registry, manifest_path: 'Cargo.toml' });
const edge = (pkg: string, kind: 'dev' | 'build' | null) => ({ name: pkg, pkg, dep_kinds: [{ kind }] });
const graph: LockedCargoGraph = {
	packages: [root, crate('runtime'), crate('build-time'), crate('dev-only')],
	resolve: {
		root: root.id,
		nodes: [
			{ id: root.id, deps: [edge('dev-only', 'dev'), edge('runtime', null)] },
			{ id: 'runtime', deps: [edge('build-time', 'build')] },
			{ id: 'build-time', deps: [] },
			{ id: 'dev-only', deps: [] },
		],
	},
};

function fixture(check: (manifest: string) => void): void {
	const folder = mkdtempSync(join(tmpdir(), 'yampdf-native-sbom-'));
	try {
		const lock = ['runtime', 'build-time'].map((name) =>
			`[[package]]\nname = "${name}"\nversion = "1.0.0"\nsource = "${registry}"\nchecksum = "${dependencyDigest}"\n`);
		writeFileSync(join(folder, 'Cargo.lock'), lock.join('\n'));
		check(join(folder, 'Cargo.toml'));
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
}

test('native core SBOM binds the built library and captures locked normal and build dependency edges', () => fixture((manifest) => {
	const bom = nativeCoreSbom(manifest, graph, identity);
	expect(bom.metadata.component.hashes).toEqual([{ alg: 'SHA-256', content: digest }]);
	expect(bom.components.map(({ name }) => name)).toEqual(['build-time', 'runtime']);
	expect(bom.components[1]?.externalReferences).toEqual([{
		type: 'distribution', url: 'https://static.crates.io/crates/runtime/runtime-1.0.0.crate',
		hashes: [{ alg: 'SHA-256', content: dependencyDigest }],
	}]);
	expect(bom.dependencies).toContainEqual({ ref: 'pkg:cargo/runtime@1.0.0', dependsOn: ['pkg:cargo/build-time@1.0.0'] });
	expect(verifyNativeCoreSbom(JSON.stringify(bom), identity)).toBe(2);
}));

test('native core SBOM refuses mismatched output, unlocked sources and incomplete graphs', () => fixture((manifest) => {
	const bom = nativeCoreSbom(manifest, graph, identity);
	expect(() => nativeCoreSbom(manifest, graph, { ...identity, version: '0.2.1' })).toThrow('SBOM subject');
	const unlocked = { ...graph, resolve: { ...graph.resolve, nodes: graph.resolve.nodes.map((node) =>
		node.id === 'root' ? { ...node, deps: [edge('dev-only', null)] } : node) } };
	expect(() => nativeCoreSbom(manifest, unlocked, identity)).toThrow('No verified locked registry source');
	expect(() => verifyNativeCoreSbom(JSON.stringify(bom), { ...identity, librarySha256: dependencyDigest })).toThrow('staged library');
	expect(() => verifyNativeCoreSbom(JSON.stringify(bom), { ...identity, target: 'aarch64-unknown-linux-gnu' })).toThrow('staged library');
	const incomplete = { ...bom, dependencies: bom.dependencies.filter(({ ref }) => ref !== 'pkg:cargo/runtime@1.0.0') };
	expect(() => verifyNativeCoreSbom(JSON.stringify(incomplete), identity)).toThrow('missing a dependency node');
	const withoutSources = { ...bom, components: bom.components.map((component) => ({ ...component, externalReferences: [] })) };
	expect(() => verifyNativeCoreSbom(JSON.stringify(withoutSources), identity)).toThrow('locked source digest');
	const duplicate = { ...bom, components: [...bom.components, bom.components[0]] };
	expect(() => verifyNativeCoreSbom(JSON.stringify(duplicate), identity)).toThrow('repeated package identity');
}));
