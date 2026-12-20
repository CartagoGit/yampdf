/** Version-only Packagist maintenance. Default is read-only; no installation occurs here. */
import { createHash } from 'node:crypto';
import { readFileSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import { git, readFile as revisionFile, ROOT } from './git.helper.ts';
import { loadRegistryAt } from './registry.helper.ts';
import { composerAliasQualificationAt } from './composer-alias-qualification.service.ts';
import { MAX_METADATA_BYTES, normalizedPhpVersion, packagistExpectation, type PackagistExpectation, type RegistryRead } from './reconcile-packagist.script.ts';
import { parseWorkerAssetManifest, type WorkerAssetManifest } from '../../../../libs/native/worker-assets.service.ts';
import { consumerRecord, readPublicConsumerReceipt, validatePublicConsumerReceipt } from '../../package/public-consumer-receipt.service.ts';

export const COMPOSER_METADATA = 'https://repo.packagist.org/p2/yampdf/yampdf.json';
const VERSION = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:alpha|beta)\.(0|[1-9]\d*))?$/u;
const SHA = /^[a-f0-9]{64}$/u;
const COMMIT = /^[a-f0-9]{40}$/u;
const ABSENCE_MAX_ATTEMPTS = 25;
const ABSENCE_POLL_DELAY_MS = 1_000;
const sha = (value: string | Uint8Array) => createHash('sha256').update(value).digest('hex');
const verifiedPlans = new WeakMap<object, { root: string; ledgerSha256: string; createdAt: number }>();
interface VersionIdentity { version: string; normalized: string; sourceReference: string; distReference: string }
interface Reservation extends VersionIdentity { firstObservedAt: string; firstBodySha256: string }
export interface CleanupPlan {
	reservationCommit: string;
	php: PackagistExpectation;
	npm?: { version: string; commit: string };
	targets: Array<Reservation & { action: 'delete' | 'already-absent' }>;
	ignored: string[];
	proofs: { php: string; npm?: string };
	digest: string;
}

async function jsonResponse(url: string, read: RegistryRead, fresh = false) {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), 30_000);
	try {
		const response = await read(url, { method: 'GET', redirect: 'error', credentials: 'omit', signal: controller.signal,
			headers: { 'user-agent': 'YamPdf-release-maintenance', 'cache-control': 'no-cache', accept: 'application/json' } });
		if (response.status !== 200 || (response.url && response.url !== url)) throw new Error('Public metadata unavailable');
		if (fresh) {
			const date = Date.parse(response.headers.get('date') ?? '');
			const age = Number(response.headers.get('age') ?? 0);
			if (!Number.isFinite(date) || !Number.isFinite(age) || age < 0 || age > 300 || Date.now() - date > 300_000 || date > Date.now() + 60_000) throw new Error('Composer metadata is stale');
		}
		const chunks: Uint8Array[] = [];
		let size = 0;
		const reader = response.body?.getReader();
		try {
			if (!reader) throw new Error('Public metadata body missing');
			for (;;) {
				const part = await reader.read();
				if (part.done) break;
				size += part.value.byteLength;
				if (size > MAX_METADATA_BYTES || chunks.length >= 4096) throw new Error('Public metadata exceeds bound');
				chunks.push(part.value);
			}
		} finally { await reader?.cancel().catch(() => undefined); }
		return consumerRecord(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))));
	} catch { throw new Error(fresh ? 'Fresh Composer metadata unavailable or invalid' : 'Public metadata unavailable or invalid'); }
	finally { clearTimeout(timer); }
}

