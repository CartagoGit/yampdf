import { requiresProjectionConsent } from '../client/data-presets.ui.ts';
import { t, type Lang, type StringKey } from '../client/i18n.ui.ts';
import { enhanceDropdown, normalizeDropdownText, type Dropdown } from '../client/dropdown.ui.ts';
import type { SdkLanguage } from '../client/sdk-examples.ui.ts';
import { formatByteSize } from '../client/file-size.ui.ts';
import { formatRenderDuration } from '../client/document-metrics.ui.ts';
import type { RepeatedPageGeometry } from '../domain/document-publication.model.ts';
import { createPublicationIdentity, type PublicationIdentity } from '../client/publication-identity.model.ts';
import { destroyPdfRenderCache, pdfBytesSha256, retryPdfJsWorker } from '../client/pdfview.ui.ts';
import type { PdfViewerController, ViewerCandidate } from '../client/components/pdf-viewer.controller.ts';
import {
	compileBrowserTypeScriptProjection,
	decodeProjectionPdf,
	isServerProjection,
	projectionRuntimeForSdk,
	resolveBrowserProjection,
	resolveJobOnlyProjection,
	runServerProjection,
	validateProjectionDraft,
	type ProjectionDocument,
	type ServerProjectionPayload,
} from '../client/projection-adapter.ui.ts';
import { compilePreviewStyle } from '../client/style-compiler.ui.ts';
import { styleSourceDiagnosticFromError, type StyleSourceDiagnostic } from '../client/code-diagnostics.ui.ts';
import { editorSourceSha256, isSupportedRepeatCount, MAX_PREVIEW_REPEAT_COUNT, repeatModeForState, type DocumentState, type DocumentStateStore, type DocumentStateToken } from '../client/document-state.model.ts';
import { mediaAssetUrl, resolveMediaReferences, resolveMediaSourceReferences, toBase64 } from '../client/media.ui.ts';
import type { MergeSelection } from '../client/pdf-merge.model.ts';
import {
	FILE_MERGE_CONTENT_TYPE, FILE_MERGE_REQUEST_BYTES, FILE_MERGE_UPLOAD_PATH, FILE_MERGE_UPLOAD_COMMIT_PATH,
	FILE_MERGE_UPLOAD_ID_HEADER, FILE_MERGE_UPLOAD_INDEX_HEADER, FILE_MERGE_UPLOAD_COUNT_HEADER, FILE_MERGE_UPLOAD_TIMEOUT_MS,
	assembleFileMergeBlob, fileMergeManifest, fileMergeFramedBytes, isFileMergeUploadId, nextFileMergeUploadGroup,
	verifyFileMergeUploadProgress, type FileMergeProgress, type FileMergeUploadProgress,
} from '../domain/file-merge-upload.model.ts';
import type { DataFeatureService } from '../features/data/data-feature.service.ts';
import { projectTrustedDataVariantRow, supportsTrustedDataVariantProjection, TRUSTED_DATA_VARIANT_PROJECTION } from '../client/data-variant-preview.ui.ts';
import type { SessionGeneration } from '../domain/document-publication.model.ts';
import { createPdfRangeSource } from '../client/pdf-range-source.ui.ts';
import { normalizePageSize, pageSizeForItem } from '../client/page-size.ui.ts';
import type { SelectedStyleSource } from '../domain/selected-style.model.ts';
import { imageEvidenceForPublication, type PublishedImageEvidence } from '../domain/image-evidence.model.ts';
import { bindCopyCodeControl } from '../client/copy-code.ui.ts';
import { highlightHtml } from '../client/highlight.ui.ts';

interface LocalMergeReceipt {
	readonly ok: boolean;
	readonly final: boolean;
	readonly revision: number;
	readonly sourceKind: 'merge';
	readonly pdfTransport: 'range';
	readonly info: PdfSessionInfo;
	readonly generation: SessionGeneration & { workerSha256: string };
	readonly pdfUrl: string;
}

export interface PreviewCommandDependencies {
	readonly documentState: DocumentStateStore;
	readonly dataFeature: DataFeatureService;
	readonly staticStudio: boolean;
	readonly language: () => Lang;
	readonly syncDocumentState: () => void;
	readonly setStatus: (key: StringKey, kind: '' | 'ok' | 'error' | 'busy', suffix?: string | ((lang: Lang) => string)) => void;
	readonly setCodeState: (key: StringKey, kind: 'idle' | 'busy' | 'ok' | 'error') => void;
	readonly renderViewerProgress: () => void;
	readonly onRowDiagnostic?: (message: string | null) => void;
	readonly setStyleDiagnostic: (diagnostic: StyleSourceDiagnostic | null) => void;
	readonly cancelAutoPreview: () => void;
	readonly cancelProjectionValidation: () => void;
	readonly scheduleLivePreview: () => void;
	readonly markPreviewDirty: () => void;
	readonly currentRepeatMode: () => 'off' | 'count' | 'data';
	readonly useProjectionConsent: (runtime: ReturnType<typeof projectionRuntimeForSdk>, code: string) => boolean;
	readonly expectedPublicationIdentity: () => PublicationIdentity;
	readonly pdfViewer: PdfViewerController;
	readonly renderSummary: () => void;
	readonly markMeasurementsPrevious: () => void;
	readonly publishMeasurements: (info: PdfSessionInfo, imageEvidence: PublishedImageEvidence | null) => void;
	readonly friendlyError: (error: unknown) => string;
	readonly health: () => Promise<void>;
}

export interface PdfSessionInfo {
	readonly pages: number;
	readonly boxesMm: { readonly w: number; readonly h: number }[];
	readonly encrypted: boolean;
	readonly repeatGeometry?: RepeatedPageGeometry;
}

interface CommittedStagedPdf {
	readonly revision: number;
	readonly info: PdfSessionInfo;
	readonly job: Record<string, unknown>;
	readonly generation: SessionGeneration;
	readonly imageEvidence: PublishedImageEvidence | null;
}

type RepeatDocument = ProjectionDocument;
export type TrustedDataVariantSelection =
	| { readonly status: 'none' }
	| { readonly status: 'ready'; readonly document: ProjectionDocument }
	| { readonly status: 'invalid'; readonly reason: 'dataVariantDataInvalid' | 'dataVariantCallbackIncompatible' };
export type ExecutionSelectionBlock = 'sdkExecutionChecking' | 'sdkExecutionLinkUnresolved'
	| 'sdkExecutionUnavailable' | 'sdkExecutionUnsupported' | 'sdkExecutionNativeFile';

export function canUseLargeRepeat(state: Readonly<DocumentState>, mode = repeatModeForState(state)): boolean {
	return mode === 'count' && state.repeatOrder === 'sequential';
}

const INITIAL_SESSION_TIMEOUT_MS = 10_000;
const MAX_DATA_VARIANT_ROW_OPTIONS = 200;

function dataRowLabel(row: unknown, index: number): string {
	const number = String(index + 1);
	if (!row || typeof row !== 'object' || !('copy' in row) || typeof row.copy !== 'string') return number;
	const caption = normalizeDropdownText(row.copy);
	return caption ? `${number} · ${caption}` : number;
}

export class PreviewCommandService {
	private projectionController: AbortController | null = null;
	private finalController: AbortController | null = null;
	private executionSelectionBlock: ExecutionSelectionBlock | null = null;
	private initialTemplatePending = true;
	private finalReady = false;
	private displayedRevision = 0;
	private displayedMerge = false;
	private mergePending = false;
	private sessionAttempt = 0;
	private readonly runButton: HTMLButtonElement;
	private readonly renderButton: HTMLButtonElement;
	private readonly renderLabel: HTMLSpanElement;
	private readonly dataVariantRow: HTMLSelectElement;
	private rowPicker?: Dropdown;
	private pickerRows?: readonly unknown[];
	private readonly dataVariantProjectedHtml: HTMLPreElement;
	private readonly dataVariantRowStatus: HTMLParagraphElement;
	private readonly dataVariantRowLabel: HTMLLabelElement;
	private readonly dataVariantRowJump: HTMLDivElement;
	private readonly dataVariantRowNumber: HTMLInputElement;
	private readonly dataVariantRowClear: HTMLButtonElement;
	private readonly dataVariantCopyButton: HTMLButtonElement;
	private dataVariantProjectedSource = '';
	private parsedDataJson: string | null = null;
	private parsedDataRows: unknown[] = [];
	private parsedDataIsArray = false;
	private lastDataVariantProjection: {
		html: string;
		dataJson: string;
		rowIndex: number;
		runtime: string;
		projection: string;
	} | null = null;

