import { expect, test } from 'bun:test';
import { evaluateCumulativeCertification } from './certification.service.ts';
import { boundedCommandOutput, reusableSurfaceBases, SURFACES } from './certification.script.ts';
import type {
	CertificationJobResult,
	ICertificationCommit,
	ICertificationJobResult,
	ICertificationRecord,
	ICertificationSurface,
} from './certification.service.ts';

const CORE_SURFACE: ICertificationSurface = {
	name: 'core',
	pathPatterns: ['core/**'],
	requiredJobNames: ['core-suite'],
};

const PREVIEW_SURFACE: ICertificationSurface = {
	name: 'preview',
	pathPatterns: ['apps/preview/**'],
	requiredJobNames: ['preview-suite'],
};

const FAILED_RUN_SHA = 'b'.repeat(40);
const CANDIDATE_SHA = 'c'.repeat(40);
const BASE_SHA = 'a'.repeat(40);
const FAILED_RUN = {
	id: 48832822185,
	run_attempt: 1,
	head_sha: FAILED_RUN_SHA,
	head_branch: 'develop',
	event: 'push',
	status: 'completed',
	conclusion: 'failure',
} as const;

const FAILED_RUN_COMMITS: ICertificationCommit[] = [
	{ sha: BASE_SHA, parents: [], changedPaths: [] },
	{ sha: FAILED_RUN.head_sha, parents: [BASE_SHA], changedPaths: ['core/src/lib.rs', 'apps/preview/src/app.tsx'] },
	{ sha: CANDIDATE_SHA, parents: [FAILED_RUN.head_sha], changedPaths: ['docs/quality.md'] },
];

const FAILED_RUN_JOBS = [
	{ name: 'changes', sha: FAILED_RUN.head_sha, head_sha: FAILED_RUN.head_sha, run_id: FAILED_RUN.id, run_attempt: 1, conclusion: 'success' },
	{ name: 'gate', sha: FAILED_RUN.head_sha, head_sha: FAILED_RUN.head_sha, run_id: FAILED_RUN.id, run_attempt: 1, conclusion: 'success' },
	{ name: 'core-suite', sha: FAILED_RUN.head_sha, head_sha: FAILED_RUN.head_sha, run_id: FAILED_RUN.id, run_attempt: 1, conclusion: 'success' },
	{ name: 'preview-suite', sha: FAILED_RUN.head_sha, head_sha: FAILED_RUN.head_sha, run_id: FAILED_RUN.id, run_attempt: 1, conclusion: 'failure' },
];

const FAILED_RUN_AUDIT = {
	candidateSha: FAILED_RUN.head_sha,
	sourceRun: `${FAILED_RUN.id}.${FAILED_RUN.run_attempt}`,
	advancedRecords: [record(CORE_SURFACE, FAILED_RUN.head_sha, 'success', [BASE_SHA, FAILED_RUN.head_sha], `${FAILED_RUN.id}.1`)],
};

test('a failed Preview attempt can contribute only its independently successful, artifact-certified core surface', () => {
	const bases = reusableSurfaceBases(
		FAILED_RUN, FAILED_RUN_JOBS, FAILED_RUN_AUDIT, CANDIDATE_SHA, FAILED_RUN_COMMITS,
		[CORE_SURFACE, PREVIEW_SURFACE], 'develop',
	);
	expect(bases).toEqual([{ name: 'core', sha: FAILED_RUN.head_sha, sourceRun: `${FAILED_RUN.id}.1` }]);
	const result = evaluateCumulativeCertification({
		candidateSha: CANDIDATE_SHA, sourceRun: 'candidate-run', commits: FAILED_RUN_COMMITS,
		surfaces: [CORE_SURFACE, PREVIEW_SURFACE], jobResults: [],
		retainedRecords: FAILED_RUN_AUDIT.advancedRecords,
	});
	expect(result.surfaces.find(({ name }) => name === 'core')?.covered).toBe(true);
	expect(result.surfaces.find(({ name }) => name === 'preview')?.covered).toBe(false);
	expect(result.covered).toBe(false);
});

