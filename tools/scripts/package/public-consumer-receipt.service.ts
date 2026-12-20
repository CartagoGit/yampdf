/** Validate receipts emitted by the ordinary public-consumer runner, never local candidates. */
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import type { WorkerAssetManifest } from '../../../libs/native/worker-assets.service.ts';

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
