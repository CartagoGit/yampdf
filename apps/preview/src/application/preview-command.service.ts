import { t, type Lang, type StringKey } from '../client/i18n.ui.ts';
import type { SdkLanguage } from '../client/sdk-examples.ui.ts';
import {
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
import { repeatModeForState, type DocumentStateStore } from '../client/document-state.model.ts';
import { mediaAssetUrl, resolveMediaReferences, resolveMediaSourceReferences } from '../client/media.ui.ts';
import type { DataFeatureService } from '../features/data/data-feature.service.ts';

export interface PreviewCommandDependencies {
	readonly documentState: DocumentStateStore;
	readonly dataFeature: DataFeatureService;
	readonly language: () => Lang;
	readonly syncDocumentState: () => void;
	readonly setStatus: (key: StringKey, kind: '' | 'ok' | 'error' | 'busy', suffix?: string) => void;
	readonly setCodeState: (key: StringKey, kind: 'idle' | 'busy' | 'ok' | 'error') => void;
	readonly cancelAutoPreview: () => void;
	readonly setViewerPdf: (pdf: ArrayBuffer, info?: { pages: number; boxesMm?: { w: number; h: number }[] } | null, publicationId?: string) => void;
	readonly renderViewer: () => Promise<void>;
	readonly setViewerEnabled: (on: boolean, exportable?: boolean) => void;
	readonly finalPdfReady: () => boolean;
	readonly friendlyError: (error: unknown) => string;
	readonly health: () => Promise<void>;
}

type RepeatDocument = ProjectionDocument;

export class PreviewCommandService {
	private projectionController: AbortController | null = null;
	private readonly runButton: HTMLButtonElement;

	constructor(private readonly dependencies: PreviewCommandDependencies) {
		const runButton = document.getElementById('runProjection');
		if (!runButton) throw new Error('Missing Preview command element #runProjection');
		this.runButton = runButton as HTMLButtonElement;
	}

	cancelPendingProjection(): void {
		this.projectionController?.abort();
		this.projectionController = null;
		this.runButton.disabled = false;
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
			baseDocument: {
				html: resolveMediaSourceReferences(state.html, this.dependencies.dataFeature.mediaAssets),
				styles: [baseStyle],
				size: state.size,
			},
			repeatOrder: state.repeatOrder,
			final,
			stageFinal: final,
		};
	}

	async executeProjectionDraft(): Promise<void> {
		this.dependencies.cancelAutoPreview();
		this.projectionController?.abort();
		const token = this.dependencies.documentState.capture();
		const payload = await this.serverProjectionPayload(false);
		if (!payload || !this.dependencies.documentState.isCurrent(token)) return;
		const controller = new AbortController();
		this.projectionController = controller;
		this.runButton.disabled = true;
		this.dependencies.setCodeState('previewUpdating', 'busy');
		try {
			const response = await runServerProjection(payload, controller.signal);
			if (!this.dependencies.documentState.isCurrent(token)) return;
			this.dependencies.setViewerPdf(decodeProjectionPdf(response.pdfBase64), response.info, `draft:${token.revision}`);
			await this.dependencies.renderViewer();
			if (!this.dependencies.documentState.isCurrent(token)) return;
			this.dependencies.setViewerEnabled(true, this.dependencies.finalPdfReady());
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

	async buildRepeatJob(notify = true): Promise<Record<string, unknown> | null> {
		this.dependencies.syncDocumentState();
		const state = this.dependencies.documentState.read();
		const mode = repeatModeForState(state);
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
		const base = {
			html: resolveMediaSourceReferences(state.html, this.dependencies.dataFeature.mediaAssets),
			styles: [baseStyle],
			size: state.size,
		};
		if (mode === 'count') {
			return {
				...base,
				contractVersion: 0,
				operation: 'repeat',
				repeat: { count: state.repeatCount },
				repeatOrder: state.repeatOrder,
			};
		}
		if (mode === 'data') {
			const runtime = projectionRuntimeForSdk(state.projectionRuntime as SdkLanguage);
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
			const data = resolveMediaReferences(validation.data, this.dependencies.dataFeature.mediaAssets) as unknown[];
			let projectionJob;
			try {
				projectionJob = runtime === 'c-job'
					? resolveJobOnlyProjection({
						data,
						code: state.projection,
						baseDocument: base,
						repeatOrder: state.repeatOrder,
					})
					: resolveBrowserProjection(runtime, {
						data,
						code: state.projection,
						asset: (reference) => mediaAssetUrl(this.dependencies.dataFeature.mediaAssets, reference) ?? reference,
						baseDocument: base,
						repeatOrder: state.repeatOrder,
					});
			} catch (error) {
				if (notify) this.dependencies.setStatus(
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
				if (!document) return null;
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

	private async resolveStyle(type: string, content: string, notify: boolean): Promise<{ type: string; content: string } | null> {
		try {
			if (type === 'css' || type === 'scss' || type === 'sass' || type === 'less') {
				const resolved = await compilePreviewStyle(type, content);
				return resolved.content === undefined
					? resolved
					: {
						...resolved,
						content: resolveMediaSourceReferences(resolved.content, this.dependencies.dataFeature.mediaAssets),
					};
			}
			return { type, content };
		} catch (error) {
			if (notify) this.dependencies.setStatus(
				'styleCompileError',
				'error',
				`: ${String((error as Error).message ?? error).slice(0, 180)}`,
			);
			return null;
		}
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
