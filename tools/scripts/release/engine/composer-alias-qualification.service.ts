import { createHash } from 'node:crypto';
import { composerTagAt, loadRegistryAt, type ComponentDef } from './registry.helper.ts';
import { git, readFile as revisionFile, ROOT } from './git.helper.ts';
import { implementationHash, packageHash } from './fingerprint.service.ts';
import { phpWorkerAdoptionAt } from './php-worker-adoption.service.ts';
import { parseWorkerAssetManifest } from '../../../../libs/native/worker-assets.service.ts';

export const COMPOSER_DEFAULT_RENDER_PROTOCOL = 'installed-default-render-v1';
const SHA = /^[a-f0-9]{64}$/;
const COMMIT = /^[a-f0-9]{40}$/;
const hash = (value: string) => createHash('sha256').update(value).digest('hex');

export interface PhpDefaultRenderProof {
	schemaVersion: 1;
	kind: 'php-installed-default-render';
	component: 'php';
	version: string;
	sourceCommit: string;
	packageFingerprint: string;
	workerManifestSha256: string;
	workerSha256: string;
	workerBytes: number;
	platform: string;
	candidateReceipt: {
		schemaVersion: 1;
		component: string;
		commit: string;
		version: string;
		artifacts: Array<{ file: string; bytes: number; sha256: string }>;
		consumers: Array<{ platform: string; archives: string[] }>;
	};
	consumer: {
		runtime: string;
		installedReference: string;
		installedRootComposerSha256: string;
		archiveFormat: 'zip';
		defaultHtml: 'passed';
		coldCache: true;
		engineOverride: false;
		workerOverride: false;
		pages: 1;
		pdfSha256: string;
		qpdf: 'passed';
		textOracle: 'passed';
		cleanup: 'passed';
	};
	engineActivation: {
		version: string; platform: string; archiveSha256: string; binarySha256: string;
		recordJson: string; recordSha256: string; cacheRelativePath: string; executableRelativePath: string;
	};
	measuredAt: string;
}
export interface ComposerAliasQualification {
	status: 'legacy' | 'qualified' | 'deferred';
	reason: string;
	proofSha256?: string;
	workerReleaseTag?: string;
	workerRevision?: string;
	coreVersion?: string;
}

/** The ledger is intentionally outside these immutable package inputs. */
export function phpAliasPackageFingerprint(revision: string, root = ROOT): string {
	const definition = loadRegistryAt(revision, root)?.components.php;
	if (!definition?.manifest) throw new Error('Missing PHP component definition');
	const adapter = revisionFile(revision, 'composer.json', root);
	const manifest = revisionFile(revision, `${definition.path}/src/worker-assets.json`, root);
	if (!adapter || !manifest) throw new Error('Missing PHP root adapter or worker manifest');
	return hash(JSON.stringify({
		implementation: implementationHash(revision, definition, root, 'php'),
		package: packageHash(revision, definition, root, 'php'),
		adapter: hash(adapter),
		worker: hash(manifest),
	}));
}