/** Composer/2.0 carries omitted fields forward and removes fields marked __unset. */
export async function composerVersions(read: RegistryRead = fetch): Promise<Map<string, VersionIdentity>> {
	const document = await jsonResponse(COMPOSER_METADATA, read, true);
	if (document.minified !== undefined && document.minified !== 'composer/2.0') throw new Error('Unsupported Composer minifier protocol');
	const entries = consumerRecord(document.packages)['yampdf/yampdf'];
	if (!Array.isArray(entries) || entries.length > 10_000) throw new Error('Invalid bounded Composer version list');
	let previous: Record<string, unknown> = Object.create(null);
	const result = new Map<string, VersionIdentity>();
	for (const item of entries) {
		const delta = consumerRecord(item);
		const expanded: Record<string, unknown> = document.minified ? Object.assign(Object.create(null), previous) : Object.create(null);
		for (const [key, value] of Object.entries(delta)) {
			if (document.minified && value === '__unset') delete expanded[key]; else expanded[key] = value;
		}
		previous = expanded;
		if (typeof expanded.version !== 'string' || (expanded.name !== undefined && expanded.name !== 'yampdf/yampdf')) throw new Error('Invalid Composer package identity');
		if (!VERSION.test(expanded.version)) continue; // Development and unknown release forms are never targets.
		const normalized = normalizedPhpVersion(expanded.version.replace(/^v/u, ''));
		const source = consumerRecord(expanded.source);
		const dist = consumerRecord(expanded.dist);
		if (expanded.version_normalized !== normalized || source.type !== 'git' || dist.type !== 'zip'
			|| !/^https:\/\/github\.com\/CartagoGit\/yampdf(?:\.git)?$/u.test(String(source.url))
			|| typeof source.reference !== 'string' || !COMMIT.test(source.reference) || dist.reference !== source.reference
			|| dist.url !== `https://api.github.com/repos/CartagoGit/yampdf/zipball/${source.reference}` || result.has(normalized)) throw new Error('Conflicting Composer numeric identity');
		result.set(normalized, { version: expanded.version, normalized, sourceReference: source.reference, distReference: source.reference });
	}
	return result;
}
function verifyAlias(versions: Map<string, VersionIdentity>, expected: PackagistExpectation): void {
	const alias = versions.get(normalizedPhpVersion(expected.phpVersion));
	if (!alias || alias.version !== expected.phpVersion || alias.sourceReference !== expected.phpCommit || alias.distReference !== expected.phpCommit) throw new Error('Correct certified Composer alias is absent or mismatched');
}
type Sleeper = (milliseconds: number) => Promise<void>;
const defaultSleeper: Sleeper = milliseconds => new Promise<void>(resolve => setTimeout(resolve, milliseconds));
async function waitForAbsence(target: Reservation, expected: PackagistExpectation, read: RegistryRead, sleep: Sleeper = defaultSleeper): Promise<boolean> {
	for (let attempt = 0; attempt < ABSENCE_MAX_ATTEMPTS; attempt++) {
		const observed = await composerVersions(read);
		verifyAlias(observed, expected);
		if (!observed.has(target.normalized)) return true;
		if (attempt + 1 < ABSENCE_MAX_ATTEMPTS) await sleep(ABSENCE_POLL_DELAY_MS);
	}
	return false;
}
function annotated(tag: string, root: string): string {
	if (git(['cat-file', '-t', `refs/tags/${tag}`], root).trim() !== 'tag') throw new Error('Expected annotated certified release tag');
	const revision = git(['rev-parse', `refs/tags/${tag}^{commit}`], root).trim();
	git(['merge-base', '--is-ancestor', revision, 'refs/remotes/origin/main'], root);
	return revision;
}
function reservationLedger(root: string): string {
	const path = join(root, 'releases/state.json');
	const info = lstatSync(path);
	if (!info.isFile() || info.isSymbolicLink() || info.size > 1024 * 1024) throw new Error('Verified regular bounded reservation ledger required');
	return readFileSync(path, 'utf8');
}
function reservationsAt(root: string, expected: PackagistExpectation, revision: string, raw: string): Reservation[] {
	if (raw !== revisionFile(revision, 'releases/state.json', root)) throw new Error('Reservation evidence must match the committed source ledger');
	let ledger;
	try { ledger = JSON.parse(raw); } catch { throw new Error('Invalid reservation ledger JSON'); }
	const observation = ledger.registryObservations?.packagist;
	if (observation?.schemaVersion !== 1 || observation.endpoint !== 'https://packagist.org/packages/yampdf/yampdf.json'
		|| observation.package !== 'yampdf/yampdf' || !Array.isArray(observation.reservations)
		|| observation.reservations.length < 1 || observation.reservations.length > 1024) throw new Error('Verified x13 reservation ledger required before cleanup');
	const seen = new Set<string>();
	return observation.reservations.map((value: unknown) => {
		const entry = consumerRecord(value);
		if (typeof entry.version !== 'string' || !VERSION.test(entry.version) || typeof entry.normalized !== 'string'
			|| entry.normalized !== normalizedPhpVersion(entry.version.replace(/^v/u, '')) || seen.has(entry.normalized)
			|| typeof entry.sourceReference !== 'string' || !COMMIT.test(entry.sourceReference) || entry.distReference !== entry.sourceReference
			|| typeof entry.firstBodySha256 !== 'string' || !SHA.test(entry.firstBodySha256)
			|| typeof entry.firstObservedAt !== 'string' || !Number.isFinite(Date.parse(entry.firstObservedAt))) throw new Error('Invalid immutable reservation evidence');
		seen.add(entry.normalized);
		if (entry.normalized === normalizedPhpVersion(expected.phpVersion)) return null;
		const version = entry.version.replace(/^v/u, '');
		if (git(['tag', '--list', `php/v${version}`], root).trim()) return null; // Never retire a PHP primary identity.
		const revision = annotated(`v${version}`, root);
		const registry = loadRegistryAt(revision, root);
		const definition = registry?.components.php;
		const project = JSON.parse(revisionFile(revision, 'package.json', root) ?? '{}');
		const adapter = JSON.parse(revisionFile(revision, 'composer.json', root) ?? '{}');
		const nested = JSON.parse(definition?.manifest ? revisionFile(revision, definition.manifest, root) ?? '{}' : '{}');
		if (revision !== entry.sourceReference || project.version !== version || adapter.name !== 'yampdf/yampdf'
			|| typeof nested.version !== 'string' || nested.version === version) throw new Error('Reservation is not a proven wrong historical project version');
		return entry as unknown as Reservation;
	}).filter((entry: Reservation | null): entry is Reservation => entry !== null);
}
async function workerForReceipt(value: unknown, root: string, read: RegistryRead): Promise<WorkerAssetManifest> {
	const proof = consumerRecord(value);
	const worker = consumerRecord(proof.worker);
	if (typeof worker.releaseTag !== 'string' || !/^v\d+\.\d+\.\d+(?:-(?:alpha|beta)\.\d+)?$/u.test(worker.releaseTag)
		|| typeof worker.revision !== 'string' || annotated(worker.releaseTag, root) !== worker.revision) throw new Error('Public worker source is not certified');
	const project = JSON.parse(revisionFile(worker.revision, 'package.json', root) ?? '{}');
	if (project.version !== worker.releaseTag.slice(1)) throw new Error('Worker project version differs from release tag');
	const release = await jsonResponse(`https://api.github.com/repos/CartagoGit/yampdf/releases/tags/${worker.releaseTag}`, read);
	if (release.tag_name !== worker.releaseTag || release.draft !== false || !Array.isArray(release.assets)) throw new Error('Official published worker metadata missing');
	const assets = release.assets.map(consumerRecord).filter(asset => typeof asset.name === 'string' && /^yampdf-worker-/.test(asset.name));
	if (assets.some(asset => typeof asset.digest !== 'string' || !/^sha256:[a-f0-9]{64}$/u.test(asset.digest))) throw new Error('Official worker SHA-256 digest unavailable');
	const source = loadRegistryAt(worker.revision, root)?.components.core;
	const cargo = source?.manifest && revisionFile(worker.revision, source.manifest, root);
	const version = cargo && /^version\s*=\s*"([^"]+)"/mu.exec(cargo)?.[1];
	if (!version || version !== worker.coreVersion) throw new Error('Worker core differs from certified source');
	const manifest = parseWorkerAssetManifest({ schemaVersion: 1, releaseTag: worker.releaseTag, revision: worker.revision, coreVersion: version,
		assets: assets.map(asset => ({ target: String(asset.name).replace(/^yampdf-worker-/u, '').replace(/\.exe$/u, ''), filename: asset.name, bytes: asset.size, sha256: String(asset.digest).replace(/^sha256:/u, '') })) });
	return manifest;
}
function engineForWorker(worker: WorkerAssetManifest, root: string) {
	const core = loadRegistryAt(worker.revision, root)?.components.core;
	const pin = JSON.parse(core ? revisionFile(worker.revision, `${core.path}/toolchain/chrome-headless-shell.json`, root) ?? '{}' : '{}');
	const target = pin.targets?.['linux-x64-glibc'];
	if (typeof pin.version !== 'string' || !target || !SHA.test(target.sha256) || pin.revoked?.includes(pin.version)) throw new Error('Official adopted browser pin unavailable');
	return { version: pin.version as string, archiveSha256: target.sha256 as string };
}

