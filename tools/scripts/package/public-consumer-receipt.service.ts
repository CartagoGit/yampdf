/** Validate receipts emitted by the ordinary public-consumer runner, never local candidates. */
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import type { WorkerAssetManifest } from '../../../libs/native/worker-assets.service.ts';
import { pythonRegistryVersion as pythonReceiptVersion, validatePythonArchiveUrl as validatePythonReceiptUrl } from '../release/engine/pypi-metadata.service.ts';

const SHA = /^[a-f0-9]{64}$/u;
export interface PublicConsumerExpectation {
	kind: 'npm' | 'php';
	version: string;
	commit: string;
	worker: WorkerAssetManifest;
	engine: { version: string; archiveSha256: string };
	npmIntegrity?: string;
	/** PHP cleanup defaults to exact; only an explicit public-default observer opts out. */
	exactConstraint?: boolean;
}
export function consumerRecord(value: unknown): Record<string, unknown> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid public consumer receipt object');
	return value as Record<string, unknown>;
}
function requireProof(condition: unknown, detail: string): asserts condition {
	if (!condition) throw new Error(`Public consumer proof rejected: ${detail}`);
}

export interface PublicConsumerValidation { sha256: string; version: string; commit: string; protocol: string }

export function validatePublicConsumerReceipt(value: unknown, expected: PublicConsumerExpectation): PublicConsumerValidation {
	const proof = consumerRecord(value);
	const legacy = proof.schemaVersion === undefined && proof.protocol === undefined;
	const protocol = legacy ? 'public-consumer-checkpoint-v1' : proof.protocol;
	requireProof(legacy || (proof.schemaVersion === 1 && protocol === 'public-installed-default-render-v1'), 'unknown producer protocol');
	if (protocol === 'public-installed-default-render-v1') {
		const started = typeof proof.startedAt === 'string' ? Date.parse(proof.startedAt) : NaN;
		const finished = typeof proof.finishedAt === 'string' ? Date.parse(proof.finishedAt) : NaN;
		const network = consumerRecord(proof.network);
		requireProof(typeof proof.producerSourceSha256 === 'string' && SHA.test(proof.producerSourceSha256)
			&& Number.isFinite(started) && Number.isFinite(finished) && started <= finished && finished <= Date.now() + 60_000
			&& Date.now() - finished <= 24 * 60 * 60 * 1000 && proof.platform === 'linux-x64-glibc'
			&& network.cold === 'bridge' && network.warm === 'none', 'durable producer identity/time or disconnected warm evidence missing');
	}

	requireProof(proof.kind === expected.kind && proof.result === 'passed' && proof.expectedVersion === expected.version
		&& proof.expectedCommit === expected.commit && proof.exactConstraint === (expected.exactConstraint ?? (expected.kind === 'php'))
		&& proof.importInert === true && proof.scratchRemoved === true && !('error' in proof), 'ordinary public identity, inert import and completed cleanup required');
	const registry = consumerRecord(proof.registry);
	requireProof(typeof registry.runtime === 'string' && registry.runtime.length > 0 && registry.installed === expected.version, 'installed public version/runtime differs');
	if (expected.kind === 'npm') {
		requireProof(consumerRecord(registry.tags).latest === expected.version && typeof expected.npmIntegrity === 'string'
			&& /^sha512-[A-Za-z0-9+/]+={0,2}$/u.test(expected.npmIntegrity) && registry.integrity === expected.npmIntegrity
			&& JSON.stringify(registry.topLevelPackages) === '["yampdf"]', 'ordinary npm latest/integrity differs');
	} else {
		const source = consumerRecord(registry.source);
		const dist = consumerRecord(registry.dist);
		requireProof(source.type === 'git' && /^https:\/\/github\.com\/CartagoGit\/yampdf(?:\.git)?$/u.test(String(source.url))
			&& source.reference === expected.commit && dist.type === 'zip' && dist.reference === expected.commit
			&& dist.url === `https://api.github.com/repos/CartagoGit/yampdf/zipball/${expected.commit}`, 'Composer source/dist is not the certified ordinary alias');
	}
	const worker = consumerRecord(proof.worker);
	const asset = expected.worker.assets.find(value => value.target === 'linux-x64-glibc');
	requireProof(asset && worker.releaseTag === expected.worker.releaseTag && worker.revision === expected.worker.revision
		&& worker.coreVersion === expected.worker.coreVersion && worker.sha256 === asset.sha256 && worker.bytes === asset.bytes, 'worker is not the exact official adopted asset');
	const engine = consumerRecord(proof.engine);
	requireProof(engine.version === expected.engine.version && engine.archiveSha256 === expected.engine.archiveSha256
		&& typeof engine.binarySha256 === 'string' && SHA.test(engine.binarySha256)
		&& typeof engine.recordSha256 === 'string' && SHA.test(engine.recordSha256), 'actual browser activation/pin digests missing');
	for (const stage of ['cold', 'warm']) {
		const render = consumerRecord(proof[stage]);
		const version = consumerRecord(render.version);
		if (protocol === 'public-installed-default-render-v1') requireProof(render.qpdf === 'passed', `${stage} qpdf oracle missing`);
		requireProof(version.bindingVersion === expected.version && version.coreVersion === expected.worker.coreVersion
			&& render.noWorkerProcessRemained === true && render.pages === 1 && render.size === 'A5'
			&& Number.isSafeInteger(render.bytes) && Number(render.bytes) > 0 && Number(render.bytes) <= 512 * 1024 * 1024
			&& typeof render.sha256 === 'string' && SHA.test(render.sha256)
			&& render.text === `YamPdf public ${expected.kind} installed default render`
			&& typeof render.milliseconds === 'number' && Number.isFinite(render.milliseconds) && render.milliseconds >= 0,
			`${stage} actual A5/text/qpdf/runtime/cleanup evidence missing`);
	}
	return { sha256: createHash('sha256').update(JSON.stringify(value)).digest('hex'), version: expected.version, commit: expected.commit, protocol: protocol as string };
}