test('legacy green artifact without top-level sourceRun remains eligible only with exact record and jobs', () => {
	const { sourceRun: _sourceRun, ...legacyAudit } = FAILED_RUN_AUDIT;
	const successRun = { ...FAILED_RUN, conclusion: 'success' as const };
	expect(reusableSurfaceBases(
		successRun, FAILED_RUN_JOBS, legacyAudit, CANDIDATE_SHA, FAILED_RUN_COMMITS, [CORE_SURFACE], 'develop',
	)).toEqual([{ name: 'core', sha: FAILED_RUN.head_sha, sourceRun: `${FAILED_RUN.id}.1` }]);
	expect(reusableSurfaceBases(
		FAILED_RUN, FAILED_RUN_JOBS, legacyAudit, CANDIDATE_SHA, FAILED_RUN_COMMITS, [CORE_SURFACE], 'develop',
	)).toEqual([]);
});

test('artifact command output is bounded while streaming', async () => {
	await expect(boundedCommandOutput(['bun', '-e', 'process.stdout.write("bounded")'], 32))
		.resolves.toEqual(new TextEncoder().encode('bounded'));
	await expect(boundedCommandOutput(['bun', '-e', 'process.stdout.write("x".repeat(8192))'], 16))
		.rejects.toThrow(/size limit/u);
});

test('failed-attempt reuse rejects gate failures and non-success or mismatched exact-attempt evidence', () => {
	const select = (
		jobs: Parameters<typeof reusableSurfaceBases>[1],
		audit = FAILED_RUN_AUDIT,
		run: Parameters<typeof reusableSurfaceBases>[0] = FAILED_RUN,
	) => reusableSurfaceBases(
		run, jobs, audit, CANDIDATE_SHA, FAILED_RUN_COMMITS, [CORE_SURFACE], 'develop',
	);
	expect(select(FAILED_RUN_JOBS.map((job) => job.name === 'gate' ? { ...job, conclusion: 'failure' } : job))).toEqual([]);
	expect(select(FAILED_RUN_JOBS.filter((job) => job.name !== 'gate'))).toEqual([]);
	expect(select(FAILED_RUN_JOBS.map((job) => job.name === 'core-suite' ? { ...job, conclusion: 'neutral' } : job))).toEqual([]);
	expect(select(FAILED_RUN_JOBS.map((job) => job.name === 'core-suite' ? { ...job, run_attempt: 2 } : job))).toEqual([]);
	expect(select(FAILED_RUN_JOBS.map((job) => job.name === 'core-suite' ? { ...job, run_id: FAILED_RUN.id + 1 } : job))).toEqual([]);
	expect(select(FAILED_RUN_JOBS.map((job) => job.name === 'core-suite' ? { ...job, head_sha: BASE_SHA } : job))).toEqual([]);
	expect(select(FAILED_RUN_JOBS.filter((job) => job.name !== 'changes'))).toEqual([]);
	expect(select(FAILED_RUN_JOBS, { ...FAILED_RUN_AUDIT, candidateSha: CANDIDATE_SHA })).toEqual([]);
	expect(select(FAILED_RUN_JOBS, {
		...FAILED_RUN_AUDIT,
		advancedRecords: [record(CORE_SURFACE, BASE_SHA, 'success', [BASE_SHA], `${FAILED_RUN.id}.1`)],
	})).toEqual([]);
	expect(select(FAILED_RUN_JOBS, FAILED_RUN_AUDIT, { ...FAILED_RUN, head_sha: 'd'.repeat(40) })).toEqual([]);
	expect(select(FAILED_RUN_JOBS, { ...FAILED_RUN_AUDIT, sourceRun: `${FAILED_RUN.id}.2` })).toEqual([]);
	expect(select(FAILED_RUN_JOBS, FAILED_RUN_AUDIT, { ...FAILED_RUN, head_branch: 'feature' })).toEqual([]);
	expect(select(FAILED_RUN_JOBS, FAILED_RUN_AUDIT, { ...FAILED_RUN, conclusion: 'cancelled' })).toEqual([]);
	expect(select(FAILED_RUN_JOBS, FAILED_RUN_AUDIT, { ...FAILED_RUN, status: 'in_progress' })).toEqual([]);
	expect(select(FAILED_RUN_JOBS, { ...FAILED_RUN_AUDIT, advancedRecords: [] })).toEqual([]);
});

function job(
	name: string,
	sha: string,
	result: CertificationJobResult,
	sourceRun = `${sha}-run`,
): ICertificationJobResult {
	return { name, sha, result, sourceRun };
}

function record(
	surface: ICertificationSurface,
	sha: string,
	result: CertificationJobResult = 'success',
	coveredCommits: readonly string[] = [sha],
	sourceRun = `${sha}-run`,
): ICertificationRecord {
	return {
		surface: surface.name,
		sha,
		sourceRun,
		coveredCommits: [...coveredCommits],
		requiredJobNames: [...surface.requiredJobNames],
		jobResults: surface.requiredJobNames.map((name) => job(name, sha, result, sourceRun)),
	};
}

