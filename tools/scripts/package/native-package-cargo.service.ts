import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { cargoToolboxImage, runToolboxCargo, toolboxCargoArgs, verifyToolboxOutputs } from '../rust/cargo-route.service.ts';
import { DOCKER } from '../toolbox/toolbox.script.ts';
import { cargoHostTarget, readLockedCargoGraph, type LockedCargoGraph } from './native-notices.service.ts';

const TARGET = 'x86_64-unknown-linux-gnu';
const SIGNING_FEATURE = 'pdf-signatures';
type Variant = 'slim' | 'slim-signing' | 'native-sdk';

/** Cargo IDs and edges are opaque. Translate only manifest paths inside the two package mounts. */
export function mapPackageCargoPaths(graph: LockedCargoGraph, manifest: string, workspace: string): LockedCargoGraph {
	const packages = graph.packages.map(pkg => {
		if (pkg.id === graph.resolve.root && pkg.source === null && pkg.manifest_path === '/work/Cargo.toml') {
			return { ...pkg, manifest_path: manifest };
		}
		const match = /^\/build\/cargo\/registry\/src\/([a-zA-Z0-9_-][a-zA-Z0-9_.-]*)\/([a-zA-Z0-9][a-zA-Z0-9_+.-]*)\/Cargo\.toml$/u.exec(pkg.manifest_path);
		if (!match || pkg.source !== 'registry+https://github.com/rust-lang/crates.io-index'
			|| match[2] !== `${pkg.name}-${pkg.version}`) {
			throw new Error(`Unexpected toolbox Cargo source for ${pkg.name} ${pkg.version}`);
		}
		const path = join(workspace, 'cargo/registry/src', match[1]!, match[2], 'Cargo.toml');
		if (realpathSync(path) !== path) throw new Error('Toolbox Cargo manifest escaped the package workspace');
		return { ...pkg, manifest_path: path };
	});
	if (!packages.some(pkg => pkg.id === graph.resolve.root && pkg.manifest_path === manifest)) {
		throw new Error('Missing toolbox Cargo package root');
	}
	return { ...graph, packages };
}

export function readToolboxPackageGraph(image: string, manifest: string, workspace: string, features: string[]): LockedCargoGraph {
	const name = `yampdf-package-metadata-${randomUUID()}`;
	const command = toolboxCargoArgs(image, dirname(manifest), workspace, { ...process.env, CARGO_NET_OFFLINE: 'true' }, name);
	try {
		const metadata = execFileSync(DOCKER, [...command, 'metadata', '--locked', '--format-version', '1',
			'--filter-platform', TARGET, '--manifest-path', '/work/Cargo.toml',
			...(features.length ? ['--features', features.join(',')] : [])],
		{ encoding: 'utf8', timeout: 60_000, maxBuffer: 8 * 1024 * 1024 });
		return mapPackageCargoPaths(JSON.parse(metadata), manifest, workspace);
	} catch (error) {
		spawnSync(DOCKER, ['rm', '--force', name], { stdio: 'ignore', timeout: 5_000 });
		throw error;
	}
}

function packageCompiler(crate: string) {
	const env = process.env;
	const certified = env.CI === 'true' || env.GITHUB_ACTIONS === 'true';
	if (certified && env.YAMPDF_TOOLCHAIN?.trim() === 'toolbox') {
		throw new Error('Certified package builds require the host Cargo toolchain');
	}
	const image = cargoToolboxImage(crate, certified ? { ...env, CI: 'true' } : env);
	// The toolbox preflight verifies both cargo and rustc against the pinned Linux x64 triple.
	const cargoTarget = image ? TARGET : cargoHostTarget();
	if (cargoTarget !== TARGET || (env.CARGO_BUILD_TARGET && env.CARGO_BUILD_TARGET !== TARGET)) {
		throw new Error(`Package builds require ${TARGET}`);
	}
	const base = resolve(crate, env.CARGO_TARGET_DIR || 'target');
	const workspace = image ? join(base, 'package-toolbox', image.slice(7)) : base;
	return { image, workspace, cargoTarget, env };
}

const SIGNING_CASE = 'launched_worker_loads_owner_only_config_and_performs_certification_then_distinct_approval';

export function verifyInstalledSigningWorker(crate: string, worker: string, cwd: string): void {
	const { image, workspace, env } = packageCompiler(crate);
	const target = join(image ? '/build' : workspace, 'package-signing');
	const args = ['--locked', '--release', '--target-dir', target,
		'--features', SIGNING_FEATURE, '--test', 'worker_signing_spec', SIGNING_CASE, '--', '--exact'];
	let output = '';
	let status: number | null;
	if (image) {
		status = runToolboxCargo(image, crate, workspace, ['test', ...args], {
			offline: true, signingWorker: worker, messages: text => { output = text; },
		});
	} else {
		const environment: NodeJS.ProcessEnv = { ...env, YAMPDF_SIGNING_TEST_WORKER: worker };
		delete environment.YAMPDF_SIGNER_CONFIG;
		const child = spawnSync('cargo', ['test', '--offline', '--manifest-path', join(crate, 'Cargo.toml'), ...args],
			{ cwd, env: environment, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], timeout: 240_000 });
		if (child.error) throw child.error;
		status = child.status;
		output = child.stdout;
	}
	// Cargo returns success for an exact filter that matched no tests.
	if (status !== 0 || !output.includes(`test ${SIGNING_CASE} ... ok`) || !output.includes('1 passed; 0 failed')) {
		throw new Error('Configured installed signing worker smoke failed or did not run');
	}
}

/** Select one compiler and one registry for all package artifacts, notices and SBOM inputs. */
export function buildPackageCargo(manifest: string, variant: Variant) {
	const crate = dirname(manifest);
	const { image, workspace, cargoTarget, env } = packageCompiler(crate);
	const sdk = variant === 'native-sdk';
	const signing = variant === 'slim-signing';
	console.log(`Building native package with ${image ? 'Rust toolbox ' + image : 'host Cargo'}`);

	function build(signingWorker: boolean) {
		const subdir = signingWorker ? 'package-signing' : image ? 'target' : '';
		const target = join(workspace, subdir);
		const selection = signingWorker ? ['--features', SIGNING_FEATURE, '--bin', 'yampdf-worker']
			: sdk ? ['--lib', '--bin', 'yampdf-engine'] : [];
		const args = ['build', '--locked', '--release', ...selection, '--target-dir', image ? `/build/${subdir}` : target];
		if (image) {
			const status = runToolboxCargo(image, crate, workspace, args);
			if (status !== 0) {
				const hint = signingWorker ? ' The signing worker requires pkg-config and OpenSSL development headers (libssl-dev).' : '';
				throw new Error(`Toolbox Cargo package build failed (exit ${status}).${hint}`);
			}
		} else {
			execFileSync('cargo', args, { cwd: crate, stdio: 'inherit' });
		}
		const output = join(target, env.CARGO_BUILD_TARGET || '', 'release');
		if (image) verifyToolboxOutputs(output, signingWorker ? ['yampdf-worker']
			: ['libyampdf.so', 'yampdf-engine', ...(sdk ? [] : ['yampdf-worker'])]);
		return output;
	}

	const release = build(false);
	const worker = sdk ? null : join(signing ? build(true) : release, 'yampdf-worker');
	const graph = (features: string[]) => image
		? readToolboxPackageGraph(image, manifest, workspace, features)
		: readLockedCargoGraph(manifest, cargoTarget, features);
	return { release, worker, cargoTarget, cargo: graph([]), signingCargo: signing ? graph([SIGNING_FEATURE]) : null };
}
