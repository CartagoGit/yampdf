import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { nativeTargetForCurrentRuntime } from './platform-package.service.ts';
import manifest from '../../product/yampdf/core/toolchain/chrome-headless-shell.json';

type ChromeTarget = { readonly url: string; readonly sha256: string; readonly archiveRoot: string; readonly executable: string };
export const chromeToolchain: {
	readonly version: string;
	readonly maxArchiveBytes: number;
	readonly revoked: readonly string[];
	readonly targets: Readonly<Record<string, ChromeTarget>>;
} = manifest;

export function managedChromeTarget(targetId = nativeTargetForCurrentRuntime()?.id): ChromeTarget | undefined {
	return targetId ? chromeToolchain.targets[targetId] : undefined;
}

/** Mirror core user_cache_base for isolated installed-consumer receipts. */
export function managedEngineCacheRoot(home: string, platform = process.platform, xdgCacheHome?: string): string {
	if (platform === 'win32') return join(home, 'Local AppData', 'yampdf', 'engine');
	if (platform === 'darwin') return join(home, 'Library', 'Caches', 'yampdf', 'engine');
	const unixBase = xdgCacheHome && /^[/\\]/u.test(xdgCacheHome) ? xdgCacheHome : join(home, '.cache');
	return join(unixBase, 'yampdf', 'engine');
}

function explicitChrome(env: NodeJS.ProcessEnv): string | undefined {
	return env.YAMPDF_ENGINE ?? env.YAMPDF_CHROME;
}

/** Ask the native resolver for the selected path after provisioning. This is
 * important on Windows source checkouts where the resolver may fall back from
 * the legacy workspace directory to the private per-user cache. */
export function nativeManagedChromePath(root: string, env: NodeJS.ProcessEnv = process.env): string | undefined {
	if (explicitChrome(env) !== undefined) return undefined;
	if (process.platform !== 'win32') return undefined;
	const bin = join(root, 'product/yampdf/core/target/release/yampdf-engine.exe');
	if (!existsSync(bin)) return undefined;
	const result = spawnSync(bin, ['path', env.YAMPDF_ENGINE_POLICY === 'offline' ? 'offline' : 'pinned'], {
		cwd: root, env, encoding: 'utf8', timeout: 10_000,
	});
	if (result.status !== 0 || !result.stdout) return undefined;
	try {
		const path = (JSON.parse(result.stdout) as { path?: unknown }).path;
		return typeof path === 'string' && path.length > 0 ? path : undefined;
	} catch {
		return undefined;
	}
}

export function chromeTestPath(root: string, env: NodeJS.ProcessEnv = process.env): string {
	const explicit = explicitChrome(env);
	if (explicit !== undefined) return explicit;
	const nativePath = nativeManagedChromePath(root, env);
	if (nativePath !== undefined) return nativePath;
	const target = managedChromeTarget();
	if (!target) throw new Error('No managed Chrome pin for this runtime. Set YAMPDF_ENGINE or YAMPDF_CHROME.');
	const requestedHome = env.YAMPDF_HOME;
	const home = requestedHome && (existsSync(join(requestedHome, 'core')) || existsSync(join(requestedHome, 'product', 'yampdf', 'core')))
		? requestedHome : root;
	return join(home, '.cache', 'yampdf', 'engine', target.archiveRoot, target.executable);
}

export function ensureTestChrome(root: string): string {
	let executable = chromeTestPath(root);
	if (existsSync(executable)) return executable;
	if (explicitChrome(process.env) !== undefined) throw new Error('The configured Chrome executable does not exist.');
	const result = spawnSync('bun', ['run', 'fetch-engine'], { cwd: root, stdio: 'inherit', timeout: 300_000 });
	if (result.status !== 0) throw new Error('The managed Chrome executable could not be provisioned.');
	executable = nativeManagedChromePath(root) ?? chromeTestPath(root);
	if (!existsSync(executable)) throw new Error('The managed Chrome executable could not be provisioned.');
	return executable;
}
