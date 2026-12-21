/** Read-only public Go module receipt admission, with explicit atomic ledger recording. */
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { git, listFiles, ROOT } from './git.helper.ts';
import { goModuleTagAt, loadTargetRegistry } from './registry.helper.ts';
import { tryParseVersion, compareVersions } from './version.helper.ts';
import { admitManagedWorkerManifest } from './php-worker-adoption.service.ts';
import { readPublicMetadata, type RegistryRead } from './composer-metadata.service.ts';
import { verifyRegistryCandidateProvenance } from '../../package/registry-candidate-provenance.script.ts';
import { consumerRecord, readPublicConsumerReceipt } from '../../package/public-consumer-receipt.service.ts';
import { goProducerInputsSha256, goPublicSentinel } from '../../package/go-public-consumer-proof.script.ts';
import { parseWorkerAssetManifest, type WorkerAssetManifest } from '../../../../libs/native/worker-assets.service.ts';

const checksum = /^h1:[A-Za-z0-9+/]{43}=$/u;
const digest = /^[a-f0-9]{64}$/u;
const commitPattern = /^[a-f0-9]{40}$/u;
const platform = 'linux-x64-glibc';
const maxArchiveBytes = 64 * 1024 * 1024;
const proxy = 'https://proxy.golang.org';
const sha = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');

function ensure(value: unknown, detail: string): asserts value {
	if (!value) throw new Error(detail);
}
function validBytes(value: unknown, maximum: number): value is number {
	return Number.isSafeInteger(value) && Number(value) > 0 && Number(value) <= maximum;
}
function validDigest(value: unknown): value is string {
	return typeof value === 'string' && digest.test(value);
}

export interface GoArchiveIdentity { sha256: string; bytes: number; sum: string; goModSum: string }
export interface GoProofExpectation {
	version: string; commit: string; promotion: number; certifiedCandidate: string; componentTag: string; nestedTag: string;
	module: string; sourceFiles: number; goModSha256: string; worker: WorkerAssetManifest; manifestSha256: string;
	engine: { version: string; archiveSha256: string }; producerInputsSha256: string;
}

/** Validate a fresh owner-held measurement against the exact release and producer inputs. */
export function validateGoPublicProof(value: unknown, expected: GoProofExpectation, now = Date.now()): GoArchiveIdentity {
	const proof = consumerRecord(value);
	const started = Date.parse(String(proof.startedAt));
	const finished = Date.parse(String(proof.finishedAt));
	const network = consumerRecord(proof.network);
	ensure(proof.schemaVersion === 1 && proof.protocol === 'go-public-installed-default-render-v1' && proof.kind === 'go'
		&& proof.result === 'passed' && proof.expectedVersion === expected.version && proof.expectedCommit === expected.commit
		&& proof.promotion === expected.promotion && proof.certifiedCandidate === expected.certifiedCandidate && proof.nestedTag === expected.nestedTag
		&& proof.producerInputsSha256 === expected.producerInputsSha256 && validDigest(expected.producerInputsSha256)
		&& proof.platform === platform && proof.registryWrites === 0 && proof.importInert === true && proof.pdfOnlyBeforeBrowser === true
		&& proof.scratchRemoved === true && !('error' in proof) && network.cold === 'bridge' && network.warm === 'none'
		&& Number.isFinite(started) && Number.isFinite(finished) && started <= finished && finished <= now + 60_000
		&& now - finished <= 24 * 60 * 60 * 1000, 'Public Go proof identity, fresh producer, cold/warm network, runtime activation or cleanup differs');
	const registry = consumerRecord(proof.registry);
	const installTarget = expected.version.includes('-') ? `${expected.module}@v${expected.version}` : expected.module;
	ensure(registry.module === expected.module && registry.version === `v${expected.version}` && registry.installTarget === installTarget
		&& registry.proxy === proxy && registry.sumdb === 'sum.golang.org' && registry.exactSourceFiles === expected.sourceFiles
		&& typeof registry.runtime === 'string' && /^go\d+\.\d+(?:\.\d+)?$/u.test(registry.runtime)
		&& typeof registry.sum === 'string' && checksum.test(registry.sum) && typeof registry.goModSum === 'string' && checksum.test(registry.goModSum)
		&& validDigest(registry.archiveSha256) && validBytes(registry.archiveBytes, maxArchiveBytes), 'Ordinary Go module installation, authenticated sums or archive identity differs');
	const worker = consumerRecord(proof.worker);
	const asset = expected.worker.assets.find(value => value.target === platform);
	ensure(asset && worker.releaseTag === expected.worker.releaseTag && worker.revision === expected.worker.revision
		&& worker.coreVersion === expected.worker.coreVersion && worker.sha256 === asset.sha256 && worker.bytes === asset.bytes
		&& worker.manifestSha256 === expected.manifestSha256 && validDigest(expected.manifestSha256), 'Activated Go worker differs from exact certified manifest');
	const engine = consumerRecord(proof.engine);
	ensure(engine.version === expected.engine.version && engine.archiveSha256 === expected.engine.archiveSha256
		&& validDigest(engine.binarySha256) && validDigest(engine.recordSha256), 'Activated Go browser differs from exact adopted core pin');
	for (const stage of ['cold', 'warm']) {
		const phase = consumerRecord(proof[stage]);
		ensure(phase.qpdf === 'passed' && phase.pages === 1 && phase.mergedPages === 2 && phase.size === 'A5'
			&& phase.text === goPublicSentinel && phase.noWorkerProcessRemained === true
			&& validBytes(phase.bytes, 512 * 1024 * 1024) && validBytes(phase.mergedBytes, 512 * 1024 * 1024)
			&& validDigest(phase.sha256) && validDigest(phase.mergedSha256)
			&& typeof phase.milliseconds === 'number' && Number.isFinite(phase.milliseconds) && phase.milliseconds >= 0,
			`Public Go ${stage} PDF or process cleanup evidence differs`);
	}
	return { sha256: registry.archiveSha256, bytes: registry.archiveBytes, sum: registry.sum, goModSum: registry.goModSum };
}

