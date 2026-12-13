import { createHash } from 'node:crypto';
import type { SyntheticCorpusSpec } from './workload.model.ts';

export interface SyntheticFixtureRecord {
	readonly index: number;
	readonly key: string;
	readonly widthPt: number;
	readonly heightPt: number;
	readonly language: 'en' | 'es' | 'ar';
	readonly textDirection: 'ltr' | 'rtl';
	readonly body: string;
	readonly paragraphWordCount: number;
	readonly lineItemCount: number;
	readonly svgAssetCount: number;
	readonly rasterAssetCount: number;
	readonly fontFamily: string;
	readonly rotationDegrees: 0 | 90 | 180 | 270;
	readonly linkCount: number;
	readonly formFieldCount: number;
	readonly pageBreakAfter: boolean;
	readonly sourceDocumentIndex: number;
	readonly occurrenceIndex: number;
	readonly sourcePageNumber: number;
	readonly rangeIndex: number | null;
	readonly selectedOutputIndices: readonly number[];
	readonly outputRotations: readonly (0 | 90 | 180 | 270)[];
	readonly sheetIndex: number | null;
	readonly sheetRow: number | null;
	readonly sheetColumn: number | null;
	readonly syntheticSignerAlias: 'synthetic-benchmark-signer' | null;
	readonly syntheticTrustedRootLabel: 'synthetic-benchmark-root' | null;
}

export const SYNTHETIC_RECORDS_FIXTURE_SPEC: SyntheticCorpusSpec = {
	generator: 'yampdf-synthetic-v1', profile: 'invoice', seed: 20261213, recordCount: 4,
	dimensions: { pageWidthPt: 595.28, pageHeightPt: 841.89, recordsPerPage: 2 },
	distributions: { localeWeights: { en: 1, es: 0, ar: 0 }, paragraphWords: [2, 3], lineItems: [1, 2] },
	layoutRequirements: ['ordered records', 'deterministic page size'],
};

