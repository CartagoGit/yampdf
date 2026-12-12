/** Verify local packaging receipts without permitting registry publication. */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { git, ROOT } from '../release/engine/git.helper.ts';
import catalog from '../../../releases/components.json';
import distribution from '../../../releases/distribution.json';

interface CandidateIdentity {
	readonly component: string;
	readonly commit: string;
	readonly version: string;
}

interface CandidateArchive {
	readonly file: string;
	readonly bytes: number;
	readonly sha256: string;
}

interface ConsumerReceipt {
	readonly platform: string;
	readonly archives: readonly string[];
}

interface CandidateReceipt extends CandidateIdentity {
	readonly schemaVersion: 1;
	readonly artifacts: readonly CandidateArchive[];
	readonly consumers: readonly ConsumerReceipt[];
}

interface CandidateFormat {
	readonly format: string;
	readonly plannedRegistry?: string;
}

const sha256Pattern = /^[a-f0-9]{64}$/u;
const receiptByteLimit = 64 * 1024;
const entryLimit = 64;

function record(value: unknown): Record<string, unknown> {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('Invalid registry receipt record');
	return value as Record<string, unknown>;
}

function stringField(object: Record<string, unknown>, key: string): string {
	const value = object[key];
	if (typeof value !== 'string' || value.length === 0) throw new Error(`Invalid registry receipt field ${key}`);
	return value;
}

function entries(value: unknown): readonly unknown[] {
	if (!Array.isArray(value) || value.length === 0 || value.length > entryLimit) {
		throw new Error('Missing or excessive registry receipt entries');
	}
	return value;
}

function parseReceipt(value: unknown): CandidateReceipt {
	const receipt = record(value);
	if (receipt.schemaVersion !== 1) throw new Error('Unsupported registry receipt version');
	return {
		schemaVersion: 1,
		component: stringField(receipt, 'component'),
		commit: stringField(receipt, 'commit'),
		version: stringField(receipt, 'version'),
		artifacts: entries(receipt.artifacts).map((value) => {
			const archive = record(value);
			const bytes = archive.bytes;
			const sha256 = stringField(archive, 'sha256');
			if (typeof bytes !== 'number' || !Number.isSafeInteger(bytes) || bytes <= 0 || !sha256Pattern.test(sha256)) {
				throw new Error('Invalid registry archive size or SHA-256');
			}
			return { file: stringField(archive, 'file'), bytes, sha256 };
		}),
		consumers: entries(receipt.consumers).map((value) => {
			const consumer = record(value);
			const platform = stringField(consumer, 'platform');
			const archives = entries(consumer.archives).map((item) => {
				if (typeof item !== 'string' || !sha256Pattern.test(item)) {
					throw new Error(`Invalid consumer archive digest for ${platform}`);
				}
				return item;
			});
			return { platform, archives };
		}),
	};
}

async function archivePath(root: string, file: string): Promise<string> {
	if (isAbsolute(file) || file.split(/[\\/]/u).includes('..')) throw new Error('Registry archive path leaves the candidate directory');
	const path = await realpath(resolve(root, file));
	const inside = relative(root, path);
	if (inside === '' || inside === '..' || inside.startsWith(`..${sep}`) || isAbsolute(inside)) {
		throw new Error('Registry archive path leaves the candidate directory');
	}
	return path;
}

/** Check the same bytes and commit used by each successful clean consumer run. */
export async function verifyRegistryReceipt(
	directory: string,
	expected: CandidateIdentity,
	value: unknown,
	requiredPlatforms: readonly string[] = [],
): Promise<CandidateReceipt> {
	const receipt = parseReceipt(value);
	if (receipt.component !== expected.component || receipt.commit !== expected.commit || receipt.version !== expected.version) {
		throw new Error(`Registry candidate identity mismatch for ${expected.component}`);
	}
	const root = await realpath(directory);
	const knownPaths = new Set<string>();
	const knownDigests = new Set<string>();
	for (const archive of receipt.artifacts) {
		const path = await archivePath(root, archive.file);
		if (knownPaths.has(path) || knownDigests.has(archive.sha256)) throw new Error('Duplicate registry archive');
		const info = await stat(path);
		if (!info.isFile() || info.size !== archive.bytes) throw new Error(`Registry archive size mismatch for ${archive.file}`);
		const digest = createHash('sha256');
		for await (const chunk of createReadStream(path)) digest.update(chunk);
		if (digest.digest('hex') !== archive.sha256) throw new Error(`Registry archive hash mismatch for ${archive.file}`);
		knownPaths.add(path);
		knownDigests.add(archive.sha256);
	}

	const coveredArchives = new Set<string>();
	const coveredPlatforms = new Set<string>();
	for (const consumer of receipt.consumers) {
		if (coveredPlatforms.has(consumer.platform)) throw new Error(`Duplicate consumer platform ${consumer.platform}`);
		for (const digest of consumer.archives) {
			if (!knownDigests.has(digest)) throw new Error(`Consumer ${consumer.platform} used an unlisted archive`);
			coveredArchives.add(digest);
		}
		coveredPlatforms.add(consumer.platform);
	}
	for (const platform of requiredPlatforms) {
		if (!coveredPlatforms.has(platform)) throw new Error(`Missing consumer proof for ${platform}`);
	}
	if (coveredArchives.size !== knownDigests.size) throw new Error('Missing consumer proof for one or more registry archives');
	return receipt;
}

async function run(): Promise<void> {
	if (process.argv.length !== 3 || process.argv[2] !== '--rehearse') {
		throw new Error('Usage: bun tools/scripts/package/registry-candidate.script.ts --rehearse');
	}
	const commit = git(['rev-parse', 'HEAD'], ROOT);
	const ledger = await Bun.file(resolve(ROOT, 'releases/state.json')).json() as { versions: Record<string, string> };
	const components: Readonly<Record<string, { registry: string | null }>> = catalog.components;
	const candidateFormats: Readonly<Record<string, CandidateFormat>> = distribution.candidateFormats;
	const base = resolve(ROOT, '.cache/yampdf/registry-candidates', commit);
	const results = await Promise.all(Object.entries(candidateFormats).map(async ([component, format]) => {
		const registry = components[component]?.registry ?? format.plannedRegistry;
		const version = ledger.versions[component];
		const directory = resolve(base, component);
		const receiptFile = Bun.file(resolve(directory, 'receipt.json'));
		const identity = { component, version, commit, registry, format: format.format };
		if (!registry || !version || version === '0.0.0') {
			return { ...identity, status: 'blocked', reason: 'Missing registry or component version' };
		}
		if (!(await receiptFile.exists())) return { ...identity, status: 'blocked', reason: 'Missing locally prepared archive and consumer receipt' };
		try {
			if (receiptFile.size > receiptByteLimit) throw new Error('Registry receipt exceeds byte limit');
			const receipt = await verifyRegistryReceipt(directory, { component, version, commit }, await receiptFile.json());
			return { ...identity, status: 'rehearsed', archives: receipt.artifacts, consumers: receipt.consumers };
		} catch (error) {
			return { ...identity, status: 'blocked', reason: error instanceof Error ? error.message : String(error) };
		}
	}));
	process.stdout.write(`${JSON.stringify({ schemaVersion: 1, commit, scope: 'local-rehearsal', results }, null, 2)}\n`);
	if (results.some(({ status }) => status !== 'rehearsed')) process.exitCode = 1;
}

if (import.meta.main) {
	await run().catch((error: unknown) => {
		process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
		process.exitCode = 1;
	});
}
