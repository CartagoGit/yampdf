import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { DownloadObservation, DownloadSnapshot, PackageIdentity } from './downloads.model.ts';

const MAX_SNAPSHOT_BYTES = 4 * 1024 * 1024;
const DAY = /^\d{4}-\d{2}-\d{2}$/u;
const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/u;
const PACKAGE_REGISTRIES = ['npm', 'pypi', 'packagist', 'crates.io', 'nuget.org', 'maven-central', 'go-modules'] as const;
const STATISTICS_SOURCES = ['npm', 'github'] as const;
const LEVELS = ['package', 'version', 'native-asset'] as const;
const STATUSES = ['measured', 'reportable-zero', 'not-yet-published', 'unreported', 'stale', 'unavailable', 'partial', 'limited-history', 'counter-reset'] as const;
const INTERVALS = ['daily', 'weekly', 'seven-day-version', 'cumulative'] as const;
const PROJECT_RELEASE_SOURCES = ['verified-npm-publication', 'latest-git-release'] as const;
const usage = 'Usage: yampdf downloads [--package <id-or-name>] [--registry npm|github] [--days 1..90] [--version <version-or-project-tag>] [--json] [--snapshot <file>]';

export interface DownloadsCliFilters {
	readonly packages: readonly string[];
	readonly registry: 'npm' | 'github' | null;
	readonly days: number | null;
	readonly version: string | null;
}

export interface DownloadsCliReport {
	readonly schemaVersion: 1;
	readonly status: 'available' | 'no-matching-observations';
	readonly snapshotPath: string;
	readonly generatedAt: string;
	readonly dataAgeMs: number;
	readonly requestedWindow: DownloadSnapshot['requestedWindow'];
	readonly filters: DownloadsCliFilters;
	readonly packages: readonly PackageIdentity[];
	readonly observations: readonly DownloadObservation[];
}

export interface DownloadsCliOptions {
	readonly cwd?: string;
	readonly now?: Date;
	readonly snapshotPath?: string;
	readonly environment?: Readonly<Record<string, string | undefined>>;
	readonly stdout?: (value: string) => void;
	readonly stderr?: (value: string) => void;
}

