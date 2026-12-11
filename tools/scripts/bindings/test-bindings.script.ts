#!/usr/bin/env bun
// YamPdf bindings contract-test runner. Tools convention §3.1.
// Runs the Python and PHP local-package contract suites inside the ONE
// toolbox image (their runtimes live there), against the same fixtures.
// Usage: bun tools/scripts/bindings/test-bindings.script.ts [python|php|all]
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync, chmodSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { productPaths } from '../../../libs/native/product-path.helper.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const PRODUCT = productPaths(ROOT);
const ROOT_REL = (path: string) => relative(ROOT, path).replaceAll('\\', '/');
const ENGINE = join(ROOT, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');
const which = process.argv[2] ?? 'all';

if (!existsSync(ENGINE)) {
	console.log('engine missing — fetching pinned headless-shell…');
	const r = spawnSync('bun', [join(ROOT, 'tools/scripts/engine/fetch-engine.script.ts')], { cwd: ROOT, stdio: 'inherit' });
	if (r.status !== 0) process.exit(r.status ?? 1);
}

const user = `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`;
// Worktree repos live under another checkout's .cache: mount the top root at
// the same absolute path so the worker/bun paths resolve inside the container.
const TOP = ROOT.includes('/.cache/') ? ROOT.slice(0, ROOT.indexOf('/.cache/')) : ROOT;
// The worker is the native Rust binary — no bun mount needed for it; bun is
// mounted only for host tooling the suites may invoke.
const BUN = join(process.env.HOME ?? '/root', '.bun/bin/bun');
if (!existsSync(BUN)) { console.error(`bun not found at ${BUN}`); process.exit(1); }
const mounts = ['-v', `${ROOT}:/work`, ...(TOP !== ROOT ? ['-v', `${TOP}:${TOP}`] : []), '-v', `${BUN}:/usr/local/bin/bun:ro`];

// The native worker's pure-PDF ops run in-process (lopdf) — no docker CLI
// needed inside the container for merge/split/inspect. scss/sass + compose
// still need the toolbox tooling. On hosts without python3/php the fallback
// reports limitations honestly instead of nesting containers.
function runInToolbox(name: string, argv: string[]): number {
	console.log(`\n=== ${name} contract tests (toolbox fallback) ===`);
	console.log('NOTE: pure-PDF ops need the host docker CLI; install python3/php on the host for the full suite.');
	const r = spawnSync('/usr/bin/docker', ['run', '--rm', '--user', user, ...mounts, '-w', '/work', 'yampdf-toolbox', ...argv], { cwd: ROOT, stdio: 'inherit' });
	return r.status ?? 1;
}

// Prefer host runtimes: the worker's PDF backend needs the docker CLI, which
// only exists on the host. The toolbox image remains the fallback for hosts
// without python3/php (docker-in-docker is explicitly NOT done).
function hostRuntime(bin: string): string | null {
	const r = spawnSync('bash', ['-c', `command -v ${bin}`], { encoding: 'utf8' });
	return r.status === 0 ? r.stdout.trim() : null;
}

// PHP has no host runtime on this machine: run it in the toolbox with the
// host's docker CLI + native daemon socket mounted. A shim at /usr/bin/docker
// translates the container's /work paths back to the real repo path so the
// HOST daemon mounts the right directories. Same daemon, same image — no
// docker-in-docker, no second image, no host installs.
function runPhpInToolbox(): number {
	console.log('\n=== php contract tests (toolbox runtime + host docker socket) ===');
	const shimDir = join(ROOT, '.cache/yampdf/bindings-shim');
	mkdirSync(shimDir, { recursive: true });
	const shim = join(shimDir, 'docker');
	writeFileSync(shim, [
		'#!/bin/bash',
		'# Translate ONLY -v mount sources from container /work to the real repo',
		'# path (the host daemon mounts host paths). All other args are paths',
		'# INSIDE the inner container and must pass through untouched.',
		'args=()',
		'next_is_mount=0',
		'for a in "$@"; do',
		'  if [[ "$next_is_mount" == 1 ]]; then',
		'    src="${a%%:*}"; rest="${a#*:}"',
		'    src="${src//\\/work\\//' + ROOT + '/}"',
		'    args+=("$src:$rest"); next_is_mount=0',
		'  else',
		'    args+=("$a")',
		'    [[ "$a" == "-v" || "$a" == "--volume" ]] && next_is_mount=1',
		'  fi',
		'done',
		'exec /usr/bin/docker.real "${args[@]}"',
		'',
	].join('\n'));
	chmodSync(shim, 0o755);
	// The worker hardcodes /usr/bin/docker; overlay the shim there directly.
	// --group-add: the mounted host socket keeps its docker-group ownership.
	const sockGid = String(statSync('/var/run/docker.sock').gid);
	const r = spawnSync('/usr/bin/docker', ['run', '--rm', '--user', user, '--group-add', sockGid, ...mounts,
		'-v', '/usr/bin/docker:/usr/bin/docker.real:ro',
		'-v', '/var/run/docker.sock:/var/run/docker.sock',
		'-v', `${shim}:/usr/bin/docker:ro`,
		'-w', '/work', 'yampdf-toolbox',
		'php', `/work/${ROOT_REL(join(PRODUCT.bindings.php, 'tests/contract.php'))}`],
		{ cwd: ROOT, stdio: 'inherit' });
	return r.status ?? 1;
}

let failed = 0;
if (which === 'python' || which === 'all') {
	const py = hostRuntime('python3');
	if (py) {
		console.log('\n=== python contract tests (host python3) ===');
		failed += spawnSync(py, [join(PRODUCT.bindings.python, 'tests/test_contract.py')], { cwd: ROOT, stdio: 'inherit' }).status !== 0 ? 1 : 0;
	} else {
		failed += runInToolbox('python', ['python3', `/work/${ROOT_REL(join(PRODUCT.bindings.python, 'tests/test_contract.py'))}`]) !== 0 ? 1 : 0;
	}
}
if (which === 'php' || which === 'all') {
	const php = hostRuntime('php');
	if (php) {
		console.log('\n=== php contract tests (host php) ===');
		failed += spawnSync(php, [join(PRODUCT.bindings.php, 'tests/contract.php')], { cwd: ROOT, stdio: 'inherit' }).status !== 0 ? 1 : 0;
	} else {
		failed += runPhpInToolbox() !== 0 ? 1 : 0;
	}
}
if (which === 'all' && failed === 0) {
	console.log('\n=== cross-binding ordered merge parity (shared image corpus) ===');
	failed += spawnSync('bun', [join(ROOT, 'tools/scripts/bindings/parity-cross-binding.script.ts')], {
		cwd: ROOT, stdio: 'inherit', env: process.env,
	}).status !== 0 ? 1 : 0;
}
console.log(failed === 0 ? '\nbindings: ALL PASS' : `\nbindings: ${failed} suite(s) FAILED`);
process.exit(failed === 0 ? 0 : 1);