function goProxyBase(module: string, version: string): string {
	ensure(/^github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)+$/u.test(module)
		&& module.split('/').every(part => part !== '.' && part !== '..') && tryParseVersion(version), 'Invalid Go module proxy identity');
	const escaped = module.replace(/[A-Z]/gu, value => `!${value.toLowerCase()}`);
	return `${proxy}/${escaped}/@v/v${version}`;
}

/** Stream byte digests with bounded anonymous GET and approved public proxy storage redirects. */
async function readProxyPayload(url: string, maximum: number, read: RegistryRead): Promise<{ sha256: string; bytes: number }> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), 60_000);
	try {
		for (let redirects = 0; redirects <= 3; redirects++) {
			const current = new URL(url);
			ensure(current.protocol === 'https:' && !current.username && !current.password && !current.port
				&& ['proxy.golang.org', 'storage.googleapis.com'].includes(current.hostname), 'Unapproved public Go proxy storage host');
			const response = await read(url, { method: 'GET', redirect: 'manual', credentials: 'omit', signal: controller.signal,
				headers: { accept: 'application/octet-stream' } });
			if ([301, 302, 303, 307, 308].includes(response.status)) {
				const next = response.headers.get('location');
				await response.body?.cancel();
				ensure(next, 'Public Go proxy redirect lacks a destination');
				url = new URL(next, url).href;
				continue;
			}
			ensure(response.status === 200 && (!response.url || response.url === url), 'Public Go proxy payload unavailable');
			const reader = response.body?.getReader();
			ensure(reader, 'Public Go proxy payload missing');
			const hash = createHash('sha256');
			let bytes = 0;
			try {
				for (;;) {
					const part = await reader.read();
					if (part.done) break;
					bytes += part.value.byteLength;
					ensure(bytes <= maximum, 'Public Go proxy payload exceeds bound');
					hash.update(part.value);
				}
			} finally { await reader.cancel().catch(() => undefined); }
			ensure(bytes > 0, 'Public Go proxy payload is empty');
			return { sha256: hash.digest('hex'), bytes };
		}
		throw new Error('Public Go proxy redirect limit exceeded');
	} finally { clearTimeout(timer); }
}

