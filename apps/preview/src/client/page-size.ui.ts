export type PageSize = string | [string, string];
export type PageSizeUnit = 'mm' | 'cm' | 'in' | 'pt';

const STANDARD_PAGE_SIZES = new Set(['css', 'A4', 'A5', 'Letter', '100x50']);
const LENGTH_PATTERN = /^([0-9]+(?:\.[0-9]+)?)(mm|cm|in|pt)$/;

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
