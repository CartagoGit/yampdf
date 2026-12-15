export interface NativeImagePlacementEvidence {
	placementId: string;
	pageIndex: number | null;
	source: { kind: string; mime: string | null; sha256: string | null; pixelSha256: string | null; byteLength: number | null };
	natural: { widthPx: number | null; heightPx: number | null };
	printed: { cssWidthPx: number | null; cssHeightPx: number | null; widthPt: number | null; heightPt: number | null };
	embedded: { status: string; widthPx: number | null; heightPx: number | null; colorComponents: number | null; retainedPixelRatio: number | null; psnrDb: number | null };
}

export interface NativeRenderImageEvidence {
	schemaVersion: 1;
	complete: boolean;
	truncated: boolean;
	omittedPlacementCount: number;
	placements: NativeImagePlacementEvidence[];
}

export type NativeProjectionEvidence =
	| { schemaVersion: 1; documents: Array<{ sourceOrdinal: number; evidence: NativeRenderImageEvidence | null }> }
	| { schemaVersion: 1; available: false; reason: 'metadataLimit' };

function object(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function nonNegativeInteger(value: unknown): value is number {
	return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function finiteMeasure(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value);
}

function optionalMeasure(value: unknown, predicate: (measure: unknown) => boolean): boolean {
	return value === null || predicate(value);
}

function dimensions(value: unknown): boolean {
	return object(value) && optionalMeasure(value.widthPx, nonNegativeInteger) && optionalMeasure(value.heightPx, nonNegativeInteger);
}

function digest(value: unknown): boolean {
	return value === null || (typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value));
}

const sourceKinds = new Set(['inline-data', 'local-file', 'blob', 'remote', 'other', 'unknown']);

export function isImageSourceEvidence(value: unknown): value is NativeImagePlacementEvidence['source'] {
	return object(value) && typeof value.kind === 'string' && sourceKinds.has(value.kind)
		&& (value.mime === null || (typeof value.mime === 'string' && /^image\/[a-z\d.+-]+$/iu.test(value.mime)))
		&& digest(value.sha256) && digest(value.pixelSha256) && optionalMeasure(value.byteLength, nonNegativeInteger);
}

function placement(value: unknown): value is NativeImagePlacementEvidence {
	if (!object(value) || typeof value.placementId !== 'string' || value.placementId.length === 0
		|| !optionalMeasure(value.pageIndex, nonNegativeInteger) || !isImageSourceEvidence(value.source)
		|| !dimensions(value.natural) || !object(value.printed) || !object(value.embedded)) return false;
	const { printed, embedded } = value;
	return [printed.cssWidthPx, printed.cssHeightPx, printed.widthPt, printed.heightPt].every((item) => optionalMeasure(item, finiteMeasure))
		&& (embedded.status === 'unmatched' || embedded.status === 'exact-pixels') && dimensions(embedded)
		&& optionalMeasure(embedded.colorComponents, nonNegativeInteger)
		&& optionalMeasure(embedded.retainedPixelRatio, finiteMeasure) && optionalMeasure(embedded.psnrDb, finiteMeasure);
}

function renderEvidence(value: unknown): value is NativeRenderImageEvidence {
	if (!object(value) || value.schemaVersion !== 1 || typeof value.complete !== 'boolean'
		|| typeof value.truncated !== 'boolean' || !nonNegativeInteger(value.omittedPlacementCount) || !Array.isArray(value.placements)
		|| !value.placements.every(placement)) return false;
	return new Set(value.placements.map(({ placementId }) => placementId)).size === value.placements.length;
}

type NativeDocumentEvidence = Extract<NativeProjectionEvidence, { documents: unknown }>['documents'][number];

export function isImageEvidenceDocuments(value: unknown): value is NativeDocumentEvidence[] {
	if (!Array.isArray(value)) return false;
	const ordinals = new Set<number>();
	for (const item of value) {
		if (!object(item) || !nonNegativeInteger(item.sourceOrdinal) || ordinals.has(item.sourceOrdinal)
			|| (item.evidence !== null && !renderEvidence(item.evidence))) return false;
		ordinals.add(item.sourceOrdinal);
	}
	return true;
}

export function isNativeProjectionEvidence(value: unknown): value is NativeProjectionEvidence {
	return object(value) && value.schemaVersion === 1 && (Object.hasOwn(value, 'available')
		? value.available === false && value.reason === 'metadataLimit' && !Object.hasOwn(value, 'documents')
		: isImageEvidenceDocuments(value.documents));
}
