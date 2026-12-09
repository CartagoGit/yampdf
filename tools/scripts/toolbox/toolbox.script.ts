#!/usr/bin/env bun
// YamPdf toolbox helper — the ONE project Docker image (PROJECT-POLICY §3).
// Tools convention §3.1: TypeScript + Bun. Replaces scripts/toolbox.sh.
// Usage: bun tools/scripts/toolbox/toolbox.script.ts build | run <cmd...> | shell
// NOTE: always the WSL-native /usr/bin/docker — the Windows Docker Desktop CLI
// on PATH talks to a different daemon that cannot see this image. Containers
// run as the invoking user so artifacts are never root-owned.
//
// The reusable pieces are EXPORTED: the native toolchain helper runs cargo in
// this same image, so the image name, the mounts and the cache live in ONE
// place instead of being copied into a second script.
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DOCKER = '/usr/bin/docker';
export const IMAGE = 'yampdf-toolbox';
export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
// The repo root may itself live under another checkout's .cache (delendai
// worktrees): mount the top-level project root too so nested repo paths are
// visible inside the container at the SAME absolute path (worker transport).
export const TOP = ROOT.includes('/.cache/') ? ROOT.slice(0, ROOT.indexOf('/.cache/')) : ROOT;
// The Rust registry cache lives OUTSIDE any checkout: every worktree of the
// same project shares ONE downloaded registry, and cargo can WRITE to it as
// the invoking user (the image installs the toolchain read-only under
// /usr/local, so CARGO_HOME has to be a writable mount).
export const CARGO_CACHE = join(TOP, '.cache/yampdf/cargo');

/** Create the registry cache as the invoking user (docker would own it otherwise). */
export function ensureCargoCache(): void {
	mkdirSync(CARGO_CACHE, { recursive: true });
}

/** Where the container sees a host path. */
export function containerPath(hostPath: string): string {
	if (hostPath === ROOT) return '/work';
	if (hostPath.startsWith(`${ROOT}/`)) return `/work/${hostPath.slice(ROOT.length + 1)}`;
	return hostPath; // under TOP: mounted at the same absolute path
}

/** The mounts every toolbox container gets. */
export function toolboxMounts(): string[] {
	ensureCargoCache();
	const mounts = ['-v', `${ROOT}:/work`];
	if (TOP !== ROOT) mounts.push('-v', `${TOP}:${TOP}`);
	mounts.push('-v', `${CARGO_CACHE}:/cargo`);
	return mounts;
}

/** The env every toolbox container gets: a writable CARGO_HOME and a HOME. */
export function toolboxEnv(): string[] {
	return ['-e', 'CARGO_HOME=/cargo', '-e', 'HOME=/tmp'];
}

export function runToolbox(args: string[], interactive = false): number {
	const r = spawnSync(DOCKER, args, { stdio: 'inherit', ...(interactive ? {} : {}) });
	return r.status ?? 1;
}

/** The image is the ONE image; it is built once, on demand. */
export function imageExists(): boolean {
	return spawnSync(DOCKER, ['image', 'inspect', IMAGE], { stdio: 'ignore' }).status === 0;
}

export function buildImage(): number {
	return runToolbox(['build', '-t', IMAGE, join(ROOT, 'docker/toolbox')]);
}

/** The image exists or is built now; false when Docker cannot build it. */
export function ensureImage(log: (message: string) => void = console.log): boolean {
	if (imageExists()) return true;
	log(`toolbox image "${IMAGE}" is missing — building it once (it carries the pinned Rust toolchain)`);
	return buildImage() === 0;
}

if (import.meta.main) {
	const [cmd, ...rest] = process.argv.slice(2);
	const user = `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`;
	switch (cmd) {
		case 'build':
			process.exit(buildImage());
		case 'run':
			process.exit(runToolbox(['run', '--rm', '--user', user, ...toolboxMounts(), ...toolboxEnv(), '-w', '/work', '--shm-size=512m', IMAGE, ...rest]));
		case 'shell':
			process.exit(runToolbox(['run', '--rm', '-it', '--user', user, ...toolboxMounts(), ...toolboxEnv(), '-w', '/work', '--shm-size=512m', IMAGE, 'bash'], true));
		default:
			console.error('usage: toolbox.script.ts build | run <cmd...> | shell');
			process.exit(1);
	}
}