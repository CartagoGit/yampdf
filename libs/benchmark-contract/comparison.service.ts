import { evidenceDigest } from './corpus.service.ts';
import type { BenchmarkEvidence, BenchmarkSample } from './benchmark.model.ts';

const isDigest = (value: string) => /^sha256:[0-9a-f]{64}$/.test(value);
const nonnegative = (value: number) => Number.isFinite(value) && value >= 0;

function hasValidSample(sample: BenchmarkSample): boolean {
	return isDigest(sample.outputDigest)
		&& nonnegative(sample.wallMs)
		&& Number.isSafeInteger(sample.outputBytes) && sample.outputBytes > 0
		&& [sample.cpuMs, sample.peakProcessTreeBytes, sample.scratchBytes].every((value) => value === null || nonnegative(value));
}

export function comparisonStatus(left: BenchmarkEvidence, right: BenchmarkEvidence):
	'comparable' | 'workload-mismatch' | 'input-mismatch' | 'semantics-mismatch' | 'profile-mismatch' | 'environment-mismatch' | 'unmeasured' | 'invalid-evidence' {
	const a = left.identity;
	const b = right.identity;
	for (const { schemaVersion, identity, participant, result } of [left, right]) {
		if (schemaVersion !== 1 || !participant.version.trim()
			|| ![identity.workloadDigest, identity.inputDigest, identity.semanticsDigest, participant.packageDigest,
				identity.environment.toolboxDigest, identity.environment.resourcePolicyDigest].every(isDigest)) return 'invalid-evidence';
		if (result.status === 'measured' && (result.observations.length === 0 || !Number.isSafeInteger(result.failedAttempts)
			|| result.failedAttempts < 0 || !result.observations.every(({ sample, oracleReceiptDigest }) =>
				isDigest(oracleReceiptDigest) && hasValidSample(sample)))) return 'invalid-evidence';
	}
	if (a.workloadDigest !== b.workloadDigest) return 'workload-mismatch';
	if (a.inputDigest !== b.inputDigest) return 'input-mismatch';
	if (a.semanticsDigest !== b.semanticsDigest) return 'semantics-mismatch';
	if (evidenceDigest(a.profile) !== evidenceDigest(b.profile)) return 'profile-mismatch';
	if (evidenceDigest(a.environment) !== evidenceDigest(b.environment)) return 'environment-mismatch';
	if (left.result.status !== 'measured' || right.result.status !== 'measured') return 'unmeasured';
	return 'comparable';
}