export async function planRetirement(root: string, projectTag: string, phpProof: unknown, npmProof: unknown = undefined, read: RegistryRead = fetch): Promise<CleanupPlan> {
	const php = packagistExpectation(projectTag, root);
	const definition = loadRegistryAt(php.phpCommit, root)?.components.php;
	if (!definition || composerAliasQualificationAt(definition, php.phpVersion, php.phpCommit, root).status !== 'qualified') throw new Error('Correct PHP alias lacks default-render qualification');
	const reservationCommit = git(['rev-parse', 'HEAD'], root).trim();
	const ledgerBytes = reservationLedger(root);
	const ledgerSha256 = sha(ledgerBytes);
	const reservations = reservationsAt(root, php, reservationCommit, ledgerBytes);
	const live = await composerVersions(read);
	verifyAlias(live, php);
	const phpWorker = await workerForReceipt(phpProof, root, read);
	const adopted = parseWorkerAssetManifest(JSON.parse(revisionFile(php.phpCommit, `${definition.path}/src/worker-assets.json`, root) ?? '{}'));
	if (JSON.stringify(adopted) !== JSON.stringify(phpWorker)) throw new Error('PHP public receipt worker differs from exact adopted release');
	const proofs: CleanupPlan['proofs'] = {
		php: validatePublicConsumerReceipt(phpProof, { kind: 'php', version: php.phpVersion, commit: php.phpCommit, worker: phpWorker, engine: engineForWorker(phpWorker, root) }).sha256,
	};
	let npm: CleanupPlan['npm'];
	if (npmProof !== undefined) {
		const npmReceipt = consumerRecord(npmProof);
		if (typeof npmReceipt.expectedVersion !== 'string' || !/^\d+\.\d+\.\d+(?:-(?:alpha|beta)\.\d+)?$/u.test(npmReceipt.expectedVersion)
			|| typeof npmReceipt.expectedCommit !== 'string' || annotated(`ts/v${npmReceipt.expectedVersion}`, root) !== npmReceipt.expectedCommit) throw new Error('Certified public npm identity required');
		const ts = loadRegistryAt(npmReceipt.expectedCommit, root)?.components.ts;
		const tsManifest = JSON.parse(ts?.manifest ? revisionFile(npmReceipt.expectedCommit, ts.manifest, root) ?? '{}' : '{}');
		if (tsManifest.name !== 'yampdf' || tsManifest.version !== npmReceipt.expectedVersion) throw new Error('npm identity differs from certified SDK manifest');
		const metadata = await jsonResponse(`https://registry.npmjs.org/yampdf/${npmReceipt.expectedVersion}`, read, true);
		const tags = await jsonResponse('https://registry.npmjs.org/-/package/yampdf/dist-tags', read, true);
		if (metadata.name !== 'yampdf' || metadata.version !== npmReceipt.expectedVersion || tags.latest !== npmReceipt.expectedVersion
			|| (metadata.gitHead !== undefined && metadata.gitHead !== npmReceipt.expectedCommit)) throw new Error('Current ordinary npm source/default differs');
		const npmWorker = await workerForReceipt(npmProof, root, read);
		if (npmWorker.revision !== npmReceipt.expectedCommit) throw new Error('npm worker differs from certified SDK release source');
		proofs.npm = validatePublicConsumerReceipt(npmProof, { kind: 'npm', version: npmReceipt.expectedVersion, commit: npmReceipt.expectedCommit, worker: npmWorker, engine: engineForWorker(npmWorker, root), npmIntegrity: consumerRecord(metadata.dist).integrity as string }).sha256;
		npm = { version: npmReceipt.expectedVersion, commit: npmReceipt.expectedCommit };
	}
	const targets = reservations.map(entry => {
		const current = live.get(entry.normalized);
		if (current && (current.version !== entry.version || current.sourceReference !== entry.sourceReference || current.distReference !== entry.distReference)) throw new Error('Wrong public version source changed since its known observation');
		return { ...entry, action: current ? 'delete' as const : 'already-absent' as const };
	}).sort((a, b) => a.normalized.localeCompare(b.normalized));
	const selected = new Set(targets.map(entry => entry.normalized));
	if (sha(reservationLedger(root)) !== ledgerSha256 || git(['rev-parse', 'HEAD'], root).trim() !== reservationCommit) throw new Error('Reservation source changed during planning');
	const content = { reservationCommit, php, ...(npm ? { npm } : {}), targets,
		ignored: [...live.values()].filter(entry => !selected.has(entry.normalized)).map(entry => entry.version).sort(), proofs };
	const plan = { ...content, digest: sha(JSON.stringify(content)) };
	verifiedPlans.set(plan, { root, ledgerSha256, createdAt: Date.now() });
	return plan;
}

