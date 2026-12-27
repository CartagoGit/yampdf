/** Read-only release inventory. Public availability and fresh consumer certification are different evidence. */
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import { parseArgs } from 'node:util';
import { NATIVE_DISTRIBUTION_SUPPORT_PATH, nativeDistributionLanes, type DistributionSupportInventory } from '../../../libs/package-downloads/native-distribution.service.ts';
import { loadPackageManifests, resolvePackageDistributions, type DistributionInputs } from '../../../libs/package-downloads/downloads.registry.ts';
import { git, readFile, resolveRevision, ROOT, tagRevision } from '../release/engine/git.helper.ts';
import { tryParseVersion } from '../release/engine/version.helper.ts';
import { hasStandaloneCrateCli, matchesStandaloneCrateCli } from './crates-public-consumer-proof.script.ts';
import { validateMavenConsumerReceipt } from './public-consumer-receipt.service.ts';

const usage = 'Usage: bun tools/scripts/package/public-distribution-matrix.script.ts --tag=vPROJECT_VERSION [--live --output=ABS_NEW_CHECKPOINT_JSON [--component=ID] [--python-candidate=DIR] [--java-candidate=DIR]]';
const commitPattern = /^[a-f0-9]{40}$/u;
const componentIdPattern = /^[a-z][a-z0-9-]*$/u;

type TaggedCompatibility = NonNullable<DistributionInputs['compatibility']> & { abiVersion: number };
type Receipt = Record<string, unknown>;
interface ReleaseIdentity { tag: string; commit: string }
interface MatrixLane {
	id: string;
	version: string;
	registry: string;
	packageName: string | null;
	registryUrl: string | null;
	componentTag: string;
	componentCommit: string;
	availability: 'verified-publication' | 'pending-publication' | 'pending-native-distribution';
	installation: { url: string; command: string } | null;
	recordedReceiptSha256: string | null;
	consumerCertification: 'pending';
	requiresNativeCli?: boolean;
}

function versionFromProjectTag(tag: string): string {
	if (!tag.startsWith('v') || !tryParseVersion(tag.slice(1))) throw new Error('Expected canonical project version tag');
	return tag.slice(1);
}

function readTaggedJson<T>(revision: string, path: string, root: string): T {
	const content = readFile(revision, path, root);
	if (content === null) throw new Error(`Tagged release is missing ${path}`);
	return JSON.parse(content) as T;
}

function resolveAnnotatedTag(tag: string, ancestorOf: string, root: string): string {
	const ref = `refs/tags/${tag}`;
	if (!/^[\w./-]+$/u.test(tag) || git(['cat-file', '-t', ref], root).trim() !== 'tag') {
		throw new Error(`Expected annotated release tag ${tag}`);
	}
	const revision = tagRevision(ref, root);
	if (!commitPattern.test(revision)) throw new Error(`Invalid commit for ${tag}`);
	git(['merge-base', '--is-ancestor', revision, ancestorOf], root);
	return revision;
}