export function validatePhpDefaultRenderProof(proof: PhpDefaultRenderProof, version: string, revision: string, root = ROOT): ComposerAliasQualification {
	if (proof.schemaVersion !== 1 || proof.kind !== 'php-installed-default-render' || proof.component !== 'php'
		|| proof.version !== version || !COMMIT.test(proof.sourceCommit) || !SHA.test(proof.packageFingerprint)
		|| !Number.isFinite(Date.parse(proof.measuredAt))) throw new Error('Invalid PHP default-render proof identity');
	git(['merge-base', '--is-ancestor', proof.sourceCommit, revision], root);
	const current = phpAliasPackageFingerprint(revision, root);
	if (proof.packageFingerprint !== current || phpAliasPackageFingerprint(proof.sourceCommit, root) !== current) {
		throw new Error('PHP package inputs changed after the installed default-render proof');
	}
	const definition = loadRegistryAt(revision, root)?.components.php;
	if (!definition?.manifest) throw new Error('Missing current PHP source');
	const adapter = JSON.parse(revisionFile(revision, 'composer.json', root) ?? '{}');
	const nested = JSON.parse(revisionFile(revision, definition.manifest, root) ?? '{}');
	if (adapter.version !== version || nested.version !== version || adapter.name !== 'yampdf/yampdf' || nested.name !== adapter.name) {
		throw new Error('PHP proof must match the generated root and component version');
	}
	const raw = revisionFile(revision, `${definition.path}/src/worker-assets.json`, root) ?? '';
	const worker = parseWorkerAssetManifest(JSON.parse(raw));
	const admitted = phpWorkerAdoptionAt(revision, root);
	const asset = worker.assets.find(asset => asset.target === proof.platform);
	if (!admitted || !asset || hash(raw) !== proof.workerManifestSha256 || asset.sha256 !== proof.workerSha256 || asset.bytes !== proof.workerBytes) {
		throw new Error('PHP proof does not match the admitted published worker bytes');
	}
	const candidate = proof.candidateReceipt;
	if (candidate.schemaVersion !== 1 || candidate.component !== 'php' || candidate.commit !== proof.sourceCommit || candidate.version !== version
		|| candidate.artifacts.length !== 1 || candidate.consumers.length !== 1) throw new Error('PHP proof needs the exact verified Composer candidate');
	const artifact = candidate.artifacts[0]!;
	const consumer = candidate.consumers[0]!;
	if (!SHA.test(artifact.sha256) || !Number.isSafeInteger(artifact.bytes) || artifact.bytes < 1
		|| consumer.platform !== proof.platform || consumer.archives.length !== 1 || consumer.archives[0] !== artifact.sha256) {
		throw new Error('PHP candidate consumer did not use the exact archive');
	}
	const measured = proof.consumer;
	if (!measured.runtime || measured.installedReference !== proof.sourceCommit
		|| measured.installedRootComposerSha256 !== hash(revisionFile(revision, 'composer.json', root) ?? '') || measured.archiveFormat !== 'zip' || measured.defaultHtml !== 'passed' || measured.coldCache !== true
		|| measured.engineOverride !== false || measured.workerOverride !== false || measured.pages !== 1
		|| !SHA.test(measured.pdfSha256) || measured.qpdf !== 'passed' || measured.textOracle !== 'passed' || measured.cleanup !== 'passed') {
		throw new Error('Inspect, overrides or warm caches cannot qualify the default Composer render path');
	}
	const coreDefinition = loadRegistryAt(admitted.revision, root)?.components.core;
	const toolchainRaw = coreDefinition && revisionFile(admitted.revision, `${coreDefinition.path}/toolchain/chrome-headless-shell.json`, root);
	if (!toolchainRaw) throw new Error('Adopted worker release has no verified renderer toolchain');
	const toolchain = JSON.parse(toolchainRaw);
	const pin = toolchain.targets?.[proof.platform];
	const activation = proof.engineActivation;
	if (!pin || activation.version !== toolchain.version || activation.platform !== proof.platform
		|| activation.archiveSha256 !== pin.sha256 || !SHA.test(activation.binarySha256)
		|| !SHA.test(activation.recordSha256) || Buffer.byteLength(activation.recordJson) > 4096
		|| hash(activation.recordJson) !== activation.recordSha256
		|| toolchain.revoked?.includes(activation.version)) throw new Error('Actual renderer activation does not match the adopted worker pin');
	const engineRoot = `runtime-cache/yampdf/engine/${toolchain.version}/${proof.platform}`;
	if (activation.cacheRelativePath !== `${engineRoot}/engine.lock.json`
		|| activation.executableRelativePath !== `${engineRoot}/${pin.archiveRoot}/${pin.executable}`) throw new Error('Renderer activation is outside the cold private cache');
	const activationRecord = JSON.parse(activation.recordJson);
	if (activationRecord.version !== activation.version || activationRecord.sha256 !== activation.archiveSha256
		|| activationRecord.binarySha256 !== activation.binarySha256) throw new Error('Activation record and measured executable digest disagree');
	return { status: 'qualified', reason: 'Exact installed candidate default HTML and admitted worker verified', proofSha256: hash(JSON.stringify(proof)),
		workerReleaseTag: admitted.releaseTag, workerRevision: admitted.revision, coreVersion: admitted.coreVersion };
}

export function composerAliasQualificationAt(definition: ComponentDef, version: string, revision: string, root = ROOT): ComposerAliasQualification {
	if (definition.composerAliasQualification !== COMPOSER_DEFAULT_RENDER_PROTOCOL) return { status: 'legacy', reason: 'Historical alias policy predates default-render qualification' };
	try {
		const raw = revisionFile(revision, 'releases/state.json', root) ?? '{}';
		if (Buffer.byteLength(raw) > 1024 * 1024) throw new Error('Qualification ledger exceeds bound');
		const ledger = JSON.parse(raw);
		const recorded = ledger.components?.php;
		if (recorded?.releasedVersion === version && recorded.composerAlias?.status === 'deferred') {
			return { ...recorded.composerAlias, status: 'deferred' };
		}
		const proof = ledger.composerAliasQualifications?.php?.versions?.[version] as PhpDefaultRenderProof | undefined;
		if (!proof) {
			const worker = phpWorkerAdoptionAt(revision, root);
			return { status: 'deferred', reason: 'No exact installed default-render proof for the adopted published worker',
				...(worker ? { workerReleaseTag: worker.releaseTag, workerRevision: worker.revision, coreVersion: worker.coreVersion } : {}) };
		}
		return validatePhpDefaultRenderProof(proof, version, revision, root);
	} catch {
		return { status: 'deferred', reason: 'Default-render qualification is invalid or does not match current PHP package inputs' };
	}
}

export function qualifiedComposerTagAt(definition: ComponentDef, version: string, revision: string, root = ROOT): string | null {
	if (composerAliasQualificationAt(definition, version, revision, root).status === 'deferred') return null;
	return composerTagAt(definition, version, revision, root);
}
