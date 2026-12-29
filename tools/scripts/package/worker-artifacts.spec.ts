import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('native scheduling prioritizes the long Intel runner and the npm engine producer without changing any recipes', () => {
	const script = fileURLToPath(new URL('./worker-artifacts.script.ts', import.meta.url));
	const { include } = JSON.parse(execFileSync(process.execPath, [script, 'matrix'], { encoding: 'utf8' })) as {
		include: { target: string; npmOs: string; cpu: string; libc?: string; runner: string; triple: string; binaryFilename: string }[];
	};
	const recipes = include.map(({ target, npmOs, cpu, libc, runner, triple, binaryFilename }) => [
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
