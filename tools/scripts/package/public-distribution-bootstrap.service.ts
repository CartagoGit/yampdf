const requiredBootstrapLanes = ['ruby'] as const;

export function missingDistributionBootstrapLanes(
	lanes: readonly { id: string }[],
	stagedIds: readonly string[] = requiredBootstrapLanes,
): readonly string[] {
	const configured = new Set(lanes.map(({ id }) => id));
	return requiredBootstrapLanes.filter(id => stagedIds.includes(id) && !configured.has(id));
}
