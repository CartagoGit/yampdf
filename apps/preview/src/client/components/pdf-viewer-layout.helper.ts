export interface PdfViewerPageBounds {
	readonly width: number;
	readonly height: number;
}

export interface PdfViewerPageMeasurement extends PdfViewerPageBounds {
	readonly page: number;
}

export interface PdfViewerLayoutOptions {
	readonly pageCount: number;
	readonly fallback: PdfViewerPageBounds;
	readonly measurements?: Iterable<PdfViewerPageMeasurement>;
	readonly pixelsPerPoint: number;
	readonly labelHeight: number;
	readonly gap: number;
}

export interface PdfViewerPageRange {
	readonly first: number;
	readonly last: number;
}

export interface PdfViewerReadingAnchor {
	readonly page: number;
	readonly region: 'label' | 'surface' | 'gap';
	readonly position: number;
	readonly viewportOffset: number;
}

function clamp(value: number, maximum: number): number {
	return Math.min(Math.max(value, 0), maximum);
}

function surfacePixels(points: number, pixelsPerPoint: number): number {
	return Math.max(1, points * pixelsPerPoint);
}

function requireNonnegative(value: number, name: string): void {
	if (!Number.isFinite(value) || value < 0) throw new RangeError(`Invalid PDF viewer ${name}`);
}

function copyBounds(bounds: PdfViewerPageBounds): PdfViewerPageBounds {
	if (!Number.isFinite(bounds.width) || !Number.isFinite(bounds.height) || bounds.width <= 0 || bounds.height <= 0) {
		throw new RangeError('Invalid PDF viewer page bounds');
	}
	return { width: bounds.width, height: bounds.height };
}

function lowerBound(length: number, beforeTarget: (index: number) => boolean): number {
	let first = 0;
	let end = length;
	while (first < end) {
		const middle = first + Math.floor((end - first) / 2);
		if (beforeTarget(middle)) first = middle + 1;
		else end = middle;
	}
	return first;
}

/** One fallback stride plus prefix corrections for measured pages. */
export class PdfViewerLayout {
	readonly pageCount: number;
	readonly height: number;
	private readonly fallback: PdfViewerPageBounds;
	private readonly measurements = new Map<number, PdfViewerPageBounds>();
	private readonly measuredPages: number[];
	private readonly heightCorrections: number[] = [0];
	private readonly fallbackHeight: number;
	private readonly pixelsPerPoint: number;
	private readonly labelHeight: number;
	private readonly gap: number;

	constructor(options: PdfViewerLayoutOptions) {
		const { pageCount, fallback, measurements, pixelsPerPoint, labelHeight, gap } = options;
		if (!Number.isSafeInteger(pageCount) || pageCount < 0) throw new RangeError('Invalid PDF viewer page count');
		if (!Number.isFinite(pixelsPerPoint) || pixelsPerPoint <= 0) throw new RangeError('Invalid PDF viewer scale');
		requireNonnegative(labelHeight, 'label height');
		requireNonnegative(gap, 'page gap');
		this.pageCount = pageCount;
		this.pixelsPerPoint = pixelsPerPoint;
		this.labelHeight = labelHeight;
		this.gap = gap;
		this.fallback = copyBounds(fallback);
		this.fallbackHeight = surfacePixels(this.fallback.height, pixelsPerPoint);
		for (const measurement of measurements ?? []) {
			this.requirePage(measurement.page);
			const bounds = copyBounds(measurement);
			if (bounds.width === this.fallback.width && bounds.height === this.fallback.height) {
				this.measurements.delete(measurement.page);
			} else {
				this.measurements.set(measurement.page, bounds);
			}
		}
		this.measuredPages = [...this.measurements.keys()].sort((a, b) => a - b);
		let correction = 0;
		for (const page of this.measuredPages) {
			correction += surfacePixels(this.measurements.get(page)!.height, pixelsPerPoint) - this.fallbackHeight;
			this.heightCorrections.push(correction);
		}
		this.height = pageCount === 0 ? 0 : this.offsetBefore(pageCount) - gap;
		if (!Number.isFinite(this.height) || this.height > Number.MAX_SAFE_INTEGER) {
			throw new RangeError('PDF viewer layout exceeds the safe coordinate range');
		}
	}

