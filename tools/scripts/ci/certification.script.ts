#!/usr/bin/env bun
import { appendFileSync, writeFileSync } from 'node:fs';
import { evaluateCumulativeCertification } from './certification.service';
import type {
	CertificationJobResult,
	ICertificationCommit,
	ICertificationJobResult,
	ICertificationRecord,
} from './certification.service';

const TOOL_PATHS = ['tools/**', 'package.json', 'bun.lock', 'tsconfig.json', '.github/workflows/**', 'releases/**'];
const CORE_PATHS = ['core/**', 'product/yampdf/core/**', 'fixtures/**', 'rust-toolchain*', 'docker/**', ...TOOL_PATHS];
const BINDING_PATHS = [...CORE_PATHS, 'bindings/**', 'product/yampdf/bindings/**'];
export const SURFACES = [
	{ name: 'core', pathPatterns: CORE_PATHS, requiredJobNames: ['core-suite'] },
	{ name: 'bindings', pathPatterns: BINDING_PATHS, requiredJobNames: ['bindings-tier1'] },
	{
		name: 'preview',
		pathPatterns: [...BINDING_PATHS, 'apps/preview/**', 'assets/preview/**', 'assets/branding/**', 'libs/**'],
		requiredJobNames: ['preview-suite'],
	},
] as const;

const ARTIFACT_PREFIX = 'yampdf-certification-v1-';
const SHA = /^[a-f0-9]{40}$/;
const RESULT = new Set(['success', 'failure', 'cancelled', 'skipped']);

interface IRetainedBase {
	readonly name: string;
	readonly sha: string;
	readonly sourceRun: string;
}

interface IWorkflowRun {
	readonly id: number;
	readonly run_attempt: number;
	readonly head_sha: string;
}

function env(name: string): string {
	const value = process.env[name];
	if (!value) throw new Error(`Missing ${name}`);
	return value;
}

export function readCertificationHistory(candidate: string): ICertificationCommit[] {
	if (!SHA.test(candidate)) throw new Error('Invalid candidate Git SHA');
	// First-parent diffs include merge resolutions, while the log walks every parent.
	const log = Bun.spawnSync([
		'git', 'log', '--format=format:%x00%x00%H%x00%P',
		'--name-only', '-z', '--no-renames', '--diff-merges=first-parent', '--root', candidate,
	]);
	if (log.exitCode !== 0) throw new Error('Unable to read complete certification history');
	return log.stdout.toString().split(/\0{2,}(?=[a-f0-9]{40}\0)/).filter(Boolean).map((entry) => {
		const [sha, metadata, ...otherPaths] = entry.split('\0');
		if (!sha || metadata === undefined) throw new Error('Malformed certification history');
		const delimiter = metadata.indexOf('\n');
		const parents = delimiter === -1 ? metadata : metadata.slice(0, delimiter);
		const firstPath = delimiter === -1 ? [] : [metadata.slice(delimiter + 1)];
		return { sha, parents: parents.split(' ').filter(Boolean), changedPaths: [...firstPath, ...otherPaths].filter(Boolean) };
	});
}

function coverage(commits: ReadonlyMap<string, ICertificationCommit>, sha: string): string[] {
	const pending = [sha];
	const seen = new Set<string>();
	while (pending.length > 0) {
		const next = pending.pop()!;
		const commit = commits.get(next);
		if (!commit) throw new Error(`Incomplete ancestry at ${next}`);
		if (seen.has(next)) continue;
		seen.add(next);
		pending.push(...commit.parents);
	}
	return [...seen].sort();
}

function retainedRecords(bases: readonly IRetainedBase[], commits: readonly ICertificationCommit[]): ICertificationRecord[] {
	const bySha = new Map(commits.map((commit) => [commit.sha, commit]));
	return bases.flatMap(({ name, sha, sourceRun }) => {
		const surface = SURFACES.find((entry) => entry.name === name);
		if (!surface || !bySha.has(sha) || !/^\d+\.\d+$/.test(sourceRun)) return [];
		return [{
			surface: name,
			sha,
			sourceRun,
			coveredCommits: coverage(bySha, sha),
			requiredJobNames: surface.requiredJobNames,
			jobResults: surface.requiredJobNames.map((job) => ({ name: job, sha, sourceRun, result: 'success' })),
		}];
	});
}

async function github<T>(path: string): Promise<T> {
	const response = await fetch(`${env('GITHUB_API_URL')}/repos/${env('GITHUB_REPOSITORY')}/actions/${path}`, {
		headers: { Authorization: `Bearer ${env('GH_TOKEN')}`, Accept: 'application/vnd.github+json' },
		signal: AbortSignal.timeout(5_000),
	});
	if (!response.ok) throw new Error(`GitHub Actions evidence request returned HTTP ${response.status}`);
	return await response.json() as T;
}

