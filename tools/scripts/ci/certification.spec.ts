import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { loadPublishedState, loadReleasePolicy, planRelease } from '../release/engine/planner.service.ts';
import { previewVersionSource, versionFilePathFor, versionFileSource } from '../release/engine/version_files.service.ts';
import { preparedProjectChangelog } from '../release/engine/project-changelog.service.ts';
import { loadRegistryAt } from '../release/engine/registry.helper.ts';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decodeCertificationAudit, decodeCertificationAuditJson, encodeCertificationAudit, evaluateCumulativeCertification } from './certification.service.ts';
import { inspectCertificationAttempt, boundedCommandOutput, compareCertificationTrees, extractAuditArchive, proveReleaseMetadataPaths, readCertificationHistory, reusableSurfaceBases, selectCertificationArtifact, SURFACES } from './certification.script.ts';
import type {
	CertificationJobResult,
	ICertificationCommit,
	ICertificationJobResult,
	ICertificationRecord,
	ICertificationSurface,
} from './certification.service.ts';

test('core and bindings run independently, preserve cancellation and remain aggregate prerequisites', async () => {
	const source = await Bun.file(new URL('../../../.github/workflows/pr.yml', import.meta.url)).text();
	const { jobs } = Bun.YAML.parse(source) as { jobs: Record<string, { if: string; needs: string | string[] }> };
	const bindings = jobs['bindings-tier1'];
	expect(jobs['core-suite']?.needs).toBe('changes');
	expect(bindings?.needs).toBe('changes');
	expect(bindings?.if).toBe(
		"${{ !cancelled() && needs.changes.outputs.bindings == 'true' }}",
	);
	expect(jobs.ci?.needs).toContain('core-suite');
	expect(jobs.ci?.needs).toContain('bindings-tier1');
});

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

test('archive admission rejects empty or oversized compressed audit input before extraction', async () => {
	await expect(extractAuditArchive(new Uint8Array(0))).rejects.toThrow('invalid size');
	await expect(extractAuditArchive(new Uint8Array(4 * 1024 * 1024 + 1))).rejects.toThrow('invalid size');
});

test('certification artifact selection prefers a unique live v2 and falls back only to a unique live exact-attempt v1', () => {
	const v2 = { id: 2, name: 'yampdf-certification-v2-3', expired: false };
	const v1 = { id: 1, name: 'yampdf-certification-v1-3', expired: false };
	expect(selectCertificationArtifact([v2, v1], 3)).toEqual(v2);
	expect(selectCertificationArtifact([{ ...v2, expired: true }, v1], 3)).toEqual(v1);
	expect(selectCertificationArtifact([{ ...v2, name: 'yampdf-certification-v2-2' }, v1], 3)).toEqual(v1);
	expect(selectCertificationArtifact([{ ...v2, expired: true }, { ...v1, expired: true }], 3)).toBeUndefined();
	expect(() => selectCertificationArtifact([v2, { ...v2, id: 3 }, v1], 3)).toThrow(/duplicate live certification artifacts/iu);
	const selected = selectCertificationArtifact([v2, v1], 3);
	expect(selected?.name).toBe('yampdf-certification-v2-3');
});

test('compact certification v3 losslessly interns repeated arrays and retains v1 records', () => {
	const coveredCommits = Array.from({ length: 10_000 }, (_, index) => `${index.toString(16).padStart(40, '0')}`);
	const audit = {
		candidateSha: CANDIDATE_SHA,
		sourceRun: '12345.1',
		covered: true,
		advancedRecords: [{ surface: 'core', sha: CANDIDATE_SHA, sourceRun: '12345.1', coveredCommits, requiredJobNames: ['core-suite'] }],
		surfaces: [{ name: 'core', selected: false, covered: true, changedCommits: coveredCommits, evidence: { record: { coveredCommits } } }],
		diagnostics: [],
	};
	const encoded = encodeCertificationAudit(audit);
	expect(encoded.length).toBeLessThan(JSON.stringify(audit).length / 2);
	expect(decodeCertificationAuditJson(encoded)).toEqual(audit);
	expect(decodeCertificationAudit(audit)).toEqual(audit);
});

test('compact certification v3 accepts a finite expanded graph above the legacy v1 ceiling', () => {
	const coveredCommits = ['a'.repeat(65_000)];
	const audit = {
		candidateSha: CANDIDATE_SHA,
		sourceRun: '12345.1',
		advancedRecords: Array.from({ length: 320 }, (_, index) => ({
			surface: `surface-${index}`,
			sha: CANDIDATE_SHA,
			sourceRun: '12345.1',
			coveredCommits,
		})),
		surfaces: [],
	};
	const expandedBytes = Buffer.byteLength(JSON.stringify(audit));
	const encoded = encodeCertificationAudit(audit);
	expect(expandedBytes).toBeGreaterThan(16 * 1024 * 1024);
	expect(Buffer.byteLength(encoded)).toBeLessThan(2 * 1024 * 1024);
	expect(decodeCertificationAuditJson(encoded)).toEqual(audit);
	const legacy = JSON.stringify({ candidateSha: CANDIDATE_SHA, advancedRecords: [], surfaces: [], diagnostics: ['x'.repeat(16 * 1024 * 1024)] });
	expect(() => decodeCertificationAuditJson(legacy)).toThrow(/decoded size limit/u);
});

test('compact certification v2 rejects unsupported, malformed, tampered, unused and oversized references', () => {
	const audit = { candidateSha: CANDIDATE_SHA, advancedRecords: [{ coveredCommits: ['a'.repeat(600)] }], surfaces: [] };
	const encoded = JSON.parse(encodeCertificationAudit(audit)) as { strings: string[]; arrays: { sha256: string; byteLength: number; indices: number[] }[]; payload: unknown };
	const valid = { version: 2, arrays: encoded.arrays.map(({ sha256, byteLength, indices }) => ({ sha256, byteLength, values: indices.map((index) => encoded.strings[index]!) })), payload: encoded.payload };
	expect(decodeCertificationAudit(valid)).toEqual(audit);
	expect(() => decodeCertificationAudit({ ...valid, version: 4 })).toThrow(/unsupported/iu);
	expect(() => decodeCertificationAudit({ ...valid, arrays: [{ sha256: '0'.repeat(64), byteLength: 1, values: ['wrong'] }] })).toThrow(/hash or length/u);
	const firstEntry = (valid.arrays as { sha256: string; byteLength: number; values: string[] }[])[0]!;
	expect(() => decodeCertificationAudit({
		...valid,
		arrays: [{ ...firstEntry, byteLength: firstEntry.byteLength + 1 }, ...(valid.arrays as unknown[]).slice(1)],
	})).toThrow(/hash or length/u);
	expect(() => decodeCertificationAudit({ ...valid, arrays: [] })).toThrow(/reference is missing/u);
	expect(() => decodeCertificationAuditJson(`${JSON.stringify(valid)}${' '.repeat(2 * 1024 * 1024)}`)).toThrow(/compact input exceeds/u);
	const unusedValues = ['x'];
	const unusedBytes = new TextEncoder().encode(JSON.stringify(unusedValues));
	const unusedHash = createHash('sha256').update(unusedBytes).digest('hex');
	expect(() => decodeCertificationAudit({
		...valid,
		arrays: [...valid.arrays as unknown[], { sha256: unusedHash, byteLength: unusedBytes.byteLength, values: unusedValues }],
	})).toThrow(/unused/u);
	const values = ['a'.repeat(500_000)];
	const bytes = new TextEncoder().encode(JSON.stringify(values));
	const sha256 = createHash('sha256').update(bytes).digest('hex');
	const oversized = {
		version: 2,
		arrays: [{ sha256, byteLength: bytes.byteLength, values }],
		payload: {
			candidateSha: CANDIDATE_SHA,
			advancedRecords: Array.from({ length: 140 }, () => ({ coveredCommits: ['$yampdf-array-v2', sha256] })),
			surfaces: [],
		},
	};
	expect(() => decodeCertificationAudit(oversized)).toThrow(/reconstructed output exceeds/u);
});

test('compact v3 shares overlapping ancestry arrays and rejects invalid indexes', () => {
	const common = Array.from({ length: 11_000 }, (_, index) => index.toString(16).padStart(40, '0'));
	const covers = Array.from({ length: 4 }, (_, index) => [...common, String(index).repeat(40)]);
	const audit = { candidateSha: CANDIDATE_SHA, advancedRecords: Array.from({ length: 24 }, (_, index) => ({ coveredCommits: covers[index % 4] })), surfaces: [] };
	const encoded = encodeCertificationAudit(audit);
	const wire = JSON.parse(encoded);
	expect(wire.version).toBe(3);
	expect(Buffer.byteLength(encoded)).toBeLessThan(1024 * 1024);
	expect(decodeCertificationAuditJson(encoded)).toEqual(audit);
	expect(() => decodeCertificationAudit({ ...wire, arrays: [{ ...wire.arrays[0], indices: [-1] }, ...wire.arrays.slice(1)] })).toThrow(/string reference/u);
	expect(() => decodeCertificationAudit({ ...wire, strings: [...wire.strings, 'unused'] })).toThrow(/unused strings/u);
});

