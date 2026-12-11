import { expect, test } from 'bun:test';
import { evaluateCumulativeCertification } from './certification.service.ts';
import { SURFACES } from './certification.script.ts';
import type {
	CertificationJobResult,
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
): ICertificationRecord {
	const sourceRun = `${sha}-run`;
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
