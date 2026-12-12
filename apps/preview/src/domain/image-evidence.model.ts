import {
	isImageEvidenceDocuments,
	isImageSourceEvidence,
	type NativeImagePlacementEvidence,
	type NativeRenderImageEvidence,
} from '../../../../libs/native/image-evidence.model.ts';

type SourceEvidence = NativeImagePlacementEvidence['source'];

export interface ImageEvidenceDescriptor extends SourceEvidence {
	readonly id: string;
	readonly widthPx: number | null;
	readonly heightPx: number | null;
}

export interface ImageEvidencePlacement extends NativeImagePlacementEvidence {
	readonly sourceId: string;
	readonly sourceDescriptorId: string;
	readonly publicationId: string;
}

export type PublishedImageEvidence = {
	readonly schemaVersion: 1;
	readonly publicationId: string;
	readonly documents: readonly {
		readonly sourceOrdinal: number;
		readonly evidence: (Omit<NativeRenderImageEvidence, 'placements'> & {
			readonly placements: readonly ImageEvidencePlacement[];
		}) | null;
	}[];
	readonly sourceDescriptors: readonly ImageEvidenceDescriptor[];
} | {
	readonly schemaVersion: 1;
	readonly publicationId: string;
	readonly available: false;
	readonly reason: 'metadataLimit';
	readonly documents: readonly [];
	readonly sourceDescriptors: readonly [];
};

function descriptor(value: unknown): value is ImageEvidenceDescriptor {
	if (!isImageSourceEvidence(value)) return false;
	const { id, widthPx, heightPx } = value as Partial<ImageEvidenceDescriptor>;
	const dimension = (measure: unknown) => measure === null || (typeof measure === 'number' && Number.isSafeInteger(measure) && measure >= 0);
	return typeof id === 'string' && /^[a-f0-9]{64}$/u.test(id) && dimension(widthPx) && dimension(heightPx);
}

export function imageEvidenceForPublication(value: unknown, publicationId: string): PublishedImageEvidence | null {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
	const candidate = value as Record<string, unknown>;
	if (candidate.schemaVersion !== 1 || candidate.publicationId !== publicationId) return null;
	if (candidate.available === false && candidate.reason === 'metadataLimit') {
		return Object.freeze({ schemaVersion: 1, publicationId, available: false, reason: 'metadataLimit', documents: [], sourceDescriptors: [] });
	}
	const { documents, sourceDescriptors } = candidate;
	if (!isImageEvidenceDocuments(documents) || !Array.isArray(sourceDescriptors) || !sourceDescriptors.every(descriptor)) return null;
	const byId = new Map(sourceDescriptors.map((item) => [item.id, item]));
	if (byId.size !== sourceDescriptors.length) return null;
	for (const { sourceOrdinal, evidence } of documents) {
		for (const row of evidence?.placements ?? []) {
			const { sourceId, sourceDescriptorId, publicationId: rowPublicationId } = row as Partial<ImageEvidencePlacement>;
			const sourceDescriptor = typeof sourceDescriptorId === 'string' ? byId.get(sourceDescriptorId) : undefined;
			if (sourceId !== `${sourceOrdinal}:${row.placementId}` || rowPublicationId !== publicationId || !sourceDescriptor
				|| sourceDescriptor.widthPx !== row.natural.widthPx || sourceDescriptor.heightPx !== row.natural.heightPx
				|| Object.entries(row.source).some(([field, value]) => sourceDescriptor[field as keyof SourceEvidence] !== value)) return null;
		}
	}
	return deepFreeze(structuredClone(value) as PublishedImageEvidence);
}

function deepFreeze<T>(value: T): T {
	if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
	for (const child of Object.values(value)) deepFreeze(child);
	return Object.freeze(value);
}
