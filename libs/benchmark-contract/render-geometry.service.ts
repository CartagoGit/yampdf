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
