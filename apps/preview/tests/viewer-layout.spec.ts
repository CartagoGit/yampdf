import { describe, expect, test } from 'bun:test';
import {
	PDF_VIEWER_MAX_TRACK_HEIGHT,
	PdfViewerLayout,
	PdfViewerScrollTrack,
} from '../src/client/components/pdf-viewer-layout.helper';
import { calculatePdfScaleAtZoom, PDF_ZOOM_MAX, PDF_ZOOM_MIN } from '../src/client/pdfview.ui';

const portrait = { width: 612, height: 792 };
const landscape = { width: 792, height: 612 };
const pageCount = 200_000;
const viewport = 720;
const labelHeight = 18;
const gap = 16;

describe('PDF viewer logical page geometry', () => {
	test.each([
		[pageCount, PDF_ZOOM_MIN],
		[pageCount, PDF_ZOOM_MAX],
		[400_000, PDF_ZOOM_MAX],
	])('keeps exact navigation across %p pages at zoom %p', (total, zoom) => {
		const pixelsPerPoint = calculatePdfScaleAtZoom(portrait, zoom);
		const layout = new PdfViewerLayout({ pageCount: total, fallback: portrait, pixelsPerPoint, labelHeight, gap });
		const stride = Math.max(1, portrait.height * pixelsPerPoint) + labelHeight + gap;
		expect(layout.height).toBeCloseTo(total * stride - gap, 5);
		for (const page of [1, total / 2, total]) {
			expect(layout.pageAt(layout.pageStart(page))).toBe(page);
		}
		expect(layout.pageAt(layout.height)).toBe(total);
		const deepPage = total - 1_000;
		expect(layout.visibleRange(layout.pageStart(deepPage), stride * 0.9, 2))
			.toEqual({ first: deepPage - 2, last: deepPage + 2 });
	});

	test('indexes sparse size corrections without losing fixed page chrome', () => {
		const layout = new PdfViewerLayout({
			pageCount, fallback: portrait, pixelsPerPoint: 2, labelHeight, gap,
			measurements: [
				{ page: 100_000, ...landscape },
				{ page: 2, ...landscape },
				{ page: 2, ...portrait },
			],
		});
		const stride = 2 * portrait.height + labelHeight + gap;
		expect(layout.pageStart(3)).toBe(2 * stride);
		expect(layout.pageStart(100_001)).toBe(100_000 * stride + 2 * (landscape.height - portrait.height));
		expect(layout.surfaceSize(100_000)).toEqual({ width: 2 * landscape.width, height: 2 * landscape.height });
		expect(layout.pageAt(layout.pageStart(100_001) - 0.25)).toBe(100_000);
		expect(layout.visibleRange(layout.pageStart(100_000), 2 * landscape.height + labelHeight + gap))
			.toEqual({ first: 100_000, last: 100_000 });
	});

	test('anchors the same content, caption offset or gap when the zoom changes', () => {
		const measurements = [{ page: 100_003, ...landscape }];
		const before = new PdfViewerLayout({ pageCount, fallback: portrait, pixelsPerPoint: 1, labelHeight, gap, measurements });
		const after = new PdfViewerLayout({ pageCount, fallback: portrait, pixelsPerPoint: 2, labelHeight, gap, measurements });
		const page = 100_003;
		const viewportOffset = 100;
		for (const [beforeOffset, afterOffset] of [
			[9, 9],
			[labelHeight + 153, labelHeight + 306],
			[labelHeight + 612 + 7, labelHeight + 1224 + 7],
		] as const) {
			const anchor = before.captureAnchor(before.pageStart(page) + beforeOffset - viewportOffset, viewportOffset);
			expect(anchor?.page).toBe(page);
			expect(after.restoreAnchor(anchor!)).toBe(after.pageStart(page) + afterOffset - viewportOffset);
		}
	});

	test('handles empty documents and rejects invalid geometry', () => {
		const options = { pageCount: 0, fallback: portrait, pixelsPerPoint: 1, labelHeight, gap };
		const empty = new PdfViewerLayout(options);
		expect(empty.height).toBe(0);
		expect(empty.pageAt(0)).toBeNull();
		expect(empty.visibleRange(0, viewport)).toBeNull();
		expect(empty.captureAnchor(0)).toBeNull();
		expect(() => empty.surfaceSize(1)).toThrow(RangeError);
		expect(() => new PdfViewerLayout({ ...options, pageCount: 2.5 })).toThrow(RangeError);
		expect(() => new PdfViewerLayout({ ...options, pixelsPerPoint: 0 })).toThrow(RangeError);
		expect(() => new PdfViewerLayout({ ...options, pageCount, fallback: { ...portrait, height: NaN } })).toThrow(RangeError);
		expect(() => new PdfViewerLayout({ ...options, pageCount, measurements: [{ ...portrait, page: pageCount + 1 }] })).toThrow(RangeError);
	});
});

describe('PDF viewer physical scroll track', () => {
	test('retains the native scale when the document fits the physical track', () => {
		const track = new PdfViewerScrollTrack(50_000, viewport, 19_000);
		expect(track.height).toBe(50_000);
		expect(track.toLogical(45_000)).toBe(45_000);
		expect(track.toPhysical(45_000)).toBe(45_000);
		const short = new PdfViewerScrollTrack(300, viewport);
		expect(short.toLogical(5)).toBe(0);
		expect(short.toPhysical(5)).toBe(0);
	});

	test.each([0, 347_000_000, 1_199_999_280])(
		'keeps long-document scrolling monotone and one-to-one near the reading offset %p',
		(readingOffset) => {
			const track = new PdfViewerScrollTrack(1_200_000_000, viewport, readingOffset);
			expect(track.height).toBe(PDF_VIEWER_MAX_TRACK_HEIGHT);
			expect(track.toPhysical(0)).toBe(0);
			expect(track.toLogical(track.physicalMaximum)).toBe(track.logicalMaximum);
			const physicalAnchor = track.toPhysical(readingOffset);
			const distance = physicalAnchor + 64 > track.physicalMaximum ? -64 : 64;
			expect(track.toLogical(physicalAnchor + distance)).toBeCloseTo(readingOffset + distance, 5);
			let previous = -1;
			for (let fraction = 0; fraction <= 100; fraction++) {
				const logical = fraction / 100 * track.logicalMaximum;
				const physical = track.toPhysical(logical);
				expect(physical).toBeGreaterThan(previous);
				expect(track.toLogical(physical)).toBeCloseTo(logical, 5);
				previous = physical;
			}
		},
	);
});
