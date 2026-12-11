#!/usr/bin/env bun
// YamPdf toolbox helper — the ONE project Docker image (PROJECT-POLICY §3).
// Tools convention §3.1: TypeScript + Bun. Replaces scripts/toolbox.sh.
// Usage: bun tools/scripts/toolbox/toolbox.script.ts build | run <cmd...> | shell
// NOTE: always the WSL-native /usr/bin/docker — the Windows Docker Desktop CLI
// on PATH talks to a different daemon that cannot see this image. Containers
// run as the invoking user so artifacts are never root-owned.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { fileURLToPath } from 'node:url';

const DOCKER = '/usr/bin/docker';
const IMAGE = 'yampdf-toolbox';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const PRODUCT = productPaths(ROOT);
// The repo root may itself live under another checkout's .cache (delendai
// worktrees): mount the top-level project root too so nested repo paths are
// visible inside the container at the SAME absolute path (worker transport).
const TOP = ROOT.includes('/.cache/') ? ROOT.slice(0, ROOT.indexOf('/.cache/')) : ROOT;
const [cmd, ...rest] = process.argv.slice(2);
const user = `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`;
const mounts = ['-v', `${ROOT}:/work`, ...(TOP !== ROOT ? ['-v', `${TOP}:${TOP}`] : [])];

function run(args: string[], interactive = false): number {
	const r = spawnSync(DOCKER, args, { stdio: 'inherit', ...(interactive ? {} : {}) });
	return r.status ?? 1;
}

switch (cmd) {
	case 'build': {
		const pin = JSON.parse(readFileSync(join(PRODUCT.core, 'toolchain/dart-sass-linux-x64.json'), 'utf8')) as {
			version: string;
			archiveSha256: string;
		};
		const javaPom = readFileSync(join(ROOT, 'product/yampdf/bindings/java/pom.xml'), 'utf8');
		const jacksonVersion = /<jackson-core\.version>(\d+\.\d+\.\d+)<\/jackson-core\.version>/.exec(javaPom)?.[1];
		const jacksonSha256 = /<jackson-core\.sha256>([a-f0-9]{64})<\/jackson-core\.sha256>/.exec(javaPom)?.[1];
		if (!jacksonVersion || !jacksonSha256) throw new Error('Java POM must pin the Jackson Core version and SHA-256');
		process.exit(run(['build', '-t', IMAGE,
			'--build-arg', `SASS_VERSION=${pin.version}`,
			'--build-arg', `SASS_ARCHIVE_SHA256=${pin.archiveSha256}`,
			'--build-arg', `JACKSON_CORE_VERSION=${jacksonVersion}`,
			'--build-arg', `JACKSON_CORE_SHA256=${jacksonSha256}`,
			join(ROOT, 'docker/toolbox'),
		]));
	}
	case 'run':
		process.exit(run(['run', '--rm', '--user', user, '-v', `${ROOT}:/work`, '-w', '/work', '--shm-size=512m', IMAGE, ...rest]));
	case 'shell':
		process.exit(run(['run', '--rm', '-it', '--user', user, '-v', `${ROOT}:/work`, '-w', '/work', '--shm-size=512m', IMAGE, 'bash'], true));
	default:
		console.error('usage: toolbox.script.ts build | run <cmd...> | shell');
		process.exit(1);
}
