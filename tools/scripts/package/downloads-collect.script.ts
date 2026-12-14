import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { collectDownloadSnapshot, mergeDownloadSnapshots } from '../../../libs/package-downloads/downloads.service.ts';
import { resolvePackageIdentities } from '../../../libs/package-downloads/downloads.registry.ts';
import type { DownloadSnapshot } from '../../../libs/package-downloads/downloads.model.ts';

const usage = 'Usage: bun tools/scripts/package/downloads-collect.script.ts [--days 1..90] [--output <file>] [--previous <file>]';
const MAX_PREVIOUS_BYTES = 4 * 1024 * 1024;

export function requestedWindow(days: number, now = new Date()): { start: string; end: string } {
	if (!Number.isSafeInteger(days) || days < 1 || days > 90) throw new RangeError('--days must be an integer from 1 to 90');
	const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 86_400_000);
	const start = new Date(end.getTime() - (days - 1) * 86_400_000);
	return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
}

async function readPrevious(path: string): Promise<DownloadSnapshot | null> {
	try {
		const metadata = await stat(path);
		if (!metadata.isFile() || metadata.size > MAX_PREVIOUS_BYTES) throw new Error('previous downloads snapshot is not a bounded regular file');
		const content = await readFile(path, 'utf8');
		if (Buffer.byteLength(content, 'utf8') > MAX_PREVIOUS_BYTES) throw new Error('previous downloads snapshot exceeds 4 MiB');
		const value = JSON.parse(content) as unknown;
		if (!value || typeof value !== 'object' || Array.isArray(value) || (value as Record<string, unknown>).schemaVersion !== 1
			|| !Array.isArray((value as Record<string, unknown>).observations) || !Array.isArray((value as Record<string, unknown>).packages)) {
			throw new Error('previous downloads snapshot has an unsupported schema');
		}
		return value as DownloadSnapshot;
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
		throw error;
	}
}

async function writeSnapshot(path: string, value: DownloadSnapshot): Promise<void> {
	await mkdir(dirname(path), { recursive: true });
	const temporary = join(dirname(path), `.${basename(path)}.${process.pid}.tmp`);
	try {
		await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { flag: 'wx' });
		await rename(temporary, path);
	} catch (error) {
		await import('node:fs/promises').then(({ rm }) => rm(temporary, { force: true }));
		throw error;
	}
}

export async function collectFromRepository(args: readonly string[], root = process.cwd(), now = new Date()) {
	const { values, positionals } = parseArgs({ args: [...args], allowPositionals: false, options: {
		days: { type: 'string' }, help: { type: 'boolean' }, output: { type: 'string' }, previous: { type: 'string' },
	} });
	if (values.help) return usage;
	const days = values.days === undefined ? 30 : Number(values.days);
	if (!Number.isSafeInteger(days) || days < 1 || days > 90) throw new RangeError('--days must be an integer from 1 to 90');
	if (positionals.length || (values.previous !== undefined && values.output === undefined)) throw new Error(usage);
	const packages = resolvePackageIdentities(root);
	const typescript = packages.find(({ componentId }) => componentId === 'ts');
	const projectReleaseIdentity = typescript?.projectReleaseTag && typescript.projectReleaseCommit && typescript.projectReleaseIdentitySource
		? { tag: typescript.projectReleaseTag, commit: typescript.projectReleaseCommit, source: typescript.projectReleaseIdentitySource }
		: null;
	const output = values.output === undefined ? null : resolve(root, values.output);
	const previous = output === null ? null : await readPrevious(resolve(root, values.previous ?? values.output!));
	const collected = await collectDownloadSnapshot(packages, requestedWindow(days, now), {
		now: () => now, projectReleaseIdentity, previous,
	});
	if (output === null) return collected;
	const snapshot = mergeDownloadSnapshots(previous, collected, now);
	await writeSnapshot(output, snapshot);
	return `Wrote ${snapshot.observations.length} observations to ${output}; last-good values are retained only within the configured 90-day window.`;
}

if (import.meta.main) {
	try {
		const result = await collectFromRepository(process.argv.slice(2));
		console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 2));
	} catch (error) {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	}
}