test('a docs-only descendant retains a cancelled functional selection', () => {
	const result = evaluateCumulativeCertification({
		candidateSha: 'docs-sha',
		sourceRun: 'docs-run',
		commits: [
			{ sha: 'base-sha', parents: [], changedPaths: [] },
			{ sha: 'core-sha', parents: ['base-sha'], changedPaths: ['core/src/lib.rs'] },
			{ sha: 'docs-sha', parents: ['core-sha'], changedPaths: ['docs/quality.md'] },
		],
		surfaces: [CORE_SURFACE],
		jobResults: [job('core-suite', 'docs-sha', 'skipped', 'docs-run')],
		retainedRecords: [record(CORE_SURFACE, 'base-sha')],
	});

	const core = result.surfaces[0];
	expect(core?.name).toBe('core');
	expect(core?.selected).toBeTrue();
	expect(core?.covered).toBeFalse();
	expect(core?.retainedSha).toBe('base-sha');
	expect(core?.changedCommits).toEqual(['core-sha', 'docs-sha']);
	expect(core?.reasons).toContain('candidate-job-not-success:core-suite:skipped');
	expect(result.covered).toBeFalse();
	expect(result.advancedRecords).toEqual([]);
});

test('moved product paths require core, binding and preview surfaces', () => {
	const result = evaluateCumulativeCertification({
		candidateSha: 'candidate',
		sourceRun: 'candidate-run',
		commits: [{ sha: 'candidate', parents: [], changedPaths: [
			'product/yampdf/core/src/pdf/pdf_service.rs',
			'product/yampdf/bindings/ts/src/index.ts',
		] }],
		surfaces: SURFACES,
		jobResults: [],
		retainedRecords: [],
	});
	expect(result.surfaces.filter((surface) => surface.selected).map((surface) => surface.name).sort())
		.toEqual(['bindings', 'core', 'preview']);
});

test('classifies functional changes from every merged ancestry path', () => {
	const result = evaluateCumulativeCertification({
		candidateSha: 'docs-tail',
		sourceRun: 'docs-tail-run',
		commits: [
			{ sha: 'root', parents: [], changedPaths: [] },
			{ sha: 'core-branch', parents: ['root'], changedPaths: ['core/src/lib.rs'] },
			{ sha: 'docs-branch', parents: ['root'], changedPaths: ['docs/guide.md'] },
			{ sha: 'merge', parents: ['docs-branch', 'core-branch'], changedPaths: [] },
			{ sha: 'docs-tail', parents: ['merge'], changedPaths: ['README.md'] },
		],
		surfaces: [CORE_SURFACE],
		jobResults: [],
		retainedRecords: [record(CORE_SURFACE, 'root')],
	});

	const core = result.surfaces[0];
	expect(core?.selected).toBeTrue();
	expect(core?.changedCommits).toEqual(['core-branch', 'docs-branch', 'merge', 'docs-tail']);
	expect(core?.changedPaths).toEqual(['README.md', 'core/src/lib.rs', 'docs/guide.md']);
	expect(core?.covered).toBeFalse();
});

test('chooses the nearest complete ancestor certification per surface', () => {
	const result = evaluateCumulativeCertification({
		candidateSha: 'docs',
		sourceRun: 'docs-run',
		commits: [
			{ sha: 'root', parents: [], changedPaths: [] },
			{ sha: 'functional', parents: ['root'], changedPaths: ['core/src/lib.rs'] },
			{ sha: 'docs', parents: ['functional'], changedPaths: ['docs/guide.md'] },
		],
		surfaces: [CORE_SURFACE],
		jobResults: [],
		retainedRecords: [
			record(CORE_SURFACE, 'functional', 'success', ['root', 'functional']),
			record(CORE_SURFACE, 'root'),
		],
	});

	const core = result.surfaces[0];
	expect(core?.retainedSha).toBe('functional');
	expect(core?.selected).toBeFalse();
	expect(core?.covered).toBeTrue();
	expect(core?.evidence?.kind).toBe('inherited');
	expect(core?.evidence?.certifiedSha).toBe('functional');
	expect(core?.changedCommits).toEqual(['docs']);
});

