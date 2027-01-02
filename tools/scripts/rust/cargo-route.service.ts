import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { nativeTargetForCurrentRuntime } from '../../../libs/native/platform-package.service.ts';
import { assertTrustedCacheAncestry } from '../cache/repository-cache.service.ts';
import { DOCKER, TOOLBOX_IMAGE } from '../toolbox/toolbox.script.ts';

const IMAGE_ID = /^sha256:[a-f0-9]{64}$/u;
const TRIPLE = 'x86_64-unknown-linux-gnu';
const LOADER = '/lib64/ld-linux-x86-64.so.2';

/** Only a missing executable may trigger automatic fallback. Build failures stay on their original route. */
export function chooseCargoRoute(env: NodeJS.ProcessEnv, hasCargo: boolean, platform: string | undefined): 'host' | 'toolbox' {
	const forced = env.YAMPDF_TOOLCHAIN?.trim();
	if (forced && forced !== 'host' && forced !== 'toolbox') throw new Error('YAMPDF_TOOLCHAIN must be host or toolbox');
	if (forced !== 'toolbox') {
		if (hasCargo) return 'host';
		if (forced === 'host' || env.CI === 'true') throw new Error('Host Cargo is required but missing from PATH');
	}
	if (platform !== 'linux-x64-glibc') throw new Error('The Rust toolbox requires a Linux x64 glibc host. Use host Cargo for this platform.');
	if (env.CARGO_BUILD_TARGET && env.CARGO_BUILD_TARGET !== TRIPLE) {
		throw new Error(`The Rust toolbox builds only ${TRIPLE}. Unset CARGO_BUILD_TARGET=${env.CARGO_BUILD_TARGET} or use host Cargo.`);
	}
	return 'toolbox';
}

function checkedDocker(args: string[], env: NodeJS.ProcessEnv): string {
	const result = spawnSync(DOCKER, args, { env, encoding: 'utf8', timeout: 30_000 });
	if (result.status !== 0) {
		throw new Error(`Cannot use local ${TOOLBOX_IMAGE} via ${DOCKER}. Check the existing toolbox or use host Cargo. ${result.error?.message ?? result.stderr?.trim()}`);
	}
	return result.stdout.trim();
}

function containerUser(): string {
	return `${process.getuid!()}:${process.getgid!()}`;
}

export function localCargoRoute(crate: string, env: NodeJS.ProcessEnv): 'host' | 'toolbox' {
	const hasCargo = Boolean(Bun.which('cargo', { cwd: crate, PATH: env.PATH }));
	const needsPlatform = !hasCargo || env.YAMPDF_TOOLCHAIN?.trim() === 'toolbox';
	return chooseCargoRoute(env, hasCargo, needsPlatform ? nativeTargetForCurrentRuntime()?.id : undefined);
}

// Smoke-test a new tag of the same installed image without replacing other developers' toolbox.
export function localToolboxTag(env: NodeJS.ProcessEnv): string {
	const tag = env.YAMPDF_TOOLBOX_IMAGE ?? TOOLBOX_IMAGE;
	if (tag !== TOOLBOX_IMAGE && !(tag.startsWith(TOOLBOX_IMAGE + ':')
		&& /^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,127}$/u.test(tag.slice(TOOLBOX_IMAGE.length + 1)))) {
		throw new Error('Use a local yampdf-toolbox tag for native builds');
	}
	return tag;
}

export function cargoToolboxImage(crate: string, env: NodeJS.ProcessEnv): string | undefined {
	if (localCargoRoute(crate, env) === 'host') return undefined;
	const id = checkedDocker(['image', 'inspect', '--format', '{{.Id}}', localToolboxTag(env)], env);
	if (!IMAGE_ID.test(id)) throw new Error('Invalid local toolbox image identity');
	const manifest = readFileSync(join(import.meta.dir, '../../../docker/toolbox/Dockerfile'), 'utf8');
	const version = /^ARG RUST_VERSION=(\d+\.\d+\.\d+)$/mu.exec(manifest)?.[1];
	const versions = checkedDocker(['run', '--pull=never', '--rm', '--network=none', '--user', containerUser(),
		id, 'sh', '-ec', 'cargo -vV; rustc -vV'], env).split('\n');
	if (!version || !['cargo', 'rustc'].every(tool => versions.some(line => line.startsWith(`${tool} ${version} `)))
		|| versions.filter(line => line === `host: ${TRIPLE}`).length !== 2) {
		throw new Error('The local toolbox does not match the repository Rust pin and target');
	}
	return id;
}

