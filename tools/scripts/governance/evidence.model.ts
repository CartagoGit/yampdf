import type { ICumulativeCertificationResult, ISurfaceCertificationDecision } from '../ci/certification.service.ts';

const unitStates = ['live', 'idle', 'abandoned', 'delivered', 'waiting'] as const;
type UnitState = typeof unitStates[number];

interface WorkRef {
	readonly ref: string;
	readonly sha: string;
	readonly kind: string;
	readonly proposalId: string | null;
	readonly sliceId: string | null;
	readonly topic: string;
}

interface CertificationSurface extends Pick<ISurfaceCertificationDecision, 'name' | 'covered'> {
	readonly certifiedSha: string | null;
}

interface CertificationEvidence extends Pick<ICumulativeCertificationResult, 'candidateSha' | 'covered'> {
	readonly surfaces: readonly CertificationSurface[];
}

export interface GovernanceEvidenceInput {
	readonly integrationSha: string | null;
	readonly workRefRows: string | null;
	readonly workStatusJson: string | null;
	readonly certificationJson: string | null | undefined;
}

function objectOf(value: unknown): Record<string, unknown> | null {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
		? value as Record<string, unknown>
		: null;
}

function parseJson(text: string | null | undefined): unknown {
	if (text == null) return null;
	try { return JSON.parse(text); }
	catch { return null; }
}

function isCommitSha(value: unknown): value is string {
	return typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
}

function readUnitCounts(value: unknown): Record<UnitState, number> | null {
	const units = objectOf(objectOf(value)?.units);
	if (!units) return null;
	const counts = {} as Record<UnitState, number>;
	for (const state of unitStates) {
		const count = units[state];
		if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) return null;
		counts[state] = count;
	}
	return counts;
}

function parseWorkRef(ref: string, sha: string): WorkRef | null {
	const match = /^refs\/(?:heads|remotes\/origin)\/wip\/([^/]+)\/[^/]+\/([^/]+)\/(.+)$/.exec(ref);
	if (!isCommitSha(sha) || !match) return null;
	const [, kind, scope, topic] = match;
	if (!kind || !scope || !topic) return null;
	const identified = /^([a-z]-[a-f0-9]{8})-(S\d+|all)(?:-G\d+)?$/.exec(scope);
	return { ref, sha, kind, proposalId: identified?.[1] ?? null, sliceId: identified?.[2] ?? null, topic };
}

function readWorkRefs(rows: string | null): WorkRef[] | null {
	if (rows === null) return null;
	const refs: WorkRef[] = [];
	for (const row of rows.split('\n').filter(Boolean)) {
		const [sha, ref, unexpected] = row.split('\t');
		if (!sha || !ref || unexpected !== undefined) return null;
		const parsed = parseWorkRef(ref, sha);
		if (!parsed) return null;
		refs.push(parsed);
	}
	return refs;
}

function readSurface(value: unknown, candidateSha: string): CertificationSurface | null {
	const surface = objectOf(value);
	if (!surface || typeof surface.name !== 'string' || surface.name.trim().length === 0 || typeof surface.covered !== 'boolean') return null;
	const evidence = objectOf(surface.evidence);
	const certifiedSha = evidence?.certifiedSha;
	if (surface.covered && (!isCommitSha(certifiedSha) || evidence?.candidateSha !== candidateSha)) return null;
	return { name: surface.name, covered: surface.covered, certifiedSha: surface.covered && isCommitSha(certifiedSha) ? certifiedSha : null };
}

function readCertification(value: unknown): CertificationEvidence | null {
	const result = objectOf(value);
	if (!result || !isCommitSha(result.candidateSha) || typeof result.covered !== 'boolean' || !Array.isArray(result.surfaces) || result.surfaces.length === 0) return null;
	const surfaces: CertificationSurface[] = [];
	const seen = new Set<string>();
	for (const value of result.surfaces) {
		const surface = readSurface(value, result.candidateSha);
		if (!surface || seen.has(surface.name) || (result.covered && !surface.covered)) return null;
		seen.add(surface.name);
		surfaces.push(surface);
	}
	return { candidateSha: result.candidateSha, covered: result.covered, surfaces };
}

export function buildGovernanceEvidence(input: GovernanceEvidenceInput, observedAt = new Date().toISOString()) {
	const integrationSha = isCommitSha(input.integrationSha) ? input.integrationSha : null;
	const unitCounts = readUnitCounts(parseJson(input.workStatusJson));
	const workRefs = readWorkRefs(input.workRefRows);
	const certification = readCertification(parseJson(input.certificationJson));
	const issues: string[] = [];
	if (!integrationSha) issues.push(input.integrationSha === null ? 'INTEGRATION_SHA_UNAVAILABLE' : 'INTEGRATION_SHA_MALFORMED');
	if (!unitCounts) issues.push(input.workStatusJson === null ? 'WORK_STATUS_UNAVAILABLE' : 'WORK_STATUS_MALFORMED');
	if (!workRefs) issues.push(input.workRefRows === null ? 'WORK_REFS_UNAVAILABLE' : 'WORK_REFS_MALFORMED');
	if (input.certificationJson === undefined) issues.push('CERTIFICATION_MISSING');
	else if (!certification) issues.push(input.certificationJson === null ? 'CERTIFICATION_UNAVAILABLE' : 'CERTIFICATION_MALFORMED');
	else if (integrationSha && certification.candidateSha !== integrationSha) issues.push('CERTIFICATION_FROM_DIFFERENT_HEAD');
	return { schemaVersion: 1, observedAt, integrationSha, unitCounts, workRefs, certification, issues };
}