test('advances only surfaces with exact-candidate successful jobs', () => {
	const result = evaluateCumulativeCertification({
		candidateSha: 'candidate',
		sourceRun: 'candidate-run',
		commits: [
			{ sha: 'base', parents: [], changedPaths: [] },
			{
				sha: 'candidate',
				parents: ['base'],
				changedPaths: ['core/src/lib.rs', 'apps/preview/src/app.tsx'],
			},
		],
		surfaces: [PREVIEW_SURFACE, CORE_SURFACE],
		jobResults: [
			job('preview-suite', 'candidate', 'failure', 'candidate-run'),
			job('core-suite', 'candidate', 'success', 'candidate-run'),
		],
		retainedRecords: [
			record(PREVIEW_SURFACE, 'base'),
			record(CORE_SURFACE, 'base'),
		],
	});

	const core = result.surfaces.find((surface) => surface.name === 'core');
	const preview = result.surfaces.find((surface) => surface.name === 'preview');
	expect(core?.selected).toBeTrue();
	expect(core?.covered).toBeTrue();
	expect(preview?.selected).toBeTrue();
	expect(preview?.covered).toBeFalse();
	expect(preview?.retainedSha).toBe('base');
	expect(result.covered).toBeFalse();
	expect(result.advancedRecords.map((entry) => entry.surface)).toEqual(['core']);
	expect(result.advancedRecords[0]?.sha).toBe('candidate');
	expect(result.advancedRecords[0]?.jobResults).toEqual([
		job('core-suite', 'candidate', 'success', 'candidate-run'),
	]);
});

test('a docs-only descendant returns only complete inherited surface evidence', () => {
	const result = evaluateCumulativeCertification({
		candidateSha: 'docs',
		sourceRun: 'docs-run',
		commits: [
			{ sha: 'root', parents: [], changedPaths: [] },
			{ sha: 'functional', parents: ['root'], changedPaths: ['core/src/lib.rs'] },
			{ sha: 'docs', parents: ['functional'], changedPaths: ['docs/quality.md'] },
		],
		surfaces: [CORE_SURFACE, PREVIEW_SURFACE],
		jobResults: [
			job('core-suite', 'docs', 'skipped', 'docs-run'),
			job('preview-suite', 'docs', 'skipped', 'docs-run'),
		],
		retainedRecords: [
			record(CORE_SURFACE, 'functional', 'success', ['root', 'functional']),
			record(PREVIEW_SURFACE, 'functional', 'cancelled', ['root', 'functional']),
		],
	});

	const core = result.surfaces.find((surface) => surface.name === 'core');
	const preview = result.surfaces.find((surface) => surface.name === 'preview');
	expect(core?.selected).toBeFalse();
	expect(core?.covered).toBeTrue();
	expect(core?.evidence).toMatchObject({
		kind: 'inherited',
		candidateSha: 'docs',
		certifiedSha: 'functional',
		coveredCommits: ['root', 'functional', 'docs'],
	});
	expect(preview?.covered).toBeFalse();
	expect(preview?.retainedSha).toBeNull();
	expect(preview?.evidence).toBeNull();
	expect(result.advancedRecords).toEqual([]);
});

const incompleteRecordCases: ReadonlyArray<readonly [string, readonly unknown[]]> = [
	['missing', []],
	['cancelled', [record(CORE_SURFACE, 'root', 'cancelled')]],
	['failed', [record(CORE_SURFACE, 'root', 'failure')]],
	['skipped', [record(CORE_SURFACE, 'root', 'skipped')]],
	['malformed', [{ surface: 'core', sha: 'root', sourceRun: 7, coveredCommits: ['root'] }]],
	['non-ancestor', [record(CORE_SURFACE, 'side')]],
	['unrelated', [record(PREVIEW_SURFACE, 'root')]],
	['incomplete coverage', [record(CORE_SURFACE, 'docs')]],
];

for (const [caseName, retainedRecords] of incompleteRecordCases) {
	test(`${caseName} retained evidence fails closed for a docs-only candidate`, () => {
		const result = evaluateCumulativeCertification({
			candidateSha: 'docs',
			sourceRun: 'docs-run',
			commits: [
				{ sha: 'root', parents: [], changedPaths: [] },
				{ sha: 'side', parents: [], changedPaths: [] },
				{ sha: 'docs', parents: ['root'], changedPaths: ['docs/guide.md'] },
			],
			surfaces: [CORE_SURFACE],
			jobResults: [],
			retainedRecords,
		});

		const core = result.surfaces[0];
		expect(core?.selected).toBeTrue();
		expect(core?.covered).toBeFalse();
		expect(core?.retainedSha).toBeNull();
		expect(core?.evidence).toBeNull();
		expect(result.covered).toBeFalse();
		expect(result.advancedRecords).toEqual([]);
	});
}

