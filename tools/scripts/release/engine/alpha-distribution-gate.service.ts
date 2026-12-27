import type { planPublicDistribution } from '../../package/public-distribution-matrix.script.ts';

type DistributionPlan = ReturnType<typeof planPublicDistribution>;
type DistributionLane = DistributionPlan['lanes'][number];

const sha256Pattern = /^[a-f0-9]{64}$/u;

// Ruby is part of the alpha entry criteria while its initial registry channel is being added.
const requiredBootstrapLanes = ['ruby'] as const;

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
		&& (lane.registry === 'native-archive' || evidence.recordedReceiptSha256 === lane.recordedReceiptSha256);
}

/** Validate a reviewed public-evidence projection against the exact release and candidate documentation. */
export function alphaDistributionBlockers(
	plan: DistributionPlan,
	sourceDocumentation: Readonly<Record<string, string>>,
	evidence: AlphaDistributionEvidence | undefined,
): string[] {
	const blockers: string[] = [];
	const required = new Set(plan.lanes.map(({ id }) => id));
	for (const id of requiredBootstrapLanes) {
		if (!required.has(id)) blockers.push(`Missing public distribution lane for ${id}`);
	}
	for (const lane of plan.lanes) {
		if (lane.availability === 'pending-publication') blockers.push(`No verified publication for ${lane.id} ${lane.version}`);
		if (!digest(sourceDocumentation[lane.id])) blockers.push(`Missing candidate documentation identity for ${lane.id}`);
	}
	if (!evidence || evidence.schemaVersion !== 1 || evidence.releaseTag !== plan.release.tag
		|| evidence.releaseCommit !== plan.release.commit || !digest(evidence.matrixSha256)
		|| !Array.isArray(evidence.lanes)) {
		return [...blockers, 'Missing verified distribution evidence for the exact pre-alpha release'];
	}

	const byId = new Map<string, AlphaLaneEvidence>();
	for (const lane of evidence.lanes) {
		if (!lane || typeof lane.id !== 'string' || !required.has(lane.id) || byId.has(lane.id)) {
			blockers.push('Unexpected or duplicate public distribution evidence lane');
			continue;
		}
		byId.set(lane.id, lane);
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