test('compact v3 retains full-history dictionaries above the legacy v2 budget', () => {
	const coveredCommits = Array.from({ length: 13_725 }, (_, index) => index.toString(16).padStart(40, '0'));
	const changedPaths = Array.from({ length: 4_805 }, (_, index) =>
		`docs/delendai/proposals/done/feats/f-${index.toString(16).padStart(8, '0')}-retain-the-exact-candidate-surface-certification.md`);
	const audit = {
		candidateSha: CANDIDATE_SHA,
		advancedRecords: [{ surface: 'docs', coveredCommits }],
		surfaces: [
			{ name: 'docs', changedCommits: [...coveredCommits].reverse(), changedPaths },
			{ name: 'core', evidence: { record: { coveredCommits } } },
		],
	};
	const encoded = encodeCertificationAudit(audit);
	const wire = JSON.parse(encoded);
	expect(wire.version).toBe(3);
	expect(Buffer.byteLength(JSON.stringify(wire.strings))).toBeGreaterThan(1024 * 1024);
	expect(Buffer.byteLength(encoded)).toBeLessThan(2 * 1024 * 1024);
	expect(decodeCertificationAuditJson(encoded)).toEqual(audit);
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

const OFFLINE_PLATFORM_SURFACE: ICertificationSurface = {
	name: 'offlinePlatform',
	pathPatterns: ['core/**'],
	requiredJobNames: ['offline-platform-suite'],
	inheritFromSurface: 'core',
	workflowJobNames: [
		'Offline PDF-only worker (linux-arm64)',
		'Offline PDF-only worker (macos-arm64)',
		'Offline PDF-only worker (windows-x64)',
	],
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

test('release engine specs can inherit runtime coverage through the always-on release gate', async () => {
	const workflow = Bun.YAML.parse(await Bun.file(new URL('../../../.github/workflows/pr.yml', import.meta.url)).text()) as {
		jobs: { gate: { if?: string; steps: { uses?: string }[] }; ci: { needs: string[] } };
	};
	const action = Bun.YAML.parse(await Bun.file(new URL('../../../.github/actions/release-engine-checks/action.yml', import.meta.url)).text()) as {
		runs: { steps: { run?: string }[] };
	};
	expect(workflow.jobs.gate.if).toBeUndefined();
	expect(workflow.jobs.gate.steps).toContainEqual(expect.objectContaining({ uses: './.github/actions/release-engine-checks' }));
	expect(workflow.jobs.ci.needs).toContain('gate');
	expect(action.runs.steps.some(({ run }) => run?.startsWith('bun test tools/scripts/release/engine/tests/ '))).toBeTrue();

	const surfaces = SURFACES.filter(({ name }) => ['core', 'bindings', 'preview'].includes(name));
	const inherited = surfaces.map(surface => record(surface, 'base'));
	const plan = (changedPaths: string[], retainedRecords = inherited) => evaluateCumulativeCertification({
		candidateSha: 'candidate', sourceRun: 'candidate-run', surfaces, retainedRecords, jobResults: [],
		commits: [
			{ sha: 'base', parents: [], changedPaths: [] },
			{ sha: 'candidate', parents: ['base'], changedPaths },
		],
	});
	const specs = ['tools/scripts/release/engine/tests/baseline.spec.ts', 'tools/scripts/release/engine/tests/fixtures/probe.spec.ts'];
	expect(plan(specs).surfaces.every(({ selected, covered }) => !selected && covered)).toBeTrue();
	expect(plan(specs, []).surfaces.every(({ selected, covered }) => selected && !covered)).toBeTrue();
	for (const runtime of ['tools/scripts/release/engine/git.helper.ts', 'tools/scripts/release/engine/tests/runtime.ts', 'product/yampdf/core/src/lib.rs']) {
		expect(plan([...specs, runtime]).surfaces.every(({ selected, covered }) => selected && !covered)).toBeTrue();
	}
});

test('an exact Git release recording retains independently certified runtime coverage', () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-ci-release-recording-'));
	const git = (...args: string[]) => {
		const result = Bun.spawnSync(['git', ...args], { cwd: root });
		if (result.exitCode !== 0) throw new Error(result.stderr.toString());
		return result.stdout.toString().trim();
	};
	const file = join(root, 'releases/state.json');
	const commit = (title: string) => {
		git('add', '.');
		git('commit', '-m', title);
		return git('rev-parse', 'HEAD');
	};
	try {
		git('init', '-b', 'main');
		git('config', 'user.name', 'CI fixture');
		git('config', 'user.email', 'fixture@example.invalid');
		git('config', 'core.hooksPath', '/dev/null');
		git('config', 'commit.gpgsign', 'false');
		mkdirSync(join(root, 'releases'));
		const cargo = join(root, 'Cargo.toml');
		writeFileSync(cargo, '[package]\nversion = "0.17.0"\n');
		writeFileSync(file, JSON.stringify({ versions: { ruby: '0.1.3' } }));
		writeFileSync(join(root, 'package.json'), JSON.stringify({ version: '0.55.0' }));
		writeFileSync(join(root, 'releases/components.json'), JSON.stringify({
			components: {
				core: { path: '.', kind: 'core', dependsOn: [], manifest: 'Cargo.toml' },
				ruby: { path: 'bindings/ruby', kind: 'ruby', tagPrefix: 'ruby/v', dependsOn: ['core'], versionSource: 'ledger', manifest: null, versionField: null },
			},
		}));
		const previous = commit('Previous release');
		git('tag', '-a', 'v0.55.0', '-m', 'previous release');
		git('tag', '-a', 'ruby/v0.1.3', '-m', 'previous component');
		const before = {
			versions: { ruby: '0.1.4' },
			published: { ruby: '0.1.3' },
			lastRelease: { tag: 'v0.55.0', revision: previous, versions: { ruby: '0.1.3' } },
			components: { ruby: { releasedVersion: '0.1.3', releasedCommit: previous, publishedVersion: '0.1.3', adoptedCoreVersion: '0.17.0' } },
			publicationReceipts: { ruby: { version: '0.1.3' } },
		};
		const write = (value: unknown) => writeFileSync(file, JSON.stringify(value));
		write(before);
		writeFileSync(join(root, 'package.json'), JSON.stringify({ version: '0.55.1' }));
		writeFileSync(cargo, '[package]\nversion = "0.17.1"\n');
		const base = commit('Certified release candidate');
		git('tag', '-a', 'v0.55.1', '-m', 'next release');
		git('tag', '-a', 'ruby/v0.1.4', '-m', 'next component');
		const after = structuredClone(before);
		after.lastRelease = { tag: 'v0.55.1', revision: base, versions: { ruby: '0.1.4' } };
		after.components.ruby = { ...before.components.ruby, releasedVersion: '0.1.4', releasedCommit: base, adoptedCoreVersion: '0.17.1' };
		write({ ...after, components: { ruby: { ...after.components.ruby, lastPublishedVersion: '0.1.3' } } });
		const recording = commit('Record the annotated release');

		const surfaces = SURFACES.filter(({ name }) => ['core', 'bindings', 'preview', 'docs'].includes(name));
		const evaluate = (candidateSha: string, jobResults: ICertificationJobResult[] = [], retained = surfaces.map(surface => record(surface, base, 'success', [previous, base]))) =>
			evaluateCumulativeCertification({
				candidateSha, sourceRun: 'fixture-run', commits: readCertificationHistory(candidateSha, root),
				surfaces, retainedRecords: retained, jobResults, changedPathsSince: compareCertificationTrees(candidateSha, root),
				releaseMetadataPaths: proveReleaseMetadataPaths(candidateSha, root),
			});
		const selected = (candidate: string) => evaluate(candidate).surfaces.filter(surface => surface.selected).map(surface => surface.name);
		expect(selected(recording)).toEqual(['docs']);
		expect(evaluate(recording).covered).toBeFalse();
		expect(evaluate(recording, [job('docs-suite', recording, 'success', 'fixture-run')]).covered).toBeTrue();
		expect(evaluate(recording, [], []).surfaces.every(({ selected }) => selected)).toBe(true);
		git('tag', '-d', 'v0.55.1');
		expect(selected(recording)).toEqual(['bindings', 'core', 'docs', 'preview']);
		git('tag', 'v0.55.1', base);
		expect(selected(recording)).toEqual(['bindings', 'core', 'docs', 'preview']);
		git('tag', '-fa', 'v0.55.1', '-m', 'next release', base);
		git('tag', '-d', 'ruby/v0.1.4');
		expect(selected(recording)).toEqual(['bindings', 'core', 'docs', 'preview']);
		git('tag', 'ruby/v0.1.4', base);
		expect(selected(recording)).toEqual(['bindings', 'core', 'docs', 'preview']);
		git('tag', '-fa', 'ruby/v0.1.4', '-m', 'wrong component source', previous);
		expect(selected(recording)).toEqual(['bindings', 'core', 'docs', 'preview']);
		git('tag', '-fa', 'ruby/v0.1.4', '-m', 'next component', base);
		git('checkout', '--detach', base);
		git('tag', '-a', 'v0.55.2', '-m', 'wrong project version', base);
		write({ ...after, lastRelease: { ...after.lastRelease, tag: 'v0.55.2' } });
		expect(selected(commit('Record a release tag that disagrees with its manifest'))).toEqual(['bindings', 'core', 'docs', 'preview']);

		for (const changed of [
			{ ...after, versions: { ruby: '0.1.5' } },
			{ ...after, components: { ruby: { ...after.components.ruby, adoptedCoreVersion: '0.17.2' } } },
			{ ...after, components: { ruby: { ...after.components.ruby, composerTag: '0.1.4' } } },
			{ ...after, publicationReceipts: { ruby: { version: '0.1.4' } } },
			{ ...after, components: { ruby: { ...after.components.ruby, releasedCommit: previous } } },
		]) {
			git('checkout', '--detach', base);
			write(changed);
			expect(selected(commit('Change a runtime or provenance input'))).toEqual(['bindings', 'core', 'docs', 'preview']);
		}
		git('checkout', '--detach', base);
		write({ ...before, versions: { ruby: '0.1.5' } });
		commit('Change a carried version on an intermediate edge');
		write(after);
		expect(selected(commit('Restore carried version while recording'))).toEqual(['bindings', 'core', 'docs', 'preview']);
	} finally { rmSync(root, { recursive: true, force: true }); }
});

test('exact project-only preparation retains only runtime certification', () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-ci-project-preparation-'));
	const git = (...args: string[]) => {
		const result = Bun.spawnSync(['git', ...args], { cwd: root });
		if (result.exitCode !== 0) throw new Error(result.stderr.toString());
		return result.stdout.toString().trim();
	};
	const write = (path: string, value: string | Record<string, unknown>) =>
		writeFileSync(join(root, path), typeof value === 'string' ? value : JSON.stringify(value));
	const commit = (title: string) => {
		git('add', '.');
		git('commit', '-m', title);
		return git('rev-parse', 'HEAD');
	};
	try {
		git('init', '-b', 'main');
		git('config', 'user.name', 'CI fixture');
		git('config', 'user.email', 'fixture@example.invalid');
		git('config', 'core.hooksPath', '/dev/null');
		git('config', 'commit.gpgsign', 'false');
		git('config', 'tag.gpgsign', 'false');
		mkdirSync(join(root, 'releases'));
		const manifest = { name: 'workspace', private: true, version: '0.56.1' };
		const notes = '# Changelog\n\n## [Unreleased]\n\n## [0.56.1] - 2026-12-28\n';

		write('package.json', manifest);
		write('CHANGELOG.md', notes);
		write('releases/components.json', { schemaVersion: 1, components: {} });
		write('releases/policy.json', {
			versioning: { lifecycleStage: 'pre-alpha', projectMinorForFeatures: true },
			propagation: { adoptDependencyAs: 'patch', propagateBreakingToDependents: true },
		});
		const baseline = commit('Publish the previous project version');
		git('tag', '-a', 'v0.56.1', baseline, '-m', 'Previous project release');
		write('releases/state.json', { versions: {}, lastRelease: { revision: baseline, stage: 'pre-alpha' } });
		mkdirSync(join(root, 'tools/scripts/package'), { recursive: true });
		write('tools/scripts/package/release-fixture.ts', '// Release verification');
		const base = commit('feat(release): Shorten release verification');
		const registry = loadRegistryAt(base, root)!;
		const plan = planRelease(registry, loadPublishedState(root, base), baseline, base, loadReleasePolicy(root, base), root);
		expect(plan.project.nextVersion).toBe('0.57.0');
		const generated = preparedProjectChangelog(notes, plan, registry, '2026-12-29', root);
		write('package.json', { ...manifest, version: '0.57.0' });
		write('CHANGELOG.md', generated);
		const prepared = commit('chore(release): Prepare the project');
		const surfaces = SURFACES.filter(({ name }) => name !== 'offlinePlatform');
		const retainedRecords = surfaces.map(surface => record(surface, base, 'success', [baseline, base]));
		const evaluate = (candidateSha: string, retained = retainedRecords) => evaluateCumulativeCertification({
			candidateSha, sourceRun: 'fixture-run', commits: readCertificationHistory(candidateSha, root),
			surfaces, retainedRecords: retained, jobResults: [], changedPathsSince: compareCertificationTrees(candidateSha, root),
			releaseMetadataPaths: proveReleaseMetadataPaths(candidateSha, root),
		});
		const selected = (candidate: string) => evaluate(candidate).surfaces.filter(surface => surface.selected).map(surface => surface.name);
		const all = ['bindings', 'core', 'docs', 'mcp', 'preview'];
		expect(selected(prepared)).toEqual(['docs', 'mcp']);
		expect(evaluate(prepared, []).surfaces.every(surface => surface.selected)).toBe(true);

		for (const [label, changes] of [
			['Wrong generated notes', { 'CHANGELOG.md': generated.replace('- Shorten release verification', '- An unrelated change') }],
			['Unplanned bump', { 'package.json': { ...manifest, version: '0.58.0' }, 'CHANGELOG.md': generated.replace('0.57.0', '0.58.0') }],
			['Public root', { 'package.json': { ...manifest, version: '0.57.0', private: false } }],
			['Different dependencies', { 'package.json': { ...manifest, version: '0.57.0', dependencies: { 'fixture-dependency': '1.0.0' } } }],
			['Changed component ledger', { 'releases/state.json': { versions: { preview: '0.10.8' }, lastRelease: { revision: baseline, stage: 'pre-alpha' } } }],
			['Changed lockfile', { 'bun.lock': 'changed lockfile' }],
			['Unrelated content', { 'unrelated.txt': 'added alongside release metadata' }],
		] as [string, Record<string, string | Record<string, unknown>>][]) {
			git('reset', '--hard', base);
			write('package.json', { ...manifest, version: '0.57.0' });
			write('CHANGELOG.md', generated);
			for (const [path, value] of Object.entries(changes)) write(path, value);
			expect(selected(commit(label))).toEqual(all);
		}

		git('reset', '--hard', prepared);
		write('package.json', manifest);
		write('CHANGELOG.md', notes);
		const rollback = commit('Roll back release preparation');
		expect(selected(rollback)).toEqual(all);
		const tree = git('rev-parse', `${base}^{tree}`);
		const merge = git('commit-tree', tree, '-p', base, '-p', prepared, '-m', 'Discard preparation during merge');
		expect(selected(merge)).toEqual(all);

		git('tag', '-d', 'v0.56.1');
		expect(selected(prepared)).toEqual(all);
	} finally {
		rmSync(root, { force: true, recursive: true });
	}
});

test('site application patch metadata preserves runtime evidence and still requires Docs and MCP', () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-ci-site-metadata-'));
	const git = (...args: string[]) => {
		const result = Bun.spawnSync(['git', ...args], { cwd: root });
		if (result.exitCode !== 0) throw new Error(result.stderr.toString());
		return result.stdout.toString().trim();
	};
	const constant = join(root, versionFilePathFor('preview', 'apps/preview')!);
	const writeMetadata = (project: string, downloads: string, abiVersion = 0, preview = '0.11.17', docs = '0.1.18', mcp = '0.1.7') => {
		const versions = { downloads, benchmarks: '0.1.8', docs, preview, 'external-mcp': mcp, core: '0.17.3' };
		const components = Object.fromEntries(Object.entries(versions).map(([component, version]) => [component, {
			component, version, path: 'apps/' + component, registry: null, title: component,
			coreVersion: null, coreVersionRange: null, contractVersions: [0], workerProtocolVersions: [0], abiVersions: [0],
		}]));
		mkdirSync(join(root, 'apps/preview/src/server'), { recursive: true });
		writeFileSync(constant, versionFileSource(components.preview!));
		writeFileSync(join(root, 'package.json'), JSON.stringify({ version: project, scripts: { validate: 'bun validate' } }));
		writeFileSync(join(root, 'releases/state.json'), JSON.stringify({ versions, lastRelease: { tag: 'v0.50.1' } }));
		writeFileSync(join(root, 'releases/compatibility.json'), JSON.stringify({ abiVersion, components }));
	};
	const commit = (title: string) => {
		git('add', '.');
		git('commit', '-m', title);
		return git('rev-parse', 'HEAD');
	};
	try {
		git('init', '-b', 'main');
		git('config', 'user.name', 'CI fixture');
		git('config', 'user.email', 'fixture@example.invalid');
		git('config', 'core.hooksPath', '/dev/null');
		git('config', 'commit.gpgsign', 'false');
		mkdirSync(join(root, 'releases'));
		writeMetadata('0.50.1', '0.1.18');
		const base = commit('Certified baseline');
		const surfaces = SURFACES.filter(({ name }) => name !== 'offlinePlatform');
		const retainedRecords = surfaces.map(surface => record(surface, base));
		const evaluate = (candidateSha: string, jobResults: ICertificationJobResult[] = [], retained = retainedRecords) =>
			evaluateCumulativeCertification({
				candidateSha, sourceRun: 'fixture-run', commits: readCertificationHistory(candidateSha, root),
				surfaces, retainedRecords: retained, jobResults, changedPathsSince: compareCertificationTrees(candidateSha, root),
				releaseMetadataPaths: proveReleaseMetadataPaths(candidateSha, root),
			});
		const selected = (candidate: string) => evaluate(candidate).surfaces.filter(surface => surface.selected).map(surface => surface.name);
		mkdirSync(join(root, 'apps/downloads/src'), { recursive: true });
		writeFileSync(join(root, 'apps/downloads/src/view.tsx'), '// public archive details');
		expect(selected(commit('Change Downloads independently of version metadata'))).toEqual(['docs']);
		writeMetadata('0.50.2', '0.1.19');
		const patch = commit('Version the Docs application');
		const selection = evaluate(patch);
		expect(selected(patch)).toEqual(['docs', 'mcp']);
		expect(selection.covered).toBeFalse();
		for (const surface of selection.surfaces.filter(({ selected }) => !selected)) {
			expect(surface).toMatchObject({ covered: true, retainedSha: base });
			expect(surface.reasons).toContain('release-metadata-proven');
			expect(surface.changedPaths).toContain('package.json');
		}
		expect(evaluate(patch, [], []).surfaces.every(({ selected }) => selected)).toBe(true);
		const required = [job('docs-suite', patch, 'success', 'fixture-run'), job('mcp-suite', patch, 'success', 'fixture-run')];
		const final = evaluate(patch, required);
		expect(final.covered).toBeTrue();
		expect(final.surfaces.map(({ selected }) => selected)).toEqual(selection.surfaces.map(({ selected }) => selected));
		expect(evaluate(patch, required.slice(0, 1)).covered).toBeFalse();

		writeMetadata('0.51.0', '0.1.20', 0, '0.11.18', '0.1.19', '0.1.8');
		const minor = commit('Prepare a Pages release with the generated Preview constant');
		expect(selected(minor)).toEqual(['docs', 'mcp']);
		expect(evaluate(minor, [], []).surfaces.every(({ selected }) => selected)).toBeTrue();
		expect(evaluate(minor, ['docs-suite', 'mcp-suite'].map(name => job(name, minor, 'success', 'fixture-run'))).covered).toBeTrue();

		writeFileSync(constant, previewVersionSource({ version: '0.11.19' }));
		expect(selected(commit('Generate a valid constant for the wrong ledger version'))).toContain('preview');
		git('checkout', '--detach', minor);
		git('update-index', '--chmod=+x', 'apps/preview/src/server/version.constant.ts');
		git('commit', '-m', 'Make the generated file executable');
		git('restore', '--worktree', 'apps/preview/src/server/version.constant.ts');
		expect(selected(git('rev-parse', 'HEAD'))).toContain('preview');
		git('checkout', '--detach', minor);
		writeMetadata('0.52.0', '0.1.21', 0, '0.12.0', '0.1.19', '0.1.8');
		expect(selected(commit('Bump the Preview minor outside the application patch policy'))).toContain('preview');
		git('checkout', '--detach', minor);
		writeFileSync(constant, 'export const PREVIEW_VERSION = "0.11.18";\nconsole.log(1);');
		expect(selected(commit('Change executable source after preparation'))).toContain('preview');
		writeMetadata('0.51.0', '0.1.20', 0, '0.11.18', '0.1.19', '0.1.8');
		expect(selected(commit('Restore the generated constant'))).toContain('preview');
		git('checkout', '--detach', minor);
		writeFileSync(join(root, 'apps/preview/src/server/runtime.ts'), '// functional change');
		expect(selected(commit('Change real Preview code'))).toContain('preview');

		git('checkout', '--detach', patch);
		writeMetadata('0.50.3', '0.1.20', 1);
		const changedAbi = commit('Change ABI in the release metadata');
		expect(selected(changedAbi)).toEqual(['bindings', 'core', 'docs', 'mcp', 'preview']);
		writeMetadata('0.50.4', '0.1.21');
		const restoredAbi = commit('Revert the ABI change');
		expect(selected(restoredAbi)).toEqual(['bindings', 'core', 'docs', 'mcp', 'preview']);

		git('checkout', '--detach', patch);
		writeFileSync(join(root, 'releases/state.json'), '{');
		const malformed = commit('Break the ledger');
		expect(selected(malformed)).toEqual(['bindings', 'core', 'docs', 'mcp', 'preview']);

		git('checkout', '--detach', patch);
		mkdirSync(join(root, 'product/yampdf/core'), { recursive: true });
		writeFileSync(join(root, 'product/yampdf/core/worker.rs'), '// production change');
		const runtime = commit('Change the native runtime');
		expect(selected(runtime)).toContain('core');
		expect(selected(runtime)).toContain('bindings');
		expect(selected(runtime)).toContain('preview');

		git('checkout', '--detach', patch);
		writeMetadata('0.50.1', '0.1.18');
		commit('Roll back the published application versions');
		writeMetadata('0.50.3', '0.1.20');
		expect(selected(commit('Prepare after the rollback'))).toEqual(['bindings', 'core', 'docs', 'mcp', 'preview']);
	} finally {
		rmSync(root, { force: true, recursive: true });
	}
});