const nonSuccessfulJobCases: ReadonlyArray<readonly [string, readonly ICertificationJobResult[]]> = [
	['missing', []],
	['failed', [job('core-suite', 'candidate', 'failure', 'candidate-run')]],
	['cancelled', [job('core-suite', 'candidate', 'cancelled', 'candidate-run')]],
	['skipped', [job('core-suite', 'candidate', 'skipped', 'candidate-run')]],
	['malformed', [{ name: 'core-suite', sha: 'candidate', result: 'queued', sourceRun: 'candidate-run' } as unknown as ICertificationJobResult]],
	['wrong-sha', [job('core-suite', 'base', 'success', 'candidate-run')]],
	['wrong-run', [job('core-suite', 'candidate', 'success', 'another-run')]],
];

for (const [caseName, jobResults] of nonSuccessfulJobCases) {
	test(`${caseName} candidate job evidence cannot certify selected content`, () => {
		const result = evaluateCumulativeCertification({
			candidateSha: 'candidate',
			sourceRun: 'candidate-run',
			commits: [
				{ sha: 'base', parents: [], changedPaths: [] },
				{ sha: 'candidate', parents: ['base'], changedPaths: ['core/src/lib.rs'] },
			],
			surfaces: [CORE_SURFACE],
			jobResults,
			retainedRecords: [record(CORE_SURFACE, 'base')],
		});

		const core = result.surfaces[0];
		expect(core?.selected).toBeTrue();
		expect(core?.covered).toBeFalse();
		expect(result.advancedRecords).toEqual([]);
	});
}

test('falls past an incomplete nearer record to the nearest complete ancestor', () => {
	const result = evaluateCumulativeCertification({
		candidateSha: 'candidate',
		sourceRun: 'candidate-run',
		commits: [
			{ sha: 'root', parents: [], changedPaths: [] },
			{ sha: 'nearer', parents: ['root'], changedPaths: ['core/src/lib.rs'] },
			{ sha: 'candidate', parents: ['nearer'], changedPaths: ['docs/guide.md'] },
		],
		surfaces: [CORE_SURFACE],
		jobResults: [],
		retainedRecords: [
			record(CORE_SURFACE, 'root'),
			record(CORE_SURFACE, 'nearer', 'cancelled', ['root', 'nearer']),
		],
	});

	const core = result.surfaces[0];
	expect(core?.retainedSha).toBe('root');
	expect(core?.selected).toBeTrue();
	expect(core?.covered).toBeFalse();
	expect(core?.changedCommits).toEqual(['nearer', 'candidate']);
	expect(core?.reasons).toContain('retained-record:1:record-job-not-success:core-suite:cancelled');
});

test('matches recursive surface patterns across nested paths', () => {
	const TYPESCRIPT_SURFACE: ICertificationSurface = {
		name: 'typescript',
		pathPatterns: ['**/*.ts'],
		requiredJobNames: ['typescript-suite'],
	};
	const result = evaluateCumulativeCertification({
		candidateSha: 'candidate',
		sourceRun: 'candidate-run',
		commits: [
			{ sha: 'base', parents: [], changedPaths: [] },
			{ sha: 'candidate', parents: ['base'], changedPaths: ['tools/scripts/ci/example.ts'] },
		],
		surfaces: [TYPESCRIPT_SURFACE],
		jobResults: [job('typescript-suite', 'candidate', 'success', 'candidate-run')],
		retainedRecords: [record(TYPESCRIPT_SURFACE, 'base')],
	});

	expect(result.surfaces[0]?.selected).toBeTrue();
	expect(result.surfaces[0]?.covered).toBeTrue();
});

test('rejects malformed commit ancestry instead of classifying a partial graph', () => {
	const result = evaluateCumulativeCertification({
		candidateSha: 'candidate',
		sourceRun: 'candidate-run',
		commits: [
			{ sha: 'base', parents: ['candidate'], changedPaths: [] },
			{ sha: 'candidate', parents: ['base'], changedPaths: ['core/src/lib.rs'] },
		],
		surfaces: [CORE_SURFACE],
		jobResults: [job('core-suite', 'candidate', 'success', 'candidate-run')],
		retainedRecords: [],
	});

	expect(result.covered).toBeFalse();
	expect(result.surfaces[0]?.covered).toBeFalse();
	expect(result.advancedRecords).toEqual([]);
	expect(result.diagnostics).toContain('commit-graph:cycle');
});