export function planPublicDistribution(tag: string, root = ROOT) {
	const version = versionFromProjectTag(tag);
	const release: ReleaseIdentity = { tag, commit: resolveAnnotatedTag(tag, 'refs/remotes/origin/main', root) };
	const ledgerCommit = resolveRevision('HEAD', root);
	const state = readTaggedJson<DistributionInputs['state']>(ledgerCommit, 'releases/state.json', root);
	if (state.lastRelease.tag !== tag || state.lastRelease.revision !== release.commit) {
		throw new Error('Matrix targets the latest recorded project release and its exact tag commit');
	}
	const project = readTaggedJson<{ version: string }>(release.commit, 'package.json', root);
	if (project.version !== version) throw new Error('Tagged project manifest version differs from release tag');
	const components = readTaggedJson<DistributionInputs['components']>(release.commit, 'releases/components.json', root);
	const distribution = readTaggedJson<DistributionInputs['distribution']>(release.commit, 'releases/distribution.json', root);
	const compatibility = readTaggedJson<TaggedCompatibility>(release.commit, 'releases/compatibility.json', root);
	const manifest = (path: string): string => {
		const content = readFile(release.commit, path, root);
		if (content === null) throw new Error(`Tagged release is missing package manifest ${path}`);
		return content;
	};
	const manifests = loadPackageManifests(root, components, distribution, manifest);
	const projected = resolvePackageDistributions(root, { components, distribution, compatibility, state, manifests });
	const lanes: MatrixLane[] = [];
	for (const [id, definition] of Object.entries(components.components)) {
		if (!definition.publishable || definition.registry === null) continue;
		if (!componentIdPattern.test(id)) throw new Error(`Invalid release component ID ${id}`);
		const row = projected.find(entry => entry.identity.componentId === id);
		const released = state.components[id as keyof typeof state.components];
		const carried = compatibility.components[id]?.version;
		if (!row?.configuredRegistry || !row.identity.packageName || !row.identity.registryUrl || !carried
			|| !tryParseVersion(carried) || released?.releasedVersion !== carried || row.carriedVersion !== carried) {
			throw new Error(`Tagged and recorded package identity differs for ${id}`);
		}
		const componentTag = `${definition.tagPrefix}${carried}`;
		const componentCommit = resolveAnnotatedTag(componentTag, release.commit, root);
		if (componentCommit !== released.releasedCommit) throw new Error(`Recorded component commit differs from ${componentTag}`);
		const receipt = state.publicationReceipts?.[id as keyof typeof state.publicationReceipts];
		const publicInstall = row.installation.kind === 'published' && row.installation.version === carried
			&& row.verifiedPublishedVersion === carried && receipt?.version === carried && receipt.commit === componentCommit
			? { url: row.installation.url, command: row.installation.command }
			: null;
		let nativeCliRequirement;
		if (id === 'core') {
			const cargoManifest = definition.manifest && readFile(componentCommit, definition.manifest, root);
			if (!cargoManifest) throw new Error('Tagged Rust component is missing its exact Cargo manifest');
			nativeCliRequirement = { requiresNativeCli: hasStandaloneCrateCli(cargoManifest) };
		}
		lanes.push({ id, version: carried, registry: row.configuredRegistry, packageName: row.identity.packageName,
			registryUrl: row.identity.registryUrl, componentTag, componentCommit,
			availability: publicInstall ? 'verified-publication' : 'pending-publication', installation: publicInstall,
			recordedReceiptSha256: publicInstall ? createHash('sha256').update(JSON.stringify(receipt)).digest('hex') : null,
			consumerCertification: 'pending', ...nativeCliRequirement });
	}
	const support = readTaggedJson<DistributionSupportInventory>(release.commit, NATIVE_DISTRIBUTION_SUPPORT_PATH, root);
	const core = lanes.find(lane => lane.id === 'core') ?? null;
	const native = nativeDistributionLanes(support, core, lanes.map(({ id }) => id));
	if (native.length && (!Number.isSafeInteger(compatibility.abiVersion) || compatibility.abiVersion < 0)) {
		throw new Error('Native distribution must identify a released ABI');
	}
	for (const lane of native) {
		lanes.push({ ...lane, packageName: null, registryUrl: null, installation: null,
			recordedReceiptSha256: null, consumerCertification: 'pending' });
	}
	if (!lanes.length) throw new Error('No public distribution channels declared by the tagged release');
	return { schemaVersion: 1, kind: 'public-distribution-plan', release: { ...release, version, abiVersion: compatibility.abiVersion },
		ledgerCommit, complete: false, lanes } as const;
}

interface LiveOptions {
	output: string;
	component?: string;
	pythonCandidate?: string;
	javaCandidate?: string;
}

interface PublicAttempt {
	proof?: Receipt;
	unavailable?: string;
}

function object(value: unknown): Receipt {
	return value && typeof value === 'object' && !Array.isArray(value) ? value as Receipt : {};
}
const sha256 = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value);

function matchesArchiveInventory(proof: unknown, receipt: unknown): boolean {
	if (!Array.isArray(proof) || !Array.isArray(receipt) || proof.length !== receipt.length || !proof.length) return false;
	return receipt.every(asset => {
		const item = object(asset);
		return proof.filter(file => {
			const seen = object(file);
			return seen.file === item.file && seen.bytes === item.bytes && seen.sha256 === item.sha256;
		}).length === 1;
	});
}

