import policy from '../../../core/toolchain/worker-environment.json';

type EnvironmentPurpose = 'provisioner' | 'probe' | 'worker';

function valueFor(source: NodeJS.ProcessEnv, key: string): string | undefined {
	if (process.platform !== 'win32') return source[key];
	const lower = key.toLowerCase();
	const actual = Object.keys(source).find((candidate) => candidate.toLowerCase() === lower);
	return actual === undefined ? undefined : source[actual];
}

function copyKeys(source: NodeJS.ProcessEnv, target: NodeJS.ProcessEnv, keys: readonly string[]): void {
	for (const key of keys) {
		const value = valueFor(source, key);
		if (value !== undefined) target[key] = value;
	}
}

export function workerEnvironment(
	purpose: EnvironmentPurpose,
	options: { readonly source?: NodeJS.ProcessEnv; readonly overrides?: NodeJS.ProcessEnv; readonly needsSigner?: boolean } = {},
): NodeJS.ProcessEnv {
	const source = options.source ?? process.env;
	const result: NodeJS.ProcessEnv = {};
	copyKeys(source, result, policy.platform);
	if (purpose === 'provisioner') copyKeys(source, result, policy.provisioner);
	if (purpose === 'worker') {
		copyKeys(source, result, policy.worker);
		if (options.needsSigner) copyKeys(source, result, [policy.signing.key]);
	}
	if (options.overrides) {
		const allowed = purpose === 'worker' ? policy.temporaryOverrides : [];
		copyKeys(options.overrides, result, allowed);
	}
	return result;
}

export function signingJobs(jobs: readonly unknown[]): boolean {
	return jobs.some((job) => typeof job === 'object' && job !== null
		&& (job as { readonly operation?: unknown }).operation === policy.signing.operation);
}
