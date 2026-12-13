import { isDeepStrictEqual } from 'node:util';
import type { BenchmarkRun, BenchmarkSample } from './evidence.model.ts';
import { BENCHMARK_SCHEMA_VERSION } from './workload.model.ts';

export type ComparisonEligibility =
	| { readonly status: 'comparable' }
	| { readonly status: 'missing' | 'workload-mismatch' | 'environment-mismatch' | 'language-mismatch' | 'unpaired' | 'incomplete-evidence' }
	| { readonly status: 'unavailable'; readonly left: BenchmarkRun['status']; readonly right: BenchmarkRun['status'] };

const digest = /^[a-f0-9]{64}$/u;

function hasCompleteEvidence(run: BenchmarkRun & { readonly status: 'full' }): boolean {
	const { workload, corpus, samples, environment } = run;
	const fixture = workload.fixture;
	const expectedMembers = fixture.kind === 'pdf' ? fixture.documents : fixture.kind === 'derived' ? 1 : fixture.assets.length;
	if (run.schemaVersion !== BENCHMARK_SCHEMA_VERSION || corpus.schemaVersion !== run.schemaVersion
		|| corpus.workloadId !== workload.id || corpus.workloadRevision !== workload.revision
		|| !isDeepStrictEqual(corpus.fixture, fixture) || corpus.members !== expectedMembers
		|| !Number.isSafeInteger(corpus.bytes) || corpus.bytes < 1
		|| !digest.test(run.pairingSha256) || !digest.test(corpus.sha256) || !digest.test(run.adapter.source.archiveSha256)
		|| !digest.test(environment.toolchainSha256) || !digest.test(environment.fontInventorySha256)
		|| (workload.target.kind === 'viewer') !== (environment.profile.measure === 'first-visible-page')
		|| !Number.isSafeInteger(environment.profile.trials) || environment.profile.trials < 1
		|| samples.length !== environment.profile.trials) return false;

	const expected = workload.oracle === 'visual-and-semantic' ? ['visual', 'semantic'] : [workload.oracle];
	return new Set(samples.map(({ trial }) => trial)).size === samples.length
		&& samples.every((sample) => validSample(sample, environment.profile.trials, expected));
}

function validSample(sample: BenchmarkSample, trials: number, expected: readonly string[]): boolean {
	return sample.status === 'valid' && digest.test(sample.outputSha256)
		&& Number.isSafeInteger(sample.trial) && sample.trial >= 0 && sample.trial < trials
		&& Number.isSafeInteger(sample.orderInTrial) && sample.orderInTrial >= 0
		&& Number.isFinite(sample.metrics.wallMs) && sample.metrics.wallMs > 0
		&& Object.values(sample.metrics).every((value) => value === null || (Number.isFinite(value) && value >= 0))
		&& new Set(sample.oracles.map(({ oracle }) => oracle.trim().toLowerCase())).size === sample.oracles.length
		&& sample.oracles.every((oracle) => oracle.oracle.trim() && expected.includes(oracle.kind) && oracle.outcome === 'pass' && typeof oracle.evidenceSha256 === 'string' && digest.test(oracle.evidenceSha256)
			&& (oracle.kind !== 'visual' || (Number.isFinite(oracle.tolerances.maxChangedPixelFraction)
				&& oracle.tolerances.maxChangedPixelFraction >= 0 && oracle.tolerances.maxChangedPixelFraction <= 1
				&& Number.isInteger(oracle.tolerances.maxChannelDelta)
				&& oracle.tolerances.maxChannelDelta >= 0 && oracle.tolerances.maxChannelDelta <= 255)))
		&& expected.every((kind) => sample.oracles.some((oracle) => oracle.kind === kind));
}

/** Pair observed workloads; capabilities, errors and not-run states never become timing scores. */
export function compareEligibility(left: BenchmarkRun | undefined, right: BenchmarkRun | undefined): ComparisonEligibility {
	if (!left || !right) return { status: 'missing' };
	if (left.status !== 'full' || right.status !== 'full') {
		return { status: 'unavailable', left: left.status, right: right.status };
	}
	if (left.adapter.language !== right.adapter.language) return { status: 'language-mismatch' };
	if (!isDeepStrictEqual(left.workload, right.workload) || !isDeepStrictEqual(left.settings, right.settings)
		|| !isDeepStrictEqual(left.corpus, right.corpus)) return { status: 'workload-mismatch' };
	if (!isDeepStrictEqual(left.environment, right.environment)) return { status: 'environment-mismatch' };
	if (!hasCompleteEvidence(left) || !hasCompleteEvidence(right)) return { status: 'incomplete-evidence' };
	if (left.pairingSha256 !== right.pairingSha256) return { status: 'unpaired' };
	const rightTrials = new Map(right.samples.map((item) => [item.trial, item]));
	if (left.samples.some((item) => !compatibleTrial(item, rightTrials.get(item.trial)!))) {
		return { status: 'incomplete-evidence' };
	}
	return { status: 'comparable' };
}

function compatibleTrial(left: BenchmarkSample, right: BenchmarkSample): boolean {
	if (left.status !== 'valid' || right.status !== 'valid' || left.orderInTrial === right.orderInTrial) return false;
	const leftVisual = left.oracles.flatMap((oracle) => oracle.kind === 'visual' ? [oracle.tolerances] : []);
	const rightVisual = right.oracles.flatMap((oracle) => oracle.kind === 'visual' ? [oracle.tolerances] : []);
	return isDeepStrictEqual(leftVisual, rightVisual);
}
