const ACCESS_RETRY_MS = [2, 8, 24, 64] as const;

/** A process changing executable can briefly deny access to its procfs records.
 * Share one delay budget across the initial and fallback scans. Retry the whole
 * observation, including ownership. The caller accumulates all observed use.
 */
export function createProcessInspector(pause: (ms: number) => void = ms => Bun.sleepSync(ms)) {
	let delays = 0;
	return (processes: readonly string[], inspect: (pid: string) => void): boolean => {
		let pending = processes;
		while (pending.length > 0) {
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
			const delay = ACCESS_RETRY_MS[delays++];
			if (delay === undefined) return false;
			pause(delay);
			pending = denied;
		}
		return true;
	};
}