export function matchesPublicConsumer(lane: MatrixLane, receipt: Receipt, proof: Receipt): boolean {
	if (proof.scratchRemoved !== true || (proof.registryWrites !== undefined && proof.registryWrites !== 0)) return false;
	const cold = object(proof.cold);
	const warm = object(proof.warm);
	const recordedArchive = object(receipt.publicArchive);
	const recordedConsumer = object(receipt.publicConsumer);
	if (lane.id === 'core') {
		return proof.kind === 'crates-public-default-consumer' && proof.registry === 'crates.io' && proof.package === lane.packageName
			&& proof.version === lane.version && proof.commit === lane.componentCommit && sha256(receipt.archiveSha256)
			&& matchesStandaloneCrateCli(proof.nativeCli, lane.version, lane.requiresNativeCli === true)
			&& matchesStandaloneCrateCli(recordedConsumer.nativeCli, lane.version, lane.requiresNativeCli === true)
			&& proof.archiveSha256 === receipt.archiveSha256 && proof.defaultRender === true && proof.inspectPages === 1
			&& proof.mergedPages === 2 && proof.save === true && proof.geometry === 'A5' && proof.oracle === 'qpdf+pdftotext'
			&& proof.cleanup === true && cold.network === 'bridge' && warm.network === 'none' && proof.warmNetwork === 'none'
			&& [proof.cargoLockSha256, proof.engineRecordSha256, proof.engineBinarySha256, cold.sha256, warm.sha256,
				cold.mergedSha256, warm.mergedSha256].every(sha256)
			&& proof.coldPdfSha256 === cold.sha256 && proof.warmPdfSha256 === warm.sha256 && proof.mergedPdfSha256 === warm.mergedSha256;
	}
	if (lane.id === 'dotnet') {
		const worker = object(proof.worker);
		const engine = object(proof.engine);
		const oldWorker = object(recordedConsumer.worker);
		const oldEngine = object(recordedConsumer.engine);
		const phasePassed = (phase: Receipt, mode: string) => typeof phase.bytes === 'number' && phase.bytes > 0
			&& phase.log === `managed ${mode} passed: ${phase.bytes} bytes` && sha256(phase.sha256) && sha256(phase.mergedSha256) && phase.mergedPages === 2;
		return proof.kind === 'dotnet-public-installed-default-render-v1' && proof.version === lane.version
			&& proof.status === 'passed' && proof.origin === 'https://api.nuget.org/v3/index.json'
			&& sha256(recordedArchive.sha256) && proof.packageSha256 === recordedArchive.sha256
			&& receipt.repositorySignaturesVerified === true && sha256(proof.manifestSha256) && proof.manifestSha256 === recordedConsumer.manifestSha256
			&& sha256(worker.sha256) && worker.sha256 === oldWorker.sha256 && worker.revision === oldWorker.revision
			&& sha256(engine.archiveSha256) && engine.archiveSha256 === oldEngine.archiveSha256 && engine.version === oldEngine.version
			&& sha256(engine.binarySha256) && sha256(engine.recordSha256)
			&& cold.network === 'bridge' && warm.network === 'none' && phasePassed(cold, 'cold') && phasePassed(warm, 'warm');
	}
	const network = object(proof.network);
	if (proof.result !== 'passed' || network.cold !== 'bridge' || network.warm !== 'none') return false;
	if (lane.id === 'java') {
		const archives = Array.isArray(receipt.archives) ? receipt.archives.map(object) : [];
		const jar = archives.find(archive => archive.name === `${lane.packageName?.split(':')[1]}-${lane.version}.jar`);
		const pom = archives.find(archive => archive.name === `${lane.packageName?.split(':')[1]}-${lane.version}.pom`);
		const { certifiedCandidate, workerManifestSha256, workerSha256, engineVersion, engineArchiveSha256 } = recordedConsumer;
		if (!lane.packageName || !sha256(jar?.sha256) || !sha256(pom?.sha256) || !sha256(workerManifestSha256)
			|| !sha256(workerSha256) || !sha256(engineArchiveSha256) || typeof engineVersion !== 'string'
			|| typeof certifiedCandidate !== 'string' || !commitPattern.test(certifiedCandidate)) return false;
		try {
			validateMavenConsumerReceipt(proof, { origin: 'public', package: lane.packageName, version: lane.version,
				commit: lane.componentCommit, promotion: certifiedPromotion(receipt, 'packagePromotion'), certifiedCandidate,
				jarSha256: jar.sha256, pomSha256: pom.sha256, workerManifestSha256, workerSha256, engineVersion, engineArchiveSha256 });
			return true;
		} catch { return false; }
	}
	if (proof.expectedVersion !== lane.version || proof.expectedCommit !== lane.componentCommit
		|| cold.qpdf !== 'passed' || warm.qpdf !== 'passed') return false;
	const registry = object(proof.registry);
	switch (lane.id) {
		case 'ts':
			return proof.protocol === 'public-installed-default-render-v1' && proof.kind === 'npm'
				&& registry.installed === lane.version && typeof receipt.integrity === 'string' && registry.integrity === receipt.integrity;
		case 'php':
			return proof.protocol === 'public-installed-default-render-v1' && proof.kind === 'php'
				&& String(registry.installed).replace(/^v/u, '') === lane.version
				&& object(registry.source).reference === lane.componentCommit && object(registry.dist).reference === lane.componentCommit;
		case 'go':
			return proof.protocol === 'go-public-installed-default-render-v1' && registry.module === lane.packageName
				&& registry.proxy === 'https://proxy.golang.org' && registry.version === `v${lane.version}`
				&& typeof receipt.nestedTag === 'string' && proof.nestedTag === receipt.nestedTag && typeof recordedArchive.sha256 === 'string'
				&& registry.archiveSha256 === recordedArchive.sha256 && registry.sum === recordedArchive.sum && registry.goModSum === recordedArchive.goModSum;
		case 'python':
			return proof.protocol === 'python-public-installed-default-render-v1' && proof.origin === 'public'
				&& registry.index === 'https://pypi.org/simple' && registry.installed === receipt.pep440Version
				&& matchesArchiveInventory(registry.files, receipt.files);
		default:
			return false;
	}
}

