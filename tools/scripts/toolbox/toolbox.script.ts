#!/usr/bin/env bun
// YamPdf toolbox helper — the ONE project Docker image (PROJECT-POLICY §3).
// Tools convention §3.1: TypeScript + Bun. Replaces scripts/toolbox.sh.
// Usage: bun tools/scripts/toolbox/toolbox.script.ts build [--target=ruby-qualification] | run [--offline] <cmd...> | shell
// NOTE: always the WSL-native /usr/bin/docker — the Windows Docker Desktop CLI
// on PATH talks to a different daemon that cannot see this image. Containers
// run as the invoking user so artifacts are never root-owned.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, dirname, isAbsolute } from 'node:path';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { parseJavaToolchainPin } from '../../../libs/native/java-toolchain.helper.ts';
import { fileURLToPath } from 'node:url';

export const DOCKER = '/usr/bin/docker';
export const TOOLBOX_IMAGE = 'yampdf-toolbox';
const IMAGE = process.env.YAMPDF_TOOLBOX_IMAGE ?? TOOLBOX_IMAGE;
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');

function run(args: string[]): number {
	const r = spawnSync(DOCKER, args, { stdio: 'inherit' });
	return r.status ?? 1;
}

export function toolboxBuildArgs(root: string, args: string[], imageOverride?: string): string[] {
	const ruby = args.length === 1 && args[0] === '--target=ruby-qualification';
	const cache: string[] = [];
	const seen = new Set<string>();
	for (const arg of ruby ? [] : args) {
		const match = /^--local-cache-(from|to)=(.+)$/su.exec(arg);
		const direction = match?.[1];
		const path = match?.[2];
		if (!direction || !path || seen.has(direction) || !isAbsolute(path) || /[,"\r\n]/u.test(path)) {
			throw new Error(`Invalid toolbox build option: ${arg}`);
		}
		seen.add(direction);
		cache.push(`--cache-${direction}`, `type=local,${direction === 'from' ? 'src' : 'dest'}=${path}${direction === 'to' ? ',mode=min' : ''}`);
	}
	const buildCommand = cache.length ? ['buildx', 'build', '--builder', 'default', '--load', '--progress=plain', ...cache] : ['build'];
	const buildImage = imageOverride ?? (ruby ? 'yampdf-toolbox:ruby-qualification' : TOOLBOX_IMAGE);
	const target = ruby ? ['--target', 'ruby-qualification'] : [];
	const manifest = JSON.parse(readFileSync(join(productPaths(root).core, 'toolchain/dart-sass.json'), 'utf8')) as {
		version: string;
		targets: Record<string, { archiveSha256: string }>;
	};
	const pin = manifest.targets['linux-x64-glibc'];
	if (!pin) throw new Error('Dart Sass manifest has no Linux x64 glibc target');
	const javaPom = readFileSync(join(root, 'product/yampdf/bindings/java/pom.xml'), 'utf8');
	const { jacksonCoreVersion: jacksonVersion, jacksonCoreSha256: jacksonSha256 } = parseJavaToolchainPin(javaPom);
	return [...buildCommand, '-t', buildImage, ...target,
		'--build-arg', `SASS_VERSION=${manifest.version}`,
		'--build-arg', `SASS_ARCHIVE_SHA256=${pin.archiveSha256}`,
		'--build-arg', `JACKSON_CORE_VERSION=${jacksonVersion}`,
		'--build-arg', `JACKSON_CORE_SHA256=${jacksonSha256}`,
		join(root, 'docker/toolbox'),
	];
}

function main(): number {
	const [cmd, ...rest] = process.argv.slice(2);
	const user = `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`;
	switch (cmd) {
		case 'build': {
			const args = toolboxBuildArgs(ROOT, rest, process.env.YAMPDF_TOOLBOX_IMAGE);
			const started = performance.now();
			const status = run(args);
			console.info(`Toolbox build (${args[0] === 'buildx' ? 'local cache' : 'standard'}): ${Math.round(performance.now() - started)} ms (exit ${status})`);
			return status;
		}
		case 'run': {
			const offline = rest[0] === '--offline';
			const network = offline ? ['--network=none', '--pull=never'] : [];
			const command = offline ? rest.slice(1) : rest;
			return run(['run', '--rm', ...network, '--user', user, '-v', `${ROOT}:/work`, '-w', '/work', '--shm-size=512m', IMAGE, ...command]);
		}
		case 'shell':
			return run(['run', '--rm', '-it', '--user', user, '-v', `${ROOT}:/work`, '-w', '/work', '--shm-size=512m', IMAGE, 'bash']);
		default:
			console.error('usage: toolbox.script.ts build [--target=ruby-qualification] | run <cmd...> | shell');
			return 1;
	}
}

if (import.meta.main) process.exit(main());