/** Only tests inject credentials/HTTP. The CLI reads env only after an explicitly confirmed fresh plan. */
export async function applyRetirement(plan: CleanupPlan, read: RegistryRead = fetch, credentials = () => ({ username: process.env.PACKAGIST_USERNAME, token: process.env.PACKAGIST_MAIN_API_TOKEN }), sleep: Sleeper = defaultSleeper) {
	const verified = verifiedPlans.get(plan);
	const { digest, ...content } = plan;
	if (!verified || Date.now() - verified.createdAt > 300_000 || sha(JSON.stringify(content)) !== digest) throw new Error('Apply requires a fresh unchanged plan verified in this process');
	const completed: Array<{ version: string; status: 'removed' | 'already-absent' }> = [];
	const auth = credentials();
	if (!auth.username || !/^[A-Za-z0-9._-]{1,128}$/u.test(auth.username) || !auth.token || !/^[\x21-\x7e]{16,512}$/u.test(auth.token)) throw new Error('Explicit apply requires valid Packagist main-token environment credentials');
	for (const target of plan.targets) {
		try {
			if (Date.now() - verified.createdAt > 300_000 || sha(reservationLedger(verified.root)) !== verified.ledgerSha256) throw new Error('Reservation source changed');
			if (!VERSION.test(target.version) || target.normalized === normalizedPhpVersion(plan.php.phpVersion)) throw new Error('Protected version');
			const before = await composerVersions(read);
			verifyAlias(before, plan.php);
			const current = before.get(target.normalized);
			if (!current) { completed.push({ version: target.version, status: 'already-absent' }); continue; }
			if (target.action === 'already-absent') throw new Error('Public version reappeared after planning');
			if (current.version !== target.version || current.sourceReference !== target.sourceReference || current.distReference !== target.distReference) throw new Error('Identity changed');
			const controller = new AbortController();
			const timer = setTimeout(() => controller.abort(), 30_000);
			let status: number;
			try {
				const response = await read(`https://packagist.org/api/packages/yampdf/yampdf/versions/${encodeURIComponent(target.version)}`, {
					method: 'DELETE', redirect: 'error', credentials: 'omit', signal: controller.signal,
					headers: { authorization: `Bearer ${auth.username}:${auth.token}`, 'user-agent': 'YamPdf-release-maintenance' },
				});
				status = response.status;
				await response.body?.cancel().catch(() => undefined);
			} finally { clearTimeout(timer); }
			if (status !== 204 && status !== 404) throw new Error('Version deletion not accepted');
			if (!(await waitForAbsence(target, plan.php, read, sleep))) throw new Error('Removal not confirmed within bounded mirror wait');
			completed.push({ version: target.version, status: status === 404 ? 'already-absent' : 'removed' });
		} catch { return { status: 'stopped' as const, completed, failedVersion: target.version, reason: 'Version action or fresh identity/absence verification failed; no further versions attempted' }; }
	}
	return { status: 'completed' as const, completed };
}

