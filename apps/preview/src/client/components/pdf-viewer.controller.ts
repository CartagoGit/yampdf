import { t, type Lang, type StringKey } from '../i18n.ui.ts';
import {
	MAX_PDF_RENDER_PAGES,
	MAX_PDF_VIEWER_WINDOW_PAGES,
	NATIVE_PDF_CSS_SCALE,
	PDF_ZOOM_MAX,
	PDF_ZOOM_MIN,
	adaptivePdfRasterBudget,
	cachedFirstPageBounds,
	calculateFitZoom,
	calculatePdfScaleAtZoom,
	destroyPdfRenderCache,
	pdfBytesSha256,
	renderPdfPageWindow,
	visiblePageNumbers,
	type PdfRasterBudget,
	type PdfFitMode,
	type PdfPageBounds,
	type PdfPageCanvasRender,
} from '../pdfview.ui.ts';
import type { PdfRangeSource } from '../pdf-range-source.ui.ts';
import type { RepeatedPageGeometry } from '../../domain/document-publication.model.ts';

import { PdfViewerLayout, PdfViewerScrollTrack, type PdfViewerPageRange, type PdfViewerReadingAnchor } from './pdf-viewer-layout.helper.ts';

interface ViewerGeometry {
	readonly fallback: PdfPageBounds;
	readonly measured: Map<number, PdfPageBounds>;
}

const DEFAULT_PAGE_BOUNDS = { width: 612, height: 792 };
const MOUNT_OVERSCAN = 2;
const SCROLL_RECENTER_DELTA = 2_000;

function boundsFromInfo(info?: ViewerPdfInfo | null): ViewerGeometry {
	const measured = new Map<number, PdfPageBounds>();
	let fallback = info?.firstPage ?? DEFAULT_PAGE_BOUNDS;
	if (info?.boxesMm && info.boxesMm.length === info.pages) {
		let first = true;
		for (const [index, box] of info.boxesMm.entries()) {
			const bounds = { width: box.w * 72 / 25.4, height: box.h * 72 / 25.4 };
			if (![bounds.width, bounds.height].every((value) => Number.isFinite(value) && value > 0)) continue;
			if (first) {
				fallback = bounds;
				first = false;
			} else if (bounds.width !== fallback.width || bounds.height !== fallback.height) {
				measured.set(index + 1, bounds);
			}
		}
	} else {
		const sourceRuns = info?.repeatGeometry?.sourceBoxesMm;
		const firstRun = Array.isArray(sourceRuns) ? sourceRuns.find((box) =>
			Number.isFinite(box.w) && box.w > 0 && Number.isFinite(box.h) && box.h > 0,
		) : undefined;
		if (firstRun) {
			const width = firstRun.w * 72 / 25.4;
			const height = firstRun.h * 72 / 25.4;
			if (Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0) {
				fallback = { width, height };
			}
		}
	}
	return { fallback, measured };
}

export interface ViewerPdfInfo {
	readonly firstPage?: PdfPageBounds;
	readonly pages: number;
	readonly boxesMm?: readonly { readonly w: number; readonly h: number }[];
	readonly repeatGeometry?: RepeatedPageGeometry;
}

export interface ViewerCandidate {
	readonly pdf: ArrayBuffer | PdfRangeSource;
	readonly info: ViewerPdfInfo;
	readonly publicationId: string;
	readonly verifiedPdfSha256?: string;
	readonly source?: 'local' | 'browser-operation';
}

export interface PreparedViewer {
	readonly firstPageZoom?: number;
	readonly pages: PdfPageCanvasRender[];
	readonly geometry?: ViewerGeometry;
	readonly documentRevision: number;
	readonly renderRevision: number;
	readonly pdf: ArrayBuffer | PdfRangeSource;
	readonly pageCount: number;
	readonly publicationId: string;
	readonly contentSha256: string;
	readonly replacePdf: boolean;
	readonly info: ViewerPdfInfo;
	readonly source?: 'local' | 'browser-operation';
}

interface ViewerSourceSnapshot {
	readonly pdf: ArrayBuffer | PdfRangeSource;
	readonly info: ViewerPdfInfo;
	readonly publicationId: string;
	readonly contentSha256: string;
	readonly isFinal: boolean;
}

interface LocalPdfOpenEventDetail {
	readonly pdf: ArrayBuffer;
	readonly info: ViewerPdfInfo;
	readonly resolve: (opened: boolean) => void;
	readonly reject: (error: unknown) => void;
}

export interface PdfViewerControllerDependencies {
	readonly language: () => Lang;
	readonly reportFailure: (error: unknown) => void;
	readonly setStatus: (key: StringKey, kind: '' | 'ok' | 'error' | 'busy', suffix?: string) => void;
}

interface ViewerScrollAnchor extends PdfViewerReadingAnchor {
	readonly documentRevision: number;
	readonly publicationId: string;
}

const VIEWER_WINDOW_INTERVAL_MS = 50;
const VIEWER_CRISP_DELAY_MS = 140;
const SHA256_HEX = /^[0-9a-f]{64}$/u;
function pdfIsBytes(value: ArrayBuffer | PdfRangeSource): value is ArrayBuffer { return value instanceof ArrayBuffer; }

interface BrowserViewport {
	zoom: number;
	fit(mode: PdfFitMode): number;
	apply(zoom: number): void;
}

export class PdfViewerController {
	private browserViewport: BrowserViewport | null = null;

	fitBrowserPage(mode: PdfFitMode, [width, height]: readonly [number, number], output: HTMLElement): number {
		const pointsPerMm = 72 / 25.4;
		const inset = 32;
		return calculateFitZoom([{ width: width * pointsPerMm, height: height * pointsPerMm }], mode,
			{ width: output.clientWidth - inset, height: output.clientHeight - inset });
	}

	// Edits in the static studio invalidate both export links and the document
	// that a local PDF would otherwise restore when the reader closes.
	clearBrowserPublication(): void {
		this.revokeFinalPdfUrl();
		this.finalPdfBlob = null;
		this.finalSource = null;
		this.localReturnSource = null;
		this.localReturnExportable = false;
		if (!this.localMode) this.setPdf(new ArrayBuffer(0), { pages: 0 });
		this.setEnabled(false);
	}

