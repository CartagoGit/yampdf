import { afterEach, expect, test } from 'bun:test';
import { spawn, type ChildProcess } from 'node:child_process';
import { chmodSync, copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { orphanEnginePids, orphanEnginePidsForScope, processExecutable } from './engine-process.helper.ts';

let tempDir: string | undefined;
const children: ChildProcess[] = [];

afterEach(async () => {
	for (const child of children.splice(0)) {
		const closed = child.exitCode !== null || child.signalCode !== null
			? Promise.resolve()
			: new Promise<void>((resolve) => child.once('close', () => resolve()));
		child.kill('SIGKILL');
		await closed;
	}
	if (tempDir) rmSync(tempDir, { recursive: true, force: true });
	tempDir = undefined;
});

test('engine scan detects owned leftovers and ignores a concurrent unrelated engine', async () => {
	tempDir = mkdtempSync(join(tmpdir(), 'yampdf-engine-scope-'));
	const ownedScope = `helper-test-owned-${process.pid}-${Date.now()}`;
	const unrelatedScope = `${ownedScope}-unrelated`;
	const ownedPath = join(tempDir, 'owned-chrome-headless-shell');
	const unrelatedPath = join(tempDir, 'unrelated-chrome-headless-shell');
	for (const path of [ownedPath, unrelatedPath]) {
		copyFileSync('/bin/sleep', path);
		chmodSync(path, 0o755);
	}
	const owned = spawn(ownedPath, ['300'], { env: { ...process.env, YAMPDF_TEST_ENGINE_SCOPE: ownedScope }, stdio: 'ignore' });
	children.push(owned);
	const unrelated = spawn(unrelatedPath, ['300'], { env: { ...process.env, YAMPDF_TEST_ENGINE_SCOPE: unrelatedScope }, stdio: 'ignore' });
	children.push(unrelated);
	const ownedPid = owned.pid;
	const unrelatedPid = unrelated.pid;
	expect(ownedPid).toBeDefined();
	expect(unrelatedPid).toBeDefined();
	if (!ownedPid || !unrelatedPid) throw new Error('synthetic engine process did not start');

	const deadline = Date.now() + 2000;
	let executable = '';
	let globalPids: number[] = [];
	let scopedPids: number[] = [];
	while (Date.now() < deadline) {
		try { executable = processExecutable(ownedPid); } catch { executable = ''; }
		globalPids = orphanEnginePids();
		scopedPids = orphanEnginePidsForScope(ownedScope);
		if (executable.endsWith('/owned-chrome-headless-shell') && globalPids.includes(ownedPid) && globalPids.includes(unrelatedPid) && scopedPids.includes(ownedPid)) break;
		await Bun.sleep(25);
	}
	if (!executable.endsWith('/owned-chrome-headless-shell') || !globalPids.includes(ownedPid) || !globalPids.includes(unrelatedPid) || !scopedPids.includes(ownedPid) || scopedPids.includes(unrelatedPid)) {
		const facts = (pid: number) => {
			let state = 'gone';
			let comm = 'gone';
			try {
				const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
				state = stat.slice(stat.lastIndexOf(')') + 2).split(' ')[0] ?? '?';
			} catch { /* process ended */ }
			try { comm = readFileSync(`/proc/${pid}/comm`, 'utf8').trim(); } catch { /* process ended */ }
			return `pid=${pid} state=${state} comm=${comm}`;
		};
		throw new Error(`engine ownership proof failed: owned(${facts(ownedPid)}) unrelated(${facts(unrelatedPid)}) exe=${executable || 'unreadable'} global=${JSON.stringify(globalPids)} scoped=${JSON.stringify(scopedPids)}`);
	}
});
