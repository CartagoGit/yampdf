#!/usr/bin/env bun
// Release Engine — hashing helper. Fingerprints are SHA-256 over canonical
// content, so they are reproducible across machines and revision ranges.
// Files are hashed as `path\0content` lines (path included) so a rename is
// a change and a moved file cannot collide with another.
// Tools convention §3.1 (TS+Bun).
import { createHash } from 'node:crypto';

export function sha256(input: string | Buffer): string {
	return createHash('sha256').update(input).digest('hex');
}

/** Hash a set of (path, content) pairs. Order-independent by sorting paths. */
export function hashFiles(files: Array<{ path: string; content: string }>): string {
	const h = createHash('sha256');
	for (const f of [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
		h.update(f.path);
		h.update('\0');
		h.update(f.content);
		h.update('\0');
	}
	return `sha256:${h.digest('hex')}`;
}

/** Hash a JSON value with stable key order. */
export function hashJson(value: unknown): string {
	return `sha256:${sha256(stableStringify(value))}`;
}

function stableStringify(value: unknown): string {
	if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
	if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
	const obj = value as Record<string, unknown>;
	const keys = Object.keys(obj).sort();
	return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}
