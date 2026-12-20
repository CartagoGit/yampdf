/** Record fresh anonymous evidence locally; never mutate Packagist. */
import { closeSync, existsSync, lstatSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { git, readFile as revisionFile, ROOT } from './git.helper.ts';
import { normalizedPhpVersion, observePackagist, observePackagistRelease, PACKAGIST_ENDPOINT, type PackagistObservation } from './reconcile-packagist.script.ts';

import { COMPOSER_METADATA } from './composer-metadata.service.ts';
import { readPublicConsumerReceipt, validatePublicConsumerReceipt } from '../../package/public-consumer-receipt.service.ts';
import { parseWorkerAssetManifest } from '../../../../libs/native/worker-assets.service.ts';
import { loadRegistryAt } from './registry.helper.ts';

type PublicationReceipt = Record<string, unknown> & { version?: string; commit?: string; bodySha256?: string };
type Reservation = PackagistObservation['versions'][number] & { firstObservedAt: string; firstBodySha256: string };
interface Ledger {
	[key: string]: unknown;
	versions?: Record<string, string>;
	components?: Record<string, Record<string, unknown>>;
	published?: Record<string, string>;
	publicationReceipts?: Record<string, PublicationReceipt>;
	publicationHistory?: Record<string, Record<string, PublicationReceipt>>;
	registryObservations?: { packagist?: { schemaVersion: number; endpoint: string; package: string; latest?: PackagistObservation; currentComposer?: PackagistObservation; reservations?: Reservation[] } };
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
export async function preparePackagistRecord(root: string, projectTag?: string, read: RegistryRead = fetch, consumerProof?: unknown) {
	const before = readLedger(root);
	const ledger: Ledger = JSON.parse(before);
	const observation = projectTag ? await observePackagistRelease(projectTag, root, read) : await observePackagist(null, read);
	if (!['observed', 'verified', 'alias-not-indexed'].includes(observation.status)
		|| observation.releaseEvidence?.status === 'missing-proof') throw new Error(`Packagist evidence cannot be recorded: ${observation.status}/${observation.releaseEvidence?.status ?? 'inventory'}`);
	if (consumerProof !== undefined && observation.status !== 'verified') throw new Error('Public default receipt requires verified current Composer identity');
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
	const priorObservation = observation.kind === 'composer-p2-read-only-observation' ? previous?.currentComposer : previous?.latest;
	const sameObservation = priorObservation?.bodySha256 === observation.bodySha256 && priorObservation?.status === observation.status
		&& JSON.stringify(priorObservation?.releaseEvidence) === JSON.stringify(observation.releaseEvidence);
	registryObservations.packagist = {
		schemaVersion: 1, endpoint: PACKAGIST_ENDPOINT, package: 'yampdf/yampdf',
		...(previous?.latest ? { latest: previous.latest } : {}),
		...(previous?.currentComposer ? { currentComposer: previous.currentComposer } : {}),
		[observation.kind === 'composer-p2-read-only-observation' ? 'currentComposer' : 'latest']: sameObservation ? priorObservation : observation,
		reservations: [...reservations.values()].sort((a, b) => String(a.normalized).localeCompare(String(b.normalized))),
	};
	if (observation.status === 'verified' && observation.publication) {
		const publication = observation.publication;
		const current = ledger.components?.php;
		if (ledger.versions?.php !== publication.phpVersion || current?.releasedVersion !== publication.phpVersion
			|| current.releasedCommit !== publication.phpCommit) throw new Error('Public alias is not the current recorded PHP component release');
		let defaultConsumer: { sha256: string; version: string; commit: string } | undefined;
		if (consumerProof !== undefined) {
			const definition = loadRegistryAt(publication.phpCommit, root)?.components.php;
			if (!definition) throw new Error('Public consumer PHP source missing');
			const worker = parseWorkerAssetManifest(JSON.parse(revisionFile(publication.phpCommit, `${definition.path}/src/worker-assets.json`, root) ?? '{}'));
			const core = loadRegistryAt(worker.revision, root)?.components.core;
			const pin = JSON.parse(core ? revisionFile(worker.revision, `${core.path}/toolchain/chrome-headless-shell.json`, root) ?? '{}' : '{}');
			const archiveSha256 = pin.targets?.['linux-x64-glibc']?.sha256;
			if (typeof pin.version !== 'string' || typeof archiveSha256 !== 'string' || !/^[a-f0-9]{64}$/u.test(archiveSha256) || pin.revoked?.includes(pin.version)) throw new Error('Public consumer browser pin unavailable');
			defaultConsumer = validatePublicConsumerReceipt(consumerProof, { kind: 'php', version: publication.phpVersion, commit: publication.phpCommit, worker, engine: { version: pin.version, archiveSha256 }, exactConstraint: false });
		}
		const priorReceipt = ledger.publicationReceipts?.php;
		const carriedDefault = priorReceipt?.version === publication.phpVersion && priorReceipt.commit === publication.phpCommit ? priorReceipt.publicDefaultConsumer : undefined;
		const receipt = {
			schemaVersion: 1, kind: observation.kind === 'composer-p2-read-only-observation' ? 'verified-composer-p2-publication' : 'verified-packagist-publication', registry: 'packagist', package: 'yampdf/yampdf',
			version: publication.phpVersion, versionNormalized: normalizedPhpVersion(publication.phpVersion),
			componentTag: publication.phpTag, composerTag: publication.composerTag, commit: publication.phpCommit,
			projectTag: publication.projectTag, projectCommit: publication.projectCommit, componentProjectTag: publication.componentProjectTag,
			coreVersion: publication.coreVersion, workerReleaseTag: publication.workerReleaseTag, workerRevision: publication.workerRevision,
			...(defaultConsumer ? { publicDefaultConsumer: { protocol: 'public-consumer-checkpoint-v1', ...defaultConsumer } } : carriedDefault ? { publicDefaultConsumer: carriedDefault } : {}),
			endpoint: observation.endpoint, bodySha256: observation.bodySha256, observedAt: observation.observedAt,
		};
		const receipts = ledger.publicationReceipts ??= {};
		const existing = receipts.php;
		if (existing?.version === receipt.version && existing.commit !== receipt.commit) throw new Error('Existing PHP publication receipt conflicts with immutable source');
		// Re-observing identical bytes does not replace the first verified receipt.
		const samePublication = existing?.version === receipt.version && existing.commit === receipt.commit
			&& existing.bodySha256 === receipt.bodySha256;
		const sameConsumer = !defaultConsumer || JSON.stringify(existing?.publicDefaultConsumer)
			=== JSON.stringify({ protocol: 'public-consumer-checkpoint-v1', ...defaultConsumer });
		if (!samePublication || !sameConsumer) receipts.php = receipt;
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

export async function recordPackagist(root: string, projectTag?: string, read: RegistryRead = fetch, consumerProof?: unknown): Promise<PackagistObservation> {
	const path = join(root, 'releases/state.json');
	const lock = `${path}.packagist-lock`;
	const temporary = `${path}.packagist-${randomUUID()}`;
	const descriptor = openSync(lock, 'wx', 0o600);
	try {
		const prepared = await preparePackagistRecord(root, projectTag, read, consumerProof);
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
	const proofPath = args.find(arg => arg.startsWith('--consumer-proof='))?.slice(17);
	const tag = args.find(arg => arg.startsWith('--tag='))?.slice(6);
	if (!args.includes('--live') || args.includes('--inventory') === Boolean(tag)
		|| args.filter(arg => arg.startsWith('--tag=')).length > 1
		|| args.filter(arg => arg.startsWith('--consumer-proof=')).length > 1 || (args.some(arg => arg.startsWith('--consumer-proof=')) && (!proofPath || !tag))
		|| args.some(arg => !['--live', '--inventory', '--record'].includes(arg) && !arg.startsWith('--tag=') && !arg.startsWith('--consumer-proof='))) {
		throw new Error('Use --live with --inventory or --tag=vVERSION; add --consumer-proof=FILE for actual public PHP default evidence and --record for local ledger recording');
	}
	if (args.includes('--record')) {
		const branch = git(['branch', '--show-current'], ROOT).trim();
		const agent = process.env.DELENDAI_AGENT_ID;
		const gitDirectory = git(['rev-parse', '--path-format=absolute', '--git-dir'], ROOT).trim();
		const commonDirectory = git(['rev-parse', '--path-format=absolute', '--git-common-dir'], ROOT).trim();
		if (!agent || gitDirectory === commonDirectory || !['implement', 'create'].some(kind => branch.startsWith(`wip/${kind}/${agent}/`))) {
			throw new Error('Local recording requires the current agent’s isolated DelendAI work unit');
		}
		console.log(JSON.stringify(await recordPackagist(ROOT, tag, fetch, proofPath ? readPublicConsumerReceipt(proofPath) : undefined), null, 2));
	} else console.log(JSON.stringify((await preparePackagistRecord(ROOT, tag, fetch, proofPath ? readPublicConsumerReceipt(proofPath) : undefined)).observation, null, 2));
}
