/** Verify local packaging receipts without permitting registry publication. */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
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
const commitPattern = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u;
const receiptByteLimit = 64 * 1024;
const entryLimit = 64;

interface NpmSmokeReceipt {
	readonly result: string;
	readonly platform: string;
	readonly consumerRemoved: boolean;
	readonly noWorkerProcessRemained: boolean;
	readonly archives: {
		readonly sdk: { path: string; sha256: string };
		readonly worker: { path: string; sha256: string };
	};
}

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

async function readRegistryReceipt(path: string): Promise<unknown> {
	const file = Bun.file(path);
	if (file.size > receiptByteLimit) throw new Error('Registry receipt exceeds byte limit');
	return file.json();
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

async function prepareNpmReceipt(base: string, identity: CandidateIdentity): Promise<CandidateReceipt> {
	const destination = join(base, identity.component);
	const receiptPath = join(destination, 'receipt.json');
	if (await Bun.file(receiptPath).exists()) {
		return verifyRegistryReceipt(destination, identity, await readRegistryReceipt(receiptPath));
	}
	if (git(['status', '--porcelain', '--untracked-files=no'], ROOT)) throw new Error('Prepare npm archives from a clean source revision');
	const proof = JSON.parse(execFileSync(process.execPath, [
		join(ROOT, 'tools/scripts/package/npm-native-smoke.script.ts'), '--retain-archives',
	], { cwd: ROOT, encoding: 'utf8', timeout: 600_000, maxBuffer: 1024 * 1024 })) as NpmSmokeReceipt;
	if (proof.result !== 'passed' || !proof.consumerRemoved || !proof.noWorkerProcessRemained) {
		throw new Error('The offline npm consumer did not complete successfully');
	}
	const packed = [proof.archives.sdk, proof.archives.worker];
	const packedDirectory = dirname(packed[0]!.path);
	const packRoot = join(ROOT, '.cache/yampdf');
	if (dirname(packedDirectory) !== packRoot || !basename(packedDirectory).startsWith('npm-native-packs-')
		|| packed.some(({ path }) => dirname(path) !== packedDirectory)) {
		throw new Error('Expected npm smoke tarballs in their local packaging directory');
	}
	await mkdir(base, { recursive: true });
	const staged = await mkdtemp(join(base, '.npm-'));
	try {
		const license = await readFile(join(ROOT, 'LICENSE'));
		const artifacts: CandidateArchive[] = [];
		for (const { path, sha256 } of packed) {
			const archivedLicense = execFileSync('tar', ['-xOf', path, 'package/LICENSE'], { maxBuffer: receiptByteLimit });
			if (!archivedLicense.equals(license)) throw new Error(`The archive ${basename(path)} does not carry the canonical license`);
			const file = basename(path);
			await copyFile(path, join(staged, file));
			artifacts.push({ file, sha256, bytes: (await stat(join(staged, file))).size });
		}
		const manifest = JSON.parse(execFileSync('tar', ['-xOf', packed[0]!.path, 'package/package.json'], { encoding: 'utf8', maxBuffer: receiptByteLimit })) as { version?: string };
		if (manifest.version !== identity.version) throw new Error('The npm archive version does not match the release ledger');
		const receipt = await verifyRegistryReceipt(staged, identity, {
			schemaVersion: 1,
			...identity,
			artifacts,
			consumers: [{ platform: proof.platform, archives: artifacts.map(({ sha256 }) => sha256) }],
		});
		await writeFile(join(staged, 'receipt.json'), `${JSON.stringify(receipt, null, 2)}\n`);
		await rename(staged, destination);
		return receipt;
	} finally {
		await rm(staged, { recursive: true, force: true });
		await rm(packedDirectory, { recursive: true, force: true });
	}
}

async function run(): Promise<void> {
	const mode = process.argv[2];
	if (process.argv.length !== 3 || (mode !== '--rehearse' && mode !== '--prepare-npm')) {
		throw new Error('Usage: bun tools/scripts/package/registry-candidate.script.ts --rehearse|--prepare-npm');
	}
	const commit = git(['rev-parse', 'HEAD'], ROOT).trim();
	if (!commitPattern.test(commit)) throw new Error('Could not establish the registry candidate source commit');
	const ledger = await Bun.file(resolve(ROOT, 'releases/state.json')).json() as { versions: Record<string, string> };
	const components: Readonly<Record<string, { registry: string | null }>> = catalog.components;
	const candidateFormats: Readonly<Record<string, CandidateFormat>> = distribution.candidateFormats;
	const base = resolve(ROOT, '.cache/yampdf/registry-candidates', commit);
	if (mode === '--prepare-npm') {
		const version = ledger.versions.ts;
		if (!version || version === '0.0.0') throw new Error('Missing npm component version');
		const receipt = await prepareNpmReceipt(base, { component: 'ts', version, commit });
		process.stdout.write(`${JSON.stringify(receipt, null, 2)}\n`);
		return;
	}
	const results = await Promise.all(Object.entries(candidateFormats).map(async ([component, format]) => {
		const registry = components[component]?.registry ?? format.plannedRegistry;
		const version = ledger.versions[component];
		const directory = resolve(base, component);
		const receiptPath = resolve(directory, 'receipt.json');
		const identity = { component, version, commit, registry, format: format.format };
		if (!registry || !version || version === '0.0.0') {
			return { ...identity, status: 'blocked', reason: 'Missing registry or component version' };
		}
		if (!(await Bun.file(receiptPath).exists())) return { ...identity, status: 'blocked', reason: 'Missing locally prepared archive and consumer receipt' };
		try {
			const receipt = await verifyRegistryReceipt(directory, { component, version, commit }, await readRegistryReceipt(receiptPath));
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