	setBrowserViewport(viewport: BrowserViewport | null): void {
		if (viewport && this.localMode) {
			this.localMode = false;
			this.viewerSource.hidden = true;
			this.localPdfStatus.hidden = true;
			this.localReturnSource = null;
			this.localReturnExportable = false;
			this.setPdf(new ArrayBuffer(0), { pages: 0 });
		}
		this.browserViewport = viewport;
		this.setEnabled(viewport !== null || this.hasPdf);
		this.renderFitMode();
	}

	private get visibleZoom(): number {
		return this.browserViewport?.zoom ?? this.zoom;
	}

	private readonly root: HTMLElement;
	private readonly viewer: HTMLDivElement;
	private readonly pages: HTMLDivElement;
	private readonly frameEmpty: HTMLDivElement;
	private readonly resultPanel: HTMLElement;
	private readonly zoomOut: HTMLButtonElement;
	private readonly zoomIn: HTMLButtonElement;
	private readonly fitWidth: HTMLButtonElement;
	private readonly fitPageHeight: HTMLButtonElement;
	private readonly fitAllPages: HTMLButtonElement;
	private readonly resetView: HTMLButtonElement;
	private readonly fullscreen: HTMLButtonElement;
	private readonly zoomLevel: HTMLInputElement;
	private readonly pageJump: HTMLInputElement;
	private readonly pageJumpTotal: HTMLOutputElement;
	private readonly pageCountLabel: HTMLSpanElement;
	private readonly openPdf: HTMLAnchorElement;
	private readonly downloadPdf: HTMLAnchorElement;
	private readonly viewerSource: HTMLSpanElement;
	private readonly returnToPreviewButton: HTMLButtonElement;
	private readonly localPdfStatus: HTMLSpanElement;
	private pdf: ArrayBuffer | PdfRangeSource | null = null;
	private finalPdfBlob: Blob | null = null;
	private finalPdfUrl: string | null = null;
	private publicationId = '';
	private initialFitPending = true;
	private contentSha256 = '';
	private documentRevision = 0;
	private renderRevision = 0;
	private geometry = boundsFromInfo();
	private currentInfo: ViewerPdfInfo = { pages: 0 };
	private localMode = false;
	private returnView = { zoom: 1, page: 1 };
	private localReturnSource: ViewerSourceSnapshot | null = null;
	private localReturnExportable = false;
	private finalSource: ViewerSourceSnapshot | null = null;
	private layout: PdfViewerLayout | null = null;
	private track: PdfViewerScrollTrack | null = null;
	private trackAnchor = 0;
	private readonly sheets = new Map<number, HTMLElement>();
	private crispTimer: ReturnType<typeof setTimeout> | null = null;
	private idleRasterTimer: ReturnType<typeof setTimeout> | null = null;
	private windowTimer: ReturnType<typeof setTimeout> | null = null;
	private windowRenderPending = false;
	private rasterController: AbortController | null = null;
	private zoom = 1;
	private activePage = 1;
	private scrollFrame = 0;
	private pageCount = 0;
	private resizeAnchor: ViewerScrollAnchor | null = null;
	private fittedPageAnchor: ViewerScrollAnchor | null = null;
	private resizeScheduleRevision = 0;
	private exportable = false;
	private lastInteractionAt: number | null = null;
	private suppressBackgroundUntilPublish = false;

	constructor(private readonly dependencies: PdfViewerControllerDependencies) {
		this.viewer = this.element('viewer');
		this.pages = this.element('pages');
		this.frameEmpty = this.element('frameEmpty');
		const resultPanel = document.querySelector<HTMLElement>('.result-panel');
		const root = resultPanel?.querySelector<HTMLElement>('.result-viewer');
		if (!resultPanel || !root) throw new Error('Missing PDF viewer .result-panel');
		this.resultPanel = resultPanel;
		this.root = root;
		this.zoomOut = this.element('zoomOut');
		this.zoomIn = this.element('zoomIn');
		this.fitWidth = this.element('fitWidth');
		this.fitPageHeight = this.element('fitPageHeight');
		this.fitAllPages = this.element('fitAllPages');
		this.resetView = this.element('resetView');
		this.fullscreen = this.element('fullscreen');
		this.zoomLevel = this.element('zoomLevel');
		this.pageJump = this.element('pageJump');
		this.pageJumpTotal = this.element('pageJumpTotal');
		this.pageCountLabel = this.element('pageCount');
		this.openPdf = this.element('openPdf');
		this.downloadPdf = this.element('downloadPdf');
		this.viewerSource = this.element('viewerSource');
		this.returnToPreviewButton = this.element('returnToPreview');
		this.localPdfStatus = this.element('localPdfStatus');
		this.wireEvents();
	}

	currentPdfFile(): (() => File) | null {
		const pdf = this.pdf;
		return pdf && pdfIsBytes(pdf) && this.pageCount && !this.browserViewport
			? () => new File([pdf], 'preview.pdf', { type: 'application/pdf' }) : null;
	}

	get hasPdf(): boolean {
		return this.pdf !== null;
	}

	get totalPages(): number {
		return this.pageCount;
	}

	setPdf(pdf: ArrayBuffer, info?: ViewerPdfInfo | null, publicationId = '', verifiedPdfSha256 = ''): void {
		const resolvedInfo = info ?? { pages: this.pageCount };
		if (this.localMode) {
			this.localReturnSource = { pdf, info: resolvedInfo, publicationId, contentSha256: verifiedPdfSha256, isFinal: false };
			this.returnToPreviewButton.hidden = false;
			return;
		}
		this.invalidateResizeAnchor();
		this.cancelCrispRender();
		this.rasterController?.abort();
		this.rasterController = null;
		this.pdf = pdf;
		this.publicationId = publicationId;
		this.contentSha256 = SHA256_HEX.test(verifiedPdfSha256) ? verifiedPdfSha256 : '';
		this.pages.dataset.pdfPublicationId = publicationId;
		this.documentRevision++;
		this.renderRevision++;
		this.currentInfo = resolvedInfo;
		this.updatePageCount(resolvedInfo.pages);
		this.geometry = boundsFromInfo(info);
		this.clearSheets();
		if (!this.pageCount) {
			this.pdf = null;
			this.layout = null;
			this.track = null;
			this.pages.style.removeProperty('height');
			this.pages.style.removeProperty('width');
			this.viewer.scrollTop = 0;
			this.frameEmpty.classList.remove('hidden');
			this.renderPageSummary();
			return;
		}
		this.rebuildGeometry(null);
		this.renderPageSummary();
		// Replacing a document cancels the previous idle-upgrade timer. If the
		// user is still in the active interaction window, schedule the crisp
		// idle raster pass for this newly selected PDF as well.
		if (this.lastInteractionAt !== null
			&& performance.now() - this.lastInteractionAt < VIEWER_CRISP_DELAY_MS) {
			this.scheduleIdleRasterRender();
		}
	}

