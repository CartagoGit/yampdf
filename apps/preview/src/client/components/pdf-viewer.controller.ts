import { t, type Lang, type StringKey } from '../i18n.ui.ts';
import {
	PDF_ZOOM_MAX,
	PDF_ZOOM_MIN,
	adaptivePdfRasterBudget,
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

export interface ViewerPdfInfo {
	readonly pages: number;
	readonly boxesMm?: readonly { readonly w: number; readonly h: number }[];
}

export interface ViewerCandidate {
	readonly pdf: ArrayBuffer;
	readonly info: ViewerPdfInfo;
	readonly publicationId: string;
	readonly verifiedPdfSha256?: string;
}

export interface PreparedViewer {
	readonly pages: PdfPageCanvasRender[];
	readonly bounds: PdfPageBounds[];
	readonly documentRevision: number;
	readonly renderRevision: number;
	readonly pdf: ArrayBuffer;
	readonly pageCount: number;
	readonly publicationId: string;
	readonly contentSha256: string;
	readonly replacePdf: boolean;
}

export interface PdfViewerControllerDependencies {
	readonly language: () => Lang;
	readonly reportFailure: (error: unknown) => void;
	readonly setStatus: (key: StringKey, kind: '' | 'ok' | 'error' | 'busy', suffix?: string) => void;
}

interface ViewerScrollAnchor {
	readonly page: number;
	readonly offset: number;
	readonly documentRevision: number;
	readonly publicationId: string;
}

const VIEWER_CRISP_DELAY_MS = 140;
const VIEWER_SCROLL_FRACTIONAL_TOLERANCE_PX = 1;
const SHA256_HEX = /^[0-9a-f]{64}$/u;

export class PdfViewerController {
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
	private pdf: ArrayBuffer | null = null;
	private finalPdfBlob: Blob | null = null;
	private finalPdfUrl: string | null = null;
	private publicationId = '';
	private contentSha256 = '';
	private documentRevision = 0;
	private renderRevision = 0;
	private displayedBounds: PdfPageBounds[] = [];
	private crispTimer: ReturnType<typeof setTimeout> | null = null;
	private idleRasterTimer: ReturnType<typeof setTimeout> | null = null;
	private windowTimer: ReturnType<typeof setTimeout> | null = null;
	private rasterController: AbortController | null = null;
	private zoom = 1;
	private activePage = 1;
	private scrollFrame = 0;
	private pageCount = 0;
	private resizeAnchor: ViewerScrollAnchor | null = null;
	private resizeScheduleRevision = 0;
	private exportable = false;
	private lastInteractionAt: number | null = null;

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
		this.wireEvents();
	}

	get hasPdf(): boolean {
		return this.pdf !== null;
	}

	get totalPages(): number {
		return this.pageCount;
	}

	setPdf(pdf: ArrayBuffer, info?: ViewerPdfInfo | null, publicationId = '', verifiedPdfSha256 = ''): void {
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
		this.pageCount = Math.max(0, info?.pages ?? this.pageCount);
		this.activePage = Math.min(Math.max(1, this.activePage), Math.max(1, this.pageCount));
		if (info?.boxesMm && info.boxesMm.length === this.pageCount) {
			this.displayedBounds = info.boxesMm.map((box) => ({ width: box.w * 72 / 25.4, height: box.h * 72 / 25.4 }));
		} else if (this.pageCount !== this.displayedBounds.length) {
			this.displayedBounds = [];
		}
		// Replacing a document cancels the previous idle-upgrade timer. If the
		// user is still in the active interaction window, schedule the crisp
		// idle raster pass for this newly selected PDF as well.
		if (this.lastInteractionAt !== null
			&& performance.now() - this.lastInteractionAt < VIEWER_CRISP_DELAY_MS) {
			this.scheduleIdleRasterRender();
		}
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
		this.exportable = on && exportable;
		this.root.classList.toggle('result-viewer--ready', on);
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
		]) control.disabled = !on;
		this.zoomIn.disabled = !on || this.zoom >= PDF_ZOOM_MAX;
		this.zoomOut.disabled = !on || this.zoom <= PDF_ZOOM_MIN;
		this.syncExportLinks();
	}

	setFinalPdf(pdf: ArrayBuffer): void {
		this.finalPdfBlob = new Blob([pdf], { type: 'application/pdf' });
		this.replaceFinalPdfUrl();
		this.syncExportLinks();
	}

	refreshLabels(): void {
		this.renderPageSummary();
		this.renderFitMode();
	}

	async prepare(candidate?: ViewerCandidate): Promise<PreparedViewer | null> {
		const sourcePdf = candidate?.pdf ?? this.pdf;
		const pageCount = candidate?.info.pages ?? this.pageCount;
		if (!sourcePdf || pageCount === 0) return null;
		const pdf = sourcePdf.slice(0);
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
		let contentSha256 = '';
		let rendered: PdfPageCanvasRender[];
		try {
			controller.signal.throwIfAborted();
			contentSha256 = verifiedPdfSha256 || await pdfBytesSha256(pdf, controller.signal);
			controller.signal.throwIfAborted();
			const rasterBudget = this.currentRasterBudget();
			rendered = await renderPdfPageWindow(pdf, visiblePageNumbers(pageCount, this.activePage), {
				zoomRatio: this.zoom,
				revision: documentRevision,
				publicationId,
				knownPdfSha256: contentSha256,
				rasterBudget,
				signal: controller.signal,
			});
		} catch (error) {
			if (error instanceof DOMException && error.name === 'AbortError') return null;
			if (documentRevision !== this.documentRevision || renderRevision !== this.renderRevision) return null;
			throw error;
		} finally {
			if (this.rasterController === controller) this.rasterController = null;
		}
		if (documentRevision !== this.documentRevision || renderRevision !== this.renderRevision) return null;
		const fallback = rendered[0]?.bounds ?? this.displayedBounds[0] ?? { width: 612, height: 792 };
		const candidateBounds = candidate?.info.boxesMm?.length === pageCount
			? candidate.info.boxesMm.map((box) => ({ width: box.w * 72 / 25.4, height: box.h * 72 / 25.4 }))
			: [];
		const bounds = candidate
			? candidateBounds
			: this.displayedBounds.length === pageCount
				? [...this.displayedBounds]
				: [];
		if (bounds.length !== pageCount) bounds.push(...Array.from({ length: pageCount - bounds.length }, () => ({ ...fallback })));
		for (const page of rendered) bounds[page.pageNumber - 1] = page.bounds;
		return {
			pages: rendered,
			bounds,
			documentRevision,
			renderRevision,
			pdf,
			pageCount,
			publicationId,
			contentSha256,
			replacePdf: candidate !== undefined,
		};
	}

	publish(prepared: PreparedViewer): boolean {
		if (prepared.documentRevision !== this.documentRevision || prepared.renderRevision !== this.renderRevision) return false;
		if (prepared.replacePdf) {
			this.pdf = prepared.pdf.slice(0);
			this.publicationId = prepared.publicationId;
			this.pages.dataset.pdfPublicationId = prepared.publicationId;
			this.pageCount = prepared.pageCount;
		}
		this.contentSha256 = prepared.contentSha256;
		let existingSheets = Array.from(this.pages.querySelectorAll<HTMLElement>('.pdf-sheet'));
		this.activePage = Math.min(Math.max(1, this.activePage), Math.max(1, this.pageCount));
		if (existingSheets.length !== this.pageCount) {
			const sheets = Array.from({ length: this.pageCount }, (_, index) => {
				const sheet = document.createElement('figure');
				sheet.className = 'pdf-sheet';
				sheet.dataset.page = String(index + 1);
				const caption = document.createElement('figcaption');
				caption.className = 'pdf-page-label';
				caption.textContent = `${t('pageSingular', this.dependencies.language())} ${index + 1} / ${this.pageCount}`;
				sheet.setAttribute('aria-label', caption.textContent);
				sheet.append(caption, this.placeholderSurface());
				return sheet;
			});
			this.pages.replaceChildren(...sheets);
			existingSheets = sheets;
		}
		const renderedPages = new Map(prepared.pages.map((page) => [page.pageNumber, page.canvas]));
		for (let index = 0; index < existingSheets.length; index++) {
			const sheet = existingSheets[index]!;
			const caption = sheet.querySelector<HTMLElement>('.pdf-page-label')?.textContent ?? '';
			const rendered = renderedPages.get(index + 1);
			const current = sheet.querySelector<HTMLElement>('.pdf-page');
			if (rendered && current instanceof HTMLCanvasElement) {
				current.width = rendered.width;
				current.height = rendered.height;
				const context = current.getContext('2d');
				if (!context) throw new Error('Canvas 2D rendering is unavailable');
				context.drawImage(rendered, 0, 0);
				current.setAttribute('role', 'img');
				current.setAttribute('aria-label', caption);
			} else if (rendered) {
				rendered.setAttribute('role', 'img');
				rendered.setAttribute('aria-label', caption);
				current?.replaceWith(rendered);
				if (!current) sheet.append(rendered);
			} else if (!current?.classList.contains('pdf-placeholder')) {
				current?.replaceWith(this.placeholderSurface());
				if (!current) sheet.append(this.placeholderSurface());
			}
		}
		this.displayedBounds = prepared.bounds;
		this.frameEmpty.classList.add('hidden');
		this.applyGeometry();
		this.renderPageSummary();
		this.pages.dataset.renderedPublicationId = prepared.publicationId;
		return true;
	}

	async render(anchor: ViewerScrollAnchor | null = null): Promise<void> {
		const prepared = await this.prepare();
		if (!prepared) return;
		if (anchor && !this.anchorIsCurrent(anchor)) return;
		const completionAnchor = anchor ? this.captureAnchor() : null;
		if (!this.publish(prepared)) return;
		if (completionAnchor) this.restoreAnchor(completionAnchor);
	}

	private element<T extends HTMLElement>(id: string): T {
		const element = document.getElementById(id);
		if (!element) throw new Error(`Missing PDF viewer element #${id}`);
		return element as T;
	}

	private viewerSizing(): { width: number; height: number; gap: number; labelHeight: number } {
		const viewerStyle = getComputedStyle(this.viewer);
		const pagesStyle = getComputedStyle(this.pages);
		return {
			width: Math.max(180, this.viewer.clientWidth - parseFloat(viewerStyle.paddingLeft) - parseFloat(viewerStyle.paddingRight)),
			height: Math.max(100, this.viewer.clientHeight - parseFloat(viewerStyle.paddingTop) - parseFloat(viewerStyle.paddingBottom)),
			gap: Number.parseFloat(pagesStyle.rowGap) || 16,
			labelHeight: 18,
		};
	}

	private displayedZoom(): string {
		const percent = this.zoom * 100;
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
		this.zoomIn.disabled = !this.pdf || this.zoom >= PDF_ZOOM_MAX;
		this.zoomOut.disabled = !this.pdf || this.zoom <= PDF_ZOOM_MIN;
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

	private applyGeometry(): boolean {
		if (this.displayedBounds.length === 0) return false;
		const surfaces = Array.from(this.pages.querySelectorAll<HTMLElement>('.pdf-page'));
		if (surfaces.length !== this.displayedBounds.length) return false;
		for (let index = 0; index < surfaces.length; index++) {
			const bounds = this.displayedBounds[index]!;
			const scale = calculatePdfScaleAtZoom(bounds, this.zoom);
			surfaces[index]!.style.width = `${Math.max(1, Math.round(bounds.width * scale))}px`;
			surfaces[index]!.style.height = `${Math.max(1, Math.round(bounds.height * scale))}px`;
		}
		this.renderFitMode();
		return true;
	}

	private captureAnchor(): ViewerScrollAnchor | null {
		const sheet = this.pages.querySelector<HTMLElement>(`.pdf-sheet[data-page="${this.activePage}"]`);
		if (!sheet) return null;
		return {
			page: this.activePage,
			offset: sheet.getBoundingClientRect().top - this.viewer.getBoundingClientRect().top,
			documentRevision: this.documentRevision,
			publicationId: this.publicationId,
		};
	}

	private anchorIsCurrent(anchor: ViewerScrollAnchor): boolean {
		return this.pdf !== null
			&& anchor.documentRevision === this.documentRevision
			&& anchor.publicationId === this.publicationId;
	}

	private restoreAnchor(anchor: ViewerScrollAnchor): boolean {
		if (!this.anchorIsCurrent(anchor) || anchor.page !== this.activePage) return false;
		const sheet = this.pages.querySelector<HTMLElement>(`.pdf-sheet[data-page="${anchor.page}"]`);
		if (!sheet) return false;
		const shiftedOffset = sheet.getBoundingClientRect().top - this.viewer.getBoundingClientRect().top;
		const restoredScrollTop = this.viewer.scrollTop + shiftedOffset - anchor.offset;
		if (!Number.isFinite(restoredScrollTop)) return false;
		this.viewer.scrollTo({ top: restoredScrollTop, behavior: 'auto' });
		const restoredOffset = sheet.getBoundingClientRect().top - this.viewer.getBoundingClientRect().top;
		return Math.abs(restoredOffset - anchor.offset) <= VIEWER_SCROLL_FRACTIONAL_TOLERANCE_PX;
	}

	private applyGeometryWithAnchor(anchor: ViewerScrollAnchor | null = this.captureAnchor()): ViewerScrollAnchor | null {
		if (!this.applyGeometry() || !anchor || !this.anchorIsCurrent(anchor)) return null;
		this.restoreAnchor(anchor);
		return anchor;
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
	}

	private currentRasterBudget(): PdfRasterBudget {
		const deviceMemoryGiB = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
		const interaction = this.lastInteractionAt !== null
			&& performance.now() - this.lastInteractionAt < VIEWER_CRISP_DELAY_MS
			? 'active'
			: 'idle';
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
			if (this.pdf) void this.render().catch(this.dependencies.reportFailure);
		}, VIEWER_CRISP_DELAY_MS);
	}

	private scheduleCrispRender(
		anchor: ViewerScrollAnchor | null = null,
		onComplete?: () => void,
		invalidateCurrentRender = true,
	): void {
		if (!anchor) this.invalidateResizeAnchor();
		this.cancelCrispRender();
		if (invalidateCurrentRender) this.renderRevision++;
		const geometryAnchor = this.applyGeometryWithAnchor(anchor ?? this.captureAnchor());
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
		if (this.windowTimer) clearTimeout(this.windowTimer);
		this.windowTimer = setTimeout(() => {
			this.windowTimer = null;
			void this.render().catch(this.dependencies.reportFailure);
		}, 50);
	}

	private applyZoom(value: number): void {
		this.zoom = Math.min(PDF_ZOOM_MAX, Math.max(PDF_ZOOM_MIN, Number.isFinite(value) ? value : 1));
		this.markInteraction();
		this.scheduleCrispRender();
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
		if (this.displayedBounds.length === 0) return;
		const sizing = this.viewerSizing();
		this.zoom = calculateFitZoom(this.displayedBounds, mode, { width: sizing.width, height: sizing.height }, this.activePage);
		this.markInteraction();
		this.scheduleCrispRender();
		this.scheduleWindowRender();
	}

	private focusPage(pageNumber: number): void {
		this.markInteraction();
		const page = Math.min(Math.max(1, Math.floor(pageNumber)), Math.max(1, this.pageCount));
		this.activePage = page;
		this.renderPageSummary();
		const sheet = this.pages.querySelector<HTMLElement>(`.pdf-sheet[data-page="${page}"]`);
		if (!sheet) return;
		const sheetRect = sheet.getBoundingClientRect();
		const viewerRect = this.viewer.getBoundingClientRect();
		const target = this.viewer.scrollTop + sheetRect.top - viewerRect.top
			+ (sheetRect.height - viewerRect.height) / 2;
		this.viewer.scrollTo({ top: target, behavior: 'instant' });
		this.scheduleWindowRender();
	}

	private wireEvents(): void {
		this.zoomOut.addEventListener('click', () => this.applyZoom(this.zoom / 1.25));
		this.zoomIn.addEventListener('click', () => this.applyZoom(this.zoom * 1.25));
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
			if (event.persisted && this.finalPdfBlob) {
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
			if (enabled) anchor.href = this.finalPdfUrl!;
			else anchor.removeAttribute('href');
		}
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
		URL.revokeObjectURL(this.finalPdfUrl);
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
		this.markInteraction();
		if (this.scrollFrame) cancelAnimationFrame(this.scrollFrame);
		this.scrollFrame = requestAnimationFrame(() => {
			this.scrollFrame = 0;
			const viewerCenter = this.viewer.getBoundingClientRect().top + this.viewer.clientHeight / 2;
			let closestPage = this.activePage;
			let closestDistance = Number.POSITIVE_INFINITY;
			for (const sheet of this.pages.querySelectorAll<HTMLElement>('.pdf-sheet')) {
				const rect = sheet.getBoundingClientRect();
				const distance = Math.abs(rect.top + rect.height / 2 - viewerCenter);
				if (distance < closestDistance) {
					closestDistance = distance;
					closestPage = Number(sheet.dataset.page ?? 1);
				}
			}
			if (closestPage !== this.activePage) {
				this.activePage = closestPage;
				this.renderPageSummary();
				this.scheduleWindowRender();
			}
		});
	}

	private handleResize(): void {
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
