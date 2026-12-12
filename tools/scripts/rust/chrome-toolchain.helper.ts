import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { nativeTargetForCurrentRuntime } from '../../../libs/native/platform-package.service.ts';
import manifest from '../../../product/yampdf/core/toolchain/chrome-headless-shell.json';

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

function explicitChrome(env: NodeJS.ProcessEnv): string | undefined {
	return env.YAMPDF_ENGINE ?? env.YAMPDF_CHROME;
}

export function chromeTestPath(root: string, env: NodeJS.ProcessEnv = process.env): string {
	const explicit = explicitChrome(env);
	if (explicit !== undefined) return explicit;
	const target = managedChromeTarget();
	if (!target) throw new Error('No managed Chrome pin for this runtime. Set YAMPDF_ENGINE or YAMPDF_CHROME.');
	const requestedHome = env.YAMPDF_HOME;
	const home = requestedHome && (existsSync(join(requestedHome, 'core')) || existsSync(join(requestedHome, 'product', 'yampdf', 'core')))
		? requestedHome : root;
	return join(home, '.cache', 'yampdf', 'engine', target.archiveRoot, target.executable);
}

export function ensureTestChrome(root: string): string {
	const executable = chromeTestPath(root);
	if (existsSync(executable)) return executable;
	if (explicitChrome(process.env) !== undefined) throw new Error('The configured Chrome executable does not exist.');
	const result = spawnSync('bun', ['run', 'fetch-engine'], { cwd: root, stdio: 'inherit', timeout: 300_000 });
	if (result.status !== 0 || !existsSync(executable)) throw new Error('The managed Chrome executable could not be provisioned.');
	return executable;
}