test('a fast-forward-equivalent promotion introduces no extra changes and needs real ancestor coverage', () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-ci-promotion-'));
	const git = (...args: string[]) => {
		const result = Bun.spawnSync(['git', ...args], { cwd: root });
		if (result.exitCode !== 0) throw new Error(result.stderr.toString());
		return result.stdout.toString().trim();
	};
	try {
		git('init', '-b', 'main');
		git('config', 'user.name', 'CI fixture');
		git('config', 'user.email', 'fixture@example.invalid');
		git('config', 'core.hooksPath', '/dev/null');
		git('config', 'commit.gpgsign', 'false');
		git('commit', '--allow-empty', '-m', 'Initial main');
		const base = git('rev-parse', 'HEAD');
		mkdirSync(join(root, 'core'));
		writeFileSync(join(root, 'core/worker.rs'), '// tested source\n');
		git('add', 'core/worker.rs');
		git('commit', '-m', 'Develop source change');
		const head = git('rev-parse', 'HEAD');
		const headTree = git('rev-parse', `${head}^{tree}`);
		const candidate = git('commit-tree', headTree, '-p', base, '-p', head, '-m', 'Protected promotion');
		const commits = readCertificationHistory(candidate, root);
		expect(commits.find(({ sha }) => sha === candidate)).toMatchObject({ parents: [base, head], changedPaths: [] });
		expect(commits.find(({ sha }) => sha === head)?.changedPaths).toEqual(['core/worker.rs']);

		const input = { candidateSha: candidate, sourceRun: 'promotion-run', commits, surfaces: [CORE_SURFACE], jobResults: [] };
		const inherited = evaluateCumulativeCertification({
			...input, retainedRecords: [record(CORE_SURFACE, head, 'success', [base, head])],
		});
		expect(inherited).toMatchObject({ candidateSha: candidate, covered: true, advancedRecords: [] });
		expect(inherited.surfaces[0]).toMatchObject({ selected: false, retainedSha: head });
		const missing = evaluateCumulativeCertification({
			...input, retainedRecords: [record(CORE_SURFACE, base)],
		});
		expect(missing.covered).toBeFalse();
		expect(missing.surfaces[0]).toMatchObject({ selected: true, changedPaths: ['core/worker.rs'] });

		writeFileSync(join(root, 'core/worker.rs'), '// new code in the merge result\n');
		git('add', 'core/worker.rs');
		const edited = git('commit-tree', git('write-tree'), '-p', base, '-p', head, '-m', 'Edited merge');
		expect(readCertificationHistory(edited, root).find(({ sha }) => sha === edited)?.changedPaths).toEqual(['core/worker.rs']);

		const divergent = git('commit-tree', git('rev-parse', `${base}^{tree}`), '-p', base, '-m', 'Independent main commit');
		const realMerge = git('commit-tree', headTree, '-p', divergent, '-p', head, '-m', 'Merge of diverged parents');
		expect(readCertificationHistory(realMerge, root).find(({ sha }) => sha === realMerge)?.changedPaths).toEqual([]);
		expect(compareCertificationTrees(realMerge, root)(head)).toEqual([]);
		const rollback = git('commit-tree', git('rev-parse', `${base}^{tree}`), '-p', divergent, '-p', head, '-m', 'Retain the older parent tree');
		const rollbackHistory = readCertificationHistory(rollback, root);
		expect(rollbackHistory.find(({ sha }) => sha === rollback)?.changedPaths).toEqual([]);
		const endpoint = compareCertificationTrees(rollback, root);
		expect(endpoint(head)).toEqual(['core/worker.rs']);
		const rollbackVerdict = evaluateCumulativeCertification({
			candidateSha: rollback, sourceRun: 'rollback-run', commits: rollbackHistory, changedPathsSince: endpoint,
			surfaces: [CORE_SURFACE], jobResults: [], retainedRecords: [record(CORE_SURFACE, head, 'success', [base, head])],
		});
		expect(rollbackVerdict.surfaces[0]).toMatchObject({ selected: true, covered: false, changedPaths: ['core/worker.rs'] });
	} finally {
		rmSync(root, { force: true, recursive: true });
	}
});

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

