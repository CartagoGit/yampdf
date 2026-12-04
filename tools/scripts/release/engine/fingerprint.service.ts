#!/usr/bin/env bun
// Release Engine — fingerprinting. A fingerprint is a SHA-256 over the
// content that a component DISTRIBUTES. Tests, docs and CI never change a
// fingerprint; a source change that ships does. Fingerprints are computed
// at a fixed git revision, so the same revision always yields the same
// value on any machine.
// Tools convention §3.1 (TS+Bun).
import { listFiles, readFile } from './git.helper.ts';
import { hashFiles, hashJson } from './hash.helper.ts';
import type { ComponentDef } from './registry.helper.ts';

/** Files that never ship: tests, docs, CI, editor metadata, caches. */
const NON_DISTRIBUTED =
	/(^|\/)(tests?|specs?|fixtures?|docs?|\.github|\.cache|node_modules|target|dist|examples?)(\/|$)|(\.spec\.|\.test\.|_spec\.|\.md$|\.lock$|\.yml$|\.yaml$|\.json$|\.png$|\.jpg$|\.svg$|\.woff2?$|\.ttf$)/i;

/** The contract + protocol version fingerprint of a component. */
export function contractHash(revision: string, def: ComponentDef): string {
	const files: Array<{ path: string; content: string }> = [];
	if (def.contract) {
		const c = readFile(revision, def.contract);
		if (c !== null) files.push({ path: def.contract, content: c });
	}
	// The worker protocol version lives in the transport domain; it is part
	// of the published contract even though it is not a JSON file.
	const transport = listFiles(revision, 'core/src/transport');
	for (const f of transport) {
		const c = readFile(revision, f);
		if (c !== null) files.push({ path: f, content: c });
	}
	return hashFiles(files);
}

/** The production dependency fingerprint (manifest + lockfile). */
export function dependenciesHash(revision: string, def: ComponentDef): string {
	const files: Array<{ path: string; content: string }> = [];
	if (def.manifest) {
		const c = readFile(revision, def.manifest);
		// The version is stripped: a version bump is not a dependency change
		// (the implementation and package fingerprints do the same).
		if (c !== null) files.push({ path: def.manifest, content: stripVersion(c, def) });
	}
	const lockCandidates = ['Cargo.lock', 'package-lock.json', 'bun.lock', 'bun.lockb', 'poetry.lock', 'composer.lock'];
	for (const lock of lockCandidates) {
		const c = readFile(revision, lock);
		if (c !== null) files.push({ path: lock, content: c });
	}
	return hashFiles(files);
}

/**
 * The implementation fingerprint: every file of the component that ships.
 * The VERSION field is excluded so that bumping a version does not make the
 * artifact look changed (a bump follows a change, never causes one).
 */
export function implementationHash(revision: string, def: ComponentDef): string {
	const files: Array<{ path: string; content: string }> = [];
	for (const f of listFiles(revision, def.path)) {
		if (NON_DISTRIBUTED.test(f)) continue;
		if (f.endsWith('Cargo.lock')) continue;
		const c = readFile(revision, f);
		if (c === null) continue;
		files.push({ path: f, content: stripVersion(c, def) });
	}
	return hashFiles(files);
}

/** The packaged-artifact fingerprint: what a registry consumer receives. */
export function packageHash(revision: string, def: ComponentDef): string {
	const files: Array<{ path: string; content: string }> = [];
	for (const f of listFiles(revision, def.path)) {
		if (NON_DISTRIBUTED.test(f)) continue;
		const c = readFile(revision, f);
		if (c === null) continue;
		files.push({ path: f, content: stripVersion(c, def) });
	}
	if (!files.length) return hashJson({ empty: true });
	return hashFiles(files);
}

/** Remove the version literal from a manifest so a bump is not a change. */
export function stripVersion(content: string, def: ComponentDef): string {
	if (!def.versionField) return content;
	const key = def.versionField.split('.').pop() ?? 'version';
	const re = new RegExp(`("${key}"\\s*:\\s*")[^"]+(")`, 'g');
	return content.replace(re, `$1<version>$2`).replace(new RegExp(`^(\\s*${key}\\s*=\\s*")[^"]+(")`, 'gm'), `$1<version>$2`);
}