/** Existing runner receipts lack a timestamp: use the owned regular output file's fresh mtime. */
export function readPublicConsumerReceipt(path: string, now = Date.now()): unknown {
	const info = lstatSync(path);
	if (!info.isFile() || info.isSymbolicLink() || info.size < 1 || info.size > 64 * 1024
		|| info.uid !== process.getuid?.() || now - info.mtimeMs > 24 * 60 * 60 * 1000 || info.mtimeMs > now + 60_000) {
		throw new Error('Public consumer receipt must be a fresh bounded owner-held regular file');
	}
	try { return JSON.parse(readFileSync(path, 'utf8')); }
	catch { throw new Error('Public consumer receipt is not valid bounded JSON'); }
}

export interface PythonConsumerExpectation {
	kind: 'python'; origin: 'candidate' | 'public'; version: string; commit: string;
	archives: readonly import('../release/engine/pypi-metadata.service.ts').PythonArchive[];
	worker: WorkerAssetManifest;
	engine: { version: string; archiveSha256: string };
	producerInputsSha256: string;
	workerManifestSha256: string;
	receiptSha256: string;
}
/** Python candidate and ordinary-public receipts deliberately have non-interchangeable protocols. */
export function validatePythonConsumerReceipt(value: unknown, expected: PythonConsumerExpectation): PublicConsumerValidation {
	const proof = consumerRecord(value);
	const protocol = `python-${expected.origin === 'public' ? 'public' : 'candidate'}-installed-default-render-v1`;
	const started = Date.parse(String(proof.startedAt));
	const finished = Date.parse(String(proof.finishedAt));
	requireProof(proof.schemaVersion === 1 && proof.protocol === protocol && proof.kind === 'python' && proof.origin === expected.origin
		&& proof.result === 'passed' && proof.expectedVersion === expected.version && proof.expectedCommit === expected.commit
		&& proof.producerInputsSha256 === expected.producerInputsSha256 && SHA.test(expected.producerInputsSha256)
		&& proof.importInert === true && proof.scratchRemoved === true && proof.registryWrites === 0 && !('error' in proof)
		&& proof.platform === 'linux-x64-glibc' && typeof proof.runtime === 'string' && proof.runtime.length > 0
		&& Number.isFinite(started) && Number.isFinite(finished) && started <= finished && finished <= Date.now() + 60_000
		&& Date.now() - finished <= 24 * 60 * 60 * 1000, 'Python producer identity/source/origin/time or cleanup differs');
	const network = consumerRecord(proof.network);
	requireProof(network.cold === 'bridge' && network.warm === 'none', 'Python warm evidence is not disconnected');
	const candidate = consumerRecord(proof.candidate);
	requireProof(candidate.receiptSha256 === expected.receiptSha256 && SHA.test(expected.receiptSha256)
		&& candidate.tag === `python/v${expected.version}` && typeof candidate.promotion === 'number'
		&& Number.isSafeInteger(candidate.promotion) && candidate.promotion > 0
		&& typeof candidate.certifiedCandidate === 'string' && /^[a-f0-9]{40}$/u.test(candidate.certifiedCandidate)
		&& JSON.stringify(candidate.archives) === JSON.stringify(expected.archives), 'Python immutable candidate/archives differ');
	const pep = pythonReceiptVersion(expected.version);
	if (expected.origin === 'public') {
		const registry = consumerRecord(proof.registry);
		requireProof(registry.package === 'yampdf' && registry.installed === pep && registry.index === 'https://pypi.org/simple'
			&& registry.metadataUrl === `https://pypi.org/pypi/yampdf/${pep}/json`
			&& typeof registry.metadataSha256 === 'string' && SHA.test(registry.metadataSha256), 'Python install is not ordinary public PyPI');
		const publicFiles = registry.files;
		requireProof(Array.isArray(publicFiles) && publicFiles.length === expected.archives.length, 'Python public artifact evidence missing');
		for (const archive of expected.archives) {
			const actual = publicFiles.map(consumerRecord).find(file => file.file === archive.file);
			requireProof(actual && actual.bytes === archive.bytes && actual.sha256 === archive.sha256
				&& typeof actual.url === 'string', 'Python public artifact differs from candidate');
			validatePythonReceiptUrl(actual.url as string, archive.file);
		}
	} else requireProof(!('registry' in proof), 'Private candidate cannot claim public registry identity');
	const worker = consumerRecord(proof.worker);
	const asset = expected.worker.assets.find(asset => asset.target === 'linux-x64-glibc');
	requireProof(asset && worker.releaseTag === expected.worker.releaseTag && worker.revision === expected.worker.revision
		&& worker.coreVersion === expected.worker.coreVersion && worker.bytes === asset.bytes && worker.sha256 === asset.sha256
		&& worker.manifestSha256 === expected.workerManifestSha256 && SHA.test(expected.workerManifestSha256), 'Python activated worker differs from official pin');
	const engine = consumerRecord(proof.engine);
	requireProof(engine.version === expected.engine.version && engine.archiveSha256 === expected.engine.archiveSha256
		&& typeof engine.binarySha256 === 'string' && SHA.test(engine.binarySha256)
		&& typeof engine.recordSha256 === 'string' && SHA.test(engine.recordSha256), 'Python browser activation evidence missing');
	for (const stage of ['cold', 'warm']) {
		const render = consumerRecord(proof[stage]);
		const version = consumerRecord(render.version);
		requireProof([expected.version, pep].includes(String(version.bindingVersion)) && version.coreVersion === expected.worker.coreVersion
			&& render.noWorkerProcessRemained === true && render.qpdf === 'passed' && render.pages === 1 && render.size === 'A5'
			&& render.text === `YamPdf ${expected.origin} python installed default render` && render.mergedPages === 2
			&& Number.isSafeInteger(render.bytes) && Number(render.bytes) > 0 && Number(render.bytes) <= 512 * 1024 * 1024
			&& typeof render.sha256 === 'string' && SHA.test(render.sha256) && typeof render.milliseconds === 'number'
			&& Number.isFinite(render.milliseconds) && render.milliseconds >= 0, 'Python actual default PDF/runtime/cleanup evidence missing');
	}
	return { sha256: createHash('sha256').update(JSON.stringify(value)).digest('hex'), version: expected.version, commit: expected.commit, protocol };
}