	pageStart(page: number): number {
		this.requirePage(page);
		return this.offsetBefore(page - 1);
	}

	surfaceSize(page: number): PdfViewerPageBounds {
		this.requirePage(page);
		const bounds = this.measurements.get(page) ?? this.fallback;
		return {
			width: surfacePixels(bounds.width, this.pixelsPerPoint),
			height: surfacePixels(bounds.height, this.pixelsPerPoint),
		};
	}

	fitPixelsPerPoint(viewport: PdfViewerPageBounds, minimum: number, maximum: number): number {
		if (!this.pageCount) return maximum;
		const fixedHeight = this.spacingBefore(this.pageCount) - this.gap;
		if (viewport.width < 1 || fixedHeight + this.pageCount > viewport.height) return minimum;

		const fallbackCount = this.pageCount - this.measurements.size;
		let widest = fallbackCount ? this.fallback.width : 0;
		for (const { width } of this.measurements.values()) widest = Math.max(widest, width);

		const fitsHeight = (scale: number): boolean => {
			let height = fixedHeight + fallbackCount * surfacePixels(this.fallback.height, scale);
			for (const measured of this.measurements.values()) height += surfacePixels(measured.height, scale);
			return height <= viewport.height;
		};
		let upper = Math.min(maximum, viewport.width / widest);
		if (upper <= minimum || !fitsHeight(minimum)) return minimum;
		if (fitsHeight(upper)) return upper;

		// Surface heights are monotone, with a different one-pixel threshold for each page size.
		let lower = minimum;
		for (let step = 0; step < 40; step++) {
			const middle = (lower + upper) / 2;
			if (fitsHeight(middle)) lower = middle;
			else upper = middle;
		}
		return lower;
	}

	pageAt(offset: number): number | null {
		if (!Number.isFinite(offset)) throw new RangeError('Invalid PDF viewer offset');
		if (this.pageCount === 0) return null;
		const target = clamp(offset, this.height);
		const page = lowerBound(this.pageCount, (index) => this.offsetBefore(index) <= target);
		return Math.max(1, page);
	}

	visibleRange(offset: number, viewportHeight: number, overscan = 0): PdfViewerPageRange | null {
		requireNonnegative(viewportHeight, 'viewport height');
		if (!Number.isSafeInteger(overscan) || overscan < 0) throw new RangeError('Invalid PDF viewer overscan');
		const first = this.pageAt(offset);
		if (first === null) return null;
		const end = clamp(offset, this.height) + viewportHeight;
		const last = this.pageAt(Math.min(end, this.height)) ?? first;
		const visibleLast = last > first && this.pageStart(last) === end ? last - 1 : last;
		return { first: Math.max(1, first - overscan), last: Math.min(this.pageCount, visibleLast + overscan) };
	}

	captureAnchor(scrollTop: number, viewportOffset = 0): PdfViewerReadingAnchor | null {
		requireNonnegative(viewportOffset, 'anchor viewport offset');
		const page = this.pageAt(scrollTop + viewportOffset);
		if (page === null) return null;
		const { labelHeight } = this;
		const inside = clamp(scrollTop + viewportOffset, this.height) - this.pageStart(page);
		if (inside < labelHeight) return { page, region: 'label', position: inside, viewportOffset };
		const height = this.surfaceSize(page).height;
		const surfaceOffset = inside - labelHeight;
		return surfaceOffset < height
			? { page, region: 'surface', position: surfaceOffset / height, viewportOffset }
			: { page, region: 'gap', position: surfaceOffset - height, viewportOffset };
	}

