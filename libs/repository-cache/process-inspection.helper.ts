/** A process changing executable can briefly deny access to its procfs records.
 * Retry a whole observation, including ownership, without delaying once per PID.
 * The caller accumulates active targets across every attempt.
 */
const ACCESS_RETRY_MS = [2, 8, 24, 64] as const;

export function inspectProcessList(
	processes: readonly string[],
	inspect: (pid: string) => void,
	pause: (ms: number) => void = ms => Bun.sleepSync(ms),
): boolean {
	let pending = processes;
	for (let round = 0; ; round++) {
		const denied: string[] = [];
		let uncertain = false;
		for (const pid of pending) {
			try {
				inspect(pid);
			} catch (error) {
				const code = (error as NodeJS.ErrnoException | null)?.code;
				if (code === 'EACCES') denied.push(pid);
				else if (code !== 'ENOENT' && code !== 'ESRCH') uncertain = true;
			}
		}
		if (uncertain) return false;
		if (denied.length === 0) return true;
		const delay = ACCESS_RETRY_MS[round];
		if (delay === undefined) return false;
		pause(delay);
		pending = denied;
	}
}
