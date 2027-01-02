import { createHash } from 'node:crypto';
import { NATIVE_DISTRIBUTION_SUPPORT_PATH, type DistributionSupportInventory } from '../../../../libs/package-downloads/native-distribution.service.ts';
import { missingDistributionBootstrapLanes } from '../../package/public-distribution-bootstrap.service.ts';
import { planPublicDistribution, type provePublicDistribution } from '../../package/public-distribution-matrix.script.ts';
import { ROOT, readFile } from './git.helper.ts';
import { lifecycleStageFromPolicy, versionStage, type LifecycleStage } from './lifecycle.helper.ts';
import { loadTargetRegistry } from './registry.helper.ts';

type DistributionPlan = ReturnType<typeof planPublicDistribution>;
type DistributionLane = DistributionPlan['lanes'][number];
type DistributionRun = Awaited<ReturnType<typeof provePublicDistribution>>;

const admissionByTarget = {
	alpha: { precedingStage: 'pre-alpha', evidenceKey: 'alphaDistributionEvidence' },
	beta: { precedingStage: 'alpha', evidenceKey: 'betaDistributionEvidence' },
	production: { precedingStage: 'beta', evidenceKey: 'productionDistributionEvidence' },
} as const;

export type DistributionEvidenceKey = typeof admissionByTarget[keyof typeof admissionByTarget]['evidenceKey'];

/** Prefer lifecycle policy at the exact tagged source; old tags without policy retain version-derived behavior. */
export function releaseLifecycleStage(revision: string, version: string, root = ROOT): LifecycleStage {
	const policy = readFile(revision, 'releases/policy.json', root);
	return policy === null ? versionStage(version) : lifecycleStageFromPolicy(policy);
}

function planLifecycleStage(plan: DistributionPlan, root = ROOT): LifecycleStage {
	return releaseLifecycleStage(plan.release.commit, plan.release.version, root);
}

export function distributionEvidenceKey(stage: LifecycleStage): DistributionEvidenceKey | undefined {
	return Object.values(admissionByTarget).find(({ precedingStage }) => precedingStage === stage)?.evidenceKey;
}

const sha256Pattern = /^[a-f0-9]{64}$/u;

// Ruby is part of the alpha entry criteria while its initial registry channel is being added.
export function missingAlphaBootstrapLanes(plan: DistributionPlan): readonly string[] {
	return missingDistributionBootstrapLanes(plan.lanes);
}

export interface AlphaLaneEvidence {
	readonly id: string;
	readonly version: string;
	readonly registry: string;
	readonly componentTag: string;
	readonly componentCommit: string;
	readonly recordedReceiptSha256: string | null;
	readonly publicConsumerProofSha256: string;
	readonly registryDocumentationProofSha256: string;
	readonly sourceDocumentationSha256: string;
}

export interface AlphaDistributionEvidence {
	readonly schemaVersion: 1;
	readonly releaseTag: string;
	readonly releaseCommit: string;
	readonly matrixSha256: string;
	readonly lanes: readonly AlphaLaneEvidence[];
}

function digest(value: unknown): boolean {
	return typeof value === 'string' && sha256Pattern.test(value);
}

function matchesLane(evidence: AlphaLaneEvidence, lane: DistributionLane): boolean {
	return evidence.version === lane.version
		&& evidence.registry === lane.registry
		&& evidence.componentTag === lane.componentTag
		&& evidence.componentCommit === lane.componentCommit
		&& digest(evidence.recordedReceiptSha256)
		&& (evidence.recordedReceiptSha256 === lane.recordedReceiptSha256
			|| (lane.registry === 'native-archive' && lane.availability === 'pending-native-distribution'
				&& lane.recordedReceiptSha256 === null));
}

/** Validate a reviewed public-evidence projection against the exact release and candidate documentation. */
export function alphaDistributionBlockers(
	plan: DistributionPlan,
	sourceDocumentation: Readonly<Record<string, string>>,
	evidence: AlphaDistributionEvidence | undefined,
	root = ROOT,
): string[] {
	const blockers: string[] = [];
	const required = new Set(plan.lanes.map(({ id }) => id));
	for (const id of missingAlphaBootstrapLanes(plan)) {
		blockers.push(`Missing public distribution lane for ${id}`);
	}
	for (const lane of plan.lanes) {
		if (lane.availability === 'pending-publication') blockers.push(`No verified publication for ${lane.id} ${lane.version}`);
		if (!digest(sourceDocumentation[lane.id])) blockers.push(`Missing candidate documentation identity for ${lane.id}`);
	}
	if (!evidence || evidence.schemaVersion !== 1 || evidence.releaseTag !== plan.release.tag
		|| evidence.releaseCommit !== plan.release.commit || !digest(evidence.matrixSha256)
		|| !Array.isArray(evidence.lanes)) {
		return [...blockers, `Missing verified distribution evidence for the exact ${planLifecycleStage(plan, root)} release`];
	}

	const byId = new Map<string, AlphaLaneEvidence>();
	for (const lane of evidence.lanes) {
		if (!lane || typeof lane.id !== 'string' || !required.has(lane.id) || byId.has(lane.id)) {
			blockers.push('Unexpected or duplicate public distribution evidence lane');
			continue;
		}
		byId.set(lane.id, lane);
	}
	const nativePair = plan.lanes.filter(lane => lane.registry === 'native-archive' && (lane.id === 'c' || lane.id === 'cpp'));
	if (nativePair.length === 2) {
		const [c99, cpp11] = nativePair.map(lane => byId.get(lane.id)?.recordedReceiptSha256);
		if (digest(c99) && digest(cpp11) && c99 !== cpp11) blockers.push('C and C++ must share the same native publication evidence');
	}
	for (const lane of plan.lanes) {
		const proof = byId.get(lane.id);
		if (!proof || !matchesLane(proof, lane) || !digest(proof.publicConsumerProofSha256)) {
			blockers.push(`Missing exact ordinary public consumer evidence for ${lane.id}`);
		}
		if (!proof || !digest(proof.registryDocumentationProofSha256)
			|| proof.sourceDocumentationSha256 !== sourceDocumentation[lane.id]) {
			blockers.push(`Missing current public documentation evidence for ${lane.id}`);
		}
	}
	return blockers;
}

