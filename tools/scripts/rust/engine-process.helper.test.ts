import { afterEach, expect, test } from 'bun:test';
import { spawn, type ChildProcess } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import {
	createSyntheticEngineFixture,
	observeScopedEngineExit,
	orphanEnginePids,
	orphanEnginePidsForScope,
	processExecutable,
} from './engine-process.helper.ts';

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
	const fixture = createSyntheticEngineFixture(process.env.YAMPDF_TEST_WORKER_FIXTURE);
	tempDir = fixture.directory;
	const ownedScope = `helper-test-owned-${process.pid}-${Date.now()}`;
	const unrelatedScope = `${ownedScope}-unrelated`;
	const ownedEnv: Record<string, string | undefined> = { ...process.env, YAMPDF_TEST_ENGINE_SCOPE: ownedScope };
	const unrelatedEnv: Record<string, string | undefined> = { ...process.env, YAMPDF_TEST_ENGINE_SCOPE: unrelatedScope };
	if (fixture.args.length > 0) delete ownedEnv.BASH_ENV;
	if (fixture.args.length > 0) delete unrelatedEnv.BASH_ENV;
	const owned = spawn(fixture.executablePath, fixture.args, {
		env: ownedEnv, stdio: ['pipe', 'ignore', 'pipe'],
	});
	children.push(owned);
	const unrelated = spawn(fixture.executablePath, fixture.args, {
		env: unrelatedEnv, stdio: ['pipe', 'ignore', 'pipe'],
	});
	children.push(unrelated);
	let ownedStderr = '';
	let unrelatedStderr = '';
	owned.stderr?.setEncoding('utf8');
	owned.stderr?.on('data', (chunk: string) => { ownedStderr = (ownedStderr + chunk).slice(-4096); });
	unrelated.stderr?.setEncoding('utf8');
	unrelated.stderr?.on('data', (chunk: string) => { unrelatedStderr = (unrelatedStderr + chunk).slice(-4096); });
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
		if (executable.endsWith('/chrome-headless-shell') && globalPids.includes(ownedPid) && globalPids.includes(unrelatedPid) && scopedPids.includes(ownedPid)) break;
		await Bun.sleep(25);
	}
	if (!executable.endsWith('/chrome-headless-shell') || !globalPids.includes(ownedPid) || !globalPids.includes(unrelatedPid) || !scopedPids.includes(ownedPid) || scopedPids.includes(unrelatedPid)) {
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
		throw new Error(`engine ownership proof failed: owned(${facts(ownedPid)}) unrelated(${facts(unrelatedPid)}) exe=${executable || 'unreadable'} global=${JSON.stringify(globalPids)} scoped=${JSON.stringify(scopedPids)} stderr=${JSON.stringify([ownedStderr, unrelatedStderr])}`);
	}

	const started = performance.now();
	const refusal = await observeScopedEngineExit(ownedScope).then(
		() => '',
		(error: unknown) => String(error),
	);
	expect(refusal).toMatch(/Owned engine exit was not confirmed by the deadline|Owned engine observation failed: .*ETIMEDOUT/);
	expect(performance.now() - started).toBeGreaterThanOrEqual(1_900);
	expect(refusal).toContain(`"initialPids":[${ownedPid}]`);
	expect(refusal).toContain(`"lastLivePids":[${ownedPid}]`);
	expect(refusal).toContain(`"finalPids":[${ownedPid}]`);
	expect(orphanEnginePidsForScope(ownedScope)).toEqual([ownedPid]);
	expect(owned.exitCode).toBeNull();
	expect(owned.signalCode).toBeNull();

	const release = setTimeout(() => owned.stdin?.end(), 150);
	try {
		const observation = await observeScopedEngineExit(ownedScope);
		expect(observation).toMatchObject({ initialPids: [ownedPid], lastLivePids: [ownedPid], finalPids: [] });
		expect(observation.sampleCount).toBeGreaterThan(1);
		expect(observation.elapsedMs).toBeGreaterThanOrEqual(100);
		expect(unrelated.exitCode).toBeNull();
		expect(unrelated.signalCode).toBeNull();
	} finally {
		clearTimeout(release);
	}
}, 10_000);
