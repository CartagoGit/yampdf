#!/usr/bin/env bun
// Run Dart Sass from the ONE project toolbox image, behaving like a local
// `sass` binary (args passed through, CSS on stdout). Repo paths are translated
// to /work inside the container. Tools convention §3.1 (TS + Bun).
// Replaces scripts/sass-docker.sh.
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const args = process.argv.slice(2).map((a) => (a.startsWith(`${ROOT}/`) ? `/work/${a.slice(ROOT.length + 1)}` : a));
const r = spawnSync('/usr/bin/docker', [
	'run', '--rm', '--user', `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`,
	'-v', `${ROOT}:/work`, '-w', '/work', 'yampdf-toolbox', 'sass', ...args,
], { stdio: ['inherit', 'pipe', 'inherit'], encoding: 'utf8' });
process.stdout.write(r.stdout ?? '');
process.exit(r.status ?? 1);