test('a proposal-only merge excludes unpublished review paths but retains full ancestry', () => {
	const commits: ICertificationCommit[] = [
		{ sha: 'baseline', parents: [], changedPaths: [] },
		{ sha: 'review', parents: ['baseline'], changedPaths: ['core/draft.rs'] },
		{ sha: 'integrated', parents: ['baseline', 'review'], changedPaths: ['docs/delendai/proposals/review/change.md'] },
		{ sha: 'promotion', parents: ['baseline', 'integrated'], changedPaths: [] },
	];
	const result = evaluateCumulativeCertification({
		candidateSha: 'promotion', sourceRun: 'promotion-run', commits, surfaces: [CORE_SURFACE], jobResults: [],
		retainedRecords: [record(CORE_SURFACE, 'baseline')],
	});

	expect(result).toMatchObject({ candidateSha: 'promotion', covered: true, advancedRecords: [] });
	expect(result.surfaces[0]).toMatchObject({
		selected: false, retainedSha: 'baseline',
		changedCommits: ['review', 'integrated', 'promotion'],
		changedPaths: ['docs/delendai/proposals/review/change.md'],
	});
});

test('later product integration and first-parent reversions still select functional CI', () => {
	const commits: ICertificationCommit[] = [
		{ sha: 'baseline', parents: [], changedPaths: [] },
		{ sha: 'review', parents: ['baseline'], changedPaths: ['core/draft.rs'] },
		{ sha: 'integrated', parents: ['baseline', 'review'], changedPaths: ['docs/delendai/proposals/review/change.md'] },
		{ sha: 'followup', parents: ['review'], changedPaths: ['apps/preview/feature.ts'] },
		{ sha: 'product', parents: ['integrated', 'followup'], changedPaths: ['apps/preview/feature.ts'] },
		{ sha: 'change', parents: ['integrated'], changedPaths: ['core/worker.rs'] },
		{ sha: 'revert', parents: ['change'], changedPaths: ['core/worker.rs'] },
	];
	for (const [candidateSha, path] of [['product', 'core/draft.rs'], ['revert', 'core/worker.rs']] as const) {
		const result = evaluateCumulativeCertification({
			candidateSha, sourceRun: 'candidate-run', commits, surfaces: [CORE_SURFACE], jobResults: [],
			retainedRecords: [record(CORE_SURFACE, 'baseline')],
		});
		expect(result.covered).toBeFalse();
		expect(result.surfaces[0]?.selected).toBeTrue();
		expect(result.surfaces[0]?.changedPaths).toContain(path);
	}
});