	constructor(private readonly dependencies: PreviewCommandDependencies) {
		const runButton = document.getElementById('runProjection');
		const renderButton = document.getElementById('render');
		const renderLabel = document.getElementById('renderLabel');
		const dataVariantRow = document.getElementById('dataVariantRow');
		const dataVariantProjectedHtml = document.getElementById('dataVariantProjectedHtml');
		const dataVariantRowStatus = document.getElementById('dataVariantRowStatus');
		const dataVariantRowLabel = dataVariantRow?.closest('label');
		const dataVariantRowJump = document.getElementById('dataVariantRowJump');
		const dataVariantRowNumber = document.getElementById('dataVariantRowNumber');
		const dataVariantRowClear = document.getElementById('clearDataVariantRow');
		const copyDataVariantHtml = document.getElementById('copyDataVariantHtml');
		const copyDataVariantHtmlStatus = document.getElementById('copyDataVariantHtmlStatus');
		if (!runButton || !renderButton || !renderLabel || !dataVariantRow || !dataVariantProjectedHtml || !dataVariantRowStatus || !dataVariantRowLabel || !dataVariantRowJump || !dataVariantRowNumber || !dataVariantRowClear || !copyDataVariantHtml || !copyDataVariantHtmlStatus) {
			throw new Error('Missing Preview command controls');
		}
		this.runButton = runButton as HTMLButtonElement;
		this.renderButton = renderButton as HTMLButtonElement;
		this.renderLabel = renderLabel as HTMLSpanElement;
		this.dataVariantRow = dataVariantRow as HTMLSelectElement;
		this.dataVariantProjectedHtml = dataVariantProjectedHtml as HTMLPreElement;
		this.dataVariantRowStatus = dataVariantRowStatus as HTMLParagraphElement;
		this.dataVariantRowLabel = dataVariantRowLabel;
		this.dataVariantRowJump = dataVariantRowJump as HTMLDivElement;
		this.dataVariantRowNumber = dataVariantRowNumber as HTMLInputElement;
		this.dataVariantRowClear = dataVariantRowClear as HTMLButtonElement;
		this.dataVariantCopyButton = copyDataVariantHtml as HTMLButtonElement;
		this.dataVariantCopyButton.disabled = true;
		bindCopyCodeControl({
			button: this.dataVariantCopyButton,
			status: copyDataVariantHtmlStatus,
			source: () => this.dataVariantProjectedSource,
			language: dependencies.language,
		});
		this.runButton.addEventListener('click', () => void this.executeProjectionDraft());
		this.dataVariantRow.addEventListener('change', () => this.setDataVariantRowSelection());
		this.dataVariantRowNumber.addEventListener('change', () => this.setDataVariantRowNumber());
		this.dataVariantRowClear.addEventListener('click', () => {
			this.dataVariantRowNumber.value = '';
			this.setDataVariantRowIndex(null);
		});
		this.refreshDataVariantRowPreview();
		if (document.documentElement.dataset.staticStudio === undefined) {
			// Restoring the initial template can supersede an early render.
			this.renderButton.disabled = true;
			this.renderButton.addEventListener('click', () => void this.renderFinalDocument());
		}
	}

	get isFinalReady(): boolean {
		return this.finalReady;
	}

	get isFinalRendering(): boolean {
		return this.finalController !== null;
	}

	canShowDraft(token: DocumentStateToken): boolean {
		const state = this.dependencies.documentState;
		return !this.displayedMerge && this.finalController === null && state.isCurrent(token) && !state.hasFinalFor(token);
	}

	cancelPendingProjection(): void {
		this.projectionController?.abort();
		this.projectionController = null;
		this.runButton.disabled = false;
	}

	cancelPending(): void {
		this.finalController?.abort();
		this.setFinalController(null);
		this.cancelPendingProjection();
		this.dependencies.pdfViewer.cancelPending();
	}

	setExecutionSelectionBlock(reason: ExecutionSelectionBlock | null): void {
		if (this.executionSelectionBlock === reason) return;
		this.executionSelectionBlock = reason;
		this.syncRenderControl();
	}

	private syncRenderControl(): void {
		if (document.documentElement.dataset.staticStudio !== undefined) return;
		const rendering = this.isFinalRendering;
		const labelKey = rendering ? 'rendering' : this.executionSelectionBlock ?? 'renderBtn';
		const label = t(labelKey, this.dependencies.language());
		this.renderButton.disabled = this.initialTemplatePending || rendering || this.executionSelectionBlock !== null;
		this.renderButton.classList.toggle('is-busy', rendering);
		this.renderButton.dataset.i18nTitle = labelKey;
		this.renderButton.dataset.i18nAriaLabel = labelKey;
		this.renderButton.title = label;
		this.renderButton.setAttribute('aria-label', label);
		this.renderLabel.dataset.i18n = labelKey;
		this.renderLabel.textContent = label;
	}

	private setFinalController(controller: AbortController | null): void {
		if (this.finalController !== controller) {
			this.finalController = controller;
			this.dependencies.renderViewerProgress();
		}
		this.syncRenderControl();
	}

	private reportExecutionBlock(): boolean {
		const reason = this.executionSelectionBlock;
		if (reason === null) return false;
		this.dependencies.setStatus(reason, '');
		this.dependencies.setCodeState(reason, 'idle');
		return true;
	}

