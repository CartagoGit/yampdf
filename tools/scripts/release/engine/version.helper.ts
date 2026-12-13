#!/usr/bin/env bun
// Release Engine — SemVer arithmetic. Pure functions: the same inputs give
// the same version, always. No heuristics, no AI.
// Tools convention §3.1 (TS+Bun).

export type PrereleaseChannel = 'alpha' | 'beta';

export interface SemVer {
	major: number;
	minor: number;
	patch: number;
	prerelease?: { channel: PrereleaseChannel; number: number };
}

export function tryParseVersion(value: string): SemVer | null {
	const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(alpha|beta)\.(0|[1-9]\d*))?$/.exec(value);
	if (!match || match[0] !== value) return null;
	const major = Number(match[1]);
	const minor = Number(match[2]);
	const patch = Number(match[3]);
	const number = Number(match[5] ?? 0);
	if (![major, minor, patch, number].every(Number.isSafeInteger)) return null;
	const channel = match[4];
	return {
		major, minor, patch,
		...(channel === 'alpha' || channel === 'beta' ? { prerelease: { channel, number } } : {}),
	};
}

export function parseVersion(value: string): SemVer {
	const version = tryParseVersion(value);
	if (!version) throw new Error(`invalid release version: ${value}`);
	return version;
}

export function numericVersion(version: SemVer): SemVer {
	return { major: version.major, minor: version.minor, patch: version.patch };
}

export function formatVersion(v: SemVer): string {
	const numeric = `${v.major}.${v.minor}.${v.patch}`;
	return v.prerelease ? `${numeric}-${v.prerelease.channel}.${v.prerelease.number}` : numeric;
}

export function formatPep440Version(version: SemVer): string {
	const numeric = formatVersion(numericVersion(version));
	const candidate = version.prerelease;
	if (!candidate) return numeric;
	return `${numeric}${candidate.channel === 'alpha' ? 'a' : 'b'}${candidate.number}`;
}

/** Render the one canonical identity in the spelling required by a manifest. */
export function formatManifestVersion(version: SemVer, kind: string): string {
	return kind === 'python' ? formatPep440Version(version) : formatVersion(version);
}

export function parsePep440Version(value: string): SemVer {
	const projected = /^(\d+\.\d+\.\d+)([ab])(\d+)$/.exec(value);
	if (!projected || projected[0] !== value) return parseVersion(value);
	const channel = projected[2] === 'a' ? 'alpha' : 'beta';
	return parseVersion(`${projected[1]}-${channel}.${projected[3]}`);
}

/** Recover the canonical ledger/tag spelling from a manifest projection. */
export function canonicalManifestVersion(value: string, kind: string): string {
	return formatVersion(kind === 'python' ? parsePep440Version(value) : parseVersion(value));
}

export function compareParsedVersions(a: SemVer, b: SemVer): number {
	const numeric = a.major - b.major || a.minor - b.minor || a.patch - b.patch;
	if (numeric !== 0) return Math.sign(numeric);
	if (!a.prerelease || !b.prerelease) return Number(!a.prerelease) - Number(!b.prerelease);
	if (a.prerelease.channel !== b.prerelease.channel) return a.prerelease.channel === 'alpha' ? -1 : 1;
	return Math.sign(a.prerelease.number - b.prerelease.number);
}

export function compareVersions(a: string, b: string): number {
	return compareParsedVersions(parseVersion(a), parseVersion(b));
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

/** Continue from the tag. A carried prerelease can raise the numeric floor but cannot advance the counter. */
export function planPrereleaseVersion(
	reference: SemVer,
	carried: SemVer,
	bump: Bump,
	channel: PrereleaseChannel,
	preReleaseBumpAsMinor: boolean,
): SemVer {
	const continuing = reference.prerelease?.channel === channel && (bump === 'patch' || bump === 'none')
		? reference.prerelease : undefined;
	const base = numericVersion(reference);
	const bumped = continuing ? base : applyBump(base, bump, preReleaseBumpAsMinor);
	const floor = numericVersion(carried);
	const floorOrder = compareParsedVersions(floor, bumped);
	if (!carried.prerelease && floorOrder >= 0) {
		// Any candidate on this base sorts below its stable release.
		return { ...applyBump(floor, 'patch', preReleaseBumpAsMinor), prerelease: { channel, number: 1 } };
	}
	if (floorOrder > 0) return { ...floor, prerelease: { channel, number: 1 } };
	const number = continuing ? continuing.number + Number(bump !== 'none') : 1;
	if (!Number.isSafeInteger(number)) throw new Error('prerelease number exceeds the safe integer range');
	return { ...bumped, prerelease: { channel, number } };
}
