import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { DownloadSnapshot } from './downloads.model.ts';
import { parseDownloadSnapshot, selectPackageDownloads, STATISTICS_SOURCES, type DownloadsFilters, type DownloadsReport } from './downloads-query.service.ts';

export { parseDownloadSnapshot } from './downloads-query.service.ts';
export type { DownloadsFilters as DownloadsCliFilters } from './downloads-query.service.ts';
export interface DownloadsCliReport extends DownloadsReport {
	readonly snapshotPath: string;
}

const MAX_SNAPSHOT_BYTES = 4 * 1024 * 1024;
const usage = 'Usage: yampdf downloads [--package <id-or-name>] [--registry npm|github] [--days 1..90] [--version <version-or-project-tag>] [--json] [--snapshot <file>]';

export interface DownloadsCliOptions {
	readonly cwd?: string;
	readonly now?: Date;
	readonly snapshotPath?: string;
	readonly environment?: Readonly<Record<string, string | undefined>>;
	readonly stdout?: (value: string) => void;
	readonly stderr?: (value: string) => void;
}

export async function readDownloadSnapshot(path: string): Promise<DownloadSnapshot> {
	const metadata = await stat(path);
	if (!metadata.isFile()) throw new Error('snapshot path is not a regular file');
	if (metadata.size > MAX_SNAPSHOT_BYTES) throw new Error(`snapshot exceeds ${MAX_SNAPSHOT_BYTES} bytes`);
	const text = await readFile(path, 'utf8');
	if (Buffer.byteLength(text, 'utf8') > MAX_SNAPSHOT_BYTES) throw new Error(`snapshot exceeds ${MAX_SNAPSHOT_BYTES} bytes`);
	return parseDownloadSnapshot(JSON.parse(text) as unknown);
}

function ageLabel(ageMs: number): string {
	if (ageMs < 60_000) return 'under 1 minute';
	if (ageMs < 3_600_000) return `${Math.floor(ageMs / 60_000)} minutes`;
	if (ageMs < 86_400_000) return `${Math.floor(ageMs / 3_600_000)} hours`;
	return `${Math.floor(ageMs / 86_400_000)} days`;
}

function formatHuman(value: DownloadsCliReport): string {
	const lines = [
		`Download statistics: ${value.status}`,
		`Snapshot: ${value.snapshotPath}`,
		`Generated: ${value.generatedAt} (${ageLabel(value.dataAgeMs)} ago)`,
		`Requested UTC window: ${value.requestedWindow.start} to ${value.requestedWindow.end}`,
		`Coverage: ${value.coverage.measuredDailyDays}/${value.coverage.requestedDays} measured daily days (${value.coverage.observedDailyDays} observed)`,
	];
	if (value.filters.packages.length) lines.push(`Package filter: ${value.filters.packages.join(', ')}`);
	if (value.filters.registry) lines.push(`Source filter: ${value.filters.registry}`);
	lines.push(`Selected UTC window: ${value.selectedWindow.start} to ${value.selectedWindow.end}`);
	if (value.snapshotStale) lines.push('Snapshot is out of date; historical counts are retained.');
	if (value.filters.days !== null) lines.push(`Daily window: last ${value.coverage.selectedDays} day(s) selected (${value.coverage.requestedDays} available in this snapshot); cumulative asset counts remain lifetime counters`);
	if (value.filters.version) lines.push(`Version filter: ${value.filters.version}`);
	if (value.observations.length === 0) {
		lines.push('No observations matched these filters. No download total is inferred.');
		return lines.join('\n');
	}
	lines.push('Observations (sources and levels are separate; counts are not added):');
	for (const [source, evidence] of Object.entries(value.coverage.sources)) {
		lines.push(`Source ${source}: ${evidence.measured} measured, ${evidence.stale} stale, ${evidence.partial} partial; latest measured ${evidence.latestMeasuredAt ?? 'none'}, latest observation ${evidence.latestObservedAt ?? 'none'}`);
	}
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
	const filters: DownloadsFilters = {
		packages: [...new Set(values.package ?? [])],
		registry: registry as DownloadsFilters['registry'],
		days,
		version: values.version ?? null,
	};
	const cwd = options.cwd ?? process.cwd();
	const environment = options.environment ?? process.env;
	const requestedPath = options.snapshotPath ?? values.snapshot ?? environment.YAMPDF_DOWNLOADS_SNAPSHOT ?? 'data/package-downloads/latest.json';
	const snapshotPath = resolve(cwd, requestedPath);
	let snapshot: DownloadSnapshot;
	try {
		snapshot = await readDownloadSnapshot(snapshotPath);
	} catch (error) {
		const code = error instanceof Error ? (error as NodeJS.ErrnoException).code : undefined;
		if (code === 'ENOENT') return unavailable(snapshotPath, 'no verified local snapshot is available; downloads never fetch a snapshot or start a worker', Boolean(values.json), stdout, stderr, 0);
		return unavailable(snapshotPath, error instanceof Error ? error.message : String(error), Boolean(values.json), stdout, stderr, 1);
	}
	const result = { ...selectPackageDownloads(snapshot, filters, options.now ?? new Date()), snapshotPath };
	stdout(values.json ? JSON.stringify(result, null, 2) : formatHuman(result));
	return 0;
}
