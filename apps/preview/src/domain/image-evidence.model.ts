export interface ImageEvidenceDescriptor {
	readonly id: string;
	readonly kind: string;
	readonly mime: string | null;
	readonly sha256: string | null;
	readonly pixelSha256: string | null;
	readonly byteLength: number | null;
	readonly widthPx: number | null;
	readonly heightPx: number | null;
}

export interface ImageEvidencePlacement {
	readonly placementId: string;
	readonly pageIndex: number | null;
	readonly source: {
		readonly kind: string;
		readonly mime: string | null;
		readonly sha256: string | null;
		readonly pixelSha256: string | null;
		readonly byteLength: number | null;
	};
	readonly natural: { readonly widthPx: number | null; readonly heightPx: number | null };
	readonly printed: {
		readonly cssWidthPx: number | null;
		readonly cssHeightPx: number | null;
		readonly widthPt: number | null;
		readonly heightPt: number | null;
	};
	readonly embedded: {
		readonly status: string;
		readonly widthPx: number | null;
		readonly heightPx: number | null;
		readonly colorComponents: number | null;
		readonly retainedPixelRatio: number | null;
		readonly psnrDb: number | null;
	};
	readonly sourceId: string;
	readonly sourceDescriptorId: string;
	readonly publicationId: string;
}

export type PublishedImageEvidence = {
	readonly schemaVersion: 1;
	readonly publicationId: string;
	readonly documents: readonly {
		readonly sourceOrdinal: number;
		readonly evidence: {
			readonly schemaVersion: 1;
			readonly complete: boolean;
			readonly truncated: boolean;
			readonly omittedPlacementCount: number;
			readonly placements: readonly ImageEvidencePlacement[];
		} | null;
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

export function imageEvidenceForPublication(value: unknown, publicationId: string): PublishedImageEvidence | null {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
	const candidate = value as { schemaVersion?: unknown; publicationId?: unknown; available?: unknown; reason?: unknown };
	if (candidate.schemaVersion !== 1 || candidate.publicationId !== publicationId) return null;
	if (candidate.available === false && candidate.reason === 'metadataLimit') {
		return Object.freeze({ schemaVersion: 1, publicationId, available: false, reason: 'metadataLimit', documents: [], sourceDescriptors: [] });
	}
	if (!Array.isArray((value as { documents?: unknown }).documents)
		|| !Array.isArray((value as { sourceDescriptors?: unknown }).sourceDescriptors)) return null;
	return deepFreeze(structuredClone(value) as PublishedImageEvidence);
}

function deepFreeze<T>(value: T): T {
	if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
	for (const child of Object.values(value)) deepFreeze(child);
	return Object.freeze(value);
}