if (import.meta.main) {
	try {
		const flags = new Map(process.argv.slice(2).map(argument => { const [key, ...value] = argument.split('='); return [key!, value.join('=')]; }));
		if ([...flags.keys()].some(key => !['--tag', '--php-proof', '--npm-proof', '--apply', '--confirm'].includes(key))
			|| !flags.get('--tag') || !flags.get('--php-proof') || (flags.has('--npm-proof') && !flags.get('--npm-proof')) || (flags.has('--apply') && flags.get('--apply') !== '')) throw new Error('Use --tag=vVERSION --php-proof=FILE [--npm-proof=FILE]; default is read-only. Explicit --apply requires --confirm=PLAN_DIGEST');
		const plan = await planRetirement(ROOT, flags.get('--tag')!, readPublicConsumerReceipt(flags.get('--php-proof')!), flags.has('--npm-proof') ? readPublicConsumerReceipt(flags.get('--npm-proof')!) : undefined);
		if (!flags.has('--apply')) console.log(JSON.stringify({ mode: 'read-only', plan }, null, 2));
		else {
			if (flags.get('--confirm') !== plan.digest) throw new Error('Fresh exact plan digest confirmation required');
			const result = await applyRetirement(plan);
			console.log(JSON.stringify({ planDigest: plan.digest, ...result }, null, 2));
			if (result.status !== 'completed') process.exitCode = 1;
		}
	} catch (error) { console.error(error instanceof Error ? error.message : 'Cleanup prerequisites unavailable'); process.exitCode = 1; }
}