export interface MavenConsumerExpectation {
	origin: 'candidate' | 'public';
	package: string;
	version: string;
	commit: string;
	promotion: number;
	certifiedCandidate: string;
	jarSha256: string;
	pomSha256: string;
	workerManifestSha256: string;
	workerSha256: string;
	engineVersion: string;
	engineArchiveSha256: string;
}

/** Exact private or publicly resolved Maven installation and managed worker proof. */
export function validateMavenConsumerReceipt(value: unknown, expected: MavenConsumerExpectation): PublicConsumerValidation {
	const proof = consumerRecord(value);
	const protocol = `maven-${expected.origin}-installed-default-render-v1`;
	requireProof(proof.schemaVersion === 1 && proof.protocol === protocol && proof.kind === 'java'
		&& proof.result === 'passed' && proof.platform === 'linux-x64-glibc'
		&& proof.archiveSource === (expected.origin === 'public' ? 'central' : 'proof-candidate')
		&& proof.importInert === true && proof.scratchRemoved === true && typeof proof.runtime === 'string' && proof.runtime.length > 0,
	'Maven install source, runtime or cleanup');
	for (const [key, expectedValue] of Object.entries(expected)) requireProof(proof[key] === expectedValue, `Maven ${key}`);
	const network = consumerRecord(proof.network);
	requireProof(network.cold === 'bridge' && network.warm === 'none'
		&& typeof proof.engineSha256 === 'string' && SHA.test(proof.engineSha256), 'Maven engine or disconnected warm proof');
	for (const mode of ['cold', 'warm']) {
		const oracle = consumerRecord(proof[mode]);
		requireProof(typeof oracle.sha256 === 'string' && SHA.test(oracle.sha256)
			&& typeof oracle.bytes === 'number' && oracle.bytes > 0 && oracle.pages === 1 && oracle.size === 'A5'
			&& oracle.mergedPages === 2 && oracle.noRuntimeProcessRemained === true, `Maven ${mode} PDF oracle or process cleanup`);
		if (mode === 'cold') requireProof(oracle.pdfOnlyBeforeBrowser === true, 'Maven first PDF-only operation activated browser');
	}
	return { protocol, version: expected.version, commit: expected.commit, sha256: createHash('sha256').update(JSON.stringify(proof)).digest('hex') };
}
