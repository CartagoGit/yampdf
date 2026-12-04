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

/**
 * The last release tag reachable from HEAD (empty when the repository has
 * no tag yet). The engine compares against the last RELEASE, never against
 * the parent of the target commit: a diff against HEAD~1 would only see
 * the last commit and would miss every change since the release.
 */
export function lastReleaseTag(): string {
	try {
		return git(['describe', '--tags', '--abbrev=0']).trim();
	} catch {
		return '';
	}
}

/** The commit a tag points at (empty when the tag does not exist). */
export function tagRevision(tag: string): string {
	try {
		return git(['rev-list', '-n', '1', tag]).trim();
	} catch {
		return '';
	}
}

/**
 * The newest tag that is an ANCESTOR of the given revision. A tag that is
 * not reachable from the target (e.g. a release cut on another branch) is
 * not a valid baseline for the comparison.
 */
export function lastMergedTag(revision: string): string {
	try {
		const out = git(['tag', '--merged', revision, '--sort=-creatordate']);
		return out.split('\n').map((l) => l.trim()).filter(Boolean)[0] ?? '';
	} catch {
		return '';
	}
}
