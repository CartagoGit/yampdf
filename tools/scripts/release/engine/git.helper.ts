#!/usr/bin/env bun
// Release Engine — git access helper. Everything the engine knows about the
// repository comes from git objects at a FIXED revision, never from the
// working tree: the same revision always yields the same analysis.
// Tools convention §3.1 (TS+Bun).
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../../..');

/** Run a git command in the repository root; throws on failure. */
export function git(args: string[]): string {
	const r = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
	if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${(r.stderr ?? '').slice(0, 400)}`);
	return r.stdout ?? '';
}

/** List files under a path at a revision (repo-relative, sorted). */
export function listFiles(revision: string, path: string): string[] {
	const out = git(['ls-tree', '-r', '--name-only', revision, '--', path]);
	return out.split('\n').map((l) => l.trim()).filter(Boolean).sort();
}

/** Read one file at a revision (returns null when absent). */
export function readFile(revision: string, path: string): string | null {
	try {
		return git(['show', `${revision}:${path}`]);
	} catch {
		return null;
	}
}

/** Resolve a revision to a full SHA (once). */
export function resolveRevision(rev: string): string {
	return git(['rev-parse', rev]).trim();
}
