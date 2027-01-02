/** Match participant timing to the planned artifact and its enclosing invocation. */
export function verifiedInvocationSampler(
	attempt: Record<string, unknown>,
	version: string,
): { sampler: Record<string, unknown>; wallMs: number } | null {
	const value = attempt.sampler;
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
	const sampler = value as Record<string, unknown>;
	const wallMs = sampler.wallMs ?? sampler.apiWallMs;
	if (sampler.participant !== attempt.participant || sampler.version !== version
		|| typeof wallMs !== 'number' || !Number.isFinite(wallMs) || wallMs < 0
		|| (sampler.wallMs !== undefined && sampler.apiWallMs !== undefined && sampler.wallMs !== sampler.apiWallMs)
		|| wallMs !== attempt.wallMs) return null;
	return { sampler, wallMs };
}