/** Independently compare public proxy metadata, module file and ZIP digest with admitted proof. */
export async function observeGoPublicModule(expected: Pick<GoProofExpectation, 'version' | 'module' | 'commit' | 'nestedTag' | 'goModSha256'>,
	archive: GoArchiveIdentity, read: RegistryRead = fetch): Promise<{ proxyInfoSha256: string }> {
	const base = goProxyBase(expected.module, expected.version);
	const info = await readPublicMetadata(`${base}.info`, read);
	const origin = consumerRecord(info.document.Origin);
	const repository = expected.module.split('/').slice(0, 3).join('/');
	const subdir = expected.module.slice(repository.length + 1);
	ensure(info.document.Version === `v${expected.version}` && Number.isFinite(Date.parse(String(info.document.Time)))
		&& origin.VCS === 'git' && origin.URL === `https://${repository}` && origin.Subdir === subdir
		&& origin.Hash === expected.commit && origin.Ref === `refs/tags/${expected.nestedTag}`, 'Public Go proxy .info does not identify the exact certified nested tag');
	const [mod, zip] = await Promise.all([readProxyPayload(`${base}.mod`, 64 * 1024, read), readProxyPayload(`${base}.zip`, maxArchiveBytes, read)]);
	ensure(mod.sha256 === expected.goModSha256 && zip.sha256 === archive.sha256 && zip.bytes === archive.bytes, 'Public Go proxy module or archive differs from installed certified source');
	return { proxyInfoSha256: info.bodySha256 };
}

/** Immutable same-version receipts cannot be replaced with conflicting public archives. */
export function updateGoLedger(raw: string, receipt: Record<string, unknown>): string {
	const ledger = JSON.parse(raw);
	const version = String(receipt.version); const commit = String(receipt.commit);
	ensure(receipt.kind === 'verified-go-publication' && receipt.registry === 'go-modules' && tryParseVersion(version) && commitPattern.test(commit)
		&& ledger.components?.go?.releasedVersion === version && ledger.components.go.releasedCommit === commit, 'Go receipt must match current independently released component');
	const proof = consumerRecord(receipt.publicConsumer);
	const archive = consumerRecord(receipt.publicArchive);
	ensure(proof.result === 'passed' && proof.expectedVersion === version && proof.expectedCommit === commit && proof.scratchRemoved === true
		&& validDigest(archive.sha256) && validBytes(archive.bytes, maxArchiveBytes)
		&& typeof archive.sum === 'string' && checksum.test(archive.sum) && typeof archive.goModSum === 'string' && checksum.test(archive.goModSum),
		'Go ledger requires successful exact public consumer and archive evidence');
	const existing = ledger.publicationReceipts?.go;
	if (ledger.published?.go) ensure(compareVersions(version, ledger.published.go) >= 0, 'Cannot regress Go publication');
	if (existing?.version) ensure(compareVersions(version, existing.version) >= 0, 'Cannot regress Go publication');
	if (existing?.version === version) {
		ensure(existing.commit === commit && existing.nestedTag === receipt.nestedTag && existing.componentTag === receipt.componentTag
			&& existing.projectTag === receipt.projectTag && JSON.stringify(existing.publicArchive) === JSON.stringify(receipt.publicArchive), 'Immutable Go receipt conflict');
		return raw;
	}
	ledger.published ??= {}; ledger.published.go = version;
	ledger.components.go.publishedVersion = version;
	ledger.publicationReceipts ??= {}; ledger.publicationReceipts.go = receipt;
	ledger.publicationHistory ??= {}; ledger.publicationHistory.go ??= {}; ledger.publicationHistory.go[version] = receipt;
	return JSON.stringify(ledger, null, 2) + '\n';
}

