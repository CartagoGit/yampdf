/** Record fresh anonymous evidence locally; never mutate Packagist. */
import { closeSync, existsSync, lstatSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { git, ROOT } from './git.helper.ts';
import { normalizedPhpVersion, observePackagist, observePackagistRelease, PACKAGIST_ENDPOINT, type PackagistObservation } from './reconcile-packagist.script.ts';

type PublicationReceipt = Record<string, unknown> & { version?: string; commit?: string; bodySha256?: string };
type Reservation = PackagistObservation['versions'][number] & { firstObservedAt: string; firstBodySha256: string };
interface Ledger {
	[key: string]: unknown;
	versions?: Record<string, string>;
	components?: Record<string, Record<string, unknown>>;
	published?: Record<string, string>;
	publicationReceipts?: Record<string, PublicationReceipt>;
	publicationHistory?: Record<string, Record<string, PublicationReceipt>>;
	registryObservations?: { packagist?: { schemaVersion: number; endpoint: string; package: string; latest?: PackagistObservation; reservations?: Reservation[] } };
}
type RegistryRead = NonNullable<Parameters<typeof observePackagist>[1]>;
const MAX_LEDGER_BYTES = 1024 * 1024;
const MAX_RESERVATIONS = 1024;

function readLedger(root: string): string {
	const path = join(root, 'releases/state.json');
	if (!lstatSync(path).isFile() || lstatSync(path).isSymbolicLink()) throw new Error('Release ledger must be a regular file');
	const raw = readFileSync(path, 'utf8');
	if (Buffer.byteLength(raw) > MAX_LEDGER_BYTES) throw new Error('Release ledger exceeds evidence bound');
	return raw;
}

/** Fetch injection is for deterministic tests; the CLI always uses anonymous fetch. */
export async function preparePackagistRecord(root: string, projectTag?: string, read: RegistryRead = fetch) {
	const before = readLedger(root);
	const ledger: Ledger = JSON.parse(before);
	const observation = projectTag ? await observePackagistRelease(projectTag, root, read) : await observePackagist(null, read);
	if (!['observed', 'verified', 'alias-not-indexed'].includes(observation.status)
		|| observation.releaseEvidence?.status === 'missing-proof') throw new Error(`Packagist evidence cannot be recorded: ${observation.status}/${observation.releaseEvidence?.status ?? 'inventory'}`);
	const registryObservations = ledger.registryObservations ??= {};
	const previous = registryObservations.packagist;
	const reservations = new Map<string, Reservation>();
	for (const entry of previous?.reservations ?? []) {
		if (typeof entry.normalized !== 'string' || reservations.has(entry.normalized)) throw new Error('Invalid prior immutable Packagist reservations');
		reservations.set(entry.normalized, entry);
	}
	for (const entry of observation.versions) {
		const known = reservations.get(entry.normalized);
		if (known) {
			if (known.version !== entry.version || known.sourceReference !== entry.sourceReference || known.distReference !== entry.distReference) {
				throw new Error(`Immutable public version identity changed: ${entry.normalized}`);
			}
		} else {
			reservations.set(entry.normalized, { ...entry, firstObservedAt: observation.observedAt, firstBodySha256: observation.bodySha256 });
		}
	}
	if (reservations.size > MAX_RESERVATIONS) throw new Error('Packagist reservation evidence exceeds bound');
	const sameObservation = previous?.latest?.bodySha256 === observation.bodySha256 && previous?.latest?.status === observation.status
		&& JSON.stringify(previous?.latest?.releaseEvidence) === JSON.stringify(observation.releaseEvidence);
	registryObservations.packagist = {
		schemaVersion: 1, endpoint: PACKAGIST_ENDPOINT, package: 'yampdf/yampdf',
		latest: sameObservation ? previous?.latest : observation,
		reservations: [...reservations.values()].sort((a, b) => String(a.normalized).localeCompare(String(b.normalized))),
	};
	if (observation.status === 'verified' && observation.publication) {
		const publication = observation.publication;
		const current = ledger.components?.php;
		if (ledger.versions?.php !== publication.phpVersion || current?.releasedVersion !== publication.phpVersion
			|| current.releasedCommit !== publication.phpCommit) throw new Error('Public alias is not the current recorded PHP component release');
		const receipt = {
			schemaVersion: 1, kind: 'verified-packagist-publication', registry: 'packagist', package: 'yampdf/yampdf',
			version: publication.phpVersion, versionNormalized: normalizedPhpVersion(publication.phpVersion),
			componentTag: publication.phpTag, composerTag: publication.composerTag, commit: publication.phpCommit,
			projectTag: publication.projectTag, projectCommit: publication.projectCommit, componentProjectTag: publication.componentProjectTag,
			coreVersion: publication.coreVersion, workerReleaseTag: publication.workerReleaseTag, workerRevision: publication.workerRevision,
			endpoint: PACKAGIST_ENDPOINT, bodySha256: observation.bodySha256, observedAt: observation.observedAt,
		};
		const receipts = ledger.publicationReceipts ??= {};
		const existing = receipts.php;
		if (existing?.version === receipt.version && existing.commit !== receipt.commit) throw new Error('Existing PHP publication receipt conflicts with immutable source');
		// Re-observing identical bytes does not replace the first verified receipt.
		if (!(existing?.version === receipt.version && existing.commit === receipt.commit && existing.bodySha256 === receipt.bodySha256)) receipts.php = receipt;
		const history = ledger.publicationHistory ??= {};
		const phpHistory = history.php ??= {};
		if (existing?.version && !phpHistory[existing.version]) phpHistory[existing.version] = existing;
		phpHistory[receipt.version] ??= receipts.php!;
		(ledger.published ??= {}).php = publication.phpVersion;
		current.publishedVersion = publication.phpVersion;
	}
	const after = `${JSON.stringify(ledger, null, 2)}\n`;
	if (Buffer.byteLength(after) > MAX_LEDGER_BYTES) throw new Error('Recorded release ledger exceeds evidence bound');
	return { before, after, observation };
}

export async function recordPackagist(root: string, projectTag?: string, read: RegistryRead = fetch): Promise<PackagistObservation> {
	const path = join(root, 'releases/state.json');
	const lock = `${path}.packagist-lock`;
	const temporary = `${path}.packagist-${randomUUID()}`;
	const descriptor = openSync(lock, 'wx', 0o600);
	try {
		const prepared = await preparePackagistRecord(root, projectTag, read);
		if (readLedger(root) !== prepared.before) throw new Error('Release ledger changed during official observation');
		if (prepared.after !== prepared.before) {
			writeFileSync(temporary, prepared.after, { flag: 'wx', mode: 0o644 });
			renameSync(temporary, path);
		}
		return prepared.observation;
	} finally {
		closeSync(descriptor);
		if (existsSync(temporary)) unlinkSync(temporary);
		unlinkSync(lock);
	}
}

if (import.meta.main) {
	const args = process.argv.slice(2);
	const tag = args.find(arg => arg.startsWith('--tag='))?.slice(6);
	if (!args.includes('--live') || args.includes('--inventory') === Boolean(tag)
		|| args.filter(arg => arg.startsWith('--tag=')).length > 1
		|| args.some(arg => !['--live', '--inventory', '--record'].includes(arg) && !arg.startsWith('--tag='))) {
		throw new Error('Use --live with --inventory or --tag=vVERSION; add --record for local ledger recording');
	}
	if (args.includes('--record')) {
		const branch = git(['branch', '--show-current'], ROOT).trim();
		const agent = process.env.DELENDAI_AGENT_ID;
		const gitDirectory = git(['rev-parse', '--path-format=absolute', '--git-dir'], ROOT).trim();
		const commonDirectory = git(['rev-parse', '--path-format=absolute', '--git-common-dir'], ROOT).trim();
		if (!agent || gitDirectory === commonDirectory || !['implement', 'create'].some(kind => branch.startsWith(`wip/${kind}/${agent}/`))) {
			throw new Error('Local recording requires the current agent’s isolated DelendAI work unit');
		}
		console.log(JSON.stringify(await recordPackagist(ROOT, tag), null, 2));
	} else console.log(JSON.stringify((await preparePackagistRecord(ROOT, tag)).observation, null, 2));
}
