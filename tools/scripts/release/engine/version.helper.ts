#!/usr/bin/env bun
// Release Engine — SemVer arithmetic. Pure functions: the same inputs give
// the same version, always. No heuristics, no AI.
// Tools convention §3.1 (TS+Bun).

export interface SemVer { major: number; minor: number; patch: number }

export function parseVersion(v: string): SemVer {
	const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v.trim());
	if (!m) throw new Error(`not a plain semver: ${v}`);
	return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]) };
}

export function formatVersion(v: SemVer): string {
	return `${v.major}.${v.minor}.${v.patch}`;
}

/** The bump kinds the engine can apply. */
export type Bump = 'none' | 'patch' | 'minor' | 'breaking';

const ORDER: Record<Bump, number> = { none: 0, patch: 1, minor: 2, breaking: 3 };

/** The greater of two bumps (accumulación: the highest impact wins). */
export function maxBump(a: Bump, b: Bump): Bump {
	return ORDER[a] >= ORDER[b] ? a : b;
}

/**
 * Apply a bump to a version.
 * While the component is pre-1.0 (major 0), a breaking change is published
 * as the next MINOR (0.x semantics) — the policy says so explicitly.
 */
export function applyBump(current: SemVer, bump: Bump, preReleaseBumpAsMinor: boolean): SemVer {
	if (bump === 'none') return current;
	if (bump === 'breaking' && current.major === 0 && preReleaseBumpAsMinor) {
		return { major: 0, minor: current.minor + 1, patch: 0 };
	}
	switch (bump) {
		case 'patch': return { major: current.major, minor: current.minor, patch: current.patch + 1 };
		case 'minor': return { major: current.major, minor: current.minor + 1, patch: 0 };
		case 'breaking': return { major: current.major + 1, minor: 0, patch: 0 };
		default: return current;
	}
}