	/** Install an immutable range-backed publication while preserving byte callers. */
	setRangeSource(source: PdfRangeSource, info: ViewerPdfInfo, publicationId = source.url): void {
		const snapshot = { pdf: source, info, publicationId, contentSha256: source.etag.slice(1, -1), isFinal: true };
		this.finalSource = snapshot;
		if (this.localMode) {
			this.localReturnSource = snapshot;
			this.localReturnExportable = true;
			this.returnToPreviewButton.hidden = false;
			return;
		}
		this.suppressBackgroundUntilPublish = true;
		this.invalidateResizeAnchor();
		this.cancelCrispRender();
		this.rasterController?.abort();
		this.rasterController = null;
		this.pdf = source;
		this.publicationId = publicationId;
		this.contentSha256 = source.etag.slice(1, -1);
		this.currentInfo = info;
		this.pages.dataset.pdfPublicationId = publicationId;
		this.documentRevision++;
		this.renderRevision++;
		this.updatePageCount(info.pages);
		this.geometry = boundsFromInfo(info);
		this.clearSheets();
		this.rebuildGeometry(null);
		this.renderPageSummary();
		this.installRangeExports(source);
	}

	async openLocalPdf(pdf: ArrayBuffer, info: ViewerPdfInfo): Promise<boolean> {
		const candidate: ViewerCandidate = {
			pdf,
			info,
			publicationId: `local:${crypto.randomUUID()}`,
			source: 'local',
		};
		const prepared = await this.prepare(candidate, 'fit-first-page');
		return prepared !== null && this.publish(prepared);
	}

	async returnToPreview(): Promise<boolean> {
		const source = this.finalSource ?? this.localReturnSource;
		if (!this.localMode || !source) return false;
		this.zoom = this.returnView.zoom;
		this.activePage = this.returnView.page;
		const isFinal = source.isFinal || this.localReturnExportable;
		this.localMode = false;
		this.localReturnSource = null;
		this.localReturnExportable = false;
		this.viewerSource.hidden = true;
		this.returnToPreviewButton.hidden = true;
		this.localPdfStatus.hidden = true;
		if ('fetchRange' in source.pdf) this.setRangeSource(source.pdf, source.info, source.publicationId);
		else {
			this.setPdf(source.pdf, source.info, source.publicationId, source.contentSha256);
			if (isFinal) {
				this.finalPdfBlob = new Blob([source.pdf], { type: 'application/pdf' });
				this.replaceFinalPdfUrl();
			}
		}
		// The restored publication owns these links even if a resize replaces its first raster.
		this.setEnabled(true, isFinal);
		return this.render();
	}

	invalidate(): void {
		this.renderRevision++;
		this.cancelCrispRender();
		this.rasterController?.abort();
		this.rasterController = null;
		this.invalidateResizeAnchor();
	}

	cancelPending(): void {
		this.invalidate();
	}

	setEnabled(on: boolean, exportable = false): void {
		const viewerReady = this.browserViewport !== null || (this.localMode ? this.pdf !== null && this.pageCount > 0 : on);
		this.exportable = !this.localMode && on && exportable;
		this.root.classList.toggle('result-viewer--ready', viewerReady);
		this.root.classList.toggle('result-viewer--exportable', this.exportable);
		for (const control of [
			this.zoomOut,
			this.zoomIn,
			this.zoomLevel,
			this.fitWidth,
			this.fitPageHeight,
			this.fitAllPages,
			this.resetView,
			this.fullscreen,
			this.pageJump,
		]) control.disabled = !viewerReady;
		this.zoomIn.disabled = !viewerReady || this.visibleZoom >= PDF_ZOOM_MAX;
		this.zoomOut.disabled = !viewerReady || this.visibleZoom <= PDF_ZOOM_MIN;
		this.syncExportLinks();
	}

	setFinalPdf(pdf: ArrayBuffer): void {
		this.finalPdfBlob = new Blob([pdf], { type: 'application/pdf' });
		this.replaceFinalPdfUrl();
		if (this.localMode && this.localReturnSource) {
			this.finalSource = { ...this.localReturnSource, isFinal: true };
			this.localReturnExportable = true;
			this.returnToPreviewButton.hidden = false;
		}
		else if (this.pdf && pdfIsBytes(this.pdf)) this.finalSource = this.snapshot(this.pdf, true);
		this.syncExportLinks();
	}

	refreshLabels(): void {
		this.renderPageSummary();
		this.renderFitMode();
	}

