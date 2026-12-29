import { git } from './git.helper.ts';
import { parseVersion } from './version.helper.ts';

export const LIFECYCLE_STAGES = ['pre-alpha', 'alpha', 'beta', 'production'] as const;
export type LifecycleStage = typeof LIFECYCLE_STAGES[number];

export function stageFrom(value: unknown): LifecycleStage {
	if (value === undefined) return 'pre-alpha';
	const stage = LIFECYCLE_STAGES.find((candidate) => candidate === value);
	if (!stage) throw new Error(`Invalid release stage: ${value}`);
	return stage;
}

export function lifecycleStageFromPolicy(content: string): LifecycleStage {
	const policy = JSON.parse(content) as { versioning?: { lifecycleStage?: unknown } };
	if (policy.versioning?.lifecycleStage === undefined) throw new Error('The exact release policy has no lifecycle stage');
	return stageFrom(policy.versioning.lifecycleStage);
}

export function lifecycleStageAt(revision: string, root: string): LifecycleStage {
	return lifecycleStageFromPolicy(git(['show', `${revision}:releases/policy.json`], root));
}

export function versionStage(value: string): LifecycleStage {
	const version = parseVersion(value);
	return version.prerelease?.channel ?? (version.major === 0 ? 'pre-alpha' : 'production');
}

export function assertLiveReleaseStage(version: string, stage: LifecycleStage): void {
	const parsed = parseVersion(version);
	if (parsed.prerelease || (parsed.major > 0) !== (stage === 'production')) {
		throw new Error(`Cannot publish v${version} with the configured ${stage} lifecycle stage`);
	}
}