function randomFor(seed: number, index: number): () => number {
	let state = (seed ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0;
	return () => {
		state ^= state << 13;
		state ^= state >>> 17;
		state ^= state << 5;
		return (state >>> 0) / 0x1_0000_0000;
	};
}

export function syntheticFixtureRecord(spec: SyntheticCorpusSpec, index: number): SyntheticFixtureRecord {
	if (!Number.isSafeInteger(spec.seed) || !Number.isSafeInteger(index) || index < 0 || index >= spec.recordCount) {
		throw new Error('Synthetic fixture index and seed must be safe integers within the corpus');
	}
	const random = randomFor(spec.seed, index);
	const weights = spec.distributions.localeWeights ?? { en: 1, es: 0, ar: 0 };
	const totalWeight = weights.en + weights.es + weights.ar;
	if (!(totalWeight > 0) || [weights.en, weights.es, weights.ar].some((weight) => weight < 0)) throw new Error('Invalid synthetic locale weights');
	const localeRoll = random() * totalWeight;
	const language = localeRoll < weights.en ? 'en' : localeRoll < weights.en + weights.es ? 'es' : 'ar';
	const rangeValue = (range: readonly [number, number]) => range[0] + Math.floor(random() * (range[1] - range[0] + 1));
	const widthDelta = rangeValue(spec.distributions.pageWidthJitterPt ?? [0, 0]);
	const heightDelta = rangeValue(spec.distributions.pageHeightJitterPt ?? [0, 0]);
	const paragraphWords = spec.distributions.paragraphWords ?? [24, 24];
	const lineItems = spec.distributions.lineItems ?? [3, 3];
	const svgAssets = spec.distributions.svgAssets ?? [0, 0];
	const rasterAssets = spec.distributions.rasterAssets ?? [0, 0];
	const rotations = spec.distributions.pageRotations ?? { '0': 1, '90': 0, '180': 0, '270': 0 };
	const rotationTotal = rotations['0'] + rotations['90'] + rotations['180'] + rotations['270'];
	if (!(rotationTotal > 0)) throw new Error('Synthetic rotation weights must have a positive sum');
	const rotationRoll = random() * rotationTotal;
	let rotation: 0 | 90 | 180 | 270 = 0;
	let rotationCursor = rotations['0'];
	if (rotationRoll >= rotationCursor) { rotation = 90; rotationCursor += rotations['90']; }
	if (rotationRoll >= rotationCursor) { rotation = 180; rotationCursor += rotations['180']; }
	if (rotationRoll >= rotationCursor) rotation = 270;
	const sourceCount = spec.sourceDocumentCount ?? spec.recordCount;
	if (!Number.isSafeInteger(sourceCount) || sourceCount < 1 || sourceCount > spec.recordCount) throw new Error('Invalid synthetic source document count');
	const repeated = spec.profile === 'repeated-pdf';
	const sourceDocumentIndex = repeated ? 0 : index % sourceCount;
	const occurrenceIndex = repeated ? index : 0;
	const localeWords = language === 'ar' ? 'نص عربي تجريبي' : language === 'es' ? 'texto de prueba' : 'synthetic sample text';
	const paragraphWordCount = rangeValue(paragraphWords);
	const body = `${localeWords} record-${index.toString().padStart(6, '0')} seed-${spec.seed.toString(16)} ${Array.from({ length: paragraphWordCount }, (_, word) => `word${word}`).join(' ')}`;
	const fontFamily = spec.distributions.fontFamilies?.length
		? spec.distributions.fontFamilies[Math.floor(random() * spec.distributions.fontFamilies.length)]!
		: 'YamPdfSyntheticSans';
	const pageBreakEvery = spec.distributions.pageBreakEvery ?? 0;
	const ranges = spec.operationSettings?.ranges ?? [];
	const rangeIndex = ranges.findIndex(({ startPage, endPage }) => index + 1 >= startPage && index + 1 <= endPage);
	const selected = (spec.operationSettings?.selections ?? []).flatMap(({ sourcePage, outputRotation }, outputIndex) =>
		sourcePage === index + 1 ? [{ outputIndex, outputRotation }] : []);
	const sheet = spec.operationSettings?.sheet;
	return {
		index, key: `fixture-${index.toString().padStart(6, '0')}`,
		widthPt: spec.dimensions.pageWidthPt + widthDelta,
		heightPt: spec.dimensions.pageHeightPt + heightDelta,
		language, textDirection: language === 'ar' ? 'rtl' : 'ltr', body, paragraphWordCount,
		lineItemCount: rangeValue(lineItems), svgAssetCount: rangeValue(svgAssets), rasterAssetCount: rangeValue(rasterAssets), fontFamily,
		rotationDegrees: rotation,
		linkCount: rangeValue(spec.distributions.links ?? [0, 0]),
		formFieldCount: rangeValue(spec.distributions.formFields ?? [0, 0]),
		pageBreakAfter: pageBreakEvery > 0 && (index + 1) % pageBreakEvery === 0,
		sourceDocumentIndex, occurrenceIndex,
		sourcePageNumber: index + 1,
		rangeIndex: rangeIndex >= 0 ? rangeIndex : null,
		selectedOutputIndices: selected.map(({ outputIndex }) => outputIndex),
		outputRotations: selected.map(({ outputRotation }) => outputRotation),
		sheetIndex: sheet ? Math.floor(index / (sheet.columns * sheet.rows)) : null,
		sheetRow: sheet ? Math.floor(index / sheet.columns) % sheet.rows : null,
		sheetColumn: sheet ? index % sheet.columns : null,
		syntheticSignerAlias: spec.profile === 'authorized-signature-fixture' ? 'synthetic-benchmark-signer' : null,
		syntheticTrustedRootLabel: spec.profile === 'authorized-signature-fixture' ? 'synthetic-benchmark-root' : null,
	};
}

function canonical(value: unknown): unknown {
	if (Array.isArray(value)) return value.map(canonical);
	if (value && typeof value === 'object') {
		return Object.fromEntries(Object.entries(value).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
			.map(([key, child]) => [key, canonical(child)]));
	}
	return value;
}

/** Hashes the deterministic recipe manifest, never claims to hash materialized PDFs. */
export function syntheticRecipeSha256(spec: SyntheticCorpusSpec): string {
	if (spec.generator !== 'yampdf-synthetic-v1' || !Number.isSafeInteger(spec.recordCount) || spec.recordCount < 1
		|| !Number.isSafeInteger(spec.seed)) {
		throw new Error('Unsupported or invalid synthetic corpus specification');
	}
	return createHash('sha256').update(JSON.stringify(canonical(spec))).digest('hex');
}