	async prepare(candidate?: ViewerCandidate, placement?: 'fit-first-page', signal?: AbortSignal): Promise<PreparedViewer | null> {
		if (signal?.aborted) return null;
		const sourcePdf = candidate?.pdf ?? this.pdf;
		const pageCount = candidate?.info.pages ?? this.pageCount;
		if (!sourcePdf || pageCount === 0) return null;
		if (!candidate && !ArrayBuffer.isView(sourcePdf) && !(sourcePdf instanceof ArrayBuffer) && !('fetchRange' in sourcePdf)) return null;
		const pdf = candidate && pdfIsBytes(candidate.pdf) ? candidate.pdf.slice(0) : sourcePdf;
		const documentRevision = candidate ? ++this.documentRevision : this.documentRevision;
		const renderRevision = ++this.renderRevision;
		const publicationId = candidate?.publicationId ?? this.publicationId;
		const verifiedPdfSha256 = candidate?.verifiedPdfSha256 && SHA256_HEX.test(candidate.verifiedPdfSha256)
			? candidate.verifiedPdfSha256
			: candidate === undefined && SHA256_HEX.test(this.contentSha256)
				? this.contentSha256
				: '';
		this.rasterController?.abort();
		const controller = new AbortController();
		this.rasterController = controller;
		const abort = () => controller.abort();
		signal?.addEventListener('abort', abort, { once: true });
		const candidateGeometry = candidate ? boundsFromInfo(candidate.info) : undefined;
		const fitRequested = placement === 'fit-first-page' || (this.initialFitPending && !this.localMode);
		let firstPageZoom: number | undefined;
		let contentSha256 = '';
		let rendered: PdfPageCanvasRender[];
		try {
			controller.signal.throwIfAborted();
			contentSha256 = verifiedPdfSha256 || ('fetchRange' in pdf ? pdf.etag.slice(1, -1) : await pdfBytesSha256(pdf, controller.signal));
			controller.signal.throwIfAborted();
			const geometry = candidateGeometry ?? this.geometry;
			const source = { revision: documentRevision, publicationId, knownPdfSha256: contentSha256, signal: controller.signal };
			if (fitRequested) {
				const first = geometry.fallback === DEFAULT_PAGE_BOUNDS
					? await cachedFirstPageBounds(pdf, source)
					: geometry.fallback;
				firstPageZoom = this.fitFirstPage(first);
			}
			const zoom = firstPageZoom ?? this.zoom;
			const rasterBudget = this.currentRasterBudget();
			const layout = candidate || fitRequested || !this.layout ? this.createLayout(geometry, pageCount, zoom) : this.layout;
			const active = firstPageZoom === undefined ? Math.min(this.activePage, pageCount) : 1;
			const offset = candidate || fitRequested ? layout.pageStart(active) : this.logicalScrollTop();
			const { height } = this.viewerSizing();
			const range = layout.visibleRange(offset, height);
			const fittedDocument = this.documentFitsVertically(layout, height);
			const pages = fittedDocument ? Array.from({ length: pageCount }, (_, index) => index + 1)
				: visiblePageNumbers(pageCount, active).filter((page) => range && page >= range.first && page <= range.last);
			rendered = await renderPdfPageWindow(pdf, pages.length ? pages : [active], {
				zoomRatio: zoom,
				...source,
				rasterBudget,
				fittedDocument,
			});
			controller.signal.throwIfAborted();
		} catch (error) {
			if (error instanceof DOMException && error.name === 'AbortError') return null;
			if (documentRevision !== this.documentRevision || renderRevision !== this.renderRevision) return null;
			throw error;
		} finally {
			signal?.removeEventListener('abort', abort);
			if (this.rasterController === controller) {
				this.rasterController = null;
				if (this.windowRenderPending) this.scheduleWindowRender();
			}
		}
		if (documentRevision !== this.documentRevision || renderRevision !== this.renderRevision) return null;
		return {
			firstPageZoom,
			pages: rendered,
			geometry: candidateGeometry,
			documentRevision,
			renderRevision,
			pdf,
			pageCount,
			publicationId,
			contentSha256,
			replacePdf: candidate !== undefined,
			info: candidate?.info ?? this.currentInfo,
			...(candidate?.source ? { source: candidate.source } : {}),
		};
	}

	publish(prepared: PreparedViewer): boolean {
		if (prepared.documentRevision !== this.documentRevision || prepared.renderRevision !== this.renderRevision) return false;
		if (prepared.replacePdf && prepared.source === 'local') {
			if (!this.localMode) {
				this.returnView = { zoom: this.zoom, page: this.activePage };
				this.localReturnSource = this.finalSource ?? (this.pdf ? this.snapshot(this.pdf, this.exportable && this.finalPdfUrl !== null) : null);
				this.localReturnExportable = this.exportable && this.finalPdfUrl !== null;
			}
		} else if (prepared.replacePdf && prepared.source === 'browser-operation') {
			this.localMode = false;
			this.localReturnSource = null;
			this.localReturnExportable = false;
			this.localPdfStatus.hidden = true;
		} else if (this.localMode && prepared.replacePdf) {
			const snapshot = {
				pdf: prepared.pdf,
				info: prepared.info,
				publicationId: prepared.publicationId,
				contentSha256: prepared.contentSha256,
				isFinal: true,
			};
			this.localReturnSource = snapshot;
			this.finalSource = snapshot;
			this.localReturnExportable = true;
			this.returnToPreviewButton.hidden = false;
			return true;
		}
		// Commit placement with the matching raster, never while an open can still fail.
		if (prepared.firstPageZoom !== undefined) {
			if (prepared.source !== 'local') this.initialFitPending = false;
			this.zoom = prepared.firstPageZoom;
			this.activePage = 1;
			this.viewer.scrollTop = 0;
			this.viewer.scrollLeft = 0;
		}
		const anchor = prepared.replacePdf || prepared.firstPageZoom !== undefined ? null : this.captureAnchor();
		if (prepared.replacePdf) {
			this.pdf = prepared.pdf;
			this.publicationId = prepared.publicationId;
			this.currentInfo = prepared.info;
			this.pages.dataset.pdfPublicationId = prepared.publicationId;
			this.updatePageCount(prepared.pageCount);
			this.geometry = prepared.geometry ?? boundsFromInfo();
			this.clearSheets();
		}
		this.contentSha256 = prepared.contentSha256;
		const measured = this.geometry.measured;
		let geometryChanged = prepared.replacePdf || prepared.firstPageZoom !== undefined || !this.layout;
		for (const page of prepared.pages) {
			const previous = measured.get(page.pageNumber) ?? this.geometry.fallback;
			if (Math.abs(previous.width - page.bounds.width) < 0.02 && Math.abs(previous.height - page.bounds.height) < 0.02) continue;
			measured.set(page.pageNumber, page.bounds);
			geometryChanged = true;
		}
		if (geometryChanged) this.rebuildGeometry(anchor);
		this.mountSheets(new Map(prepared.pages.map(({ pageNumber, canvas }) => [pageNumber, canvas])));
		this.frameEmpty.classList.add('hidden');
		this.renderPageSummary();
		this.pages.dataset.renderedPublicationId = prepared.publicationId;
		this.suppressBackgroundUntilPublish = false;
		if (prepared.replacePdf && prepared.source === 'local') {
			this.localMode = true;
			this.viewerSource.hidden = false;
			this.returnToPreviewButton.hidden = this.localReturnSource === null && this.finalSource === null;
			this.exportable = false;
			this.root.classList.remove('result-viewer--exportable');
			this.syncExportLinks();
		} else if (prepared.replacePdf && !this.localMode) {
			this.viewerSource.hidden = true;
			this.returnToPreviewButton.hidden = true;
		}
		if (prepared.replacePdf && 'fetchRange' in prepared.pdf) this.installRangeExports(prepared.pdf);
		if (this.localMode && prepared.replacePdf && prepared.source === 'local') this.setEnabled(true, false);
		return true;
	}

