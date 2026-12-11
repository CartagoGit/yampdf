import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export interface DevToolsTarget {
	readonly type: string;
	readonly title: string;
	readonly url: string;
	readonly webSocketDebuggerUrl: string;
}

/** Read the port Chrome bound for this profile, then select its own page. */
export async function findDevToolsPage(
	profile: string,
	matches: (page: DevToolsTarget) => boolean,
): Promise<string | null> {
	const activePort = await readFile(join(profile, 'DevToolsActivePort'), 'utf8');
	const port = Number(activePort.split('\n', 1)[0]);
	if (!Number.isInteger(port) || port < 1 || port > 65_535) return null;
	const response = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(1_000) });
	if (!response.ok) return null;
	const targets = await response.json() as DevToolsTarget[];
	return targets.find((page) => page.type === 'page' && matches(page))?.webSocketDebuggerUrl ?? null;
}