function certifiedPromotion(receipt: Receipt, key: 'promotion' | 'packagePromotion'): number {
	const promotion = receipt[key];
	if (typeof promotion !== 'number' || !Number.isSafeInteger(promotion) || promotion < 1) {
		throw new Error('Public receipt has no certified package promotion');
	}
	return promotion;
}

async function attemptPublicConsumer(lane: MatrixLane, receipt: Receipt, proofPath: string, options: LiveOptions, root: string): Promise<PublicAttempt> {
	const common = { version: lane.version, commit: lane.componentCommit, output: proofPath, live: true };
	switch (lane.id) {
		case 'core': {
			const { proveCrateConsumer } = await import('./crates-public-consumer-proof.script.ts');
			if (!sha256(receipt.archiveSha256)) throw new Error('Public crate receipt is missing exact archive hash');
			return { proof: await proveCrateConsumer({ version: lane.version, commit: lane.componentCommit, archiveSha256: receipt.archiveSha256 }, root) };
		}
		case 'ts':
		case 'php': {
			const { producePublicConsumerProof } = await import('./public-consumer-proof.script.ts');
			return { proof: await producePublicConsumerProof({ ...common, kind: lane.id === 'ts' ? 'npm' : 'php', exact: false }, root) };
		}
		case 'go': {
			const { provePublicGo } = await import('./go-public-consumer-proof.script.ts');
			return { proof: await provePublicGo({ ...common, promotion: certifiedPromotion(receipt, 'promotion') }, root) };
		}
		case 'dotnet': {
			const { proveDotnet } = await import('./dotnet-default-proof.script.ts');
			proveDotnet({ version: lane.version, output: proofPath });
			return { proof: await readConsumerProof(proofPath) };
		}
		case 'python': {
			if (!options.pythonCandidate) return { unavailable: 'Exact PyPI candidate archive and receipt required' };
			const { producePublicConsumerProof } = await import('./public-consumer-proof.script.ts');
			return { proof: await producePublicConsumerProof({
				...common, kind: 'python', exact: false, candidate: options.pythonCandidate, promotion: certifiedPromotion(receipt, 'packagePromotion'),
			}, root) };
		}
		case 'java': {
			if (!options.javaCandidate) return { unavailable: 'Exact Maven candidate bundle and receipt required' };
			const { proveMavenConsumer } = await import('./maven-public-consumer-proof.script.ts');
			return { proof: await proveMavenConsumer('public', {
				directory: options.javaCandidate, tag: lane.componentTag, promotion: certifiedPromotion(receipt, 'packagePromotion'),
			}, root) };
		}
		default:
			return { unavailable: 'No independent public consumer runner is available for this channel' };
	}
}

