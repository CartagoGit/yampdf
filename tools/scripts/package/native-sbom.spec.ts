import { expect, test } from 'bun:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { LockedCargoGraph } from './native-notices.service.ts';
import { nativeCoreSbom, verifyNativeCoreSbom } from './native-sbom.service.ts';
import { buildPackageCargo, mapPackageCargoPaths, verifyInstalledSigningWorker } from './native-package-cargo.service.ts';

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

test('host and mounted Cargo graphs produce byte-identical SBOM evidence', () => fixture(manifest => {
	const workspace = join(dirname(manifest), 'build');
	const packages = graph.packages.map(pkg => {
		if (pkg.id === graph.resolve.root) return { ...pkg, manifest_path: '/work/Cargo.toml' };
		const suffix = `cargo/registry/src/cache-id/${pkg.name}-${pkg.version}`;
		mkdirSync(join(workspace, suffix), { recursive: true });
		writeFileSync(join(workspace, suffix, 'Cargo.toml'), '[package]\n');
		return { ...pkg, manifest_path: `/build/${suffix}/Cargo.toml` };
	});
	const mapped = mapPackageCargoPaths({ ...graph, packages }, manifest, workspace);
	const actual = JSON.stringify(nativeCoreSbom(manifest, mapped, identity));
	expect(actual).toBe(JSON.stringify(nativeCoreSbom(manifest, graph, identity)));
	expect(actual).not.toContain(workspace);
	expect(actual).not.toContain('/build/');
}));

test('a certified package cannot switch to a local toolbox compiler', () => {
	const helper = join(import.meta.dir, 'native-package-cargo.service.ts');
	const probe = spawnSync(process.execPath, ['-e',
		`import { buildPackageCargo } from ${JSON.stringify(helper)}; buildPackageCargo('Cargo.toml', 'native-sdk');`],
	{ encoding: 'utf8', env: { CI: 'true', YAMPDF_TOOLCHAIN: 'toolbox' } });
	expect(probe.status).toBe(1);
	expect(probe.stderr).toContain('Certified package builds require the host Cargo toolchain');
});

test.skipIf(process.env.YAMPDF_TEST_CARGO_TOOLBOX !== '1' || process.env.CI === 'true' || process.env.GITHUB_ACTIONS === 'true')(
	'package routes keep standard, signing and SDK binaries separate with offline matching Cargo metadata', () => {
		const folder = mkdtempSync(join(tmpdir(), 'yampdf-package-cargo-'));
		const manifest = join(folder, 'Cargo.toml');
		const original = { toolchain: process.env.YAMPDF_TOOLCHAIN, target: process.env.CARGO_TARGET_DIR, offline: process.env.CARGO_NET_OFFLINE };
		try {
			mkdirSync(join(folder, 'src/bin'), { recursive: true });
			writeFileSync(manifest, '[package]\nname = "yampdf"\nversion = "1.0.0"\nedition = "2021"\n[lib]\ncrate-type = ["cdylib"]\n[features]\npdf-signatures = []\n');
			writeFileSync(join(folder, 'Cargo.lock'), 'version = 4\n\n[[package]]\nname = "yampdf"\nversion = "1.0.0"\n');
			writeFileSync(join(folder, 'src/lib.rs'), '#[no_mangle] pub extern "C" fn fixture() -> u32 { 42 }\n');
			writeFileSync(join(folder, 'src/bin/yampdf-engine.rs'), 'fn main(){println!("engine");}\n');
			writeFileSync(join(folder, 'src/bin/yampdf-worker.rs'), 'fn main(){println!("{}", cfg!(feature="pdf-signatures"));}\n');
			process.env.CARGO_NET_OFFLINE = 'true';
			mkdirSync(join(folder, 'tests'));
			for (const route of ['host', 'toolbox']) {
				process.env.YAMPDF_TOOLCHAIN = route;
				process.env.CARGO_TARGET_DIR = join(folder, route);
				const sdk = buildPackageCargo(manifest, 'native-sdk');
				expect(sdk.worker).toBeNull();
				expect(existsSync(join(sdk.release, 'yampdf-worker'))).toBe(false);
				expect(execFileSync(join(sdk.release, 'yampdf-engine'), [], { encoding: 'utf8' }).trim()).toBe('engine');
				const normal = buildPackageCargo(manifest, 'slim');
				const signing = buildPackageCargo(manifest, 'slim-signing');
				expect(signing.worker).not.toBe(normal.worker);
				expect(execFileSync(signing.worker!, [], { encoding: 'utf8' }).trim()).toBe('true');
				expect(execFileSync(normal.worker!, [], { encoding: 'utf8' }).trim()).toBe('false');
				expect(signing.signingCargo?.resolve.nodes[0]).toMatchObject({ features: ['pdf-signatures'] });
				expect(signing.cargo.resolve.nodes[0]).toMatchObject({ features: [] });
				const testFile = join(folder, 'tests/worker_signing_spec.rs');
				writeFileSync(testFile, `
					#[test] fn launched_worker_loads_owner_only_config_and_performs_certification_then_distinct_approval() {
						assert!(std::env::var_os("YAMPDF_SIGNER_CONFIG").is_none());
						let worker = std::env::var_os("YAMPDF_SIGNING_TEST_WORKER").unwrap();
						let output = std::process::Command::new(worker).output().unwrap();
						assert_eq!(String::from_utf8_lossy(&output.stdout).trim(), "true");
					}
				`);
				verifyInstalledSigningWorker(folder, signing.worker!, folder);
				writeFileSync(testFile, '#[test] fn unrelated_test() {}\n');
				expect(() => verifyInstalledSigningWorker(folder, signing.worker!, folder)).toThrow('did not run');
				for (const result of [normal, signing, sdk]) {
					expect(result.cargoTarget).toBe(identity.target);
					expect(result.cargo.packages[0]?.manifest_path).toBe(manifest);
					const librarySha256 = createHash('sha256').update(readFileSync(join(result.release, 'libyampdf.so'))).digest('hex');
					const subject = { version: '1.0.0', target: result.cargoTarget, librarySha256 };
					expect(verifyNativeCoreSbom(JSON.stringify(nativeCoreSbom(manifest, result.cargo, subject)), subject)).toBe(0);
				}
			}
		} finally {
			for (const [key, value] of Object.entries({ YAMPDF_TOOLCHAIN: original.toolchain, CARGO_TARGET_DIR: original.target, CARGO_NET_OFFLINE: original.offline })) {
				if (value === undefined) delete process.env[key];
				else process.env[key] = value;
			}
			rmSync(folder, { recursive: true, force: true });
		}
	}, 90_000,
);
