export type PageSize = string | [string, string];
export type PageSizeUnit = 'mm' | 'cm' | 'in' | 'pt';

const STANDARD_PAGE_SIZES = new Set(['css', 'A3', 'A4', 'A5', 'Letter', 'Legal', '100x50']);
const LENGTH_PATTERN = /^([0-9]+(?:\.[0-9]+)?)(mm|cm|in|pt)$/;

function normalizedLength(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	const match = LENGTH_PATTERN.exec(trimmed);
	if (!match || !Number.isFinite(Number(match[1])) || Number(match[1]) <= 0) return null;
	return trimmed;
}

function normalizedSizePair(value: readonly unknown[]): [string, string] | null {
	if (value.length !== 2) return null;
	const width = normalizedLength(value[0]);
	const height = normalizedLength(value[1]);
	return width && height ? [width, height] : null;
}

export function normalizePageSize(value: unknown): PageSize | null {
	if (typeof value === 'string') {
		const trimmed = value.trim();
		if (trimmed === '100x50') return ['100mm', '50mm'];
		if (STANDARD_PAGE_SIZES.has(trimmed)) return trimmed;
		const lengths = trimmed.split(/\s+/);
		return lengths.length === 2 ? normalizedSizePair(lengths) : null;
	}
	return Array.isArray(value) ? normalizedSizePair(value) : null;
}

export function pageSizeForItem(defaultSize: PageSize, item: unknown, _pageIndex?: number): PageSize {
	if (item === null || typeof item !== 'object' || Array.isArray(item)) return defaultSize;
	const value = (item as { size?: unknown }).size;
	return normalizePageSize(value) ?? defaultSize;
}

export function resolvePageSize(
	selection: string,
	width: string,
	height: string,
	unit: PageSizeUnit,
): PageSize | null {
	if (selection !== 'custom') return selection;
	const numericWidth = Number(width);
	const numericHeight = Number(height);
	if (!Number.isFinite(numericWidth) || numericWidth <= 0) return null;
	if (!Number.isFinite(numericHeight) || numericHeight <= 0) return null;
	return [`${numericWidth}${unit}`, `${numericHeight}${unit}`];
}

export interface PageSizeControlState {
	selection: string;
	width: string;
	height: string;
	unit: PageSizeUnit;
}

function asMillimeters(value: number, unit: PageSizeUnit): number {
	if (unit === 'cm') return value * 10;
	if (unit === 'in') return value * 25.4;
	if (unit === 'pt') return value * 25.4 / 72;
	return value;
}

export function pageSizeControlState(size: PageSize): PageSizeControlState {
	if (typeof size === 'string' && STANDARD_PAGE_SIZES.has(size)) {
		return { selection: size, width: '100', height: '50', unit: 'mm' };
	}
	const pair = Array.isArray(size) ? size : (() => {
		const values = typeof size === 'string' ? size.trim().split(/\s+/) : [];
		return values.length === 2 ? values : null;
	})() as [string, string] | null;
	if (!pair) return { selection: 'custom', width: '100', height: '50', unit: 'mm' };
	const width = LENGTH_PATTERN.exec(pair[0]);
	const height = LENGTH_PATTERN.exec(pair[1]);
	if (!width || !height) return { selection: 'custom', width: '100', height: '50', unit: 'mm' };
	const widthUnit = width[2] as PageSizeUnit;
	const heightUnit = height[2] as PageSizeUnit;
	if (widthUnit === heightUnit) {
		return { selection: 'custom', width: width[1]!, height: height[1]!, unit: widthUnit };
	}
	return {
		selection: 'custom',
		width: String(Number(asMillimeters(Number(width[1]), widthUnit).toFixed(4))),
		height: String(Number(asMillimeters(Number(height[1]), heightUnit).toFixed(4))),
		unit: 'mm',
	};
}