test('does not prune uncertain merges or a retained baseline on a review side branch', () => {
	const prefix: ICertificationCommit[] = [
		{ sha: 'root', parents: [], changedPaths: [] },
		{ sha: 'main', parents: ['root'], changedPaths: [] },
		{ sha: 'side-base', parents: ['root'], changedPaths: [] },
		{ sha: 'side-code', parents: ['side-base'], changedPaths: ['core/draft.rs'] },
	];
	for (const [retainedSha, changedPaths] of [
		['side-base', ['docs/delendai/proposals/review/change.md']],
		['main', []],
		['main', ['docs/delendai/proposals/review/helper.js']],
		['main', ['docs/delendai/proposals/review/change.md', 'apps/preview/setup.ts']],
	] as const) {
		const result = evaluateCumulativeCertification({
			candidateSha: 'merge', sourceRun: 'candidate-run',
			commits: [...prefix, { sha: 'merge', parents: ['main', 'side-code'], changedPaths }],
			surfaces: [CORE_SURFACE], jobResults: [],
			retainedRecords: [record(CORE_SURFACE, retainedSha, 'success', ['root', retainedSha])],
		});
		expect(result.covered).toBeFalse();
		expect(result.surfaces[0]).toMatchObject({ selected: true, retainedSha });
		expect(result.surfaces[0]?.changedPaths).toContain('core/draft.rs');
	}
});

const PLATFORM_RUN_SHA = 'd'.repeat(40);
const PLATFORM_CANDIDATE_SHA = 'e'.repeat(40);
const PLATFORM_RUN = {
	id: 48832855678,
	run_attempt: 2,
	head_sha: PLATFORM_RUN_SHA,
	head_branch: 'develop',
	event: 'push',
	status: 'completed',
	conclusion: 'success',
} as const;
const PLATFORM_COMMITS: ICertificationCommit[] = [
	{ sha: BASE_SHA, parents: [], changedPaths: [] },
	{ sha: PLATFORM_RUN_SHA, parents: [BASE_SHA], changedPaths: ['core/src/pdf/worker.rs'] },
	{ sha: PLATFORM_CANDIDATE_SHA, parents: [PLATFORM_RUN_SHA], changedPaths: ['docs/quality.md'] },
];
const PLATFORM_JOB_NAMES = OFFLINE_PLATFORM_SURFACE.workflowJobNames!;
const PLATFORM_RUN_JOBS = [
	...['changes', 'gate', 'core-suite'].map((name) => ({
		name, sha: PLATFORM_RUN_SHA, head_sha: PLATFORM_RUN_SHA,
		run_id: PLATFORM_RUN.id, run_attempt: PLATFORM_RUN.run_attempt, conclusion: 'success',
	})),
	...PLATFORM_JOB_NAMES.map((name) => ({
		name, sha: PLATFORM_RUN_SHA, head_sha: PLATFORM_RUN_SHA,
		run_id: PLATFORM_RUN.id, run_attempt: PLATFORM_RUN.run_attempt, conclusion: 'success',
	})),
];

test('docs-only descendants inherit offline-platform applicability without dispatching a matrix', () => {
	const result = evaluateCumulativeCertification({
		candidateSha: 'docs',
		sourceRun: 'docs-run',
		commits: [
			{ sha: 'core-base', parents: [], changedPaths: [] },
			{ sha: 'docs', parents: ['core-base'], changedPaths: ['docs/quality.md'] },
		],
		surfaces: [CORE_SURFACE, OFFLINE_PLATFORM_SURFACE],
		jobResults: [job('offline-platform-suite', 'docs', 'skipped', 'docs-run')],
		retainedRecords: [record(CORE_SURFACE, 'core-base')],
	});

	const offline = result.surfaces.find(({ name }) => name === 'offlinePlatform');
	expect(offline?.selected).toBeFalse();
	expect(offline?.covered).toBeTrue();
	expect(offline?.retainedSha).toBe('core-base');
	expect(offline?.reasons).toContain('inherited-baseline:core');
	expect(result.covered).toBeTrue();
	expect(result.advancedRecords).toEqual([]);
});

test('applicable offline-platform coverage requires the exact native matrix result', () => {
	for (const resultValue of ['missing', 'failure', 'cancelled', 'skipped'] as const) {
		const jobResults = resultValue === 'missing'
			? [job('core-suite', 'candidate', 'success', 'candidate-run')]
			: [
				job('core-suite', 'candidate', 'success', 'candidate-run'),
				job('offline-platform-suite', 'candidate', resultValue, 'candidate-run'),
			];
		const result = evaluateCumulativeCertification({
			candidateSha: 'candidate',
			sourceRun: 'candidate-run',
			commits: [
				{ sha: 'core-base', parents: [], changedPaths: [] },
				{ sha: 'candidate', parents: ['core-base'], changedPaths: ['core/engine.rs'] },
			],
			surfaces: [CORE_SURFACE, OFFLINE_PLATFORM_SURFACE],
			jobResults,
			retainedRecords: [record(CORE_SURFACE, 'core-base')],
		});

		const offline = result.surfaces.find(({ name }) => name === 'offlinePlatform');
		expect(offline?.selected).toBeTrue();
		expect(offline?.covered).toBeFalse();
		expect(result.covered).toBeFalse();
	}
});

