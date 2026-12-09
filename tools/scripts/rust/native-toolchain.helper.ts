// YamPdf native toolchain resolution — HOW the Rust core is built on this
// machine, decided once and reported out loud.
//
// The order is fixed and observable:
//   1. an explicit override (YAMPDF_TOOLCHAIN=host|toolbox),
//   2. the host cargo,
//   3. the ONE toolbox image (PROJECT-POLICY §3: a tool missing from the host
//      runs inside the project image; never an invasive host install).
//
// A machine WITHOUT Rust is a supported machine, not a broken one: the same
// command builds the same crate, with the same pinned compiler, inside the
// image the project already owns.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOCKER, IMAGE, ROOT, containerPath, ensureImage, toolboxEnv, toolboxMounts } from '../toolbox/toolbox.script.ts';

export type ToolchainRoute = 'host' | 'toolbox';

export interface Toolchain {
	readonly route: ToolchainRoute;
	/** One sentence naming the route — the build output says which one ran. */
	describe(): string;
	/** Run cargo with these arguments in the crate directory; exit code out. */
	run(args: string[], cwd: string): number;
}

const CRATE = join(ROOT, 'core');

/** The version the repository pins for every machine (rust-toolchain.toml). */
export function pinnedChannel(): string | null {
	const file = join(ROOT, 'rust-toolchain.toml');
	if (!existsSync(file)) return null;
	const match = readFileSync(file, 'utf8').match(/^\s*channel\s*=\s*"([^"]+)"/m);
	return match?.[1] ?? null;
}

/** The host cargo, or the honest reason why there is none. */
export function hostCargo(): { ok: true; version: string } | { ok: false; reason: string } {
	const r = spawnSync('cargo', ['--version'], { stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8' });
	if (r.error) return { ok: false, reason: 'cargo is not installed on this host' };
	if (r.status !== 0) return { ok: false, reason: `cargo --version exited ${r.status}` };
	return { ok: true, version: (r.stdout ?? '').trim() };
}

function hostToolchain(version: string): Toolchain {
	return {
		route: 'host',
		describe: () => `the host cargo (${version})`,
		run(args, cwd) {
			const r = spawnSync('cargo', args, { cwd, stdio: 'inherit' });
			if (r.error) return 1;
			return r.status ?? 1;
		},
	};
}

function toolboxToolchain(log: (message: string) => void): Toolchain {
	if (!existsSync(DOCKER)) {
		throw new Error(
			'no Rust toolchain on this host and no Docker at ' + DOCKER + ': install Rust, or install Docker so the ONE toolbox image (' + IMAGE + ') can build the core',
		);
	}
	if (!ensureImage(log)) {
		throw new Error('the toolbox image (' + IMAGE + ') could not be built: docker cannot build it on this machine');
	}
	const user = `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`;
	return {
		route: 'toolbox',
		describe: () => `the ONE toolbox image (${IMAGE}) with the pinned Rust toolchain`,
		run(args, cwd) {
			const r = spawnSync(
				DOCKER,
				['run', '--rm', '--user', user, ...toolboxMounts(), ...toolboxEnv(), '-w', containerPath(cwd), IMAGE, 'cargo', ...args],
				{ stdio: 'inherit' },
			);
			if (r.error) return 1;
			return r.status ?? 1;
		},
	};
}

/**
 * The toolchain this machine builds the core with. An explicit override wins;
 * otherwise the host cargo is used when there is one, and the toolbox image
 * when there is not.
 */
export function resolveToolchain(log: (message: string) => void = console.log): Toolchain {
	const forced = (process.env.YAMPDF_TOOLCHAIN ?? '').trim().toLowerCase();
	if (forced === 'toolbox') return toolboxToolchain(log);
	const host = hostCargo();
	if (forced === 'host') {
		if (!host.ok) throw new Error(`YAMPDF_TOOLCHAIN=host was requested but ${host.reason}`);
		return hostToolchain(host.version);
	}
	if (host.ok) {
		const pinned = pinnedChannel();
		if (pinned && !host.version.includes(pinned)) {
			log(`note: the host cargo (${host.version}) differs from the pinned toolchain (${pinned})`);
		}
		return hostToolchain(host.version);
	}
	log(`${host.reason} — building the core inside the ONE toolbox image (${IMAGE})`);
	return toolboxToolchain(log);
}

/** Build the crate with the resolved toolchain; returns the exit code. */
export function buildWith(toolchain: Toolchain, args: string[] = ['build', '--release']): number {
	return toolchain.run(args, CRATE);
}
