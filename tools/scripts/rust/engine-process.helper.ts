import { chmodSync, copyFileSync, existsSync, mkdtempSync, readFileSync, readlinkSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

/** Global candidate detector; callers must apply the run marker before treating a PID as their leak. */
const ORPHAN_ENGINE_CHECK =
	"{ find /proc/[0-9]*/exe -lname '*chrome-headless-shell*' 2>/dev/null | grep -o '/proc/[0-9][0-9]*' | sed 's|/proc/||'; " +
	"ps -eo pid=,stat=,comm= 2>/dev/null | awk '$3 ~ /^chrome-headless/ && $2 !~ /^Z/ { print $1 }'; } | sort -u";

function remainingScanTime(deadline: number | undefined): number | undefined {
	if (deadline === undefined) return undefined;
	const remaining = Math.ceil(deadline - performance.now());
	if (remaining <= 0) throw new Error('engine process scan exceeded its deadline');
	return remaining;
}

function darwinEnginePids(deadline?: number): number[] {
	const uid = process.getuid?.();
	if (uid === undefined) throw new Error('macOS engine candidate scan requires the current user ID');
	const result = spawnSync('/bin/ps', ['-xww', '-U', String(uid), '-o', 'pid=,state=,comm='], {
		encoding: 'utf8', timeout: remainingScanTime(deadline), killSignal: 'SIGKILL',
	});
	if (result.error) throw result.error;
	if (result.status !== 0) throw new Error(`macOS engine candidate scan failed: exit ${result.status}`);
	return result.stdout.split('\n').flatMap((line) => {
		const [, pid, state, executable] = /^\s*(\d+)\s+(\S+)\s+(.+)$/.exec(line) ?? [];
		if (!pid || !state || !executable || state.startsWith('Z') || basename(executable) !== 'chrome-headless-shell') return [];
		return [Number(pid)];
	});
}

/** PIDs that look like the engine by executable or kernel process name. */
export function orphanEnginePids(deadline?: number): number[] {
	if (process.platform === 'darwin') return darwinEnginePids(deadline);
	const result = spawnSync('bash', ['-c', ORPHAN_ENGINE_CHECK], {
		encoding: 'utf8', timeout: remainingScanTime(deadline), killSignal: 'SIGKILL',
	});
	if (result.error) throw result.error;
	if (result.status !== 0) {
		throw new Error(`engine candidate scan failed: exit ${result.status}; stderr=${JSON.stringify(result.stderr)}`);
	}
	return result.stdout
		.split('\n')
		.map((line) => line.trim())
		.filter((line) => line !== '')
		.map(Number)
		.filter((pid) => Number.isSafeInteger(pid) && pid > 0);
}

/** Return candidate PIDs whose initial environment contains this suite's unique ownership marker. */
export function orphanEnginePidsForScope(scope: string, deadline?: number): number[] {
	if (!/^[A-Za-z0-9_-]+$/.test(scope)) throw new Error('engine process scope must contain only letters, digits, underscores or hyphens');
	const marker = `YAMPDF_TEST_ENGINE_SCOPE=${scope}`;
	const owned: number[] = [];
	for (const pid of orphanEnginePids(deadline)) {
		if (process.platform === 'darwin') {
			const result = spawnSync('/bin/ps', ['-Eww', '-p', String(pid), '-o', 'command='], {
				encoding: 'utf8', timeout: remainingScanTime(deadline), killSignal: 'SIGKILL',
			});
			if (result.error) throw result.error;
			// A candidate may exit before the second snapshot. Preserve other scan failures.
			if (result.status === 1 && !result.stdout && !result.stderr) continue;
			if (result.status !== 0) throw new Error(`macOS engine scope scan failed for PID ${pid}: exit ${result.status}`);
			if (result.stdout.split(/\s+/).includes(marker)) owned.push(pid);
			continue;
		}
		let environment: string;
		try {
			environment = readFileSync(`/proc/${pid}/environ`, 'utf8');
		} catch (error) {
			let uid: number | undefined;
			try { uid = statSync(`/proc/${pid}`).uid; } catch { continue; }
			if (uid !== process.getuid?.()) continue;
			throw new Error(`cannot read environment for same-user engine candidate ${pid}: ${String(error)}`);
		}
		if (environment.split('\0').includes(marker)) owned.push(pid);
	}
	return owned;
}

/** Observe renderer exit without signalling any of the processes found. */
export async function observeScopedEngineExit(scope: string) {
	const started = performance.now();
	const deadline = started + 2_000;
	let initialPids: number[] = [];
	let lastLivePids: number[] = [];
	let finalPids: number[] = [];
	let sampleCount = 0;
	const observation = () => ({
		initialPids, lastLivePids, finalPids, sampleCount, elapsedMs: performance.now() - started,
	});
	while (performance.now() < deadline) {
		try {
			finalPids = orphanEnginePidsForScope(scope, deadline);
		} catch (error) {
			throw new Error(`Owned engine observation failed: ${String(error)}; ${JSON.stringify(observation())}`, { cause: error });
		}
		if (sampleCount++ === 0) initialPids = finalPids;
		if (finalPids.length > 0) lastLivePids = finalPids;
		const remaining = deadline - performance.now();
		if (finalPids.length === 0 && remaining > 0) return observation();
		if (remaining > 0) await Bun.sleep(Math.min(50, remaining));
	}
	throw new Error(`Owned engine exit was not confirmed by the deadline: ${JSON.stringify(observation())}`);
}

/** The executable identity for a PID, used to distinguish fork-before-exec from the actual engine. */
export function processExecutable(pid: number): string {
	return readlinkSync(`/proc/${pid}/exe`, 'utf8');
}

export interface SyntheticEngineFixture {
	directory: string;
	executablePath: string;
	args: string[];
}

/**
 * Build an inert, live process whose executable path matches the engine scan.
 * Prefer the built worker, which blocks waiting for framed stdin; the bash
 * builtin fallback keeps standalone helper tests independent of cargo.
 */
export function createSyntheticEngineFixture(workerPath?: string): SyntheticEngineFixture {
	if (workerPath && !existsSync(workerPath)) throw new Error(`synthetic worker fixture is missing: ${workerPath}`);
	const directory = mkdtempSync(join(tmpdir(), 'yampdf-engine-proof-'));
	const executablePath = join(directory, 'chrome-headless-shell');
	const sourcePath = workerPath ?? '/bin/bash';
	copyFileSync(sourcePath, executablePath);
	chmodSync(executablePath, 0o755);
	return {
		directory,
		executablePath,
		args: workerPath ? [] : ['-c', 'read -r -t 300'],
	};
}

/** Drain all child stderr while retaining at most the last 4 KiB for failure diagnostics. */
export async function collectProcessStderr(stream: ReadableStream<Uint8Array> | null): Promise<string> {
	if (!stream) return '';
	const reader = stream.getReader();
	const decoder = new TextDecoder();
	let retained = '';
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			retained = (retained + decoder.decode(value, { stream: true })).slice(-4096);
		}
		retained = (retained + decoder.decode()).slice(-4096);
		return retained;
	} finally {
		reader.releaseLock();
	}
}
