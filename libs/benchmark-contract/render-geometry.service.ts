import type { BenchmarkWorkload } from './workload.registry.ts';

export const MEDIA_BOX_TOLERANCE_PT = 0.5;

export function readRenderBoxes(qpdfJson: string): number[][] {
	const parsed: unknown = JSON.parse(qpdfJson);
	if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('qpdf render JSON root is invalid');
	const root = parsed as { pages?: unknown; qpdf?: unknown };
	if (!Array.isArray(root.pages) || !Array.isArray(root.qpdf) || !root.qpdf[1] || typeof root.qpdf[1] !== 'object') {
		throw new Error('qpdf render JSON does not contain page and object evidence');
	}
	const objectTable = root.qpdf[1] as Record<string, unknown>;
	return root.pages.map((rawPage, index) => {
		if (!rawPage || typeof rawPage !== 'object' || Array.isArray(rawPage) || typeof (rawPage as { object?: unknown }).object !== 'string') {
			throw new Error(`qpdf render page ${index + 1} lacks an object reference`);
		}
		const entry = objectTable[`obj:${(rawPage as { object: string }).object}`];
		const box = entry && typeof entry === 'object' && 'value' in entry
			? (entry as { value?: Record<string, unknown> }).value?.['/MediaBox'] : undefined;
		if (!Array.isArray(box) || box.length !== 4 || box.some((part) => typeof part !== 'number' || !Number.isFinite(part))) {
			throw new Error(`qpdf render page ${index + 1} has no concrete media box`);
		}
		return box as number[];
	});
}

export function renderBox(widthMm: number, heightMm: number): number[] {
	return [0, 0, widthMm * 72 / 25.4, heightMm * 72 / 25.4];
}

export function matchesRenderBox(box: readonly number[], expected: readonly number[]): boolean {
	return box.length === 4 && expected.length === 4
		&& box.every((dimension, index) => Math.abs(dimension - expected[index]!) <= MEDIA_BOX_TOLERANCE_PT);
}

export function rasterSize(value: unknown): readonly [number, number] | null {
	if (!Array.isArray(value) || value.length !== 2) return null;
	const [width, height] = value;
	return Number.isSafeInteger(width) && width > 0 && Number.isSafeInteger(height) && height > 0
		? [width, height] : null;
}

export function rasterMetric(value: unknown): number | null {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

/** Apply the same physical raster checks to new results and archived receipts. */
export function classifyRasterOutcome(
	result: Record<string, unknown>, tolerance: NonNullable<BenchmarkWorkload['semantics']['rasterTolerance']>,
): 'validated' | 'invalid-output' {
	const left = rasterSize(result.yampdfSize);
	const right = rasterSize(result.comparatorSize);
	const mean = rasterMetric(result.meanLumaDifference);
	const ratio = rasterMetric(result.pixelsOver16Ratio);
	return left && right && left[0] === right[0] && left[1] === right[1]
		&& mean !== null && mean <= tolerance.maxMeanLumaDifference
		&& ratio !== null && ratio <= tolerance.maxPixelsOver16Ratio
		? 'validated' : 'invalid-output';
}