function object(value: unknown): Record<string, unknown> | null {
	return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function isStringOrNull(value: unknown): value is string | null {
	return value === null || typeof value === 'string';
}

function validDay(value: unknown): value is string {
	if (typeof value !== 'string' || !DAY.test(value)) return false;
	const date = new Date(`${value}T00:00:00.000Z`);
	return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validTimestamp(value: unknown): value is string {
	return typeof value === 'string' && ISO_TIMESTAMP.test(value) && Number.isFinite(Date.parse(value));
}

function validPackage(value: unknown): value is PackageIdentity {
	const item = object(value);
	return item !== null
		&& typeof item.componentId === 'string' && typeof item.title === 'string'
		&& (item.registry === null || (typeof item.registry === 'string' && PACKAGE_REGISTRIES.includes(item.registry as typeof PACKAGE_REGISTRIES[number])))
		&& isStringOrNull(item.packageName) && isStringOrNull(item.currentVersion) && isStringOrNull(item.releasedVersion)
		&& Array.isArray(item.knownVersions) && item.knownVersions.every((version) => typeof version === 'string')
		&& typeof item.published === 'boolean' && isStringOrNull(item.registryUrl)
		&& isStringOrNull(item.projectReleaseTag) && isStringOrNull(item.projectReleaseCommit)
		&& (item.projectReleaseIdentitySource === null || (typeof item.projectReleaseIdentitySource === 'string'
			&& PROJECT_RELEASE_SOURCES.includes(item.projectReleaseIdentitySource as typeof PROJECT_RELEASE_SOURCES[number])))
		&& isStringOrNull(item.releaseUrl);
}

function validObservation(value: unknown): value is DownloadObservation {
	const item = object(value);
	if (!item || typeof item.componentId !== 'string' || !isStringOrNull(item.packageName)
		|| !isStringOrNull(item.version) || !LEVELS.includes(item.level as typeof LEVELS[number])
		|| !isStringOrNull(item.assetName) || (item.sourceReleaseTag !== undefined && !isStringOrNull(item.sourceReleaseTag))
		|| !(item.registry === null || (typeof item.registry === 'string' && STATISTICS_SOURCES.includes(item.registry as typeof STATISTICS_SOURCES[number])))
		|| !STATUSES.includes(item.status as typeof STATUSES[number])
		|| !(item.downloads === null || (typeof item.downloads === 'number' && Number.isSafeInteger(item.downloads) && item.downloads >= 0))
		|| item.unit !== 'downloads'
		|| !(item.interval === null || (typeof item.interval === 'string' && INTERVALS.includes(item.interval as typeof INTERVALS[number])))
		|| !(item.start === null || validDay(item.start)) || !(item.end === null || validDay(item.end))
		|| !validTimestamp(item.observedAt) || !(item.completeThrough === null || validDay(item.completeThrough))
		|| !Array.isArray(item.confirmedCompleteDays) || !item.confirmedCompleteDays.every(validDay)
		|| typeof item.coverage !== 'string' || !(item.note === null || typeof item.note === 'string')) return false;
	if (item.provenance !== null) {
		const provenance = object(item.provenance);
		if (!provenance || typeof provenance.source !== 'string'
			|| !STATISTICS_SOURCES.includes(provenance.source as typeof STATISTICS_SOURCES[number])
			|| typeof provenance.url !== 'string' || !/^https:\/\//u.test(provenance.url)
			|| typeof provenance.responseSha256 !== 'string' || !/^[a-f0-9]{64}$/u.test(provenance.responseSha256)
			|| !validTimestamp(provenance.retrievedAt)) return false;
	}
	if (item.counterReset !== undefined) {
		const reset = object(item.counterReset);
		if (!reset || !Number.isSafeInteger(reset.previous) || (reset.previous as number) < 0
			|| !Number.isSafeInteger(reset.current) || (reset.current as number) < 0) return false;
	}
	return true;
}

export function parseDownloadSnapshot(value: unknown): DownloadSnapshot {
	const snapshot = object(value);
	const window = object(snapshot?.requestedWindow);
	if (!snapshot || snapshot.schemaVersion !== 1 || !validTimestamp(snapshot.generatedAt)
		|| !window || !validDay(window.start) || !validDay(window.end) || window.start > window.end
		|| !Array.isArray(snapshot.packages) || !snapshot.packages.every(validPackage)
		|| !Array.isArray(snapshot.observations) || !snapshot.observations.every(validObservation)) {
		throw new Error('snapshot does not match package-downloads schemaVersion 1');
	}
	return snapshot as unknown as DownloadSnapshot;
}

async function readSnapshot(path: string): Promise<unknown> {
	const metadata = await stat(path);
	if (!metadata.isFile()) throw new Error('snapshot path is not a regular file');
	if (metadata.size > MAX_SNAPSHOT_BYTES) throw new Error(`snapshot exceeds ${MAX_SNAPSHOT_BYTES} bytes`);
	const text = await readFile(path, 'utf8');
	if (Buffer.byteLength(text, 'utf8') > MAX_SNAPSHOT_BYTES) throw new Error(`snapshot exceeds ${MAX_SNAPSHOT_BYTES} bytes`);
	return JSON.parse(text) as unknown;
}

function ageLabel(ageMs: number): string {
	if (ageMs < 60_000) return 'under 1 minute';
	if (ageMs < 3_600_000) return `${Math.floor(ageMs / 60_000)} minutes`;
	if (ageMs < 86_400_000) return `${Math.floor(ageMs / 3_600_000)} hours`;
	return `${Math.floor(ageMs / 86_400_000)} days`;
}

function report(snapshot: DownloadSnapshot, path: string, filters: DownloadsCliFilters, now: Date): DownloadsCliReport {
	const packages = snapshot.packages.filter((item) => filters.packages.length === 0
		|| filters.packages.includes(item.componentId)
		|| (item.packageName !== null && filters.packages.includes(item.packageName)));
	const selectedIds = new Set(packages.map(({ componentId }) => componentId));
	if (filters.packages.includes('project')) selectedIds.add('project');
	const cutoff = filters.days === null ? null : new Date(Date.parse(`${snapshot.requestedWindow.end}T00:00:00.000Z`) - (filters.days - 1) * 86_400_000).toISOString().slice(0, 10);
	const observations = snapshot.observations.filter((item) => {
		if (filters.packages.length > 0 && !selectedIds.has(item.componentId)) return false;
		if (filters.registry !== null && item.registry !== filters.registry) return false;
		if (filters.version !== null && item.version !== filters.version && item.sourceReleaseTag !== filters.version) return false;
		if (cutoff !== null && item.interval === 'daily' && item.start !== null && item.start < cutoff) return false;
		return true;
	});
	const dataAgeMs = Math.max(0, now.getTime() - Date.parse(snapshot.generatedAt));
	return {
		schemaVersion: 1,
		status: observations.length === 0 ? 'no-matching-observations' : 'available',
		snapshotPath: path,
		generatedAt: snapshot.generatedAt,
		dataAgeMs,
		requestedWindow: snapshot.requestedWindow,
		filters,
		packages,
		observations,
	};
}

function formatHuman(value: DownloadsCliReport): string {
	const lines = [
		`Download statistics: ${value.status}`,
		`Snapshot: ${value.snapshotPath}`,
		`Generated: ${value.generatedAt} (${ageLabel(value.dataAgeMs)} ago)`,
		`Requested UTC window: ${value.requestedWindow.start} to ${value.requestedWindow.end}`,
	];
	if (value.filters.packages.length) lines.push(`Package filter: ${value.filters.packages.join(', ')}`);
	if (value.filters.registry) lines.push(`Source filter: ${value.filters.registry}`);
	if (value.filters.days !== null) lines.push(`Daily window: last ${value.filters.days} day(s); cumulative asset counts remain lifetime counters`);
	if (value.filters.version) lines.push(`Version filter: ${value.filters.version}`);
	if (value.observations.length === 0) {
		lines.push('No observations matched these filters. No download total is inferred.');
		return lines.join('\n');
	}
	lines.push('Observations (sources and levels are separate; counts are not added):');
	for (const item of value.observations) {
		const identity = item.packageName ?? item.componentId;
		const version = item.version ?? item.sourceReleaseTag;
		const dates = item.interval === 'cumulative' ? 'lifetime' : item.start === null ? 'no date range' : `${item.start}${item.end && item.end !== item.start ? ` to ${item.end}` : ''}`;
		const count = item.downloads === null ? item.status : `${item.downloads} downloads (${item.status})`;
		lines.push(`- ${identity}${version ? ` ${version}` : ''} | ${item.level} | ${item.registry ?? 'no provider'} | ${dates} | ${count} | observed ${item.observedAt}`);
		if (item.note) lines.push(`  ${item.note}`);
	}
	return lines.join('\n');
}

function unavailable(path: string, reason: string, json: boolean, stdout: (value: string) => void, stderr: (value: string) => void, exitCode: number): number {
	if (json) stdout(JSON.stringify({ schemaVersion: 1, status: 'unavailable', snapshotPath: path, reason }, null, 2));
	else stderr(`YAMPDF DOWNLOADS_UNAVAILABLE: ${reason} (${path}); use --snapshot <file> to read an offline snapshot.`);
	return exitCode;
}

export async function runDownloadsCommand(args: readonly string[], options: DownloadsCliOptions = {}): Promise<number> {
	const stdout = options.stdout ?? ((value: string) => process.stdout.write(`${value}\n`));
	const stderr = options.stderr ?? ((value: string) => process.stderr.write(`${value}\n`));
	type CliValues = { package?: string[]; registry?: string; days?: string; version?: string; json?: boolean; snapshot?: string; help?: boolean };
	let values: CliValues;
	try {
		values = parseArgs({
			args: [...args], allowPositionals: false,
			options: {
				package: { type: 'string', multiple: true }, registry: { type: 'string' }, days: { type: 'string' },
				version: { type: 'string' }, json: { type: 'boolean' }, snapshot: { type: 'string' }, help: { type: 'boolean' },
			},
		}).values as CliValues;
	} catch (error) {
		stderr(`${usage}\n${error instanceof Error ? error.message : String(error)}`);
		return 2;
	}
	if (values.help) {
		stdout(usage);
		return 0;
	}
	const registry = values.registry ?? null;
	if (registry !== null && !STATISTICS_SOURCES.includes(registry as typeof STATISTICS_SOURCES[number])) {
		stderr(`${usage}\n--registry must be npm or github`);
		return 2;
	}
	const days = values.days === undefined ? null : Number(values.days);
	if (days !== null && (!Number.isSafeInteger(days) || days < 1 || days > 90)) {
		stderr(`${usage}\n--days must be an integer from 1 to 90`);
		return 2;
	}
	const filters: DownloadsCliFilters = {
		packages: [...new Set(values.package ?? [])],
		registry: registry as DownloadsCliFilters['registry'],
		days,
		version: values.version ?? null,
	};
	const cwd = options.cwd ?? process.cwd();
	const environment = options.environment ?? process.env;
	const requestedPath = options.snapshotPath ?? values.snapshot ?? environment.YAMPDF_DOWNLOADS_SNAPSHOT ?? 'data/package-downloads/latest.json';
	const snapshotPath = resolve(cwd, requestedPath);
	let snapshot: DownloadSnapshot;
	try {
		snapshot = parseDownloadSnapshot(await readSnapshot(snapshotPath));
	} catch (error) {
		const code = object(error)?.code;
		if (code === 'ENOENT') return unavailable(snapshotPath, 'no verified local snapshot is available; downloads never fetch a snapshot or start a worker', Boolean(values.json), stdout, stderr, 0);
		return unavailable(snapshotPath, error instanceof Error ? error.message : String(error), Boolean(values.json), stdout, stderr, 1);
	}
	const result = report(snapshot, snapshotPath, filters, options.now ?? new Date());
	stdout(values.json ? JSON.stringify(result, null, 2) : formatHuman(result));
	return 0;
}
