import type { BenchmarkRunIdentity, MeasuredObservation, WorkloadOutcome } from './workload.model.ts';

export interface PairCompatibility {
	readonly compatible: boolean;
	readonly reasons: readonly string[];
}

export function compareOutcome(outcome: WorkloadOutcome, commonSemanticsKey: string): 'eligible' | 'ineligible' {
	if (outcome.state !== 'full' && outcome.state !== 'partial') return 'ineligible';
	return outcome.verifiedSemanticsKey === commonSemanticsKey
		&& (outcome.state !== 'partial' || outcome.omittedCapabilities.length > 0)
		&& /^[a-f0-9]{64}$/u.test(outcome.outputManifestSha256)
		? 'eligible' : 'ineligible';
}

export function measurementEligible(observation: MeasuredObservation, commonSemanticsKey: string): boolean {
	if (compareOutcome(observation.outcome, commonSemanticsKey) !== 'eligible') return false;
	if (!/^[a-f0-9]{64}$/u.test(observation.run.recipeSha256)
		|| !/^[a-f0-9]{64}$/u.test(observation.run.inputManifestSha256)
		|| observation.run.semanticsKey !== commonSemanticsKey
		|| observation.rawSamples.length === 0
		|| ![observation.run.environment.os, observation.run.environment.architecture, observation.run.environment.kernel,
			observation.run.environment.hostCpu, observation.run.environment.hostProfileId].every(nonEmpty)
		|| !positiveInteger(observation.run.environment.resourceLimits.cpuCount)
		|| !positiveInteger(observation.run.environment.resourceLimits.memoryBytes)
		|| !positiveInteger(observation.run.environment.resourceLimits.timeoutMs)
		|| ![observation.adapter.library, observation.adapter.packageRef, observation.adapter.packageVersion,
			observation.adapter.source.reference, observation.adapter.runtime, observation.adapter.runtimeVersion,
			observation.adapter.publicApiExample, observation.adapter.reproductionCommand,
			observation.adapter.license.evidenceReference].every(nonEmpty)
		|| observation.adapter.prerequisites.some((entry) => !nonEmpty(entry))
		|| observation.adapter.eligiblePlatforms.length === 0 || observation.adapter.eligiblePlatforms.some((entry) => !nonEmpty(entry))
		|| (observation.adapter.renderer === undefined) !== (observation.adapter.rendererVersion === undefined)
		|| (observation.adapter.renderer !== undefined && (!nonEmpty(observation.adapter.renderer)
			|| observation.adapter.rendererVersion === undefined || !nonEmpty(observation.adapter.rendererVersion)))
		|| (observation.adapter.installFootprintBytes !== null && (!Number.isSafeInteger(observation.adapter.installFootprintBytes) || observation.adapter.installFootprintBytes < 0))) return false;
	return observation.rawSamples.every((sample, index) => Number.isSafeInteger(sample.sequence) && sample.sequence === index
		&& Number.isSafeInteger(sample.elapsedNanoseconds) && sample.elapsedNanoseconds > 0
		&& (sample.cpuNanoseconds === null || (Number.isSafeInteger(sample.cpuNanoseconds) && sample.cpuNanoseconds >= 0))
		&& (sample.processTreePeakBytes === null || (Number.isSafeInteger(sample.processTreePeakBytes) && sample.processTreePeakBytes > 0)));
}

function nonEmpty(value: string): boolean {
	return value.trim().length > 0;
}

function positiveInteger(value: number): boolean {
	return Number.isSafeInteger(value) && value > 0;
}

function identityCompatibility(left: BenchmarkRunIdentity, right: BenchmarkRunIdentity): PairCompatibility {
	const reasons: string[] = [];
	if (left.workloadId !== right.workloadId || left.workloadRevision !== right.workloadRevision) reasons.push('workload revision differs');
	if (left.recipeSha256 !== right.recipeSha256) reasons.push('synthetic corpus recipe differs');
	if (!/^[a-f0-9]{64}$/u.test(left.inputManifestSha256) || !/^[a-f0-9]{64}$/u.test(right.inputManifestSha256)) reasons.push('input manifest digest is missing or invalid');
	else if (left.inputManifestSha256 !== right.inputManifestSha256) reasons.push('materialized input manifest differs');
	if (left.semanticsKey !== right.semanticsKey) reasons.push('observable semantics differ');
	const a = left.environment;
	const b = right.environment;
	if (a.os !== b.os || a.architecture !== b.architecture) reasons.push('host platform differs');
	if (a.kernel !== b.kernel || a.hostCpu !== b.hostCpu || a.hostProfileId !== b.hostProfileId) reasons.push('host profile differs');
	if (left.profileId !== right.profileId) reasons.push('measurement profile differs');
	if (a.resourceLimits.cpuCount !== b.resourceLimits.cpuCount
		|| a.resourceLimits.memoryBytes !== b.resourceLimits.memoryBytes
		|| a.resourceLimits.timeoutMs !== b.resourceLimits.timeoutMs) reasons.push('resource limits differ');
	return { compatible: reasons.length === 0, reasons };
}

export function pairCompatibility(left: MeasuredObservation, right: MeasuredObservation, commonSemanticsKey: string): PairCompatibility {
	const reasons: string[] = [];
	if (!measurementEligible(left, commonSemanticsKey)) reasons.push('left observation is not timing eligible');
	if (!measurementEligible(right, commonSemanticsKey)) reasons.push('right observation is not timing eligible');
	const identity = identityCompatibility(left.run, right.run);
	reasons.push(...identity.reasons);
	return { compatible: reasons.length === 0, reasons };
}
