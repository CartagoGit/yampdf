import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export interface DevToolsTarget {
	readonly id: string;
	readonly type: string;
	readonly title: string;
	readonly url: string;
	readonly webSocketDebuggerUrl: string;
}

/** Read the browser-level CDP socket bound to this profile. */
export async function findDevToolsBrowser(profile: string): Promise<string | null> {
	const activePort = await readFile(join(profile, 'DevToolsActivePort'), 'utf8');
	const [portText, browserPath] = activePort.trim().split('\n');
	const port = Number(portText);
	if (!Number.isInteger(port) || port < 1 || port > 65_535 || !browserPath?.startsWith('/devtools/browser/')) return null;
	return `ws://127.0.0.1:${port}${browserPath}`;
}

/** Read the page targets owned by this profile. */
export async function findDevToolsPages(
	profile: string,
	matches: (page: DevToolsTarget) => boolean,
): Promise<DevToolsTarget[]> {
	const activePort = await readFile(join(profile, 'DevToolsActivePort'), 'utf8');
	const port = Number(activePort.split('\n', 1)[0]);
	if (!Number.isInteger(port) || port < 1 || port > 65_535) return [];
	const response = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(1_000) });
	if (!response.ok) return [];
	const targets = await response.json() as DevToolsTarget[];
	return targets.filter((page) => page.type === 'page' && matches(page));
}

/** Read the port Chrome bound for this profile, then select its own page. */
export async function findDevToolsPage(
	profile: string,
	matches: (page: DevToolsTarget) => boolean,
): Promise<string | null> {
	return (await findDevToolsPages(profile, matches))[0]?.webSocketDebuggerUrl ?? null;
}
