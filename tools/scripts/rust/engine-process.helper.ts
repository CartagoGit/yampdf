import { readFileSync, readlinkSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

// This QA gate targets Linux/WSL, where /proc exposes executable and inherited
// environment data needed to distinguish a suite-owned process from Preview.
/** Global candidate detector; callers must apply the run marker before treating a PID as their leak. */
const ORPHAN_ENGINE_CHECK =
	"{ find /proc/[0-9]*/exe -lname '*chrome-headless-shell*' 2>/dev/null | grep -o '/proc/[0-9][0-9]*' | sed 's|/proc/||'; " +
	"ps -eo pid=,stat=,comm= 2>/dev/null | awk '$3 ~ /^chrome-headless/ && $2 !~ /^Z/ { print $1 }'; } | sort -u";

/** PIDs that look like the engine by executable or kernel process name. */
export function orphanEnginePids(): number[] {
	const result = spawnSync('bash', ['-c', ORPHAN_ENGINE_CHECK], { encoding: 'utf8' });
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
export function orphanEnginePidsForScope(scope: string): number[] {
	if (!scope || scope.includes('\0') || scope.includes('\n')) throw new Error('engine process scope must be a non-empty single-line value');
	const marker = `YAMPDF_TEST_ENGINE_SCOPE=${scope}`;
	const owned: number[] = [];
	for (const pid of orphanEnginePids()) {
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

/** The executable identity for a PID, used to distinguish fork-before-exec from the actual engine. */
export function processExecutable(pid: number): string {
	return readlinkSync(`/proc/${pid}/exe`, 'utf8');
}
