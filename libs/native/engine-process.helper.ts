import { readFileSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { basename } from 'node:path';

const ORPHAN_ENGINE_CHECK =
	"{ find /proc/[0-9]*/exe -lname '*chrome-headless-shell*' 2>/dev/null | grep -o '/proc/[0-9][0-9]*' | sed 's|/proc/||'; " +
	"ps -eo pid=,stat=,comm= 2>/dev/null | awk '$3 ~ /^chrome-headless/ && $2 !~ /^Z/ { print $1 }'; } | sort -u";

class EngineScanDeadlineError extends Error {}

function remainingScanTime(deadline: number | undefined): number | undefined {
	if (deadline === undefined) return undefined;
	const remaining = Math.ceil(deadline - performance.now());
	if (remaining <= 0) throw new EngineScanDeadlineError('engine process scan exceeded its deadline');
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

class UnresolvedEngineScopeError extends Error {}

function processDisappeared(error: unknown): boolean {
	const code = (error as NodeJS.ErrnoException).code;
	return code === 'ENOENT' || code === 'ESRCH';
}

function permissionDenied(error: unknown): boolean {
	const code = (error as NodeJS.ErrnoException).code;
	return code === 'EACCES' || code === 'EPERM';
}

function linuxEngineEnvironment(pid: number, candidates: ReadonlySet<number>): string | null {
	const visited = new Set<number>();
	let current = pid;
	while (!visited.has(current)) {
		visited.add(current);
		try {
			return readFileSync(`/proc/${current}/environ`, 'utf8');
		} catch (error) {
			if (processDisappeared(error)) return null;
			if (!permissionDenied(error)) throw error;
			let uid: number;
			try { uid = statSync(`/proc/${current}`).uid; }
			catch (statError) {
				if (processDisappeared(statError)) return null;
				throw statError;
			}
			if (uid !== process.getuid?.()) return null;

			// Chromium's sandbox can hide a renderer's environment. Its engine
			// ancestor carries the inherited scope marker while it is alive.
			const failure = new UnresolvedEngineScopeError(
				`cannot read environment for same-user engine candidate ${current}: ${String(error)}`, { cause: error },
			);
			let status: string;
			try { status = readFileSync(`/proc/${current}/status`, 'utf8'); }
			catch (statusError) {
				if (processDisappeared(statusError)) return null;
				if (!permissionDenied(statusError)) throw statusError;
				throw new UnresolvedEngineScopeError(
					`cannot read status for same-user engine candidate ${current}: ${String(statusError)}`, { cause: statusError },
				);
			}
			const parent = Number(/^PPid:\s+(\d+)$/mu.exec(status)?.[1]);
			if (!candidates.has(parent)) throw failure;
			current = parent;
		}
	}
	throw new Error(`engine ancestry changed while checking PID ${pid}`);
}

/** Return candidate PIDs whose initial environment contains this suite's unique ownership marker. */
export function orphanEnginePidsForScope(scope: string, deadline?: number): number[] {
	if (!/^[A-Za-z0-9_-]+$/.test(scope)) throw new Error('engine process scope must contain only letters, digits, underscores or hyphens');
	const marker = `YAMPDF_TEST_ENGINE_SCOPE=${scope}`;
	const owned: number[] = [];
	const candidates = new Set(orphanEnginePids(deadline));
	for (const pid of candidates) {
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
		if (linuxEngineEnvironment(pid, candidates)?.split('\0').includes(marker)) owned.push(pid);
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
	let unresolved: UnresolvedEngineScopeError | undefined;
	const observation = () => ({
		initialPids, lastLivePids, finalPids, sampleCount, elapsedMs: performance.now() - started,
	});
	while (performance.now() < deadline) {
		try {
			const pids = orphanEnginePidsForScope(scope, deadline);
			if (performance.now() >= deadline) break;
			finalPids = pids;
			unresolved = undefined;
			if (sampleCount++ === 0) initialPids = finalPids;
			if (finalPids.length > 0) lastLivePids = finalPids;
			if (finalPids.length === 0) return observation();
		} catch (error) {
			if (unresolved && (error instanceof EngineScanDeadlineError
				|| (error as NodeJS.ErrnoException).code === 'ETIMEDOUT')) break;
			if (!(error instanceof UnresolvedEngineScopeError)) {
				throw new Error(`Owned engine observation failed: ${String(error)}; ${JSON.stringify(observation())}`, { cause: error });
			}
			// A protected renderer can outlive its readable parent briefly.
			// Require a later complete scan before confirming exit.
			unresolved = error;
		}
		const remaining = deadline - performance.now();
		if (remaining > 0) await Bun.sleep(Math.min(50, remaining));
	}
	const detail = unresolved ? `; ${unresolved.message}` : '';
	throw new Error(`Owned engine exit was not confirmed by the deadline: ${JSON.stringify(observation())}${detail}`, { cause: unresolved });
}