async function readConsumerProof(path: string): Promise<Receipt> {
	const file = Bun.file(path);
	if (file.size < 1 || file.size > 1024 * 1024) throw new Error('Unexpected public consumer proof size');
	return object(await file.json());
}

export async function provePublicDistribution(tag: string, options: LiveOptions, root = ROOT, attempt = attemptPublicConsumer) {
	const { assertPublicProofOutput } = await import('./public-consumer-proof.script.ts');
	assertPublicProofOutput(root, options.output);
	for (const candidate of [options.pythonCandidate, options.javaCandidate]) {
		if (candidate !== undefined && !isAbsolute(candidate)) throw new Error('Candidate paths must be absolute');
	}
	const plan = planPublicDistribution(tag, root);
	if (options.component && !plan.lanes.some(lane => lane.id === options.component)) throw new Error('Unknown distribution component');
	const { publicationReceipts } = readTaggedJson<DistributionInputs['state']>(plan.ledgerCommit, 'releases/state.json', root);
	const scratch = mkdtempSync(join(dirname(options.output), '.matrix-proofs-'));
	const lanes = [];
	const startedAt = new Date().toISOString();
	try {
		for (const lane of plan.lanes) {
			if (options.component && options.component !== lane.id) {
				lanes.push({ ...lane, consumerCertification: 'not-selected' as const });
				continue;
			}
			if (lane.availability !== 'verified-publication') {
				lanes.push({ ...lane, consumerCertification: 'unavailable' as const, reason: 'No exact public receipt for this release' });
				continue;
			}
			const receipt = object(publicationReceipts?.[lane.id as keyof typeof publicationReceipts]);
			try {
				const result = await attempt(lane, receipt, join(scratch, `${lane.id}.json`), options, root);
				if (result.unavailable) {
					lanes.push({ ...lane, consumerCertification: 'unavailable' as const, reason: result.unavailable });
				} else if (result.proof && matchesPublicConsumer(lane, receipt, result.proof)) {
					lanes.push({ ...lane, consumerCertification: 'passed' as const, proof: result.proof,
						proofSha256: createHash('sha256').update(JSON.stringify(result.proof)).digest('hex') });
				} else {
					lanes.push({ ...lane, consumerCertification: 'failed' as const, reason: 'Public consumer evidence differs from the exact published receipt' });
				}
			} catch {
				lanes.push({ ...lane, consumerCertification: 'failed' as const, reason: 'Public consumer could not safely complete' });
			}
		}
	} finally { rmSync(scratch, { recursive: true, force: true }); }
	const result = { ...plan, kind: 'public-distribution-consumer-run', startedAt, finishedAt: new Date().toISOString(),
		complete: lanes.every(lane => lane.consumerCertification === 'passed'), lanes };
	writeFileSync(options.output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
	return result;
}

if (import.meta.main) {
	try {
		const { values, positionals } = parseArgs({ options: { tag: { type: 'string' }, help: { type: 'boolean' }, live: { type: 'boolean' },
			output: { type: 'string' }, component: { type: 'string' }, 'python-candidate': { type: 'string' }, 'java-candidate': { type: 'string' } } });
		const liveArguments = values.output !== undefined || values.component !== undefined
			|| values['python-candidate'] !== undefined || values['java-candidate'] !== undefined;
		if (values.help && !values.tag && !positionals.length && !values.live && !liveArguments) console.log(usage);
		else if (!values.help && values.tag && !positionals.length) {
			if (values.live && values.output) {
				const result = await provePublicDistribution(values.tag, { output: values.output, component: values.component,
					pythonCandidate: values['python-candidate'], javaCandidate: values['java-candidate'] });
				console.log(JSON.stringify(result, null, 2));
				if (!result.complete) process.exitCode = 1;
			} else if (!values.live && !liveArguments) console.log(JSON.stringify(planPublicDistribution(values.tag), null, 2));
			else throw new Error(usage);
		}
		else throw new Error(usage);
	} catch (error) {
		console.error(error instanceof Error ? error.message : usage);
		process.exitCode = 1;
	}
}
