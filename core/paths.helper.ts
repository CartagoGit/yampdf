// YamPdf layout resolution (roadmap S6) — works from the repo AND from an
// extracted package, with no repo-root assumption.
//
// Discovery order for the package home (contains core/, bindings/, worker):
//   1. YAMPDF_HOME env (explicit install location)
//   2. module-relative: this file lives at <home>/core/paths.helper.ts (repo) or
//      <home>/core/paths.js (packaged) — home is two levels up.
// Engine discovery (NEVER a PATH search, NEVER a download on import):
//   1. YAMPDF_ENGINE env (explicit approved binary)
//   2. <home>/.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell
//   3. repo fallback: walk up from home looking for .cache/yampdf/engine/…
//      (worktrees live under the main checkout's .cache).
import { existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
/** Compiled binaries report a virtual bunfs root; the real location is the
 * executable's own directory (process.execPath). */
const COMPILED = HERE.startsWith('/$bunfs') || HERE.includes('~BUN');

/** Package/repo home: the directory that contains core/. */
export function packageHome(): string {
	const env = process.env.YAMPDF_HOME;
	if (env && existsSync(join(env, 'core'))) return env;
	if (COMPILED) return dirname(process.execPath);
	// core/paths.helper.ts -> home
	return join(HERE, '..');
}

/** Cache root for staging (<home>/.cache/yampdf), created on demand so a
 * freshly extracted package works without pre-existing directories. */
export function cacheDir(): string {
	const dir = join(packageHome(), '.cache/yampdf');
	mkdirSync(dir, { recursive: true });
	return dir;
}

const ENGINE_REL = '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell';

/** Explicit approved engine path, or the provisioned cache location, or null.
 * Null means ENGINE_UNAVAILABLE is the honest answer — never guess a binary. */
export function resolveEngine(): string | null {
	const env = process.env.YAMPDF_ENGINE;
	if (env) return existsSync(env) ? env : null;
	const home = packageHome();
	const local = join(home, ENGINE_REL);
	if (existsSync(local)) return local;
	// Packaged layout: engine provisioned next to the binary under engine/.
	const packaged = join(home, 'engine/chrome-headless-shell');
	if (existsSync(packaged)) return packaged;
	// Worktree layout: home may sit under another checkout's .cache; walk up.
	let dir = home;
	for (let i = 0; i < 8; i++) {
		const parent = dirname(dir);
		if (parent === dir) break;
		dir = parent;
		const candidate = join(dir, ENGINE_REL);
		if (existsSync(candidate)) return candidate;
	}
	return null;
}