	async render(anchor: ViewerScrollAnchor | null = null, placement?: 'fit-first-page'): Promise<boolean> {
		const prepared = await this.prepare(undefined, this.localMode ? undefined : placement);
		if (!prepared || (anchor && !this.anchorIsCurrent(anchor))) return false;
		return this.publish(prepared);
	}

	private element<T extends HTMLElement>(id: string): T {
		const element = document.getElementById(id);
		if (!element) throw new Error(`Missing PDF viewer element #${id}`);
		return element as T;
	}

	private snapshot(pdf: ArrayBuffer | PdfRangeSource, isFinal = false): ViewerSourceSnapshot {
		return {
			pdf,
			info: this.currentInfo,
			publicationId: this.publicationId,
			contentSha256: this.contentSha256,
			isFinal,
		};
	}

	private fitFirstPage(bounds: PdfPageBounds): number {
		const viewport = this.viewerSizing();
		return Math.min(1, calculateFitZoom([bounds], 'document-height', {
			width: viewport.width, height: viewport.height - viewport.labelHeight,
		}));
	}

	private viewerSizing(): { width: number; height: number; gap: number; labelHeight: number } {
		const viewport = this.viewerContentBox();
		const pagesStyle = getComputedStyle(this.pages);
		return {
			width: Math.max(180, viewport.width),
			height: Math.max(100, viewport.height),
			gap: Number.parseFloat(pagesStyle.rowGap) || 0,
			labelHeight: Number.parseFloat(pagesStyle.getPropertyValue('--viewer-page-label-height')) || 0,
		};
	}