test('reuses an offline-platform receipt only when all three exact matrix jobs match its run', () => {
	const sourceRun = `${PLATFORM_RUN.id}.${PLATFORM_RUN.run_attempt}`;
	const audit = {
		candidateSha: PLATFORM_RUN_SHA,
		sourceRun,
		advancedRecords: [
			record(CORE_SURFACE, PLATFORM_RUN_SHA, 'success', [BASE_SHA, PLATFORM_RUN_SHA], sourceRun),
			record(OFFLINE_PLATFORM_SURFACE, PLATFORM_RUN_SHA, 'success', [BASE_SHA, PLATFORM_RUN_SHA], sourceRun),
		],
		surfaces: [{ name: 'offlinePlatform', selected: true, covered: true }],
	};
	const select = (
		jobs: Parameters<typeof reusableSurfaceBases>[1],
		proof = audit,
	) => reusableSurfaceBases(
		PLATFORM_RUN, jobs, proof, PLATFORM_CANDIDATE_SHA, PLATFORM_COMMITS,
		[CORE_SURFACE, OFFLINE_PLATFORM_SURFACE], 'develop',
	);
	expect(select(PLATFORM_RUN_JOBS)).toContainEqual({ name: 'offlinePlatform', sha: PLATFORM_RUN_SHA, sourceRun });
	for (const index of [3, 4, 5]) {
		expect(select(PLATFORM_RUN_JOBS.filter((_, jobIndex) => jobIndex !== index))
			.some(({ name }) => name === 'offlinePlatform')).toBeFalse();
	}
	expect(select(PLATFORM_RUN_JOBS.map((job, index) => index === 4 ? { ...job, run_attempt: 1 } : job))
		.some(({ name }) => name === 'offlinePlatform')).toBeFalse();
	expect(select(PLATFORM_RUN_JOBS.map((job, index) => index === 3 ? { ...job, head_sha: BASE_SHA } : job))
		.some(({ name }) => name === 'offlinePlatform')).toBeFalse();
	expect(select(PLATFORM_RUN_JOBS.map((job, index) => index === 3 ? { ...job, run_id: PLATFORM_RUN.id + 1 } : job))
		.some(({ name }) => name === 'offlinePlatform')).toBeFalse();
	expect(select(PLATFORM_RUN_JOBS, { ...audit, candidateSha: PLATFORM_CANDIDATE_SHA })
		.some(({ name }) => name === 'offlinePlatform')).toBeFalse();
	expect(select(PLATFORM_RUN_JOBS.map((job, index) => index === 5 ? { ...job, conclusion: 'failure' } : job))
		.some(({ name }) => name === 'offlinePlatform')).toBeFalse();
});

test('an unverified platform attempt cannot advance its inherited core applicability baseline', () => {
	const failedRun = { ...PLATFORM_RUN, conclusion: 'failure' as const };
	const sourceRun = `${failedRun.id}.${failedRun.run_attempt}`;
	const failedJobs = PLATFORM_RUN_JOBS.map((job, index) => index === 5
		? { ...job, conclusion: 'failure' }
		: job);
	const failedAudit = {
		candidateSha: PLATFORM_RUN_SHA,
		sourceRun,
		advancedRecords: [record(CORE_SURFACE, PLATFORM_RUN_SHA, 'success', [BASE_SHA, PLATFORM_RUN_SHA], sourceRun)],
		surfaces: [{ name: 'offlinePlatform', selected: true, covered: false }],
	};
	const bases = reusableSurfaceBases(
		failedRun, failedJobs, failedAudit, PLATFORM_CANDIDATE_SHA, PLATFORM_COMMITS,
		[CORE_SURFACE, OFFLINE_PLATFORM_SURFACE], 'develop',
	);
	expect(bases).toEqual([]);
	const docs = evaluateCumulativeCertification({
		candidateSha: PLATFORM_CANDIDATE_SHA,
		sourceRun: 'docs-run',
		commits: PLATFORM_COMMITS,
		surfaces: [CORE_SURFACE, OFFLINE_PLATFORM_SURFACE],
		jobResults: [job('core-suite', PLATFORM_CANDIDATE_SHA, 'skipped', 'docs-run'),
			job('offline-platform-suite', PLATFORM_CANDIDATE_SHA, 'skipped', 'docs-run')],
		retainedRecords: [record(CORE_SURFACE, BASE_SHA, 'success', [BASE_SHA], 'older-core-run')],
	});
	expect(docs.surfaces.find(({ name }) => name === 'offlinePlatform')?.selected).toBeTrue();
	expect(docs.surfaces.find(({ name }) => name === 'offlinePlatform')?.covered).toBeFalse();
	expect(docs.covered).toBeFalse();
});

test('successful offline-platform coverage is recorded and inherited on later docs-only commits', () => {
	const first = evaluateCumulativeCertification({
		candidateSha: 'portable',
		sourceRun: 'portable-run',
		commits: [
			{ sha: 'core-base', parents: [], changedPaths: [] },
			{ sha: 'portable', parents: ['core-base'], changedPaths: ['core/engine.rs'] },
		],
		surfaces: [CORE_SURFACE, OFFLINE_PLATFORM_SURFACE],
		jobResults: [
			job('core-suite', 'portable', 'success', 'portable-run'),
			job('offline-platform-suite', 'portable', 'success', 'portable-run'),
		],
		retainedRecords: [record(CORE_SURFACE, 'core-base')],
	});
	const offlineRecord = first.advancedRecords.find(({ surface }) => surface === 'offlinePlatform');
	expect(offlineRecord?.requiredJobNames).toEqual(['offline-platform-suite']);
	expect(first.covered).toBeTrue();

	const later = evaluateCumulativeCertification({
		candidateSha: 'docs',
		sourceRun: 'docs-run',
		commits: [
			{ sha: 'core-base', parents: [], changedPaths: [] },
			{ sha: 'portable', parents: ['core-base'], changedPaths: ['core/engine.rs'] },
			{ sha: 'docs', parents: ['portable'], changedPaths: ['docs/quality.md'] },
		],
		surfaces: [CORE_SURFACE, OFFLINE_PLATFORM_SURFACE],
		jobResults: [],
		retainedRecords: [
			record(CORE_SURFACE, 'portable', 'success', ['core-base', 'portable']),
			offlineRecord,
		],
	});
	const inherited = later.surfaces.find(({ name }) => name === 'offlinePlatform');
	expect(inherited?.selected).toBeFalse();
	expect(inherited?.covered).toBeTrue();
	expect(inherited?.retainedSha).toBe('portable');
	expect(later.covered).toBeTrue();
});

const ALL_BASELINES = SURFACES.map((surface) => record(surface, 'base'));

