import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./worker-artifacts.script.ts', import.meta.url));

function workerMatrix() {
	const { include } = JSON.parse(execFileSync(process.execPath, [script, 'matrix'], { encoding: 'utf8' })) as {
		include: { target: string; npmOs: string; cpu: string; libc?: string; runner: string; triple: string; binaryFilename: string }[];
	};
	return include;
}

test('native scheduling prioritizes the long Intel runner and the npm engine producer without changing any recipes', () => {
	const recipes = workerMatrix().map(({ target, npmOs, cpu, libc, runner, triple, binaryFilename }) => [
		target, npmOs, cpu, libc ?? null, runner, triple, binaryFilename,
	]);
	expect(recipes).toEqual([
		['macos-x64', 'darwin', 'x64', null, 'macos-15-intel', 'x86_64-apple-darwin', 'yampdf-worker'],
		['linux-x64-glibc', 'linux', 'x64', 'glibc', 'ubuntu-22.04', 'x86_64-unknown-linux-gnu', 'yampdf-worker'],
		['linux-arm64-glibc', 'linux', 'arm64', 'glibc', 'ubuntu-22.04-arm', 'aarch64-unknown-linux-gnu', 'yampdf-worker'],
		['linux-x64-musl', 'linux', 'x64', 'musl', 'ubuntu-22.04', 'x86_64-unknown-linux-musl', 'yampdf-worker'],
		['linux-arm64-musl', 'linux', 'arm64', 'musl', 'ubuntu-22.04-arm', 'aarch64-unknown-linux-musl', 'yampdf-worker'],
		['macos-arm64', 'darwin', 'arm64', null, 'macos-15', 'aarch64-apple-darwin', 'yampdf-worker'],
		['windows-x64', 'win32', 'x64', null, 'windows-2025', 'x86_64-pc-windows-msvc', 'yampdf-worker.exe'],
		['windows-arm64', 'win32', 'arm64', null, 'windows-11-arm', 'aarch64-pc-windows-msvc', 'yampdf-worker.exe'],
	]);
});

test('native SDK checks both extracted binaries on the worker baseline before consumer tests', () => {
	const workflow = new URL('../../../.github/workflows/publish-native-sdk.yml', import.meta.url);
	const { jobs } = Bun.YAML.parse(readFileSync(workflow, 'utf8')) as {
		jobs: { qualify: { 'runs-on': string; steps: { run?: string }[] } };
	};
	expect(jobs.qualify['runs-on']).toBe(workerMatrix().find(row => row.target === 'linux-x64-glibc')!.runner);
	const run = jobs.qualify.steps.map(step => step.run).join('\n');
	expect(run).toMatch(/sha256sum --strict --check SHA256SUMS[^]*worker-artifacts\.script\.ts check-sdk-linkage "\$extracted"[^]*native-sdk-consumer\.script\.ts/u);
});

test.skipIf(process.platform !== 'linux')('an optional newer glibc symbol in either SDK binary fails qualification', () => {
	const dir = mkdtempSync(join(tmpdir(), 'sdk-linkage-'));
	try {
		writeFileSync(join(dir, 'readelf'), `#!/bin/sh
echo "Name: GLIBC_2.35"
if [ "$2" = "$INCOMPATIBLE" ]; then echo "Name: GLIBC_2.39 Flags: WEAK"; fi
`, { mode: 0o700 });
		const check = (file = '') => execFileSync(process.execPath, [script, 'check-sdk-linkage', dir], {
			env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, INCOMPATIBLE: join(dir, file) },
			encoding: 'utf8', stdio: 'pipe',
		});
		expect(check()).toBe('libyampdf.so: glibc-2.35\nyampdf-engine: glibc-2.35\n');
		for (const file of ['libyampdf.so', 'yampdf-engine']) {
			expect(() => check(file)).toThrow(`${file} must target glibc 2.35`);
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