	restoreAnchor(anchor: PdfViewerReadingAnchor): number {
		const { labelHeight, gap } = this;
		const pageStart = this.pageStart(anchor.page);
		const { height } = this.surfaceSize(anchor.page);
		let position = Math.min(anchor.position, labelHeight);
		if (anchor.region === 'surface') position = labelHeight + clamp(anchor.position, 1) * height;
		if (anchor.region === 'gap') position = labelHeight + height + clamp(anchor.position, gap);
		return clamp(pageStart + position - anchor.viewportOffset, this.height);
	}

	private requirePage(page: number): void {
		if (!Number.isSafeInteger(page) || page < 1 || page > this.pageCount) {
			throw new RangeError(`Invalid PDF viewer page ${page}`);
		}
	}

	private spacingBefore(pageCount: number): number {
		return pageCount * (this.labelHeight + this.gap);
	}

	private offsetBefore(pageCount: number): number {
		const count = lowerBound(this.measuredPages.length, (index) => this.measuredPages[index]! <= pageCount);
		return pageCount * this.fallbackHeight + this.spacingBefore(pageCount) + this.heightCorrections[count]!;
	}
}

export const PDF_VIEWER_MAX_TRACK_HEIGHT = 8_000_000;
const PDF_VIEWER_LOCAL_SCROLL_RADIUS = 4_096;

/** Maps a large logical document to a safe DOM height with a one-to-one reading window. */
export class PdfViewerScrollTrack {
	readonly height: number;
	readonly logicalMaximum: number;
	readonly physicalMaximum: number;
	private readonly logicalStart: number;
	private readonly logicalEnd: number;
	private readonly physicalStart: number;
	private readonly physicalEnd: number;

	constructor(logicalHeight: number, viewportHeight: number, readingOffset = 0) {
		requireNonnegative(logicalHeight, 'document height');
		requireNonnegative(viewportHeight, 'viewport height');
		if (viewportHeight >= PDF_VIEWER_MAX_TRACK_HEIGHT) throw new RangeError('PDF viewer exceeds the scroll track height');
		if (!Number.isFinite(readingOffset)) throw new RangeError('Invalid PDF viewer reading offset');
		this.height = Math.min(logicalHeight, PDF_VIEWER_MAX_TRACK_HEIGHT);
		this.logicalMaximum = Math.max(0, logicalHeight - viewportHeight);
		this.physicalMaximum = Math.max(0, this.height - viewportHeight);
		const logicalAnchor = clamp(readingOffset, this.logicalMaximum);
		const physicalAnchor = this.logicalMaximum === 0
			? 0 : logicalAnchor / this.logicalMaximum * this.physicalMaximum;
		const left = Math.min(PDF_VIEWER_LOCAL_SCROLL_RADIUS, physicalAnchor / 2);
		const right = Math.min(PDF_VIEWER_LOCAL_SCROLL_RADIUS, (this.physicalMaximum - physicalAnchor) / 2);
		this.logicalStart = logicalAnchor - left;
		this.logicalEnd = logicalAnchor + right;
		this.physicalStart = physicalAnchor - left;
		this.physicalEnd = physicalAnchor + right;
	}

	toPhysical(logicalOffset: number): number {
		return mapScrollOffset(logicalOffset, this.logicalStart, this.logicalEnd, this.logicalMaximum,
			this.physicalStart, this.physicalEnd, this.physicalMaximum);
	}

	toLogical(physicalOffset: number): number {
		return mapScrollOffset(physicalOffset, this.physicalStart, this.physicalEnd, this.physicalMaximum,
			this.logicalStart, this.logicalEnd, this.logicalMaximum);
	}
}

function mapScrollOffset(
	offset: number, start: number, end: number, maximum: number,
	mappedStart: number, mappedEnd: number, mappedMaximum: number,
): number {
	if (!Number.isFinite(offset)) throw new RangeError('Invalid PDF viewer scroll offset');
	const value = clamp(offset, maximum);
	if (value === 0) return 0;
	if (value === maximum) return mappedMaximum;
	if (value < start) return value / start * mappedStart;
	if (value <= end) return mappedStart + (value - start);
	return mappedEnd + (value - end) / (maximum - end) * (mappedMaximum - mappedEnd);
}