test.each([
	['apps/docs/src/styles/base.scss', ['docs']],
	['apps/benchmarks/src/client/studio.ui.tsx', ['docs']],
	['tools/scripts/benchmark/run.script.ts', ['docs']],
	['tools/scripts/benchmark-artifacts/provenance.service.ts', ['docs']],
	['fixtures/benchmarks/render-documents.json', ['docs']],
	['.github/workflows/benchmarks.yml', ['docs']],
	['tools/scripts/unknown-future-input.ts', ['bindings', 'core', 'preview']],
	['tools/scripts/package/npm-worker-input.service.ts', ['bindings', 'core', 'preview']],
	['.github/workflows/preview-sdk-proof.yml', ['bindings', 'core', 'preview']],
	['libs/benchmark-contract/artifacts/verify.service.ts', ['docs']],
	['apps/docs/tests/shell-handoff.spec.ts', ['docs']],
	['.github/actions/build-docs/action.yml', ['docs']],
	['.github/actions/prepare-image-corpus/action.yml', ['docs', 'preview']],
	['tools/scripts/fixtures/jpeg-source.service.ts', ['bindings', 'core', 'docs', 'preview']],
	['.github/actions/release-engine-checks/action.yml', []],
	['.github/workflows/pr.yml', ['bindings', 'core', 'docs', 'mcp', 'offlinePlatform', 'preview']],
	['.github/actions/build-toolbox/action.yml', ['bindings', 'core', 'docs', 'preview']],
	['docs/planning/support-matrix.json', ['docs']],
	['libs/package-downloads/downloads-cli.service.ts', ['docs']],
	['libs/package-downloads/downloads.registry.ts', ['docs', 'mcp']],
	['releases/compatibility.json', ['bindings', 'core', 'docs', 'mcp', 'preview']],
	['apps/runner/src/host.service.ts', ['bindings']],
	['apps/runner/tests/host.spec.ts', ['bindings']],
	['composer.json', ['bindings']],
	['tools/scripts/package/composer-root-compatibility.spec.ts', ['bindings', 'core', 'preview']],
	['.github/workflows/php-runtime-matrix.yml', ['bindings']],
	['.github/actions/verify-native-windows-cache/action.yml', ['offlinePlatform']],
	['tools/scripts/package/php-runtime-matrix.script.ts', ['bindings']],
	['tools/scripts/package/php-runtime-matrix.spec.ts', ['bindings']],
	['apps/preview/CHANGELOG.md', []],
	['apps/docs/CHANGELOG.md', []],
	['apps/benchmarks/CHANGELOG.md', []],
	['apps/downloads/CHANGELOG.md', []],
	['apps/preview/src/CHANGELOG.md', ['docs', 'preview']],
	['apps/docs/tests/fixtures/CHANGELOG.md', ['docs']],
	['apps/benchmarks/src/CHANGELOG.md', ['docs']],
	['apps/downloads/docs/CHANGELOG.md', ['docs']],
	['apps/preview/package.json', ['preview']],
	['apps/docs/package.json', ['docs']],
	['apps/benchmarks/package.json', ['docs']],
	['apps/downloads/package.json', ['docs']],
	['apps/runner/CHANGELOG.md', []],
	['product/yampdf/core/CHANGELOG.md', ['docs']],
	['product/yampdf/core/tests/CHANGELOG.md', ['bindings', 'core', 'docs', 'offlinePlatform', 'preview']],
	['apps/external-mcp/src/server.script.ts', ['mcp']],
	['apps/external-mcp/tests/mcp.spec.ts', ['mcp']],
	['apps/external-mcp/README.md', []],
	['libs/native/platform-package.service.ts', ['bindings', 'preview']],
	['libs/native/java-toolchain.helper.ts', ['bindings', 'core', 'mcp', 'preview']],
	['libs/native/java-toolchain.helper.spec.ts', ['bindings', 'core', 'preview']],
	['libs/native/chrome-toolchain.helper.ts', ['bindings', 'core', 'docs', 'preview']],
	['libs/native/native.helper.ts', ['bindings', 'core', 'preview']],
	['libs/native/qpdf.helper.ts', ['bindings', 'core', 'preview']],
	['libs/native/worker.helper.ts', ['bindings', 'core', 'preview']],
	['assets/languages/python.svg', ['docs', 'preview']],
	['libs/app-shell/_brand.scss', ['docs', 'preview']],
	['libs/app-shell/app-header.component.tsx', ['docs', 'preview']],
	['libs/app-shell/tests/navigation.spec.ts', ['docs']],
	['libs/capabilities/capability-compiler.service.ts', ['docs', 'mcp', 'preview']],
	['libs/capabilities/preview-link-preferences.constant.ts', ['docs', 'preview']],
	['libs/capabilities/operation-field-metadata.service.spec.ts', []],
	['libs/native/docs/resolver.md', []],
	['docs/quality.md', []],
])('%s selects only its certification consumers', (changedPath, expected) => {
	const result = evaluateCumulativeCertification({
		candidateSha: 'candidate',
		sourceRun: 'candidate-run',
		commits: [
			{ sha: 'base', parents: [], changedPaths: [] },
			{ sha: 'candidate', parents: ['base'], changedPaths: [changedPath] },
		],
		surfaces: SURFACES,
		jobResults: [],
		retainedRecords: ALL_BASELINES,
	});
	expect(result.surfaces.filter(({ selected }) => selected).map(({ name }) => name)).toEqual(expected);
	expect(result.covered).toBe(expected.length === 0);
});

test('application notes retain exact ancestor evidence without masking earlier shipped changes', () => {
	const notes = [
		'CHANGELOG.md', 'apps/preview/CHANGELOG.md', 'apps/docs/CHANGELOG.md',
		'apps/benchmarks/CHANGELOG.md', 'apps/downloads/CHANGELOG.md', 'docs/delendai/proposals/review/example.md',
	];
	const changedSource = 'apps/preview/src/client/app.ui.ts';
	const plan = (earlierPaths: string[], retainedRecords: readonly ICertificationRecord[]) => evaluateCumulativeCertification({
		candidateSha: 'candidate',
		sourceRun: 'candidate-run',
		surfaces: SURFACES,
		retainedRecords,
		jobResults: [],
		commits: [
			{ sha: 'base', parents: [], changedPaths: [] },
			{ sha: 'previous', parents: ['base'], changedPaths: earlierPaths },
			{ sha: 'candidate', parents: ['previous'], changedPaths: notes },
		],
		changedPathsSince: () => [...earlierPaths, ...notes],
	});
	const browserSurfaces = (result: ReturnType<typeof plan>) => result.surfaces.filter(({ name }) => name === 'docs' || name === 'preview');

	const inherited = plan([], ALL_BASELINES);
	expect(inherited).toMatchObject({ candidateSha: 'candidate', covered: true, advancedRecords: [] });
	for (const surface of browserSurfaces(inherited)) {
		expect(surface).toMatchObject({
			selected: false, covered: true, retainedSha: 'base',
			changedCommits: ['previous', 'candidate'],
			evidence: { kind: 'inherited', candidateSha: 'candidate', certifiedSha: 'base', sourceRun: 'base-run' },
		});
		expect(surface.changedPaths).toEqual([...notes].sort());
	}

	const mixed = plan([changedSource], ALL_BASELINES);
	expect(mixed.covered).toBeFalse();
	expect(browserSurfaces(mixed).every(({ selected, changedPaths, evidence }) =>
		selected && changedPaths.includes(changedSource) && evidence === null)).toBeTrue();

	const missing = plan([], ALL_BASELINES.filter(({ surface }) => surface !== 'docs' && surface !== 'preview'));
	expect(missing.covered).toBeFalse();
	expect(browserSurfaces(missing).every(({ selected, retainedSha, evidence }) =>
		selected && retainedSha === null && evidence === null)).toBeTrue();
});

test('a core notes refresh cannot hide an uncertified native change or replace missing evidence', () => {
	const notes = { sha: 'candidate', parents: ['parent'], changedPaths: [
		'CHANGELOG.md', 'product/yampdf/core/CHANGELOG.md', 'docs/delendai/proposals/review/example.md',
	] };
	for (const retained of [true, false]) {
		const result = evaluateCumulativeCertification({
			candidateSha: notes.sha,
			sourceRun: 'candidate-run',
			commits: [
				{ sha: 'base', parents: [], changedPaths: [] },
				{ sha: 'parent', parents: ['base'], changedPaths: retained ? ['product/yampdf/core/src/lib.rs'] : [] },
				notes,
			],
			surfaces: SURFACES,
			jobResults: [],
			retainedRecords: retained ? ALL_BASELINES : [],
		});
		expect(result.surfaces.every(({ selected }) => selected)).toBeTrue();
		expect(result.covered).toBeFalse();
	}
});

test('the gate-only action cannot replace missing runtime certification', () => {
	const candidateSha = 'candidate';
	const result = evaluateCumulativeCertification({
		candidateSha,
		sourceRun: 'candidate-run',
		commits: [{ sha: candidateSha, parents: [], changedPaths: ['.github/actions/release-engine-checks/action.yml'] }],
		surfaces: SURFACES,
		jobResults: [],
	});
	expect(result.surfaces.every(({ selected }) => selected)).toBeTrue();
	expect(result.covered).toBeFalse();
});

test('PHP matrix changes inherit unaffected evidence and require current binding evidence', () => {
	const inputs = {
		candidateSha: 'candidate',
		sourceRun: 'candidate-run',
		commits: [
			{ sha: 'base', parents: [], changedPaths: [] },
			{ sha: 'candidate', parents: ['base'], changedPaths: ['.github/workflows/php-runtime-matrix.yml'] },
		],
		surfaces: SURFACES,
		retainedRecords: ALL_BASELINES,
	};
	const success = evaluateCumulativeCertification({
		...inputs, jobResults: [job('bindings-tier1', 'candidate', 'success', 'candidate-run')],
	});
	expect(success.covered).toBeTrue();
	expect(success.advancedRecords.map(({ surface }) => surface)).toEqual(['bindings']);
	for (const name of ['core', 'preview']) {
		expect(success.surfaces.find((surface) => surface.name === name)).toMatchObject({
			selected: false, covered: true, evidence: { kind: 'inherited', certifiedSha: 'base', candidateSha: 'candidate' },
		});
	}
	const skipped = evaluateCumulativeCertification({
		...inputs, jobResults: [job('bindings-tier1', 'candidate', 'skipped', 'candidate-run')],
	});
	expect(skipped.covered).toBeFalse();
	expect(skipped.surfaces.find(({ name }) => name === 'bindings')?.reasons)
		.toContain('candidate-job-not-success:bindings-tier1:skipped');
});