function expectedGoProof(version: string, commit: string, promotion: number, root: string): GoProofExpectation {
	const definition = loadTargetRegistry(commit, root).components.go!;
	ensure(definition.registry === 'go-modules' && definition.publishable && definition.versionSource === 'ledger'
		&& definition.workerManifest && definition.tagPrefix && definition.goModuleRepository, 'Expected certified managed Go component');
	const tag = `${definition.tagPrefix}${version}`;
	const provenance = verifyRegistryCandidateProvenance({ component: 'go', tag, pullRequest: promotion }, root);
	ensure(provenance.commit === commit && provenance.version === version, 'Go promotion identity differs');
	const nestedTag = goModuleTagAt(definition, version, commit, root);
	ensure(nestedTag && git(['cat-file', '-t', `refs/tags/${nestedTag}`], root).trim() === 'tag'
		&& git(['rev-parse', `refs/tags/${nestedTag}^{commit}`], root).trim() === commit, 'Go nested tag identity differs');
	const workerRaw = git(['show', `${commit}:${definition.workerManifest}`], root);
	admitManagedWorkerManifest(workerRaw, root, 'go');
	const worker = parseWorkerAssetManifest(JSON.parse(workerRaw));
	const pin = JSON.parse(git(['show', `${worker.revision}:product/yampdf/core/toolchain/chrome-headless-shell.json`], root));
	const target = pin.targets[platform];
	ensure(target && !pin.revoked?.includes(pin.version), 'Adopted browser pin is unavailable');
	const source = listFiles(commit, definition.path, root);
	const sourceFiles = source.length + Number(!source.includes(`${definition.path}/LICENSE`));
	return { version, commit, promotion, certifiedCandidate: provenance.certifiedCandidate, componentTag: tag, nestedTag,
		module: `${definition.goModuleRepository}/${definition.path}`, sourceFiles, goModSha256: sha(git(['show', `${commit}:${definition.path}/go.mod`], root)),
		worker, manifestSha256: sha(workerRaw), engine: { version: pin.version, archiveSha256: target.sha256 }, producerInputsSha256: goProducerInputsSha256() };
}

export async function recordGoPublication(options: { version: string; commit: string; promotion: number; publicProof: string; record: boolean }, root = ROOT) {
	ensure(tryParseVersion(options.version) && commitPattern.test(options.commit) && Number.isSafeInteger(options.promotion)
		&& options.promotion > 0, 'Exact Go release identity required');
	const expected = expectedGoProof(options.version, options.commit, options.promotion, root);
	const proof = readPublicConsumerReceipt(options.publicProof);
	const publicArchive = validateGoPublicProof(proof, expected);
	const observation = await observeGoPublicModule(expected, publicArchive);
	const projectTags = git(['tag', '--points-at', expected.commit, '--list', 'v[0-9]*'], root).trim().split('\n').filter(value => /^v\d+\.\d+\.\d+(?:-(?:alpha|beta)\.\d+)?$/u.test(value));
	ensure(projectTags.length === 1 && git(['cat-file', '-t', `refs/tags/${projectTags[0]}`], root).trim() === 'tag', 'Go component lacks exact annotated project release tag');
	const receipt = { schemaVersion: 1, kind: 'verified-go-publication', registry: 'go-modules', package: expected.module, version: expected.version,
		commit: expected.commit, componentTag: expected.componentTag, projectTag: projectTags[0], nestedTag: expected.nestedTag,
		promotion: expected.promotion, certifiedCandidate: expected.certifiedCandidate, publicArchive, publicConsumer: proof,
		publicProofSha256: sha(JSON.stringify(proof, null, 2) + '\n'), proxyInfoSha256: observation.proxyInfoSha256, observedAt: new Date().toISOString() };
	const path = join(root, 'releases/state.json');
	const raw = readFileSync(path, 'utf8');
	const next = updateGoLedger(raw, receipt);
	if (options.record && next !== raw) {
		const pending = `${path}.${randomUUID()}.pending`;
		try {
			writeFileSync(pending, next, { flag: 'wx', mode: 0o644 });
			ensure(readFileSync(path, 'utf8') === raw, 'Concurrent release ledger modification');
			renameSync(pending, path);
		} finally { rmSync(pending, { force: true }); }
	}
	return { receipt, recorded: options.record && next !== raw };
}

if (import.meta.main) {
	try {
		const { values, positionals } = parseArgs({ options: { version: { type: 'string' }, commit: { type: 'string' }, promotion: { type: 'string' },
			'public-proof': { type: 'string' }, record: { type: 'boolean', default: false } }, strict: true });
		ensure(!positionals.length && values.version && values.commit && values['public-proof'] && /^[1-9]\d*$/u.test(values.promotion ?? ''), 'Exact Go version, commit, promotion and public proof required');
		console.log(JSON.stringify(await recordGoPublication({ version: values.version, commit: values.commit, promotion: Number(values.promotion),
			publicProof: values['public-proof'], record: Boolean(values.record) }), null, 2));
	} catch { console.error('Go publication recording requires certified release tags, exact public module and ordinary public consumer proof.'); process.exitCode = 1; }
}
