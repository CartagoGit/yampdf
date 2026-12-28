#!/usr/bin/env bun
// YamPdf toolbox helper — the ONE project Docker image (PROJECT-POLICY §3).
// Tools convention §3.1: TypeScript + Bun. Replaces scripts/toolbox.sh.
// Usage: bun tools/scripts/toolbox/toolbox.script.ts build [--target=ruby-qualification] | run [--offline] <cmd...> | shell
// NOTE: always the WSL-native /usr/bin/docker — the Windows Docker Desktop CLI
// on PATH talks to a different daemon that cannot see this image. Containers
// run as the invoking user so artifacts are never root-owned.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { parseJavaToolchainPin } from '../../../libs/native/java-toolchain.helper.ts';
import { fileURLToPath } from 'node:url';

const DOCKER = '/usr/bin/docker';
const IMAGE = process.env.YAMPDF_TOOLBOX_IMAGE ?? 'yampdf-toolbox';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const PRODUCT = productPaths(ROOT);
const [cmd, ...rest] = process.argv.slice(2);
const user = `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`;

function run(args: string[]): number {
	const r = spawnSync(DOCKER, args, { stdio: 'inherit' });
	return r.status ?? 1;
}

switch (cmd) {
	case 'build': {
		const ruby = rest.length === 1 && rest[0] === '--target=ruby-qualification';
		if (rest.length && !ruby) throw new Error('Usage: toolbox.script.ts build [--target=ruby-qualification]');
		const buildImage = process.env.YAMPDF_TOOLBOX_IMAGE ?? (ruby ? 'yampdf-toolbox:ruby-qualification' : IMAGE);
		const target = ruby ? ['--target', 'ruby-qualification'] : [];
		const manifest = JSON.parse(readFileSync(join(PRODUCT.core, 'toolchain/dart-sass.json'), 'utf8')) as {
			version: string;
			targets: Record<string, { archiveSha256: string }>;
		};
		const pin = manifest.targets['linux-x64-glibc'];
		if (!pin) throw new Error('Dart Sass manifest has no Linux x64 glibc target');
		const javaPom = readFileSync(join(ROOT, 'product/yampdf/bindings/java/pom.xml'), 'utf8');
		const { jacksonCoreVersion: jacksonVersion, jacksonCoreSha256: jacksonSha256 } = parseJavaToolchainPin(javaPom);
		process.exit(run(['build', '-t', buildImage, ...target,
			'--build-arg', `SASS_VERSION=${manifest.version}`,
			'--build-arg', `SASS_ARCHIVE_SHA256=${pin.archiveSha256}`,
			'--build-arg', `JACKSON_CORE_VERSION=${jacksonVersion}`,
			'--build-arg', `JACKSON_CORE_SHA256=${jacksonSha256}`,
			join(ROOT, 'docker/toolbox'),
		]));
	}
	case 'run': {
		const offline = rest[0] === '--offline';
		const network = offline ? ['--network=none', '--pull=never'] : [];
		const command = offline ? rest.slice(1) : rest;
		process.exit(run(['run', '--rm', ...network, '--user', user, '-v', `${ROOT}:/work`, '-w', '/work', '--shm-size=512m', IMAGE, ...command]));
	}
	case 'shell':
		process.exit(run(['run', '--rm', '-it', '--user', user, '-v', `${ROOT}:/work`, '-w', '/work', '--shm-size=512m', IMAGE, 'bash']));
	default:
		console.error('usage: toolbox.script.ts build [--target=ruby-qualification] | run <cmd...> | shell');
		process.exit(1);
}