async function loadBases(commits: readonly ICertificationCommit[], candidate: string): Promise<IRetainedBase[]> {
	const ancestors = new Set(commits.map((commit) => commit.sha));
	const query = new URLSearchParams({ branch: env('YAMPDF_INTEGRATION_BRANCH'), event: 'push', status: 'success', per_page: '20' });
	const { workflow_runs } = await github<{ workflow_runs: IWorkflowRun[] }>(`workflows/pr.yml/runs?${query}`);
	const candidates = workflow_runs.filter((run) => SHA.test(run.head_sha) && run.head_sha !== candidate
		&& ancestors.has(run.head_sha) && Number.isSafeInteger(run.id) && Number.isSafeInteger(run.run_attempt));
	const bases = new Map<string, IRetainedBase>();
	for (let index = 0; index < candidates.length && bases.size < SURFACES.length; index += 4) {
		const batch = await Promise.all(candidates.slice(index, index + 4).map(async (run) => {
			const sourceRun = `${run.id}.${run.run_attempt}`;
			const artifactName = `${ARTIFACT_PREFIX}${run.run_attempt}`;
			const { artifacts } = await github<{ artifacts: { name: string; expired: boolean }[] }>(
				`runs/${run.id}/artifacts?name=${artifactName}`,
			);
			if (!artifacts.some((artifact) => artifact.name === artifactName && artifact.expired === false)) return [];
			// GitHub's exact attempt job results are the authority. Artifact contents
			// are retained for audit and are never parsed as instructions or trusted.
			const { jobs } = await github<{ jobs: { name: string; head_sha: string; conclusion: string }[] }>(
				`runs/${run.id}/attempts/${run.run_attempt}/jobs?per_page=100`,
			);
			const successful = new Set(jobs.filter((job) => job.head_sha === run.head_sha && job.conclusion === 'success')
				.map((job) => job.name));
			return SURFACES.filter((surface) => surface.requiredJobNames.every((name) => successful.has(name)))
				.map((surface) => ({ name: surface.name, sha: run.head_sha, sourceRun }));
		}));
		for (const base of batch.flat()) if (!bases.has(base.name)) bases.set(base.name, base);
	}
	return [...bases.values()];
}

export async function runCertification(mode: string | undefined): Promise<void> {
	const candidateSha = env('GITHUB_SHA');
	const sourceRun = `${env('GITHUB_RUN_ID')}.${env('GITHUB_RUN_ATTEMPT')}`;
	const commits = readCertificationHistory(candidateSha);
	if (mode === 'select') {
		let bases: IRetainedBase[] = [];
		try {
			bases = await loadBases(commits, candidateSha);
		} catch {
			console.warn('Retained Actions evidence unavailable; selecting conservatively');
		}
		const decision = evaluateCumulativeCertification({
			candidateSha, sourceRun, commits, surfaces: SURFACES, retainedRecords: retainedRecords(bases, commits), jobResults: [],
		});
		if (decision.diagnostics.length > 0) throw new Error(decision.diagnostics.join(', '));
		const outputs = decision.surfaces.map(({ name, selected }) => `${name}=${selected}`);
		appendFileSync(env('GITHUB_OUTPUT'), [...outputs, `bases=${JSON.stringify(bases)}`, ''].join('\n'));
		return;
	}
	if (mode !== 'finish') throw new Error('Expected select or finish');
	const needs = JSON.parse(env('YAMPDF_JOB_RESULTS')) as Record<string, { result: string }>;
	if (needs.changes?.result !== 'success' || needs.gate?.result !== 'success') {
		throw new Error('Changed-surface selection and the local gate must succeed');
	}
	const jobResults: ICertificationJobResult[] = SURFACES.flatMap(({ requiredJobNames }) => requiredJobNames).flatMap((name) => {
		const result = needs[name]?.result;
		return result && RESULT.has(result) ? [{ name, sha: candidateSha, sourceRun, result: result as CertificationJobResult }] : [];
	});
	const verdict = evaluateCumulativeCertification({
		candidateSha, sourceRun, commits, surfaces: SURFACES,
		retainedRecords: retainedRecords(JSON.parse(env('YAMPDF_BASES')) as IRetainedBase[], commits), jobResults,
	});
	for (const surface of verdict.surfaces) console.log(`${surface.name}: ${surface.reasons.join(', ')}`);
	if (!verdict.covered) throw new Error(`Incomplete certification for ${candidateSha}`);
	writeFileSync(env('YAMPDF_CERTIFICATION_FILE'), JSON.stringify(verdict, null, 2));
}

if (import.meta.main) await runCertification(Bun.argv[2]);
