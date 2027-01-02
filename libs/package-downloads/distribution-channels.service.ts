import type { SecondaryChannel, SecondaryChannelId } from './downloads.model.ts';

type ChannelDescriptor = {
	readonly component: string;
	readonly title: string;
	readonly packageName: string;
	readonly setup: string;
	readonly authorized: boolean;
	readonly nextStep: string;
	readonly build?: number;
};

export type ChannelCatalog = Partial<Record<SecondaryChannelId, ChannelDescriptor>>;
type Release = { readonly releasedVersion?: string | null; readonly releasedCommit?: string | null };
type RecordValue = Record<string, unknown>;

function record(value: unknown): RecordValue | undefined {
	if (value && typeof value === 'object' && !Array.isArray(value)) return value as RecordValue;
	return undefined;
}

function digest(value: unknown): boolean {
	return typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value);
}

function links(id: SecondaryChannelId, name: string) {
	switch (id) {
		case 'jsr': return { url: `https://jsr.io/${name}`, docsUrl: `https://jsr.io/${name}/doc` };
		case 'conda-forge': return { url: `https://anaconda.org/conda-forge/${name}`, docsUrl: null };
		case 'symfony':
		case 'laravel': return { url: `https://packagist.org/packages/${name}`, docsUrl: null };
		case 'github-packages': return { url: null, docsUrl: null };
	}
}

function exactIdentity(row: RecordValue | undefined, id: SecondaryChannelId, descriptor: ChannelDescriptor): row is RecordValue {
	return row?.channel === id && row.component === descriptor.component && row.packageName === descriptor.packageName
		&& (id !== 'conda-forge' || (typeof descriptor.build === 'number' && Number.isSafeInteger(descriptor.build) && descriptor.build >= 0 && row.build === descriptor.build));
}

/** Candidate, public observation and independent install must refer to the same immutable output. */
export function projectChannel(id: SecondaryChannelId, descriptor: ChannelDescriptor, release: Release | undefined,
	evidence: unknown, now: Date): SecondaryChannel {
	const targetVersion = release?.releasedVersion ?? null;
	const base = {
		id, title: descriptor.title, targetVersion, version: null, url: null, docsUrl: null,
		metric: { status: 'unsupported', downloads: null },
	} as const;
	if (descriptor.setup === 'deferred' || id === 'github-packages') return { ...base, status: 'deferred' };
	if (evidence === undefined) return { ...base, status: descriptor.setup === 'pending' ? 'planned' : 'unknown' };
	const unknown = { ...base, status: 'unknown' } as const;
	const receipt = record(evidence);
	const observation = record(receipt?.observation);
	if (!exactIdentity(observation, id, descriptor) || !digest(observation.metadataSha256)
		|| typeof observation.retrievedAt !== 'string') return unknown;
	const observed = Date.parse(observation.retrievedAt);
	const age = now.getTime() - observed;
	if (!Number.isFinite(age) || age < 0 || new Date(observed).toISOString() !== observation.retrievedAt) return unknown;
	const dated = { ...base, retrievedAt: observation.retrievedAt };
	const stale = age > 48 * 60 * 60 * 1000;
	if (observation.status === 'absent') return { ...dated, status: stale ? 'stale' : 'absent' };
	const candidate = record(receipt?.candidate);
	const consumer = record(receipt?.consumer);
	if (observation.status !== 'published' || descriptor.setup !== 'complete' || descriptor.authorized !== true
		|| !targetVersion || !release?.releasedCommit || !/^[a-f0-9]{40}$/u.test(release.releasedCommit)
		|| !exactIdentity(candidate, id, descriptor) || !exactIdentity(consumer, id, descriptor)
		|| !digest(candidate.inventorySha256) || !digest(candidate.archiveSha256)
		|| !digest(consumer.pdfSha256) || consumer.status !== 'passed'
		|| ![candidate, observation, consumer].every(row => row.version === targetVersion
			&& row.commit === release.releasedCommit && row.archiveSha256 === candidate.archiveSha256
			&& row.inventorySha256 === candidate.inventorySha256)) return { ...dated, status: 'unknown' };
	if (stale) return { ...dated, version: targetVersion, status: 'stale' };
	return { ...dated, ...links(id, descriptor.packageName), version: targetVersion, status: 'verified' };
}

export function projectChannels(catalog: ChannelCatalog | undefined, component: string, release: Release | undefined,
	receipts: unknown, now: Date): SecondaryChannel[] {
	if (!catalog) return [];
	return (Object.keys(catalog) as SecondaryChannelId[]).flatMap(id => {
		const descriptor = catalog[id];
		return descriptor?.component === component
			? [projectChannel(id, descriptor, release, record(receipts)?.[id], now)] : [];
	});
}