	async renderFinalDocument(placement?: 'fit-first-page'): Promise<void> {
		this.dependencies.syncDocumentState();
		if (this.executionSelectionBlock !== null) return;
		this.sessionAttempt++;
		this.dependencies.cancelAutoPreview();
		this.cancelPending();
		this.dependencies.cancelProjectionValidation();
		const token = this.dependencies.documentState.capture();
		const publicationIdentity = this.dependencies.expectedPublicationIdentity();
		this.dependencies.setCodeState('previewUpdating', 'busy');
		const state = this.dependencies.documentState.read();
		const selectedStyleSource = { language: state.styleType, content: state.css } satisfies SelectedStyleSource;
		const runtime = projectionRuntimeForSdk(state.projectionRuntime as SdkLanguage);
		const serverFinal = this.dependencies.currentRepeatMode() === 'data' && isServerProjection(runtime);
		const job = serverFinal ? null : await this.buildRepeatJob();
		if (!this.dependencies.documentState.isCurrent(token) || this.reportExecutionBlock()) return;
		if (!serverFinal && !job) {
			this.dependencies.setCodeState('previewBlocked', 'error');
			return;
		}
		const controller = new AbortController();
		this.setFinalController(controller);
		this.dependencies.setStatus('rendering', 'busy');
		try {
			const payload = serverFinal ? await this.serverProjectionPayload(true) : null;
			if (this.finalController !== controller || !this.dependencies.documentState.isCurrent(token)
				|| this.reportExecutionBlock()) return;
			if (serverFinal && (!payload || !this.dependencies.useProjectionConsent(payload.runtime, payload.code))) {
				this.dependencies.setCodeState('previewBlocked', 'error');
				return;
			}
			this.dependencies.markMeasurementsPrevious();
			this.dependencies.pdfViewer.setEnabled(this.dependencies.pdfViewer.hasPdf, this.finalReady);
			let renderedPdf: ArrayBuffer;
			let stagedToken: string | null = null;
			let finalJob: unknown = job;
			let finalInfo: PdfSessionInfo | null = null;
			if (payload) {
				const response = await runServerProjection(payload, controller.signal);
				if (!this.dependencies.documentState.isCurrent(token)) return;
				renderedPdf = decodeProjectionPdf(response.pdfBase64);
				stagedToken = response.stagedToken ?? null;
				finalJob = response.job;
				finalInfo = response.info ?? null;
			} else {
				const largeRepeat = job?.operation === 'repeat' && (job.repeat as Record<string, unknown> | undefined)?.allowLargeOutput === true;
				const response = await fetch(largeRepeat ? '/api/render?largeRepeat=1&receipt=1' : '/api/render?staged=1&imageEvidence=1', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({
						job,
						selectedStyleSource,
						publicationIdentity,
						sdkExecution: state.sdkExecution,
					}),
					signal: controller.signal,
				});
				if (!response.ok) {
					const error = await response.json() as { code: string; operation: string; message: string };
					if (!this.dependencies.documentState.isCurrent(token)) return;
					if (error.code === 'COMPILE_FAILED') {
						const diagnostic = styleSourceDiagnosticFromError(state.css, state.styleType, 'compile', new Error(error.message));
						this.dependencies.setStyleDiagnostic(diagnostic);
						this.dependencies.setStatus('styleCompileError', 'error', `: ${diagnostic.message}`);
					} else if (error.code === 'INVALID_INPUT' && error.operation === 'repeat'
						&& error.message.startsWith('the repeat asks for too many pages:')) {
						this.dependencies.setStatus('repeatTooManyPages', 'error', this.repeatLimitSuffix());
					} else {
						this.dependencies.setStatus('errorPrefix', 'error', `: [${error.code}] ${error.message}`);
					}
					this.dependencies.setCodeState('previewBlocked', 'error');
					return;
				}
				if (largeRepeat) {
					if (this.finalController !== controller || !this.dependencies.documentState.isCurrent(token)) return;
					const receipt = await response.json() as { generation?: SessionGeneration; pdfUrl?: string; info?: PdfSessionInfo };
					if (!receipt.generation || !receipt.info) throw new Error(t('previewBlocked', this.dependencies.language()));
					const generation = receipt.generation;
					if (!this.samePublicationIdentity(generation, publicationIdentity)
						|| !this.sameSelectedStyleSource(generation.selectedStyleSource, selectedStyleSource)) {
						throw new Error(t('previewBlocked', this.dependencies.language()));
					}
					const info = receipt.info.repeatGeometry || !generation.repeat
						? receipt.info
						: { ...receipt.info, repeatGeometry: generation.repeat };
					const source = createPdfRangeSource(`/api/pdf?publicationId=${encodeURIComponent(generation.publicationId)}`, generation.byteLength, `"${generation.pdfSha256}"`);
					const viewerStarted = performance.now();
					this.dependencies.pdfViewer.setRangeSource(source, info, generation.publicationId);
					if (!await this.dependencies.pdfViewer.render(null, placement)) throw new Error(t('previewBlocked', this.dependencies.language()));
					if (this.finalController !== controller || !this.dependencies.documentState.isCurrent(token)) return;
					const viewerLoadDurationMs = performance.now() - viewerStarted;
					const publication = this.dependencies.documentState.publishFinal(token, {
						neutralJob: job,
						selectedStyleSource: generation.selectedStyleSource,
						generation: {
							byteLength: generation.byteLength,
							humanByteLength: formatByteSize(generation.byteLength),
							renderDurationMs: generation.renderDurationMs,
							revision: token.revision,
							sessionRevision: generation.generationRevision,
							publicationId: generation.publicationId,
							pdfSha256: generation.pdfSha256,
							sourceSha256: generation.sourceSha256,
						},
					});
					if (!publication || this.finalController !== controller || !this.dependencies.documentState.isCurrent(token)) return;
					this.finalReady = true;
					this.displayedRevision = generation.generationRevision;
					this.displayedMerge = false;
					this.dependencies.pdfViewer.setEnabled(true, true);
					this.dependencies.setCodeState('previewApplied', 'ok');
					this.reportRendered(publication.generation.humanByteLength, publication.generation.renderDurationMs, viewerLoadDurationMs);
					this.dependencies.publishMeasurements(info, null);
					this.dependencies.renderSummary();
					return;
				}
				stagedToken = response.headers.get('x-yampdf-staged-token');
				renderedPdf = await response.arrayBuffer();
				if (!this.dependencies.documentState.isCurrent(token)) return;
			}
			if (!stagedToken) throw new Error(t('previewBlocked', this.dependencies.language()));
			const staged = await fetch(`/api/session/stage?token=${encodeURIComponent(stagedToken)}`, {
				cache: 'no-store',
				signal: controller.signal,
			});
			const stagedBody = await staged.json() as {
				ok?: boolean;
				info?: PdfSessionInfo;
				selectedStyleSource?: SelectedStyleSource | null;
				execution?: { language: string };
			};
			if (!staged.ok || !stagedBody.ok || !stagedBody.info
				|| (stagedBody.execution?.language ?? null) !== state.sdkExecution
				|| !this.sameSelectedStyleSource(stagedBody.selectedStyleSource, selectedStyleSource)) {
				throw new Error(t('previewBlocked', this.dependencies.language()));
			}
			finalInfo = stagedBody.info;
			if (!finalInfo) throw new Error(t('previewBlocked', this.dependencies.language()));
			if (!this.isNeutralJob(finalJob)) throw new Error(t('previewBlocked', this.dependencies.language()));
			const isCurrent = () => this.finalController === controller && !controller.signal.aborted
				&& this.dependencies.documentState.isCurrent(token)
				&& this.samePublicationIdentity(publicationIdentity, this.dependencies.expectedPublicationIdentity());
			const viewerStarted = performance.now();
			const stagedViewer = await this.prepareFinalViewer({
				pdf: renderedPdf,
				info: finalInfo,
				publicationId: `stage:${stagedToken}`,
			}, isCurrent, placement);
			if (!stagedViewer || !isCurrent()) return;
			const viewerPreparationMs = performance.now() - viewerStarted;

			const sourceSha256 = await editorSourceSha256(token);
			if (!isCurrent() || this.reportExecutionBlock()) return;
			const committed = await this.commitStagedPdf(stagedToken, publicationIdentity, sourceSha256, controller.signal);
			if ((committed.generation.execution?.language ?? null) !== state.sdkExecution) {
				throw new Error(t('previewBlocked', this.dependencies.language()));
			}
			const committedPdf = await this.verifyCommittedPdf(committed, publicationIdentity, sourceSha256, renderedPdf, controller.signal);
			if (!isCurrent()) return;
			if (!committedPdf) throw new Error(t('previewBlocked', this.dependencies.language()));
			this.dependencies.cancelAutoPreview();
			this.cancelPendingProjection();
			const publicationId = committed.generation.publicationId;
			const verifiedPdfSha256 = committed.generation.pdfSha256;
			const viewerPublishStarted = performance.now();
			if (!this.dependencies.pdfViewer.publish({ ...stagedViewer, pdf: committedPdf, publicationId, contentSha256: verifiedPdfSha256 })) {
				// Resizing can invalidate a raster while the server verifies the
				// staged bytes. Repaint this same generation at the current size.
				const refreshed = await this.prepareFinalViewer({
					pdf: committedPdf,
					info: committed.info,
					publicationId,
					verifiedPdfSha256,
				}, isCurrent, placement);
				if (!refreshed || !isCurrent()) return;
				if (!this.dependencies.pdfViewer.publish(refreshed)) {
					throw new Error(t('previewBlocked', this.dependencies.language()));
				}
			}
			const viewerLoadDurationMs = viewerPreparationMs + (performance.now() - viewerPublishStarted);
			this.finalReady = true;
			const imageEvidence = imageEvidenceForPublication(committed.imageEvidence, committed.generation.publicationId);
			const publication = this.dependencies.documentState.publishFinal(token, {
				neutralJob: committed.job,
				selectedStyleSource: committed.generation.selectedStyleSource ?? null,
				imageEvidence,
				execution: committed.generation.execution,
				generation: {
					byteLength: committed.generation.byteLength,
					humanByteLength: formatByteSize(committed.generation.byteLength),
					renderDurationMs: committed.generation.renderDurationMs,
					revision: token.revision,
					sessionRevision: committed.revision,
					publicationId: committed.generation.publicationId,
					pdfSha256: committed.generation.pdfSha256,
					sourceSha256: committed.generation.sourceSha256,
				},
			});
			if (!publication) return;
			this.publishCommittedSnapshot(committed, publicationIdentity);
			this.displayedRevision = committed.revision;
			this.displayedMerge = false;
			this.dependencies.pdfViewer.setFinalPdf(committedPdf);
			this.dependencies.pdfViewer.setEnabled(true, true);
			this.dependencies.setCodeState('previewApplied', 'ok');
			this.reportRendered(publication.generation.humanByteLength, publication.generation.renderDurationMs, viewerLoadDurationMs);
			this.dependencies.publishMeasurements(committed.info, imageEvidence);
			this.dependencies.renderSummary();
		} catch (error) {
			if (error instanceof DOMException && error.name === 'AbortError') return;
			if (!this.dependencies.documentState.isCurrent(token)) return;
			const message = String((error as Error).message ?? error);
			if (/\[COMPILE_FAILED\]/u.test(message)) {
				const diagnostic = styleSourceDiagnosticFromError(state.css, state.styleType, 'compile', error);
				this.dependencies.setStyleDiagnostic(diagnostic);
				this.dependencies.setStatus('styleCompileError', 'error', `: ${diagnostic.message}`);
			} else {
				this.dependencies.setStatus('errorPrefix', 'error', `: ${this.dependencies.friendlyError(error)}`);
			}
			this.dependencies.setCodeState('previewBlocked', 'error');
			void this.dependencies.health();
		} finally {
			if (this.finalController === controller) this.setFinalController(null);
		}
	}

	private reportRendered(humanByteLength: string, renderDurationMs: number, viewerLoadDurationMs: number): void {
		const lang = this.dependencies.language();
		const generationTiming = `${t('generationTiming', lang)} ${formatRenderDuration(renderDurationMs)}`;
		const viewerTiming = `${t('viewerTiming', lang)} ${formatRenderDuration(viewerLoadDurationMs)}`;
		this.dependencies.setStatus('rendered', 'ok', ` (${humanByteLength} · ${generationTiming} · ${viewerTiming})`);
	}

	markSourceReady(): void {
		if (!this.initialTemplatePending) return;
		this.initialTemplatePending = false;
		this.syncRenderControl();
	}

	async bootstrapFinalSession(): Promise<void> {
		this.markSourceReady();
		// A manual render may have started while an optional catalog was loading.
		if (this.sessionAttempt === 0) await this.restorePublishedSession();
	}

	private async uploadLargeMerge(files: readonly File[], inputBytes: number, revision: number, signal: AbortSignal,
		reportProgress: (progress: FileMergeProgress) => void): Promise<Response> {
		const headers = { 'content-type': FILE_MERGE_CONTENT_TYPE, 'x-yampdf-expected-revision': String(revision) };
		let uploadId: string | undefined;
		let committed = false;
		const requestSignal = () => AbortSignal.any([signal, AbortSignal.timeout(FILE_MERGE_UPLOAD_TIMEOUT_MS)]);
		try {
			const begin = await fetch(FILE_MERGE_UPLOAD_PATH, {
				method: 'POST', headers, body: new Blob([fileMergeManifest(files, true)]), signal: requestSignal(),
			});
			if (!begin.ok) throw new Error('Local PDF upload could not be started');
			const started = await begin.json() as { ok?: boolean; upload?: Partial<FileMergeUploadProgress> };
			if (isFileMergeUploadId(started.upload?.uploadId)) uploadId = started.upload.uploadId;
			if (started.ok !== true) throw new Error('Local PDF upload could not be verified');
			let progress = verifyFileMergeUploadProgress(started.upload, { nextIndex: 0, receivedBytes: 0, inputCount: files.length, inputBytes });
			const ownerHeaders = { ...headers, [FILE_MERGE_UPLOAD_ID_HEADER]: progress.uploadId };
			reportProgress({ phase: 'uploading', upload: progress });
			while (progress.nextIndex < files.length) {
				signal.throwIfAborted();
				const start = progress.nextIndex;
				const group = nextFileMergeUploadGroup(files, start, progress.requestBytes);
				const body = await assembleFileMergeBlob(files.slice(start, group.end), signal, false);
				if (body.size !== group.bytes) throw new Error('Local PDF upload group size mismatch');
				const response = await fetch(FILE_MERGE_UPLOAD_PATH, {
					method: 'PUT', headers: { ...ownerHeaders, [FILE_MERGE_UPLOAD_INDEX_HEADER]: String(start),
						[FILE_MERGE_UPLOAD_COUNT_HEADER]: String(group.end - start) }, body, signal: requestSignal(),
				});
				if (!response.ok) throw new Error('Local PDF upload group failed');
				const acknowledged = await response.json() as { ok?: boolean; upload?: unknown };
				if (acknowledged.ok !== true) throw new Error('Local PDF upload group could not be verified');
				progress = verifyFileMergeUploadProgress(acknowledged.upload, { ...progress, nextIndex: group.end, receivedBytes: progress.receivedBytes + group.bytes });
				reportProgress({ phase: 'uploading', upload: progress });
			}
			signal.throwIfAborted();
			reportProgress({ phase: 'generating' });
			const response = await fetch(FILE_MERGE_UPLOAD_COMMIT_PATH, { method: 'POST', headers: ownerHeaders, signal });
			if (!response.ok) throw new Error('Local PDF upload commit failed');
			committed = true;
			return response;
		} finally {
			if (uploadId && !committed) {
				// The owner's cancellation signal is already aborted; cleanup must have its own finite lifetime.
				await fetch(FILE_MERGE_UPLOAD_PATH, { method: 'DELETE', headers: { [FILE_MERGE_UPLOAD_ID_HEADER]: uploadId },
					signal: AbortSignal.timeout(5_000) }).catch(() => undefined);
			}
		}
	}

	async mergePdfs(selection: MergeSelection, signal: AbortSignal, reportProgress: (progress: FileMergeProgress) => void = () => undefined): Promise<void> {
		if (this.mergePending) throw new Error('Another merge is already in progress');
		this.mergePending = true;
		try {
			const revision = this.displayedRevision;
			const local = selection.mode === 'local';
			const files = local ? selection.entries.map(({ file }) => file) : null;
			let response: Response;
			if (files && fileMergeFramedBytes(files.length, selection.inputByteLength) > FILE_MERGE_REQUEST_BYTES) {
				if (selection.mode !== 'local' || !selection.largeBatchConsent) throw new Error('Large local PDF batch requires explicit consent');
				response = await this.uploadLargeMerge(files, selection.inputByteLength, revision, signal, reportProgress);
			} else {
				const body = files ? await assembleFileMergeBlob(files, signal)
					: JSON.stringify({ inputsBase64: selection.mode === 'inline' ? selection.entries.map((entry) => toBase64(entry.bytes.copy())) : [] });
				reportProgress({ phase: 'generating' });
				response = await fetch('/api/merge', {
					method: 'POST', headers: { 'content-type': local ? FILE_MERGE_CONTENT_TYPE : 'application/json', 'x-yampdf-expected-revision': String(revision) },
					body, signal,
				});
			}
			if (!response.ok) throw new Error('Merge publication could not be verified');
			reportProgress({ phase: 'viewer' });
			if (local) {
				const receipt = await response.json() as LocalMergeReceipt;
				if (receipt.ok !== true || receipt.final !== true || receipt.sourceKind !== 'merge' || receipt.pdfTransport !== 'range'
					|| receipt.revision !== revision + 1 || receipt.generation?.mergeInputCount !== selection.entries.length
					|| receipt.generation.sourceByteLength !== selection.inputByteLength
					|| !/^[0-9a-f]{64}$/u.test(receipt.generation.workerSha256)
					|| receipt.pdfUrl !== `/api/pdf?publicationId=${encodeURIComponent(receipt.generation.publicationId)}`
					|| !await this.restorePublishedSession({ receipt, signal })) throw new Error('Merge publication could not be verified');
			} else if (!await this.restorePublishedSession({ response, signal })) throw new Error('Merge publication could not be verified');
		} finally {
			this.mergePending = false;
			if (!signal.aborted) void this.refreshMergedSession();
		}
	}

	async refreshMergedSession(): Promise<void> {
		if (!this.mergePending) await this.restorePublishedSession({});
	}

	private reportMerged(generation: SessionGeneration, viewerDurationMs: number): void {
		const phases = generation.mergeTimings;
		this.dependencies.setStatus('mergePdfReady', 'ok', (lang) => {
			const upload = phases ? ` · ${t('mergePdfUploadTiming', lang)} ${formatRenderDuration(phases.uploadAndStagingMs)}` : '';
			return ` (${formatByteSize(generation.byteLength)}${upload} · ${t('generationTiming', lang)} ${formatRenderDuration(phases?.workerCallMs ?? generation.renderDurationMs)} · ${t('viewerTiming', lang)} ${formatRenderDuration(viewerDurationMs)})`;
		});
	}

	private async restorePublishedSession(mergeOnly?: { response?: Response; receipt?: LocalMergeReceipt; signal?: AbortSignal }): Promise<boolean> {
		const attempt = ++this.sessionAttempt;
		const state = this.dependencies.documentState;
		const restoreToken = mergeOnly ? null : state.capture();
		// Bound startup I/O independently of the caller-owned merge signal.
		const signal = mergeOnly ? mergeOnly.signal : AbortSignal.timeout(INITIAL_SESSION_TIMEOUT_MS);
		const request = { cache: 'no-store' as const, signal };
		const isCurrent = () => attempt === this.sessionAttempt && !mergeOnly?.signal?.aborted;
		try {
			const sessionResponse = await fetch('/api/session', request);
			if (!sessionResponse.ok) return false;
			const session = await sessionResponse.json() as {
				revision: number;
				hasPdf: boolean;
				info: PdfSessionInfo | null;
				sourceKind?: 'render' | 'merge' | null;
				pdfTransport?: 'bytes' | 'range' | null;
				job?: Record<string, unknown> | null;
				generation?: SessionGeneration | null;
				imageEvidence?: unknown;
			};
			if (!isCurrent()) return false;
			if (!session.hasPdf || !session.info || !session.generation) {
				if (!mergeOnly) this.dependencies.scheduleLivePreview();
				return false;
			}
			const merged = session.sourceKind === 'merge';
			if (mergeOnly && (!merged || session.revision < this.displayedRevision)) return false;
			if (mergeOnly && !mergeOnly.response && !mergeOnly.receipt && merged && this.displayedMerge && session.revision === this.displayedRevision) {
				return true;
			}
			const rangeBacked = session.pdfTransport === 'range';
			if (mergeOnly?.receipt && (!rangeBacked || !merged || session.revision !== mergeOnly.receipt.revision
				|| JSON.stringify(session.generation) !== JSON.stringify(mergeOnly.receipt.generation)
				|| JSON.stringify(session.info) !== JSON.stringify(mergeOnly.receipt.info))) return false;
			const pdfResponse = rangeBacked ? null : (mergeOnly?.response ?? await fetch('/api/pdf', request));
			if (rangeBacked) {
				const generation = session.generation;
				if (session.revision < this.displayedRevision
					|| generation.generationRevision !== session.revision
					|| generation.finalPageCount !== session.info.pages
					|| !Number.isSafeInteger(generation.byteLength) || generation.byteLength < 1
					|| !/^[0-9a-f]{64}$/u.test(generation.pdfSha256)) return false;
				const confirmedResponse = await fetch('/api/session', request);
				if (!confirmedResponse.ok) return false;
				const confirmed = await confirmedResponse.json() as {
					revision: number;
					pdfTransport?: 'bytes' | 'range' | null;
					sourceKind?: 'render' | 'merge' | null;
					info?: PdfSessionInfo | null;
					generation?: SessionGeneration | null;
				};
				if (!confirmed.info || !confirmed.generation || confirmed.pdfTransport !== session.pdfTransport
					|| confirmed.revision !== session.revision
					|| confirmed.sourceKind !== session.sourceKind
					|| (merged && (JSON.stringify(confirmed.generation) !== JSON.stringify(generation)
						|| JSON.stringify(confirmed.info) !== JSON.stringify(session.info)
						|| !/^[0-9a-f]{64}$/u.test((generation as LocalMergeReceipt['generation']).workerSha256)))
					|| confirmed.generation.generationRevision !== generation.generationRevision
					|| confirmed.generation.publicationId !== generation.publicationId
					|| confirmed.generation.pdfSha256 !== generation.pdfSha256
					|| confirmed.generation.sourceSha256 !== generation.sourceSha256
					|| confirmed.generation.byteLength !== generation.byteLength
					|| confirmed.generation.finalPageCount !== generation.finalPageCount
					|| !this.samePublicationIdentity(confirmed.generation, generation)
					|| JSON.stringify(confirmed.generation.selectedStyleSource ?? null) !== JSON.stringify(generation.selectedStyleSource ?? null)
					|| JSON.stringify(confirmed.generation.repeat ?? null) !== JSON.stringify(generation.repeat ?? null)
					|| JSON.stringify(confirmed.info.repeatGeometry ?? null) !== JSON.stringify(session.info.repeatGeometry ?? null)
					|| confirmed.info.pages !== session.info.pages
					|| !isCurrent()) return false;
				const source = createPdfRangeSource(`/api/pdf?publicationId=${encodeURIComponent(generation.publicationId)}`, generation.byteLength, `"${generation.pdfSha256}"`);
				const measurementInfo = session.info.repeatGeometry || !generation.repeat
					? session.info
					: { ...session.info, repeatGeometry: generation.repeat };
				const viewerStarted = performance.now();
				if (merged) {
					const viewer = await this.prepareFinalViewer({
						pdf: source, info: measurementInfo, publicationId: generation.publicationId, verifiedPdfSha256: generation.pdfSha256,
					}, isCurrent);
					if (!viewer || !isCurrent() || session.revision < this.displayedRevision || !this.dependencies.pdfViewer.publish(viewer)) return false;
					this.dependencies.cancelAutoPreview();
					this.cancelPendingProjection();
				} else {
					this.dependencies.pdfViewer.setRangeSource(source, measurementInfo, generation.publicationId);
					if (!await this.dependencies.pdfViewer.render() || !isCurrent() || session.revision < this.displayedRevision) return false;
				}
				this.finalReady = true;
				this.displayedRevision = session.revision;
				this.displayedMerge = merged;
				this.dependencies.pdfViewer.setEnabled(true, true);
				const imageEvidence = imageEvidenceForPublication(session.imageEvidence, generation.publicationId);
				this.dependencies.publishMeasurements(measurementInfo, imageEvidence);
				if (session.job) {
					this.restorePublishedSources({
						revision: session.revision, info: measurementInfo, job: session.job, generation, imageEvidence,
					}, null);
				}
				if (merged) {
					this.reportMerged(generation, performance.now() - viewerStarted);
				} else this.dependencies.markMeasurementsPrevious();
				return true;
			}
			if (!pdfResponse) return false;
			if (!pdfResponse.ok) return false;
			const pdf = await pdfResponse.arrayBuffer();
			const generation = session.generation;
			const editorSourceMatches = restoreToken !== null
				&& generation.editorSourceSha256 !== undefined
				&& generation.editorSourceSha256 === await editorSourceSha256(restoreToken);
			if (generation.generationRevision !== session.revision
				|| generation.byteLength !== pdf.byteLength
				|| generation.finalPageCount !== session.info.pages
				|| pdfResponse.headers.get('x-yampdf-publication-id') !== generation.publicationId
				|| pdfResponse.headers.get('x-yampdf-pdf-sha256') !== generation.pdfSha256
				|| await pdfBytesSha256(pdf) !== generation.pdfSha256) return false;
			const confirmedResponse = await fetch('/api/session', request);
			if (!confirmedResponse.ok) return false;
			const confirmed = await confirmedResponse.json() as { revision: number; generation?: SessionGeneration | null; imageEvidence?: unknown };
			const imageEvidence = imageEvidenceForPublication(session.imageEvidence, generation.publicationId);
			if (confirmed.revision !== session.revision
				|| confirmed.generation?.publicationId !== generation.publicationId
				|| confirmed.generation?.pdfSha256 !== generation.pdfSha256
				|| confirmed.generation?.editorSourceSha256 !== generation.editorSourceSha256
				|| JSON.stringify(confirmed.generation?.selectedStyleSource ?? null) !== JSON.stringify(generation.selectedStyleSource ?? null)
				|| JSON.stringify(imageEvidence) !== JSON.stringify(imageEvidenceForPublication(confirmed.imageEvidence, generation.publicationId))
				|| !isCurrent()
				|| session.revision < this.displayedRevision) return false;
			const viewerStarted = performance.now();
			if (merged) {
				const viewer = await this.prepareFinalViewer({
					pdf,
					info: session.info,
					publicationId: generation.publicationId,
					verifiedPdfSha256: generation.pdfSha256,
				}, isCurrent);
				if (!viewer || !isCurrent() || !this.dependencies.pdfViewer.publish(viewer)) return false;
				this.dependencies.cancelAutoPreview();
				this.cancelPendingProjection();
			} else {
				this.dependencies.pdfViewer.setPdf(pdf, session.info, generation.publicationId, generation.pdfSha256);
			}
			this.finalReady = true;
			this.displayedRevision = session.revision;
			this.displayedMerge = merged;
			this.dependencies.publishMeasurements(session.info, imageEvidence);
			this.dependencies.pdfViewer.setFinalPdf(pdf);
			this.dependencies.pdfViewer.setEnabled(true, true);
			let restoredCurrent = !merged && session.job ? this.restorePublishedSources({
				revision: session.revision, info: session.info, job: session.job, generation, imageEvidence,
			}, editorSourceMatches ? restoreToken : null) : false;
			if (!merged && !restoredCurrent) this.dependencies.markMeasurementsPrevious();
			if (!merged) await this.dependencies.pdfViewer.render();
			if (!isCurrent() || session.revision !== this.displayedRevision) return false;
			if (!merged) {
				if (restoreToken && state.hasFinalFor(restoreToken) && state.isCurrent(restoreToken)) {
					this.dependencies.setCodeState('previewApplied', 'ok');
				} else {
					restoredCurrent = false;
					this.dependencies.scheduleLivePreview();
				}
			}
			const byteLength = session.generation.byteLength;
			const duration = session.generation.renderDurationMs;
			if (merged) this.reportMerged(generation, performance.now() - viewerStarted);
			else this.dependencies.setStatus(
				restoredCurrent ? 'rendered' : 'measurementsPreviousFinal',
				'ok',
				` (${formatByteSize(byteLength)}${duration === undefined ? '' : ` · ${formatRenderDuration(duration)}`})`,
			);
			return true;
		} catch (error) {
			if (mergeOnly || !isCurrent()) return false;
			if (this.finalReady) {
				this.dependencies.setCodeState('previewBlocked', 'error');
				this.dependencies.setStatus('errorPrefix', 'error', `: ${this.dependencies.friendlyError(error)}`);
				void this.dependencies.health();
			} else {
				this.dependencies.scheduleLivePreview();
				void this.dependencies.health();
			}
			return false;
		}
	}

	async serverProjectionPayload(final: boolean, notify = true): Promise<ServerProjectionPayload | null> {
		this.dependencies.syncDocumentState();
		const state = this.dependencies.documentState.read();
		const runtime = projectionRuntimeForSdk(state.projectionRuntime as SdkLanguage);
		if (!isServerProjection(runtime)) return null;
		const validation = validateProjectionDraft(runtime, state.dataJson, state.projection);
		if (!validation.ok) {
			if (notify) this.dependencies.setStatus(
				validation.reason === 'invalid-data' ? 'repeatBadData' : 'repeatBadTemplate',
				'error',
				`: ${validation.message.slice(0, 160)}`,
			);
			return null;
		}
		if (!state.pageSizeValid) {
			if (notify) this.dependencies.setStatus('customSizeInvalid', 'error');
			return null;
		}
		const baseStyle = await this.resolveStyle(state.styleType, state.css, notify);
		if (!baseStyle) return null;
		return {
			runtime,
			code: state.projection,
			data: resolveMediaReferences(validation.data, this.dependencies.dataFeature.mediaAssets) as unknown[],
			assets: this.projectionAssetMap(),
			baseDocument: this.baseDocument(state, baseStyle),
			selectedStyleSource: final ? { language: state.styleType, content: state.css } : null,
			repeatOrder: state.repeatOrder,
			final,
			stageFinal: final,
			sdkExecution: final ? state.sdkExecution : null,
		};
	}

	async executeProjectionDraft(): Promise<void> {
		this.dependencies.cancelAutoPreview();
		this.projectionController?.abort();
		const token = this.dependencies.documentState.capture();
		const payload = await this.serverProjectionPayload(false);
		if (!payload || !this.canShowDraft(token)) return;
		if (!this.dependencies.useProjectionConsent(payload.runtime, payload.code)) return;
		const controller = new AbortController();
		this.projectionController = controller;
		this.runButton.disabled = true;
		this.dependencies.setCodeState('previewUpdating', 'busy');
		try {
			const response = await runServerProjection(payload, controller.signal);
			if (this.projectionController !== controller || !this.canShowDraft(token)) return;
			this.dependencies.pdfViewer.setPdf(decodeProjectionPdf(response.pdfBase64), response.info, `draft:${token.revision}`);
			await this.dependencies.pdfViewer.render();
			if (this.projectionController !== controller || !this.canShowDraft(token)) return;
			this.dependencies.pdfViewer.setEnabled(true, this.finalReady);
			this.dependencies.setCodeState('previewApplied', 'ok');
			this.dependencies.setStatus('previewApplied', 'ok');
		} catch (error) {
			if (error instanceof DOMException && error.name === 'AbortError') return;
			this.dependencies.setCodeState('previewBlocked', 'error');
			this.dependencies.setStatus('errorPrefix', 'error', `: ${this.dependencies.friendlyError(error)}`);
			void this.dependencies.health();
		} finally {
			if (this.projectionController === controller) this.projectionController = null;
			this.runButton.disabled = false;
		}
	}

	private repeatLimitSuffix(): string {
		return ` ${MAX_PREVIEW_REPEAT_COUNT.toLocaleString(this.dependencies.language())}`;
	}

	private baseDocument(state: Readonly<DocumentState>, baseStyle: { type: string; content: string }) {
		return {
			html: resolveMediaSourceReferences(state.html, this.dependencies.dataFeature.mediaAssets),
			styles: [baseStyle],
			size: state.size,
			imageOptimization: state.imageOptimization,
		};
	}

	/** A browser draft describes a single render. Never evaluate projections or
	 * manufacture a final publication or an SDK execution receipt for it. */
	browserDraftJob(compiledLess?: { source: string; css: string }) {
		const state = this.dependencies.documentState.read();
		if (!state.pageSizeValid || !state.html.trim()) return null;
		const selected = this.selectedTrustedDocumentForState(state);
		if (selected.status === 'invalid') return null;
		const selectedRow = selected.status === 'ready' ? selected.document : null;
		const isLess = state.styleType === 'less';
		if (isLess && compiledLess?.source !== state.css) return null;
		try {
			const style = {
				type: isLess ? 'css' : state.styleType,
				content: resolveMediaSourceReferences(isLess ? compiledLess!.css : state.css, this.dependencies.dataFeature.mediaAssets),
			};
			const base = this.baseDocument(state, style);
			return {
				...base,
				...(selectedRow ? {
					html: resolveMediaSourceReferences(selectedRow.html ?? base.html, this.dependencies.dataFeature.mediaAssets),
					size: pageSizeForItem(state.size, { size: selectedRow.size }),
				} : {}),
				contractVersion: 0,
				operation: 'render',
			} as const;
		} catch {
			// A browser may display markup with blocked remote URLs. The SDK cannot use it.
			return null;
		}
	}

	selectedTrustedDataVariantDocument(): TrustedDataVariantSelection {
		return this.selectedTrustedDocumentForState(this.dependencies.documentState.read());
	}

	private selectedTrustedDocumentForState(state: Readonly<DocumentState>): TrustedDataVariantSelection {
		const rowIndex = state.dataVariantRowIndex;
		if (rowIndex === null || repeatModeForState(state) !== 'data') return { status: 'none' };
		if (!this.supportsSelectedRowProjection(state)) {
			return { status: 'invalid', reason: 'dataVariantCallbackIncompatible' };
		}
		const { isArray, rows } = this.readDataRows(state.dataJson);
		if (!isArray || rowIndex < 0 || !Number.isSafeInteger(rowIndex)) {
			return { status: 'invalid', reason: 'dataVariantDataInvalid' };
		}
		const row = rows[rowIndex];
		if (row === undefined) return { status: 'invalid', reason: 'dataVariantDataInvalid' };
		const document = projectTrustedDataVariantRow(row, { html: state.html });
		if (document.size !== undefined) {
			const size = normalizePageSize(document.size);
			if (!size) return { status: 'invalid', reason: 'dataVariantDataInvalid' };
			return { status: 'ready', document: { ...document, size } };
		}
		return { status: 'ready', document };
	}

	private supportsSelectedRowProjection(state: Readonly<DocumentState>): boolean {
		return state.projection === TRUSTED_DATA_VARIANT_PROJECTION
			&& (this.dependencies.staticStudio || supportsTrustedDataVariantProjection(state.projectionRuntime, state.projection));
	}

	async buildRepeatJob(notify = true): Promise<Record<string, unknown> | null> {
		this.dependencies.syncDocumentState();
		this.refreshDataVariantRowPreview();
		const token = this.dependencies.documentState.capture();
		const state = this.dependencies.documentState.read();
		const mode = repeatModeForState(state);
		const largeRepeat = state.allowLargeOutput && canUseLargeRepeat(state, mode);
		const validCount = largeRepeat
			? Number.isSafeInteger(state.repeatCount) && state.repeatCount >= 1
			: isSupportedRepeatCount(state.repeatCount);
		if (mode === 'count' && !validCount) {
			if (notify) {
				if (largeRepeat) this.dependencies.setStatus('repeatInvalidLargeCount', 'error');
				else this.dependencies.setStatus('repeatInvalidCount', 'error', this.repeatLimitSuffix());
			}
			return null;
		}
		if (mode !== 'data' && !state.html.trim()) {
			if (notify) this.dependencies.setStatus('emptyHtml', 'error');
			return null;
		}
		if (!state.pageSizeValid) {
			if (notify) this.dependencies.setStatus('customSizeInvalid', 'error');
			return null;
		}
		const baseStyle = await this.resolveStyle(state.styleType, state.css, notify);
		if (!baseStyle) return null;
		const base = this.baseDocument(state, baseStyle);
		if (mode === 'count') {
			return {
				...base,
				contractVersion: 0,
				operation: 'repeat',
				repeat: { count: state.repeatCount, ...(largeRepeat ? { allowLargeOutput: true } : {}) },
				repeatOrder: state.repeatOrder,
			};
		}
		if (mode === 'data') {
			const runtime = projectionRuntimeForSdk(state.projectionRuntime as SdkLanguage);
			if (state.dataVariantRowIndex !== null) {
				if (!this.supportsSelectedRowProjection(state)) {
					if (notify) this.dependencies.setStatus('dataVariantCallbackIncompatible', 'error');
					return null;
				}
				let data: unknown;
				try { data = JSON.parse(state.dataJson); }
				catch {
					if (notify) this.dependencies.setStatus('dataVariantDataInvalid', 'error');
					return null;
				}
				if (!Array.isArray(data)) {
					if (notify) this.dependencies.setStatus('dataVariantDataInvalid', 'error');
					return null;
				}
				const row = data[state.dataVariantRowIndex];
				if (row === undefined) {
					if (notify) this.dependencies.setStatus('dataVariantNoRows', 'error');
					return null;
				}
				if (!this.dependencies.documentState.isCurrent(token)) return null;
				let document: RepeatDocument;
				try {
					document = { ...base, ...projectTrustedDataVariantRow(row, base) };
				} catch {
					if (notify) this.dependencies.setStatus('dataVariantDataInvalid', 'error');
					return null;
				}
				const resolved = await this.resolveDocumentStyles(document, notify);
				if (!resolved || !this.dependencies.documentState.isCurrent(token)) return null;
				return {
					contractVersion: 0,
					operation: 'renderBatch',
					documents: [{ ...resolved, contractVersion: 0, operation: 'render' }],
					repeatOrder: state.repeatOrder,
				};
			}
			const validation = validateProjectionDraft(runtime, state.dataJson, state.projection);
			if (!validation.ok) {
				if (notify) this.dependencies.setStatus(
					validation.reason === 'invalid-data' ? 'repeatBadData' : 'repeatBadTemplate',
					'error',
					`: ${validation.message.slice(0, 160)}`,
				);
				return null;
			}
			if (isServerProjection(runtime)) {
				if (notify) this.dependencies.setStatus('projectionServerRunRequired', 'error');
				return null;
			}
			if (requiresProjectionConsent(runtime, state.projection)) {
				// Drafts must never execute custom code or spend a pending approval.
				if (!notify || !this.dependencies.documentState.isCurrent(token)
					|| !this.dependencies.useProjectionConsent(runtime, state.projection)) return null;
			}
			const data = resolveMediaReferences(validation.data, this.dependencies.dataFeature.mediaAssets) as unknown[];
			let projectionJob;
			try {
				const code = runtime === 'browser-ts' ? await compileBrowserTypeScriptProjection(state.projection) : state.projection;
				if (!this.dependencies.documentState.isCurrent(token)) return null;
				projectionJob = runtime === 'c-job'
					? resolveJobOnlyProjection({
						data,
						code: state.projection,
						baseDocument: base,
						repeatOrder: state.repeatOrder,
					})
					: resolveBrowserProjection(runtime, {
						data,
						code,
						asset: (reference) => mediaAssetUrl(this.dependencies.dataFeature.mediaAssets, reference) ?? reference,
						baseDocument: base,
						repeatOrder: state.repeatOrder,
					});
			} catch (error) {
				if (notify && this.dependencies.documentState.isCurrent(token)) this.dependencies.setStatus(
					'repeatCancelled',
					'error',
					` — ${t('repeatBadTemplate', this.dependencies.language())}: ${String((error as Error).message ?? error).slice(0, 160)}`,
				);
				return null;
			}
			const documents: RepeatDocument[] = [];
			for (const projected of projectionJob.documents) {
				const { contractVersion: _contractVersion, operation: _operation, ...generated } = projected;
				const document = await this.resolveDocumentStyles(generated, notify);
				if (!document || !this.dependencies.documentState.isCurrent(token)) return null;
				documents.push(document);
			}
			return {
				contractVersion: 0,
				operation: 'renderBatch',
				documents: documents.map((document) => ({ ...document, contractVersion: 0, operation: 'render' })),
				repeatOrder: state.repeatOrder,
			};
		}
		return { ...base, contractVersion: 0, operation: 'render' };
	}

	private setDataVariantRowSelection(): void {
		const selected = this.dataVariantRow.value;
		const rowIndex = selected === '' ? null : Number(selected);
		if (rowIndex !== null && (!Number.isSafeInteger(rowIndex) || rowIndex < 0)) return;
		this.setDataVariantRowIndex(rowIndex);
	}

	private setDataVariantRowNumber(): void {
		const value = this.dataVariantRowNumber.value.trim();
		if (!value) {
			this.setDataVariantRowIndex(null);
			return;
		}
		const rowNumber = Number(value);
		if (!Number.isSafeInteger(rowNumber) || rowNumber < 1 || rowNumber > this.parsedDataRows.length) {
			const selected = this.dependencies.documentState.read().dataVariantRowIndex;
			this.dataVariantRowNumber.value = selected === null ? '' : String(selected + 1);
			this.setDataVariantRowWarning('dataVariantNoRows');
			return;
		}
		this.setDataVariantRowIndex(rowNumber - 1);
	}

	private setDataVariantRowIndex(rowIndex: number | null): void {
		const state = this.dependencies.documentState.read();
		if (state.dataVariantRowIndex === rowIndex) {
			this.refreshDataVariantRowPreview();
			return;
		}
		if (rowIndex !== null) {
			const repeatEnabled = document.getElementById('repeatEnabled');
			if (repeatEnabled instanceof HTMLInputElement && !repeatEnabled.checked) {
				repeatEnabled.checked = true;
				repeatEnabled.dispatchEvent(new Event('change', { bubbles: true }));
			}
		}
		this.dependencies.documentState.update({ dataVariantRowIndex: rowIndex, ...(rowIndex === null ? {} : { repeatEnabled: true }) });
		this.finalReady = false;
		this.refreshDataVariantRowPreview();
		this.dependencies.markPreviewDirty();
	}

	refreshDataVariantRowPreview(): void {
		this.updateRowPreview();
		const blocked = this.dataVariantRowStatus.dataset.state === 'warning'
			&& this.selectedTrustedDataVariantDocument().status === 'invalid';
		this.dependencies.onRowDiagnostic?.(blocked ? this.dataVariantRowStatus.textContent : null);
	}

	private updateRowPreview(): void {
		const state = this.dependencies.documentState.read();
		const { isArray: validArray, rows: data } = this.readDataRows(state.dataJson);
		const useRowJump = validArray && data.length > MAX_DATA_VARIANT_ROW_OPTIONS;
		const rowIndex = state.dataVariantRowIndex;
		this.syncRowPicker(useRowJump || !data.length ? undefined : data, rowIndex);
		this.dataVariantRowJump.hidden = !useRowJump;
		this.dataVariantRowNumber.value = rowIndex !== null && useRowJump && rowIndex < data.length ? String(rowIndex + 1) : '';
		this.dataVariantRowClear.hidden = rowIndex === null;
		this.dataVariantRowStatus.removeAttribute('data-state');
		if (rowIndex === null) {
			this.clearDataVariantProjection();
			this.dataVariantRowStatus.textContent = !validArray
				? t('dataVariantDataInvalid', this.dependencies.language())
				: data.length === 0
					? t('dataVariantNoRows', this.dependencies.language())
					: t('dataVariantPreviewHint', this.dependencies.language());
			return;
		}
		if (!validArray) {
			this.clearDataVariantProjection();
			if (state.dataVariantRowIndex !== null) this.dependencies.documentState.update({ dataVariantRowIndex: null });
			this.setDataVariantRowWarning('dataVariantDataInvalid');
			return;
		}
		if (data.length === 0) {
			this.clearDataVariantProjection();
			if (state.dataVariantRowIndex !== null) this.dependencies.documentState.update({ dataVariantRowIndex: null });
			this.dataVariantRowStatus.textContent = t('dataVariantNoRows', this.dependencies.language());
			return;
		}
		if (!this.supportsSelectedRowProjection(state)) {
			this.clearDataVariantProjection();
			this.setDataVariantRowWarning('dataVariantCallbackIncompatible');
			return;
		}
		const row = data[rowIndex];
		if (row === undefined) {
			this.clearDataVariantProjection();
			this.dependencies.documentState.update({ dataVariantRowIndex: null });
			this.setDataVariantRowWarning('dataVariantNoRows');
			return;
		}
		const cached = this.lastDataVariantProjection;
		if (!cached || cached.html !== state.html || cached.dataJson !== state.dataJson || cached.rowIndex !== rowIndex
			|| cached.runtime !== state.projectionRuntime || cached.projection !== state.projection) {
			const projected = projectTrustedDataVariantRow(row, { html: state.html });
			this.dataVariantProjectedSource = projected.html ?? '';
			this.dataVariantProjectedHtml.innerHTML = highlightHtml(this.dataVariantProjectedSource);
			this.dataVariantCopyButton.disabled = this.dataVariantProjectedSource.length === 0;
			this.lastDataVariantProjection = {
				html: state.html,
				dataJson: state.dataJson,
				rowIndex,
				runtime: state.projectionRuntime,
				projection: state.projection,
			};
		}
		this.dataVariantRowStatus.textContent = t('dataVariantPreviewReady', this.dependencies.language());
	}

	private syncRowPicker(rows: readonly unknown[] | undefined, rowIndex: number | null): void {
		const select = this.dataVariantRow;
		this.dataVariantRowLabel.hidden = !rows;
		const all = select.options[0]!;
		const label = t('dataVariantRowAll', this.dependencies.language());
		const value = rows && rowIndex !== null && rowIndex < rows.length ? String(rowIndex) : '';
		const changed = this.pickerRows !== rows;
		if (!changed && all.textContent === label && select.value === value) return;
		if (changed) {
			this.pickerRows = rows;
			select.replaceChildren(all);
			rows?.forEach((row, index) => select.add(new Option(dataRowLabel(row, index), String(index))));
		}
		all.textContent = label;
		select.value = value;
		if (this.rowPicker) this.rowPicker.refresh();
		else if (rows) this.rowPicker = enhanceDropdown(select);
	}

	private readDataRows(dataJson: string): { isArray: boolean; rows: unknown[] } {
		if (this.parsedDataJson !== dataJson) {
			this.parsedDataJson = dataJson;
			this.parsedDataRows = [];
			this.parsedDataIsArray = false;
			try {
				const parsed: unknown = JSON.parse(dataJson);
				this.parsedDataIsArray = Array.isArray(parsed);
				if (this.parsedDataIsArray) this.parsedDataRows = parsed as unknown[];
			} catch { /* The editor owns the detailed JSON diagnostic. */ }
		}
		return { isArray: this.parsedDataIsArray, rows: this.parsedDataRows };
	}

	private clearDataVariantProjection(): void {
		this.lastDataVariantProjection = null;
		this.dataVariantProjectedSource = '';
		if (this.dataVariantProjectedHtml.childNodes.length > 0) this.dataVariantProjectedHtml.replaceChildren();
		this.dataVariantCopyButton.disabled = true;
	}

	private setDataVariantRowWarning(key: 'dataVariantCallbackIncompatible' | 'dataVariantDataInvalid' | 'dataVariantNoRows'): void {
		this.dataVariantRowStatus.dataset.state = 'warning';
		this.dataVariantRowStatus.textContent = t(key, this.dependencies.language());
	}

	private async prepareFinalViewer(candidate: ViewerCandidate, isCurrent: () => boolean, placement?: 'fit-first-page') {
		let preparationError: unknown;
		for (let attempt = 0; attempt < 3 && isCurrent(); attempt++) {
			try {
				const prepared = await this.dependencies.pdfViewer.prepare(candidate, placement);
				if (prepared) return prepared;
			} catch (error) {
				if (!isCurrent()) return null;
				preparationError = error;
				try {
					await retryPdfJsWorker(attempt);
				} catch (retryError) {
					if (!isCurrent()) return null;
					preparationError = retryError;
					continue;
				}
				if (!isCurrent()) return null;
				await destroyPdfRenderCache();
				if (!isCurrent()) return null;
			}
		}
		if (!isCurrent()) return null;
		throw preparationError instanceof Error
			? preparationError
			: new Error(t('previewBlocked', this.dependencies.language()));
	}

	private async commitStagedPdf(
		token: string,
		publicationIdentity: PublicationIdentity,
		editorSourceSha256: string,
		signal: AbortSignal,
	): Promise<CommittedStagedPdf> {
		const response = await fetch('/api/session/commit', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ token, publicationIdentity, editorSourceSha256 }),
			signal,
		});
		const result = await response.json() as {
			ok: boolean;
			code?: string;
			message?: string;
			revision?: number;
			info?: PdfSessionInfo;
			job?: Record<string, unknown>;
			generation?: SessionGeneration;
			imageEvidence?: PublishedImageEvidence | null;
		};
		if (!response.ok || !result.ok || typeof result.revision !== 'number' || !result.info || !result.job || !result.generation) {
			throw new Error(result.message ?? result.code ?? 'Cannot commit the staged PDF');
		}
		return {
			revision: result.revision,
			info: result.info,
			job: result.job,
			generation: result.generation,
			imageEvidence: imageEvidenceForPublication(result.imageEvidence, result.generation.publicationId),
		};
	}

	private async verifyCommittedPdf(
		committed: CommittedStagedPdf,
		publicationIdentity: PublicationIdentity,
		editorSourceSha256: string,
		pdf: ArrayBuffer,
		signal: AbortSignal,
	): Promise<ArrayBuffer | null> {
		const generation = committed.generation;
		if (generation.generationRevision !== committed.revision
			|| generation.templateId !== publicationIdentity.templateId
			|| generation.applicationIntentId !== publicationIdentity.applicationIntentId
			|| generation.publicationIndependentToken !== publicationIdentity.publicationIndependentToken
			|| generation.editorSourceSha256 !== editorSourceSha256
			|| generation.byteLength !== pdf.byteLength
			|| generation.finalPageCount !== committed.info.pages) return null;
		if (generation.execution && (generation.execution.publicationId !== generation.publicationId
			|| generation.execution.revision !== committed.revision || generation.execution.pdfSha256 !== generation.pdfSha256)) return null;
		const [sessionResponse, pdfResponse] = await Promise.all([
			fetch('/api/session', { cache: 'no-store', signal }),
			fetch('/api/pdf', { cache: 'no-store', signal }),
		]);
		if (!sessionResponse.ok || !pdfResponse.ok) return null;
		const [session, committedPdf] = await Promise.all([
			sessionResponse.json() as Promise<{ revision: number; info: PdfSessionInfo; generation: SessionGeneration; imageEvidence?: unknown }>,
			pdfResponse.arrayBuffer(),
		]);
		if (session.revision !== committed.revision
			|| session.generation?.publicationId !== generation.publicationId
			|| session.generation?.templateId !== publicationIdentity.templateId
			|| session.generation?.applicationIntentId !== publicationIdentity.applicationIntentId
			|| session.generation?.publicationIndependentToken !== publicationIdentity.publicationIndependentToken
			|| session.generation?.editorSourceSha256 !== editorSourceSha256
			|| session.generation?.generationRevision !== committed.revision
			|| JSON.stringify(session.generation?.selectedStyleSource ?? null) !== JSON.stringify(generation.selectedStyleSource ?? null)
			|| JSON.stringify(session.generation?.execution ?? null) !== JSON.stringify(generation.execution ?? null)
			|| JSON.stringify(imageEvidenceForPublication(session.imageEvidence, generation.publicationId)) !== JSON.stringify(committed.imageEvidence)
			|| session.info?.pages !== committed.info.pages
			|| !this.samePdfBytes(committedPdf, pdf)) return null;
		return committedPdf;
	}

	private samePdfBytes(left: ArrayBuffer, right: ArrayBuffer): boolean {
		if (left.byteLength !== right.byteLength) return false;
		const leftBytes = new Uint8Array(left);
		const rightBytes = new Uint8Array(right);
		for (let index = 0; index < leftBytes.length; index++) {
			if (leftBytes[index] !== rightBytes[index]) return false;
		}
		return true;
	}

	private restorePublishedSources(
		committed: CommittedStagedPdf,
		matchingToken: DocumentStateToken | null,
	): boolean {
		const { revision, job, generation, imageEvidence } = committed;
		this.publishCommittedSnapshot(committed, createPublicationIdentity(
			generation.templateId, generation.applicationIntentId, generation.publicationIndependentToken,
		));
		const restored = this.dependencies.documentState.restoreFinal(matchingToken, {
			neutralJob: job,
			selectedStyleSource: generation.selectedStyleSource ?? null,
			imageEvidence,
			execution: generation.execution,
			generation: {
				byteLength: generation.byteLength,
				humanByteLength: formatByteSize(generation.byteLength),
				renderDurationMs: generation.renderDurationMs,
				sessionRevision: revision,
				publicationId: generation.publicationId,
				pdfSha256: generation.pdfSha256,
				sourceSha256: generation.sourceSha256,
			},
		});
		this.dependencies.renderSummary();
		return restored.revision !== null;
	}

	private publishCommittedSnapshot(
		committed: CommittedStagedPdf,
		publicationIdentity: PublicationIdentity,
	): void {
		const root = document.documentElement;
		root.dataset.committedPublicationId = committed.generation.publicationId;
		root.dataset.committedTemplateId = publicationIdentity.templateId ?? '';
		root.dataset.committedTemplateApplicationId = publicationIdentity.applicationIntentId ?? '';
		root.dataset.committedPublicationToken = publicationIdentity.publicationIndependentToken;
		root.dataset.committedGenerationRevision = String(committed.generation.generationRevision);
		root.dataset.committedPdfSha256 = committed.generation.pdfSha256;
		root.dataset.committedPdfByteLength = String(committed.generation.byteLength);
		root.dataset.committedPdfPageCount = String(committed.info.pages);
	}

	private samePublicationIdentity(left: PublicationIdentity, right: PublicationIdentity): boolean {
		return left.templateId === right.templateId
			&& left.applicationIntentId === right.applicationIntentId
			&& left.publicationIndependentToken === right.publicationIndependentToken;
	}

	private sameSelectedStyleSource(left: unknown, right: SelectedStyleSource): boolean {
		if (!left || typeof left !== 'object' || Array.isArray(left)) return false;
		const candidate = left as Partial<SelectedStyleSource>;
		return candidate.language === right.language && candidate.content === right.content;
	}

	private isNeutralJob(value: unknown): value is Record<string, unknown> {
		if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
		return ['render', 'renderBatch', 'repeat'].includes(String((value as { operation?: unknown }).operation));
	}

	private async resolveStyle(type: string, content: string, notify: boolean): Promise<{ type: string; content: string } | null> {
		try {
			if (type === 'css' || type === 'scss' || type === 'sass' || type === 'less') {
				const resolved = await compilePreviewStyle(type, content);
				this.setSelectedStyleDiagnostic(type, content, null);
				return resolved.content === undefined
					? resolved
					: {
						...resolved,
						content: resolveMediaSourceReferences(resolved.content, this.dependencies.dataFeature.mediaAssets),
					};
			}
			return { type, content };
		} catch (error) {
			const diagnostic = styleSourceDiagnosticFromError(content, type as StyleSourceDiagnostic['language'], 'compile', error);
			this.setSelectedStyleDiagnostic(type, content, diagnostic);
			if (notify) {
				this.dependencies.setStatus('styleCompileError', 'error', `: ${diagnostic.message}`);
			}
			return null;
		}
	}

	private setSelectedStyleDiagnostic(type: string, content: string, diagnostic: StyleSourceDiagnostic | null): void {
		const state = this.dependencies.documentState.read();
		if (state.styleType === type && state.css === content) this.dependencies.setStyleDiagnostic(diagnostic);
	}

	private async resolveDocumentStyles(document: RepeatDocument, notify: boolean): Promise<RepeatDocument | null> {
		const withHtml = document.html === undefined
			? document
			: { ...document, html: resolveMediaSourceReferences(document.html, this.dependencies.dataFeature.mediaAssets) };
		if (!document.styles) return withHtml;
		const styles: { type: string; content?: string; file?: string }[] = [];
		for (const style of document.styles) {
			if (style.type === 'less') {
				if (style.content === undefined) {
					if (notify) this.dependencies.setStatus('styleCompileError', 'error');
					return null;
				}
				const resolved = await this.resolveStyle('less', style.content, notify);
				if (!resolved) return null;
				styles.push(resolved);
			} else {
				styles.push(style);
			}
		}
		return { ...withHtml, styles };
	}

	private projectionAssetMap(): Record<string, string> {
		return Object.fromEntries(this.dependencies.dataFeature.mediaAssets.flatMap((asset) => [
			[asset.id, asset.dataUrl],
			[asset.alias, asset.dataUrl],
		]));
	}
}