export interface AlphaDocumentationObservation {
	readonly sourceSha256: string;
	readonly registryProofSha256: string;
}

function sha256Json(value: unknown): string {
	return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

/** Project a complete, verified consumer run into the compact receipt used for promotion. */
export function projectAlphaDistributionEvidence(
	plan: DistributionPlan,
	run: DistributionRun,
	sourceDocumentation: Readonly<Record<string, string>>,
	documentation: Readonly<Record<string, AlphaDocumentationObservation>>,
	root = ROOT,
): AlphaDistributionEvidence {
	if (run.kind !== 'public-distribution-consumer-run' || run.schemaVersion !== 1 || !run.complete
		|| run.release.tag !== plan.release.tag || run.release.commit !== plan.release.commit) {
		throw new Error(`Admission requires a complete consumer run for the exact ${planLifecycleStage(plan, root)} release`);
	}
	const lanes = run.lanes.map((lane): AlphaLaneEvidence => {
		const docs = documentation[lane.id];
		if (lane.consumerCertification !== 'passed' || lane.availability !== 'verified-publication'
			|| !('proof' in lane) || !lane.proof || sha256Json(lane.proof) !== lane.proofSha256) {
			throw new Error(`Incomplete or mismatched public consumer proof for ${lane.id}`);
		}
		if (!docs || !digest(docs.sourceSha256) || !digest(docs.registryProofSha256)) {
			throw new Error(`Missing public documentation observation for ${lane.id}`);
		}
		return {
			id: lane.id, version: lane.version, registry: lane.registry, componentTag: lane.componentTag,
			componentCommit: lane.componentCommit, recordedReceiptSha256: lane.recordedReceiptSha256,
			publicConsumerProofSha256: lane.proofSha256,
			registryDocumentationProofSha256: docs.registryProofSha256,
			sourceDocumentationSha256: docs.sourceSha256,
		};
	});
	const receipt: AlphaDistributionEvidence = {
		schemaVersion: 1, releaseTag: run.release.tag, releaseCommit: run.release.commit,
		matrixSha256: sha256Json(run), lanes,
	};
	const failures = alphaDistributionBlockers(plan, sourceDocumentation, receipt, root);
	if (failures.length > 0) throw new Error(failures.join('\n'));
	return receipt;
}

/** Resolve the authored documentation, including the shared native packaging guide. */
export function alphaDocumentationPath(id: string, registry: ReturnType<typeof loadTargetRegistry>['components']): string {
	const definition = registry[id];
	return definition?.packageReadme ?? (definition ? `${definition.path}/README.md` : 'docs/packaging.md');
}

/** Hash the documentation shipped by the candidate using the release catalog. */
export function alphaSourceDocumentation(plan: DistributionPlan, revision: string, root = ROOT): Record<string, string> {
	const registry = loadTargetRegistry(revision, root).components;
	const documentation: Record<string, string> = {};
	for (const { id } of plan.lanes) {
		const content = readFile(revision, alphaDocumentationPath(id, registry), root);
		if (content !== null) documentation[id] = createHash('sha256').update(content).digest('hex');
	}
	return documentation;
}

export function assertLifecyclePublicDistributionAt(revision: string, stage: LifecycleStage, root = ROOT): void {
	if (stage === 'pre-alpha') return;
	const { precedingStage, evidenceKey } = admissionByTarget[stage];
	const stateText = readFile(revision, 'releases/state.json', root);
	const state = stateText === null ? null : JSON.parse(stateText) as
		{ lastRelease?: { tag?: string } } & Partial<Record<DistributionEvidenceKey, AlphaDistributionEvidence>>;
	const tag = state?.lastRelease?.tag;
	if (typeof tag !== 'string' || !tag.startsWith('v')) throw new Error(`${stage} admission requires a recorded preceding release`);
	const plan = planPublicDistribution(tag, root, revision);
	const previousStage = planLifecycleStage(plan, root);
	if (previousStage === stage) return;
	if (previousStage !== precedingStage) throw new Error(`${stage} admission requires a recorded ${precedingStage} release`);

	const registry = loadTargetRegistry(revision, root).components;
	const priorRegistries = new Map(plan.lanes.map(lane => [lane.id, lane.registry]));
	const introduced = new Set(Object.entries(registry).filter(([id, definition]) =>
		definition.publishable && definition.registry !== null && priorRegistries.get(id) !== definition.registry).map(([id]) => id));
	const inventoryText = readFile(revision, NATIVE_DISTRIBUTION_SUPPORT_PATH, root);
	if (inventoryText === null) throw new Error(`${stage} admission requires the candidate distribution support inventory`);
	const inventory = JSON.parse(inventoryText) as DistributionSupportInventory;
	for (const { id, registry: channel } of inventory.bindings) {
		if (channel === 'native-archive' && priorRegistries.get(id) !== channel) introduced.add(id);
	}
	const documentation = alphaSourceDocumentation(plan, revision, root);
	const blockers = alphaDistributionBlockers(plan, documentation, state?.[evidenceKey], root);
	for (const id of introduced) blockers.push(`No public consumer evidence for new distribution lane ${id}`);
	if (blockers.length > 0) throw new Error(`${stage} distribution is not ready:\n- ${blockers.join('\n- ')}`);
}
