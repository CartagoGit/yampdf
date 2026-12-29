#!/usr/bin/env bun
// Release Engine — git access helper. Everything the engine knows about the
// repository comes from git objects at a FIXED revision, never from the
// working tree: the same revision always yields the same analysis.
// Tools convention §3.1 (TS+Bun).
import { spawnSync } from 'node:child_process';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareParsedVersions, tryParseVersion, type SemVer } from './version.helper.ts';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../../..');

/**
 * The repository the engine reads. It is a PARAMETER with the project root
 * as its default, so every existing caller keeps analysing THIS project
 * unchanged — while a test can point the engine at a synthetic repository
 * it builds itself and prove the same decision there.
 */
export type Root = string;

/** Run a git command in the repository root; throws on failure. */
export function git(args: string[], root: Root = ROOT): string {
	const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
	if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${(r.stderr ?? '').slice(0, 400)}`);
	return r.stdout ?? '';
}

/** A tree identity is a Git object ID; trim command framing, never blob contents. */
export function treeRevision(revision: string, root: Root = ROOT): string {
	return git(['rev-parse', '--verify', `${revision}^{tree}`], root).trim();
}

// Only complete object IDs are immutable within a release analysis. Keep the
// original Git output (including an empty blob/tree) and bound both entry count
// and retained string memory. Symbolic refs and unsuccessful reads stay live.
const immutableRevision = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u;
const cacheLimits = { entries: 2048, bytes: 32 * 1024 * 1024 } as const;
const batchObjectLimit = 256;
const immutableReads = new Map<string, { output: string; bytes: number }>();
let retainedBytes = 0;
let hits = 0;
let misses = 0;
let evictions = 0;

export function immutableGitReadDiagnostics() {
	return { hits, misses, evictions, entries: immutableReads.size, bytes: retainedBytes, limits: { ...cacheLimits } };
}

function immutableRead(revision: string, args: string[], root: Root): string {
	if (!immutableRevision.test(revision)) return git(args, root);
	const key = JSON.stringify([resolve(root), ...args]);
	const cached = immutableReads.get(key);
	if (cached) {
		hits++;
		immutableReads.delete(key);
		immutableReads.set(key, cached);
		return cached.output;
	}
	misses++;
	const output = git(args, root);
	rememberImmutableRead(key, output);
	return output;
}

function rememberImmutableRead(key: string, output: string): void {
	const bytes = 2 * (key.length + output.length);
	if (bytes > cacheLimits.bytes) return;
	const previous = immutableReads.get(key);
	if (previous) {
		immutableReads.delete(key);
		retainedBytes -= previous.bytes;
	}
	while (immutableReads.size >= cacheLimits.entries || retainedBytes + bytes > cacheLimits.bytes) {
		const oldest = immutableReads.entries().next().value!;
		immutableReads.delete(oldest[0]);
		retainedBytes -= oldest[1].bytes;
		evictions++;
	}
	immutableReads.set(key, { output, bytes });
	retainedBytes += bytes;
}

function immutableFileKey(revision: string, path: string, root: Root): string {
	return JSON.stringify([resolve(root), 'show', `${revision}:${path}`]);
}

type BatchedFile = { content: string | null; fallback: boolean };

function batchFileContents(revision: string, paths: readonly string[], root: Root): Map<string, BatchedFile> | null {
	const contents = new Map<string, BatchedFile>();
	for (let start = 0; start < paths.length; start += batchObjectLimit) {
		const batch = paths.slice(start, start + batchObjectLimit);
		const requests = batch.map((path) => `${revision}:${path}`);
		const result = spawnSync('git', ['cat-file', '--batch'], {
			cwd: root,
			input: Buffer.from(`${requests.join('\n')}\n`, 'utf8'),
			maxBuffer: 256 * 1024 * 1024,
		});
		if (result.status !== 0 || !Buffer.isBuffer(result.stdout)) return null;
		let offset = 0;
		for (let index = 0; index < batch.length; index++) {
			const path = batch[index]!;
			const request = requests[index]!;
			const headerEnd = result.stdout.indexOf(10, offset);
			if (headerEnd < 0) return null;
			const header = result.stdout.subarray(offset, headerEnd).toString('utf8').split(' ');
			if (header.length === 2 && header[0] === request && header[1] === 'missing') {
				contents.set(path, { content: null, fallback: false });
				offset = headerEnd + 1;
				continue;
			}
			if (header.length !== 3 || !/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/u.test(header[0]!)
				|| !/^[a-z]+$/u.test(header[1]!) || !/^\d+$/u.test(header[2]!)) return null;
			const size = Number(header[2]);
			const contentStart = headerEnd + 1;
			const contentEnd = contentStart + size;
			if (!Number.isSafeInteger(size) || contentEnd >= result.stdout.length || result.stdout[contentEnd] !== 10) return null;
			contents.set(path, {
				content: header[1] === 'blob' ? result.stdout.subarray(contentStart, contentEnd).toString('utf8') : null,
				fallback: header[1] !== 'blob',
			});
			offset = contentEnd + 1;
		}
		if (offset !== result.stdout.length) return null;
	}
	return contents;
}

/** Read several exact files at an immutable revision with one bounded Git batch. */
export function readFiles(revision: string, paths: readonly string[], root: Root = ROOT): Map<string, string | null> {
	const unique = [...new Set(paths)];
	const output = new Map<string, string | null>(unique.map((path) => [path, null]));
	if (!immutableRevision.test(revision) || unique.length < 2) {
		for (const path of unique) output.set(path, readFile(revision, path, root));
		return output;
	}

	const pending: string[] = [];
	const safe: string[] = [];
	for (const path of unique) {
		const key = immutableFileKey(revision, path, root);
		const cached = immutableReads.get(key);
		if (cached) {
			hits++;
			immutableReads.delete(key);
			immutableReads.set(key, cached);
			output.set(path, cached.output);
		} else if (/[\s\0]/u.test(path)) pending.push(path);
		else safe.push(path);
	}
	if (safe.length > 0) {
		const batched = batchFileContents(revision, safe, root);
		if (batched) {
			for (const path of safe) {
				const result = batched.get(path);
				if (result === undefined || result.fallback) {
					pending.push(path);
					continue;
				}
				const content = result.content;
				if (content !== null) {
					misses++;
					rememberImmutableRead(immutableFileKey(revision, path, root), content);
				} else misses++;
				output.set(path, content);
			}
		} else pending.push(...safe);
	}
	for (const path of pending) output.set(path, readFile(revision, path, root));
	return output;
}

/** List files under a path at a revision (repo-relative, sorted). */
export function listFiles(revision: string, path: string, root: Root = ROOT): string[] {
	const out = immutableRead(revision, ['ls-tree', '-r', '--name-only', revision, '--', path], root);
	return out.split('\n').map((l) => l.trim()).filter(Boolean).sort();
}

/** Read one file at a revision (returns null when absent). */
export function readFile(revision: string, path: string, root: Root = ROOT): string | null {
	try {
		return immutableRead(revision, ['show', `${revision}:${path}`], root);
	} catch {
		return null;
	}
}

/** Resolve a revision to a full SHA (once). */
export function resolveRevision(rev: string, root: Root = ROOT): string {
	return git(['rev-parse', rev], root).trim();
}

/**
 * The last release tag reachable from HEAD (empty when the repository has
 * no tag yet). The engine compares against the last RELEASE, never against
 * the parent of the target commit: a diff against HEAD~1 would only see
 * the last commit and would miss every change since the release.
 */
export function lastReleaseTag(root: Root = ROOT): string {
	try {
		return git(['describe', '--tags', '--abbrev=0'], root).trim();
	} catch {
		return '';
	}
}

/** The commit a tag points at (empty when the tag does not exist). */
export function tagRevision(tag: string, root: Root = ROOT): string {
	try {
		return git(['rev-list', '-n', '1', tag], root).trim();
	} catch {
		return '';
	}
}

/**
 * The newest tag that is an ANCESTOR of the given revision. A tag that is
 * not reachable from the target (e.g. a release cut on another branch) is
 * not a valid baseline for the comparison.
 */
export function lastMergedTag(revision: string, root: Root = ROOT): string {
	try {
		const out = git(['tag', '--merged', revision, '--sort=-creatordate'], root);
		return out.split('\n').map((l) => l.trim()).filter(Boolean)[0] ?? '';
	} catch {
		return '';
	}
}

/** Compare canonical tags, never timestamps or Git's configurable spelling sort. */
export function highestVersionTag(
	prefix: string,
	reachability: string[],
	root: Root = ROOT,
	includePrereleases = false,
): string {
	let highest: { tag: string; version: SemVer } | undefined;
	for (const tag of git(['tag', ...reachability, '--list', `${prefix}*`], root).split('\n')) {
		if (!tag.startsWith(prefix)) continue;
		const version = tryParseVersion(tag.slice(prefix.length));
		if (!version || (version.prerelease && !includePrereleases)) continue;
		if (!highest || compareParsedVersions(version, highest.version) > 0) highest = { tag, version };
	}
	return highest?.tag ?? '';
}

export function newestComponentTag(component: string, revision: string, root: Root = ROOT, includePrereleases = false): string {
	try { return highestVersionTag(`${component}/v`, ['--merged', revision], root, includePrereleases); }
	catch { return ''; }
}

/** The version a component tag carries (`core/v0.1.1` → `0.1.1`). */
export function versionFromTag(tag: string): string {
	const version = /\/v([^/]+)$/.exec(tag)?.[1];
	return version && tryParseVersion(version) ? version : '';
}

/**
 * The revision a component's release tag points at, or '' when the component
 * has never been released.
 */
export function componentBaseline(component: string, revision: string, root: Root = ROOT, includePrereleases = false): { tag: string; revision: string; version: string } {
	const tag = newestComponentTag(component, revision, root, includePrereleases);
	if (!tag) return { tag: '', revision: '', version: '' };
	const rev = tagRevision(tag, root);
	return { tag, revision: rev, version: versionFromTag(tag) };
}