test('a mixed qualification-tool and native change still requires every impacted native test', () => {
	const result = evaluateCumulativeCertification({
		candidateSha: 'candidate',
		sourceRun: 'candidate-run',
		commits: [
			{ sha: 'base', parents: [], changedPaths: [] },
			{ sha: 'candidate', parents: ['base'], changedPaths: ['tools/scripts/benchmark/run.script.ts', 'tools/scripts/package/php-runtime-matrix.spec.ts', 'product/yampdf/core/src/lib.rs'] },
		],
		surfaces: SURFACES,
		jobResults: [],
		retainedRecords: ALL_BASELINES,
	});
	expect(result.surfaces.filter(({ selected }) => selected).map(({ name }) => name))
		.toEqual(['bindings', 'core', 'docs', 'mcp', 'offlinePlatform', 'preview']);
	expect(result.covered).toBeFalse();
});

test('an explicit production dependency still selects a surface despite a broad path exception', () => {
	const changed = 'tools/scripts/benchmark/run.script.ts';
	const surface = { ...CORE_SURFACE, pathPatterns: ['tools/**'], excludedPathPatterns: ['tools/scripts/benchmark/**'], productionInputs: [changed] };
	const result = evaluateCumulativeCertification({
		candidateSha: 'candidate',
		sourceRun: 'candidate-run',
		commits: [
			{ sha: 'base', parents: [], changedPaths: [] },
			{ sha: 'candidate', parents: ['base'], changedPaths: [changed] },
		],
		surfaces: [surface],
		jobResults: [],
		retainedRecords: [record(surface, 'base')],
	});
	expect(result.surfaces[0]?.selected).toBeTrue();
	expect(result.covered).toBeFalse();
});

test('malformed surface exclusions cannot inherit a prior success', () => {
	const malformed = { ...CORE_SURFACE, excludedPathPatterns: '**' } as unknown as ICertificationSurface;
	const result = evaluateCumulativeCertification({
		candidateSha: 'candidate',
		sourceRun: 'candidate-run',
		commits: [
			{ sha: 'base', parents: [], changedPaths: [] },
			{ sha: 'candidate', parents: ['base'], changedPaths: ['core/src/lib.rs'] },
		],
		surfaces: [malformed],
		jobResults: [],
		retainedRecords: [record(CORE_SURFACE, 'base')],
	});
	expect(result.covered).toBeFalse();
	expect(result.diagnostics).toContain('surface:core:invalid-excluded-path-patterns');
});

test('a fresh checkout without retained evidence requires every suite, including Docs and MCP', () => {
	const result = evaluateCumulativeCertification({
		candidateSha: 'candidate',
		sourceRun: 'candidate-run',
		commits: [{ sha: 'candidate', parents: [], changedPaths: ['docs/quality.md'] }],
		surfaces: SURFACES,
		jobResults: [],
	});
	expect(result.surfaces.filter(({ selected }) => selected).map(({ name }) => name))
		.toEqual(['bindings', 'core', 'docs', 'mcp', 'offlinePlatform', 'preview']);
	expect(result.covered).toBeFalse();
});

test('a legacy receipt cannot certify changed Docs or a mismatched candidate build', () => {
	const candidateSha = 'candidate';
	const sourceRun = 'candidate-run';
	const input = {
		candidateSha,
		sourceRun,
		commits: [
			{ sha: 'base', parents: [], changedPaths: [] },
			{ sha: candidateSha, parents: ['base'], changedPaths: ['apps/docs/src/styles/base.scss'] },
		],
		surfaces: SURFACES,
		retainedRecords: ALL_BASELINES.filter(({ surface }) => surface !== 'docs'),
	};
	const insufficient = [
		[],
		[job('docs-suite', candidateSha, 'failure', sourceRun)],
		[job('docs-suite', candidateSha, 'cancelled', sourceRun)],
		[job('docs-suite', candidateSha, 'skipped', sourceRun)],
		[job('docs-suite', 'base', 'success', sourceRun)],
		[job('docs-suite', candidateSha, 'success', 'previous-run')],
	];
	for (const jobResults of insufficient) {
		const certification = evaluateCumulativeCertification({ ...input, jobResults });
		expect(certification.covered).toBeFalse();
		expect(certification.surfaces.find(({ name }) => name === 'docs')).toMatchObject({ selected: true, covered: false });
		expect(certification.advancedRecords).toEqual([]);
	}
	const certified = evaluateCumulativeCertification({
		...input,
		jobResults: [job('docs-suite', candidateSha, 'success', sourceRun)],
	});
	expect(certified.covered).toBeTrue();
	expect(certified.advancedRecords).toEqual([record(SURFACES.find(({ name }) => name === 'docs')!, candidateSha, 'success', ['base', candidateSha], sourceRun)]);
	const unchanged = evaluateCumulativeCertification({
		...input,
		candidateSha: 'next',
		sourceRun: 'next-run',
		commits: [...input.commits, { sha: 'next', parents: [candidateSha], changedPaths: ['docs/quality.md'] }],
		retainedRecords: [...input.retainedRecords, ...certified.advancedRecords],
		jobResults: [],
	});
	expect(unchanged.covered).toBeTrue();
	expect(unchanged.surfaces.find(({ name }) => name === 'docs')).toMatchObject({
		selected: false, covered: true, evidence: { kind: 'inherited', certifiedSha: candidateSha, candidateSha: 'next' },
	});
});

test('legacy coverage must establish exact MCP evidence once before docs can reuse it', () => {
	const legacy = ALL_BASELINES.filter(({ surface }) => surface !== 'mcp');
	const input = {
		candidateSha: 'candidate',
		sourceRun: 'candidate-run',
		commits: [
			{ sha: 'base', parents: [], changedPaths: [] },
			{ sha: 'candidate', parents: ['base'], changedPaths: ['docs/quality.md'] },
		],
		surfaces: SURFACES,
		retainedRecords: legacy,
	};
	const skipped = evaluateCumulativeCertification({
		...input, jobResults: [job('mcp-suite', 'candidate', 'skipped', 'candidate-run')],
	});
	expect(skipped.surfaces.filter(({ selected }) => selected).map(({ name }) => name)).toEqual(['mcp']);
	expect(skipped.surfaces.find(({ name }) => name === 'mcp')?.reasons)
		.toContain('candidate-job-not-success:mcp-suite:skipped');
	expect(skipped.advancedRecords).toEqual([]);
	expect(skipped.covered).toBeFalse();

	const certified = evaluateCumulativeCertification({
		...input, jobResults: [job('mcp-suite', 'candidate', 'success', 'candidate-run')],
	});
	expect(certified.covered).toBeTrue();
	expect(certified.advancedRecords.map(({ surface, sha }) => [surface, sha])).toEqual([['mcp', 'candidate']]);
	const next = evaluateCumulativeCertification({
		...input,
		candidateSha: 'docs',
		sourceRun: 'docs-run',
		commits: [...input.commits, { sha: 'docs', parents: ['candidate'], changedPaths: ['docs/guides.md'] }],
		jobResults: [],
		retainedRecords: [...legacy, ...certified.advancedRecords],
	});
	expect(next.surfaces.every(({ selected, covered }) => !selected && covered)).toBeTrue();
	expect(next.surfaces.find(({ name }) => name === 'mcp')?.evidence).toMatchObject({
		kind: 'inherited', certifiedSha: 'candidate', candidateSha: 'docs', requiredJobNames: ['mcp-suite'],
	});
	expect(next.covered).toBeTrue();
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

test('retained evidence reports the failed stage without leaking a remote error', async () => {
	const messages: string[] = [];
	const report = (message: string) => messages.push(message);
	const reader = {
		artifacts: async () => [{ id: 21, name: 'yampdf-certification-v3-1', expired: false }],
		jobs: async () => FAILED_RUN_JOBS,
		audit: async () => FAILED_RUN_AUDIT,
	};
	const verify = () => [{ name: 'core', sha: FAILED_RUN.head_sha, sourceRun: `${FAILED_RUN.id}.1` }];
	const fail = () => { throw new Error('redacted-signed-url'); };
	expect(await inspectCertificationAttempt(FAILED_RUN, verify, reader, report)).toEqual(verify());
	expect(await inspectCertificationAttempt(FAILED_RUN, verify, { ...reader, artifacts: async () => [] }, report)).toEqual([]);
	for (const key of ['artifacts', 'jobs', 'audit'] as const) {
		expect(await inspectCertificationAttempt(FAILED_RUN, verify, { ...reader, [key]: fail }, report)).toEqual([]);
	}
	expect(await inspectCertificationAttempt(FAILED_RUN, fail, reader, report)).toEqual([]);
	expect(messages).toEqual([
		'verified surface count = 1', 'has no live supported artifact', 'failed during artifact listing',
		'failed during job listing', 'failed during audit download or decoding', 'failed during record validation',
	].map((suffix) => `Certification ${FAILED_RUN.id}.1 ${suffix}`));
});