	private viewerContentBox(withoutScrollbars = false): PdfPageBounds {
		const style = getComputedStyle(this.viewer);
		// While the draft iframe is visible the hidden PDF surface has no client box.
		const host = this.viewer.hidden ? this.viewer.parentElement : null;
		const width = host ? host.clientWidth : withoutScrollbars
			? this.viewer.offsetWidth - parseFloat(style.borderLeftWidth) - parseFloat(style.borderRightWidth)
			: this.viewer.clientWidth;
		const height = host ? host.clientHeight : withoutScrollbars
			? this.viewer.offsetHeight - parseFloat(style.borderTopWidth) - parseFloat(style.borderBottomWidth)
			: this.viewer.clientHeight;
		return {
			width: Math.max(0, width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)),
			height: Math.max(0, height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)),
		};
	}

	private displayedZoom(): string {
		const percent = this.visibleZoom * 100;
		if (percent > 0 && percent < 1) return '<1%';
		const rounded = Math.round(percent * 10) / 10;
		return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}%`;
	}

	private renderFitMode(): void {
		for (const button of [this.fitWidth, this.fitPageHeight, this.fitAllPages]) {
			button.classList.remove('is-active');
			button.removeAttribute('aria-pressed');
		}
		this.pages.dataset.zoomRatio = String(this.zoom);
		if (document.activeElement !== this.zoomLevel) this.zoomLevel.value = this.displayedZoom();
		this.zoomLevel.setAttribute('aria-label', `${this.displayedZoom()} ${t('zoomLevelLabel', this.dependencies.language())}`);
		this.zoomIn.disabled = (!this.pdf && !this.browserViewport) || this.visibleZoom >= PDF_ZOOM_MAX;
		this.zoomOut.disabled = (!this.pdf && !this.browserViewport) || this.visibleZoom <= PDF_ZOOM_MIN;
	}

	private updatePageCount(count: number): void {
		this.pageCount = Math.max(0, count);
		this.activePage = Math.min(Math.max(1, this.activePage), Math.max(1, this.pageCount));
	}

	private renderPageSummary(): void {
		this.pageCountLabel.hidden = this.pageCount === 0;
		this.pageJump.disabled = this.pageCount === 0;
		this.pageJump.max = String(Math.max(1, this.pageCount));
		this.pageJump.value = String(Math.min(Math.max(1, this.activePage), Math.max(1, this.pageCount)));
		this.pageJumpTotal.textContent = String(this.pageCount);
		if (this.pageCount === 0) return;
		this.pageCountLabel.textContent = `${this.pageCount} ${t(this.pageCount === 1 ? 'pageSingular' : 'pagePlural', this.dependencies.language())}`;
		this.pages.querySelectorAll<HTMLElement>('.pdf-sheet').forEach((sheet, index) => {
			const pageNumber = Number(sheet.dataset.page ?? index + 1);
			const label = `${t('pageSingular', this.dependencies.language())} ${pageNumber} / ${this.pageCount}`;
			sheet.querySelector<HTMLElement>('.pdf-page-label')!.textContent = label;
			sheet.setAttribute('aria-label', label);
			sheet.querySelector('canvas')?.setAttribute('aria-label', label);
		});
	}

	private createLayout(geometry: ViewerGeometry, pageCount: number, zoom = this.zoom): PdfViewerLayout {
		const { gap, labelHeight } = this.viewerSizing();
		const measurements = [...geometry.measured].map(([page, bounds]) => ({ page, ...bounds }));
		return new PdfViewerLayout({
			pageCount, fallback: geometry.fallback, measurements, gap, labelHeight,
			pixelsPerPoint: calculatePdfScaleAtZoom(geometry.fallback, zoom),
		});
	}

	private logicalScrollTop(): number {
		return this.track?.toLogical(this.viewer.scrollTop) ?? 0;
	}

	private pageFocusOffset(layout: PdfViewerLayout, page: number): number {
		const { height, labelHeight } = this.viewerSizing();
		return Math.min(Math.max(0, layout.pageStart(page) + (layout.surfaceSize(page).height + labelHeight - height) / 2),
			Math.max(0, layout.height - height));
	}

	private placeOnTrack(logicalOffset: number): void {
		const layout = this.layout;
		if (!layout) return;
		// Fitting a wide page can remove the horizontal scrollbar. Leave enough
		// trailing space to keep its top reachable even with that larger viewport.
		const fitted = this.fittedPageAnchor;
		const height = fitted && this.anchorIsCurrent(fitted)
			? Math.max(layout.height, layout.pageStart(fitted.page) + this.viewerContentBox(true).height)
			: layout.height;
		this.track = new PdfViewerScrollTrack(height, this.viewerSizing().height, logicalOffset);
		this.trackAnchor = logicalOffset;
		this.pages.style.height = `${this.track.height}px`;
		this.viewer.scrollTop = this.track.toPhysical(logicalOffset);
	}

	private rebuildGeometry(anchor: ViewerScrollAnchor | null): void {
		this.layout = this.createLayout(this.geometry, this.pageCount);
		const offset = anchor && this.anchorIsCurrent(anchor)
			? this.layout.restoreAnchor(anchor)
			: this.layout.pageStart(this.activePage);
		this.placeOnTrack(offset);
		this.mountSheets();
		this.renderFitMode();
	}

	// Fit commands own the active page while their scroll position is intact.
	private fittedPageIsAligned(): boolean {
		const anchor = this.fittedPageAnchor;
		if (!anchor || !this.layout || !this.track || !this.anchorIsCurrent(anchor)) return false;
		const physicalOffset = this.track.toPhysical(this.layout.restoreAnchor(anchor));
		return Math.abs(this.viewer.scrollTop - physicalOffset) <= 1;
	}

	private captureAnchor(): ViewerScrollAnchor | null {
		if (this.fittedPageIsAligned()) return this.fittedPageAnchor;
		const anchor = this.layout?.captureAnchor(this.logicalScrollTop(), this.viewerSizing().height / 2);
		return anchor ? { ...anchor, documentRevision: this.documentRevision, publicationId: this.publicationId } : null;
	}

	private anchorIsCurrent(anchor: ViewerScrollAnchor): boolean {
		return this.pdf !== null && anchor.documentRevision === this.documentRevision && anchor.publicationId === this.publicationId;
	}

	private clearSheets(): void {
		this.pages.replaceChildren();
		this.sheets.clear();
		delete this.pages.dataset.renderedPublicationId;
	}

	private documentFitsVertically(layout: PdfViewerLayout, viewportHeight: number): boolean {
		return layout.pageCount <= MAX_PDF_VIEWER_WINDOW_PAGES && layout.height <= viewportHeight + 1;
	}

	private mountSheets(rendered?: ReadonlyMap<number, HTMLCanvasElement>): void {
		const layout = this.layout;
		if (!layout || !this.track) return;
		const physical = this.viewer.scrollTop;
		const logical = this.track.toLogical(physical);
		const viewport = this.viewerSizing();
		const range = layout.visibleRange(logical, viewport.height, MOUNT_OVERSCAN);
		if (!range) return;
		const fittedDocument = this.documentFitsVertically(layout, viewport.height);
		const first = fittedDocument ? 1 : Math.max(range.first, this.activePage - Math.floor(MAX_PDF_VIEWER_WINDOW_PAGES / 2));
		const last = fittedDocument ? layout.pageCount : Math.min(range.last, first + MAX_PDF_VIEWER_WINDOW_PAGES - 1);
		for (const [page, sheet] of this.sheets) {
			if (page < first || page > last) {
				sheet.remove();
				this.sheets.delete(page);
			}
		}

		let width = viewport.width;
		let cursor = this.pages.firstChild;
		for (let page = first; page <= last; page++) {
			const sheet = this.sheets.get(page) ?? this.createSheet(page);
			if (sheet !== cursor) this.pages.insertBefore(sheet, cursor);
			cursor = sheet.nextSibling;
			const label = sheet.querySelector<HTMLElement>('.pdf-page-label')!.textContent ?? '';
			const current = sheet.querySelector<HTMLElement>('.pdf-page')!;
			const next = rendered?.get(page);
			let surface = current;
			if (next && current instanceof HTMLCanvasElement) {
				// Keep the same painted surface and replace its pixels before the
				// browser gets another frame, even when the new raster is the same size.
				const context = current.getContext('2d')!;
				if (current.width !== next.width || current.height !== next.height) {
					current.width = next.width;
					current.height = next.height;
				}
				context.clearRect(0, 0, next.width, next.height);
				context.drawImage(next, 0, 0);
			} else if (next) {
				next.setAttribute('role', 'img');
				next.setAttribute('aria-label', label);
				current.replaceWith(next);
				surface = next;
			}
			const bounds = layout.surfaceSize(page);
			surface.style.width = `${bounds.width}px`;
			surface.style.height = `${bounds.height}px`;
			sheet.style.top = `${physical + layout.pageStart(page) - logical}px`;
			width = Math.max(width, bounds.width);
		}
		this.pages.style.width = `${width}px`;
		if (rendered) {
			this.trimRetainedRasters(layout.visibleRange(logical, viewport.height),
				fittedDocument ? layout.pageCount : MAX_PDF_RENDER_PAGES);
		}
	}

	private trimRetainedRasters(visible: PdfViewerPageRange | null, retainedPages: number): void {
		const candidates = [...this.sheets].flatMap(([page, sheet]) => {
			const canvas = sheet.querySelector('canvas');
			return canvas ? [{ page, canvas, pixels: canvas.width * canvas.height }] : [];
		});
		const limit = this.currentRasterBudget('idle').totalPixels;
		let pixels = candidates.reduce((total, entry) => total + entry.pixels, 0);
		let pages = candidates.length;
		if (pages <= retainedPages && pixels <= limit) return;
		const isVisible = (page: number) => Number(visible !== null && page >= visible.first && page <= visible.last);
		candidates.sort((left, right) => isVisible(left.page) - isVisible(right.page)
			|| Math.abs(right.page - this.activePage) - Math.abs(left.page - this.activePage));
		for (const { canvas, pixels: removed } of candidates) {
			if (pages <= retainedPages && pixels <= limit) break;
			canvas.replaceWith(this.placeholderSurface());
			pixels -= removed;
			pages--;
		}
	}

	private createSheet(page: number): HTMLElement {
		const sheet = document.createElement('figure');
		sheet.className = 'pdf-sheet';
		sheet.dataset.page = String(page);
		const caption = document.createElement('figcaption');
		caption.className = 'pdf-page-label';
		caption.textContent = `${t('pageSingular', this.dependencies.language())} ${page} / ${this.pageCount}`;
		sheet.setAttribute('aria-label', caption.textContent);
		sheet.append(caption, this.placeholderSurface());
		this.sheets.set(page, sheet);
		return sheet;
	}

	private invalidateResizeAnchor(): void {
		this.resizeAnchor = null;
		this.resizeScheduleRevision++;
	}

	private placeholderSurface(): HTMLDivElement {
		const placeholder = document.createElement('div');
		placeholder.className = 'pdf-page pdf-placeholder';
		placeholder.setAttribute('aria-hidden', 'true');
		return placeholder;
	}

	private cancelCrispRender(): void {
		if (this.crispTimer) clearTimeout(this.crispTimer);
		if (this.idleRasterTimer) clearTimeout(this.idleRasterTimer);
		if (this.windowTimer) clearTimeout(this.windowTimer);
		this.crispTimer = null;
		this.idleRasterTimer = null;
		this.windowTimer = null;
		this.windowRenderPending = false;
	}

	private currentRasterBudget(mode?: 'active' | 'idle'): PdfRasterBudget {
		const deviceMemoryGiB = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
		const interaction = mode ?? (this.lastInteractionAt !== null
			&& performance.now() - this.lastInteractionAt < VIEWER_CRISP_DELAY_MS
			? 'active'
			: 'idle');
		return adaptivePdfRasterBudget({
			viewportWidthCssPx: this.viewer.clientWidth,
			viewportHeightCssPx: this.viewer.clientHeight,
			devicePixelRatio: window.devicePixelRatio,
			deviceMemoryGiB,
			interaction,
		});
	}

	private markInteraction(): void {
		this.lastInteractionAt = performance.now();
		this.scheduleIdleRasterRender();
	}

	private scheduleIdleRasterRender(): void {
		if (this.idleRasterTimer) clearTimeout(this.idleRasterTimer);
		this.idleRasterTimer = setTimeout(() => {
			this.idleRasterTimer = null;
			if (!this.pdf) return;
			const offset = this.logicalScrollTop();
			if (this.track && this.track.logicalMaximum > this.track.physicalMaximum
				&& Math.abs(offset - this.trackAnchor) > SCROLL_RECENTER_DELTA) {
				this.placeOnTrack(offset);
				this.mountSheets();
			}
			void this.render().catch(this.dependencies.reportFailure);
		}, VIEWER_CRISP_DELAY_MS);
	}

	private scheduleCrispRender(
		anchor: ViewerScrollAnchor | null = null,
		onComplete?: () => void,
		invalidateCurrentRender = true,
	): void {
		if (invalidateCurrentRender) this.invalidateResizeAnchor();
		this.cancelCrispRender();
		if (invalidateCurrentRender) this.renderRevision++;
		const geometryAnchor = anchor ?? this.captureAnchor();
		if (this.layout) this.rebuildGeometry(geometryAnchor);
		if (!geometryAnchor) {
			onComplete?.();
			return;
		}
		this.crispTimer = setTimeout(() => {
			this.crispTimer = null;
			if (!this.anchorIsCurrent(geometryAnchor)) {
				onComplete?.();
				return;
			}
			void this.render(geometryAnchor)
				.catch(this.dependencies.reportFailure)
				.finally(() => onComplete?.());
		}, VIEWER_CRISP_DELAY_MS);
	}

	private scheduleWindowRender(): void {
		if (this.suppressBackgroundUntilPublish) return;
		this.windowRenderPending = true;
		if (this.windowTimer !== null || this.rasterController) return;
		this.windowTimer = setTimeout(() => {
			this.windowTimer = null;
			// A raster started after this timer was scheduled will drain the request.
			if (this.rasterController) return;
			this.windowRenderPending = false;
			if (this.suppressBackgroundUntilPublish) return;
			void this.render().catch(this.dependencies.reportFailure);
		}, VIEWER_WINDOW_INTERVAL_MS);
	}

	private applyZoom(value: number, anchor: ViewerScrollAnchor | null = null): void {
		const zoom = Math.min(PDF_ZOOM_MAX, Math.max(PDF_ZOOM_MIN, Number.isFinite(value) ? value : 1));
		if (this.browserViewport) {
			this.browserViewport.apply(zoom);
			this.renderFitMode();
			return;
		}
		this.zoom = zoom;
		this.fittedPageAnchor = anchor;
		this.markInteraction();
		this.scheduleCrispRender(anchor);
		this.scheduleWindowRender();
	}

	private applyZoomInput(): void {
		const value = Number(this.zoomLevel.value.replace('%', '').trim().replace(',', '.'));
		if (!Number.isFinite(value) || value <= 0) {
			this.zoomLevel.value = this.displayedZoom();
			return;
		}
		this.applyZoom(value / 100);
	}

	private applyFitMode(mode: PdfFitMode): void {
		if (this.browserViewport) return this.applyZoom(this.browserViewport.fit(mode));
		if (!this.pageCount) return;
		if (mode === 'document-height') {
			if (!this.layout) return;
			// A successful fit removes the scrollbars from the previous zoom.
			const scale = this.layout.fitPixelsPerPoint(this.viewerContentBox(true),
				NATIVE_PDF_CSS_SCALE * PDF_ZOOM_MIN, NATIVE_PDF_CSS_SCALE * PDF_ZOOM_MAX);
			this.applyZoom(scale / NATIVE_PDF_CSS_SCALE);
			return;
		}
		const bounds = this.geometry.measured.get(this.activePage) ?? this.geometry.fallback;
		this.applyZoom(calculateFitZoom([bounds], mode, this.viewerSizing()), {
			page: this.activePage,
			region: 'label',
			position: 0,
			viewportOffset: 0,
			documentRevision: this.documentRevision,
			publicationId: this.publicationId,
		});
	}

	private focusPage(pageNumber: number): void {
		if (!this.layout || !Number.isFinite(pageNumber)) return;
		this.fittedPageAnchor = null;
		this.markInteraction();
		this.selectPage(Math.min(Math.max(1, Math.floor(pageNumber)), this.pageCount));
		this.placeOnTrack(this.pageFocusOffset(this.layout, this.activePage));
		this.mountSheets();
		this.renderPageSummary();
		this.scheduleWindowRender();
	}

	private selectPage(page: number): void {
		if (page === this.activePage) return;
		this.activePage = page;
		this.renderRevision++;
		this.rasterController?.abort();
	}

	private wireEvents(): void {
		this.returnToPreviewButton.addEventListener('click', () => void this.returnToPreview());
		document.addEventListener('yampdf:cancel-local-pdf-open', () => this.cancelPending());
		document.addEventListener('yampdf:open-local-pdf', (event) => {
			const detail = (event as CustomEvent<LocalPdfOpenEventDetail>).detail;
			if (!detail) return;
			void this.openLocalPdf(detail.pdf, detail.info).then(detail.resolve, detail.reject);
		});
		this.zoomOut.addEventListener('click', () => this.applyZoom(this.visibleZoom / 1.25));
		this.zoomIn.addEventListener('click', () => this.applyZoom(this.visibleZoom * 1.25));
		this.zoomLevel.addEventListener('focus', () => this.zoomLevel.select());
		this.zoomLevel.addEventListener('change', () => this.applyZoomInput());
		this.zoomLevel.addEventListener('keydown', (event) => this.handleZoomKey(event));
		this.fitWidth.addEventListener('click', () => this.applyFitMode('width'));
		this.fitPageHeight.addEventListener('click', () => this.applyFitMode('page-height'));
		this.fitAllPages.addEventListener('click', () => this.applyFitMode('document-height'));
		this.resetView.addEventListener('click', () => this.applyZoom(1));
		this.pageJump.addEventListener('change', () => this.focusPage(Number(this.pageJump.value)));
		this.pageJump.addEventListener('keydown', (event) => {
			if (event.key === 'Enter') this.focusPage(Number(this.pageJump.value));
		});
		this.viewer.addEventListener('scroll', () => this.handleScroll());
		this.fullscreen.addEventListener('click', () => {
			if (document.fullscreenElement) void document.exitFullscreen();
			else void this.resultPanel.requestFullscreen?.();
		});
		document.addEventListener('fullscreenchange', () => setTimeout(() => this.scheduleCrispRender(), 60));
		document.getElementById('measurementRailToggle')?.addEventListener('click', () => {
			this.resizeScheduleRevision++;
			this.resizeAnchor = this.pdf ? this.captureAnchor() : null;
		}, { capture: true });
		new ResizeObserver(() => this.handleResize()).observe(this.viewer);
		window.addEventListener('pagehide', () => {
			this.revokeFinalPdfUrl();
			void destroyPdfRenderCache();
		});
		window.addEventListener('pageshow', (event) => {
			if (event.persisted && this.pdf && 'fetchRange' in this.pdf) {
				this.installRangeExports(this.pdf);
			} else if (event.persisted && this.finalPdfBlob) {
				this.replaceFinalPdfUrl();
				this.syncExportLinks();
			}
		});
		for (const anchor of [this.openPdf, this.downloadPdf]) {
			anchor.addEventListener('click', (event) => {
				if (!this.exportable || !this.finalPdfUrl) {
					event.preventDefault();
					if (!this.exportable) this.dependencies.setStatus('noPdfYet', 'error');
				}
			});
		}
	}

	private syncExportLinks(): void {
		const enabled = this.exportable && this.finalPdfUrl !== null;
		for (const anchor of [this.openPdf, this.downloadPdf]) {
			anchor.classList.toggle('disabled', !enabled);
			anchor.setAttribute('aria-disabled', String(!enabled));
			if (enabled) anchor.href = anchor === this.downloadPdf && this.pdf && 'fetchRange' in this.pdf
				? this.finalPdfUrl! + (this.finalPdfUrl!.includes('?') ? '&' : '?') + 'download=1'
				: this.finalPdfUrl!;
			else anchor.removeAttribute('href');
		}
	}

	private installRangeExports(source: PdfRangeSource): void {
		this.exportable = true;
		this.revokeFinalPdfUrl();
		this.finalPdfBlob = null;
		this.finalPdfUrl = source.url;
		this.syncExportLinks();
	}

	private replaceFinalPdfUrl(): void {
		this.revokeFinalPdfUrl();
		if (!this.finalPdfBlob) return;
		try {
			this.finalPdfUrl = URL.createObjectURL(this.finalPdfBlob);
		} catch {
			this.finalPdfUrl = null;
		}
	}

	private revokeFinalPdfUrl(): void {
		if (!this.finalPdfUrl) return;
		if (this.finalPdfUrl.startsWith('blob:')) URL.revokeObjectURL(this.finalPdfUrl);
		this.finalPdfUrl = null;
	}

	private handleZoomKey(event: KeyboardEvent): void {
		if (event.key === 'Enter') this.zoomLevel.blur();
		if (event.key === 'Escape') {
			this.zoomLevel.value = this.displayedZoom();
			this.zoomLevel.blur();
		}
	}

	private handleScroll(): void {
		if (this.suppressBackgroundUntilPublish) return;
		if (!this.layout || !this.track) return;
		this.markInteraction();
		if (this.scrollFrame) return;
		this.scrollFrame = requestAnimationFrame(() => {
			this.scrollFrame = 0;
			if (!this.layout) return;
			if (!this.fittedPageIsAligned()) {
				this.fittedPageAnchor = null;
				const maxPhysicalScroll = Math.max(0, this.viewer.scrollHeight - this.viewer.clientHeight);
				const atBottom = this.viewer.scrollTop >= maxPhysicalScroll - 1;
				const page = atBottom ? this.pageCount : this.layout.pageAt(this.logicalScrollTop() + this.viewerSizing().height / 2);
				if (page !== null) this.selectPage(page);
			}
			this.mountSheets();
			this.renderPageSummary();
			this.scheduleWindowRender();
		});
	}

	private handleResize(): void {
		if (this.suppressBackgroundUntilPublish) return;
		if (!this.pdf) return;
		const anchor = this.resizeAnchor && this.anchorIsCurrent(this.resizeAnchor)
			? this.resizeAnchor
			: this.captureAnchor();
		if (!anchor) return;
		this.resizeAnchor = anchor;
		const scheduleRevision = ++this.resizeScheduleRevision;
		this.scheduleCrispRender(anchor, () => {
			if (scheduleRevision === this.resizeScheduleRevision && anchor === this.resizeAnchor) this.resizeAnchor = null;
		}, false);
	}
}