interface CargoMounts {
	hostPaths?: boolean;
	signingWorker?: string;
}

export function toolboxCargoArgs(image: string, crate: string, workspace: string, env: NodeJS.ProcessEnv, name: string,
	{ hostPaths, signingWorker }: CargoMounts = {},
): string[] {
	if (!IMAGE_ID.test(image) || /[,"\r\n]/u.test(crate + workspace)) throw new Error('Invalid toolbox image or bind path');
	const offline = env.CARGO_NET_OFFLINE === 'true' || env.CARGO_NET_OFFLINE === '1';
	// Cargo bakes both absolute paths into test binaries executed on the developer host.
	const source = hostPaths ? crate : '/work';
	const build = hostPaths ? workspace : '/build';
	const flags: string[] = [];
	if (signingWorker) {
		if (!offline || /[,"\r\n]/u.test(signingWorker) || realpathSync(signingWorker) !== signingWorker || !lstatSync(signingWorker).isFile()) {
			throw new Error('Expected an offline installed signing worker');
		}
		flags.push('--mount', `type=bind,src=${signingWorker},dst=/installed/yampdf-worker,readonly`,
			'--env', 'YAMPDF_SIGNING_TEST_WORKER=/installed/yampdf-worker');
	}
	for (const [key, value] of Object.entries(env)) {
		if (!value) continue;
		if (/^(?:CARGO_BUILD_TARGET|CARGO_ENCODED_RUSTFLAGS|CARGO_PROFILE_.+|CARGO_TARGET_.+_RUSTFLAGS|RUSTFLAGS)$/u.test(key)) {
			flags.push('--env', `${key}=${value}`);
		}
	}
	return ['run', '--name', name, '--pull=never', '--rm', '--init', '--network', offline ? 'none' : 'bridge', '--user', containerUser(),
		'--mount', `type=bind,src=${crate},dst=${source},readonly`, '--mount', `type=bind,src=${workspace},dst=${build}`,
		'--workdir', source, '--env', 'HOME=/tmp', '--env', `CARGO_HOME=${build}/cargo`, '--env', 'CARGO_BUILD_JOBS=2',
		...flags, image, 'cargo', ...(offline ? ['--offline'] : [])];
}

export function runToolboxCargo(image: string, crate: string, workspace: string, args: string[],
	options: CargoMounts & { offline?: boolean; messages?: (text: string) => void } = {},
): number {
	mkdirSync(workspace, { recursive: true, mode: 0o700 });
	assertTrustedCacheAncestry(workspace);
	const owner = process.env.YAMPDF_AUX_OWNER && process.env.YAMPDF_PREVIEW_CARGO_CONTAINER;
	const name = owner && /^yampdf-local-cargo-[a-f0-9-]{36}$/u.test(owner) ? owner : `yampdf-local-cargo-${randomUUID()}`;
	const env = options.offline ? { ...process.env, CARGO_NET_OFFLINE: 'true' } : process.env;
	const command = toolboxCargoArgs(image, crate, workspace, env, name, options);
	const result = spawnSync(DOCKER, [...command, ...args],
		{ stdio: options.messages ? ['ignore', 'pipe', 'inherit'] : 'inherit', encoding: 'utf8',
			maxBuffer: 64 * 1024 * 1024, timeout: 600_000 });
	if (result.error || result.signal) {
		spawnSync(DOCKER, ['rm', '--force', name], { stdio: 'ignore', timeout: 15_000 });
		if (result.error) throw result.error;
	}
	if (result.status === 0 && options.messages) options.messages(result.stdout);
	return result.status ?? 1;
}

/** A compatible architecture alone cannot establish that the host provides the required glibc symbols. */
export function verifyToolboxOutputs(directory: string, names: readonly string[]): void {
	for (const name of names) {
		const result = spawnSync(LOADER, ['--list', join(directory, name)], { encoding: 'utf8', timeout: 15_000 });
		if (result.status !== 0) throw new Error(`Cannot load toolbox output ${name} on this host: ${result.error?.message ?? result.stderr}`);
	}
}
