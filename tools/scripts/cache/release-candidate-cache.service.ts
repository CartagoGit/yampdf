import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, existsSync, lstatSync, readFileSync, readdirSync, realpathSync, renameSync, writeFileSync, rmSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { cacheLockPath, cacheRoot, inactiveRegistryCandidate, isOwnedRepositoryCache } from './repository-cache.service.ts';

type Publication = { registry?: string; version?: string; commit?: string; sha256?: string; kind?: string; bodySha256?: string; publicDefaultConsumer?: unknown; versions?: Record<string, Publication> };
interface Ledger {
	lastRelease?: { revision?: string };
	components?: Record<string, { releasedCommit?: string }>;
	publicationReceipts?: Record<string, Publication>;
	publicationHistory?: Record<string, Record<string, Publication>>;
}
const digest = (data: Buffer): string => createHash('sha256').update(data).digest('hex');
const commitPattern = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u;
const receiptLimit = 64 * 1024;
async function fileDigest(path: string): Promise<string> {
	const hash = createHash('sha256');
	for await (const chunk of createReadStream(path)) hash.update(chunk);
	return hash.digest('hex');
}
const compactName = 'compacted-receipt.json';

function boundedFile(path: string, limit: number): Buffer {
	const info = lstatSync(path);
	if (!info.isFile() || info.isSymbolicLink() || info.size > limit || realpathSync(path) !== resolve(path)) throw new Error('Unsafe candidate receipt');
	return readFileSync(path);
}

function publicationFor(ledger: Ledger, component: string, version: string, commit: string): Publication | undefined {
	const current = ledger.publicationReceipts?.[component];
	const receipt = ledger.publicationHistory?.[component]?.[version] ?? current?.versions?.[version] ?? current;
	if (receipt?.version !== version || receipt.commit !== commit) return;
	if (component === 'ts' && receipt.registry === 'npm' && /^[a-f0-9]{64}$/u.test(receipt.sha256 ?? '')) return receipt;
	if (component === 'php' && receipt.registry === 'packagist' && receipt.kind === 'verified-composer-p2-publication'
		&& /^[a-f0-9]{64}$/u.test(receipt.bodySha256 ?? '') && receipt.publicDefaultConsumer) return receipt;
}

/** Runs only under the candidate's stable external lock. Retains the exact receipt and publication witness. */
export async function compactLockedReleaseCandidate(root: string, commit: string, ledgerPath: string, current: string): Promise<number> {
	if (commit === current || !inactiveRegistryCandidate(root, commit)) return 0;
	const ledger = JSON.parse(boundedFile(ledgerPath, 16 * 1024 * 1024).toString()) as Ledger;
	if (ledger.lastRelease?.revision === commit) return 0;
	const base = join(cacheRoot(root, 'registry-candidates'), commit);
	const { parseReceipt, readVerifiedReceipt } = await import('../package/registry-candidate.script.ts');
	let removed = 0;
	for (const component of ['ts', 'php']) {
		if (ledger.components?.[component]?.releasedCommit === commit) continue;
		const directory = join(base, component);
		const receiptPath = join(directory, 'receipt.json');
		if (!existsSync(receiptPath)) continue;
		try {
			const receiptBytes = boundedFile(receiptPath, receiptLimit);
			const receipt = parseReceipt(JSON.parse(receiptBytes.toString()));
			if (receipt.component !== component || receipt.commit !== commit) continue;
			const publication = publicationFor(ledger, component, receipt.version, commit);
			if (!publication || (component === 'ts' && !receipt.artifacts.some(({ sha256 }) => sha256 === publication.sha256))) continue;
			if (receipt.artifacts.some(({ file }) => basename(file) !== file || file === '.' || file === '..' || file === 'receipt.json' || file === compactName)) continue;
			const compactPath = join(directory, compactName);
			const compact = { schemaVersion: 1, receiptSha256: digest(receiptBytes), publication, receipt };
			if (existsSync(compactPath)) {
				const retained = JSON.parse(boundedFile(compactPath, 2 * receiptLimit).toString());
				if (JSON.stringify(retained) !== JSON.stringify(compact)) continue;
			} else {
				await readVerifiedReceipt(directory, receipt);
				const temporary = `${compactPath}.${randomUUID()}.pending`;
				writeFileSync(temporary, JSON.stringify(compact), { mode: 0o600, flag: 'wx' });
				renameSync(temporary, compactPath);
			}
			// Validate every remaining file before removing any, including on an interrupted retry.
			const files = receipt.artifacts.map(({ file, bytes, sha256 }) => ({ path: join(directory, file), bytes, sha256 })).filter(({ path }) => existsSync(path));
			let valid = true;
			for (const { path, bytes, sha256 } of files) {
				const info = lstatSync(path);
				if (!info.isFile() || info.isSymbolicLink() || info.size !== bytes || await fileDigest(path) !== sha256) {
					valid = false;
					break;
				}
			}
			if (!valid) continue;
			for (const { path, bytes } of files) { rmSync(path); removed += bytes; }
		} catch {
			// Missing, malformed and unverified evidence is never deletion authority.
		}
	}
	return removed;
}

/** Preparation and recording use the same exact ownership and kernel lock as explicit maintenance. */
export function compactReleaseCandidates(checkout: string, current: string): void {
	if (process.platform !== 'linux') return;
	const git = Bun.spawnSync(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: checkout });
	if (git.exitCode !== 0) return;
	const roots = new Set([checkout, dirname(git.stdout.toString().trim())]);
	const ledger = join(checkout, 'releases/state.json');
	for (const root of roots) {
		try {
			const parent = cacheRoot(root, 'registry-candidates');
			if (!existsSync(parent) || realpathSync(parent) !== resolve(parent)) continue;
			const keys = readdirSync(parent);
			if (keys.length > 4096) continue;
			for (const commit of keys) {
				if (commit === current || !commitPattern.test(commit) || !isOwnedRepositoryCache(root, 'registry-candidates', commit)) continue;
				const lock = cacheLockPath(root, 'registry-candidates', commit);
				const result = Bun.spawnSync(['flock', '--nonblock', '--exclusive', '--conflict-exit-code', '75', lock,
					process.execPath, join(import.meta.dir, 'repository-cache.script.ts'), '--locked-compact-candidate', root, commit, ledger, current], { stdout: 'pipe', stderr: 'pipe' });
				if (result.exitCode !== 0 && result.exitCode !== 75) console.error('Registry candidate cache compaction failed; retained candidate data.');
			}
		} catch {
			console.error('Registry candidate cache inspection failed; retained candidate data.');
		}
	}
}
