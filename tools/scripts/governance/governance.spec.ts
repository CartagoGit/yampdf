import { expect, test } from 'bun:test';
import { buildGovernanceEvidence } from './evidence.model.ts';

const sha = 'a'.repeat(40);
const earlier = 'b'.repeat(40);
const receipt = {
	candidateSha: sha,
	covered: false,
	surfaces: [
		{ name: 'preview', covered: true, evidence: { candidateSha: sha, certifiedSha: earlier } },
		{ name: 'core', covered: false, evidence: null },
	],
};

const input = {
	integrationSha: sha,
	workRefRows: `${sha}\trefs/heads/wip/implement/example/f-01234567-S3-G2/add-proof\n${earlier}\trefs/remotes/origin/wip/review/example/batch-all-G18/verdicts\n`,
	workStatusJson: JSON.stringify({ units: { live: 1, idle: 2, abandoned: 0, delivered: 0, waiting: 0 } }),
	certificationJson: JSON.stringify(receipt),
};

test('export separates exact WIP refs from aggregate live ownership and retains certified SHAs', () => {
	const report = buildGovernanceEvidence(input, '2026-01-01T00:00:00.000Z');
	expect(report.schemaVersion).toBe(1);
	expect(report.observedAt).toBe('2026-01-01T00:00:00.000Z');
	expect(report.certification?.covered).toBe(false);
	expect(report.integrationSha).toBe(sha);
	expect(report.unitCounts).toEqual({ live: 1, idle: 2, abandoned: 0, delivered: 0, waiting: 0 });
	expect(report.workRefs).toMatchObject([
		{ kind: 'implement', proposalId: 'f-01234567', sliceId: 'S3', topic: 'add-proof', sha },
		{ kind: 'review', proposalId: null, sliceId: null, topic: 'verdicts', sha: earlier },
	]);
	expect(report.certification?.surfaces).toEqual([
		{ name: 'preview', covered: true, certifiedSha: earlier },
		{ name: 'core', covered: false, certifiedSha: null },
	]);
	expect(report.issues).toEqual([]);
});

test('missing, malformed and stale sources remain visible without inventing evidence', () => {
	const missing = buildGovernanceEvidence({ integrationSha: null, workRefRows: null, workStatusJson: null, certificationJson: undefined });
	expect(missing.issues).toEqual(['INTEGRATION_SHA_UNAVAILABLE', 'WORK_STATUS_UNAVAILABLE', 'WORK_REFS_UNAVAILABLE', 'CERTIFICATION_MISSING']);
	expect(missing.unitCounts).toBeNull();
	const malformed = buildGovernanceEvidence({ ...input, integrationSha: 'unknown', workRefRows: 'malformed', workStatusJson: '{', certificationJson: '[]' });
	expect(malformed.issues).toEqual(['INTEGRATION_SHA_MALFORMED', 'WORK_STATUS_MALFORMED', 'WORK_REFS_MALFORMED', 'CERTIFICATION_MALFORMED']);
	expect(buildGovernanceEvidence({ ...input, certificationJson: null }).issues).toEqual(['CERTIFICATION_UNAVAILABLE']);
	const stale = buildGovernanceEvidence({ ...input, integrationSha: earlier });
	expect(stale.issues).toEqual(['CERTIFICATION_FROM_DIFFERENT_HEAD']);
	expect(stale.certification?.candidateSha).toBe(sha);
	expect(buildGovernanceEvidence({ ...input, workRefRows: '' }).workRefs).toEqual([]);
});

test('rejects a receipt whose surface belongs to a different candidate', () => {
	const certificationJson = JSON.stringify({ ...receipt, candidateSha: earlier });
	const report = buildGovernanceEvidence({ ...input, certificationJson });
	expect(report.certification).toBeNull();
	expect(report.issues).toEqual(['CERTIFICATION_MALFORMED']);
});
