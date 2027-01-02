import { getOperationGuide } from '../../../../../libs/app-shell/operation-guide.constant.ts';
import { operationTitle, operationGroupTitle } from '../../../../../libs/app-shell/operation-titles.constant.ts';
import { t, type Lang, type StringKey } from '../../client/i18n.ui.ts';
import { bindCopyCodeControl } from '../../client/copy-code.ui.ts';
import { highlightCallback, highlightCss, highlightHtml, highlightJson } from '../../client/highlight.ui.ts';
import { formatHtml, formatStyle, templateSass } from '../../client/format.ui.ts';
import {
	allExamples,
	deleteUserExample,
	examplePublicationIdentity,
	exportUserExamples,
	importUserExamples,
	loadUserExamples,
	parseTemplateArchive,
	saveUserExample,
	updateUserExample,
	type Example,
	type StorageAdapter,
	type StyleLanguage,
} from '../../client/examples.ui.ts';
import { allDataPresets, compatibleDataPresets, suggestDataPreset } from '../../client/data-presets.ui.ts';
import { createNeutralPublicationIdentity, type PublicationIdentity } from '../../client/publication-identity.model.ts';
import { ACTUAL_TEMPLATE_ID, DuplicateRecordNameError, normalizeRecordName, templateManagerEntries } from '../../client/template-manager.ui.ts';
import { builtinMediaLoader } from '../../client/template-gallery.registry.ts';
import { mediaArchivePreviewUrl, parseMediaArchive } from '../../client/media.ui.ts';
import type { PageSize } from '../../client/page-size.ui.ts';
import type { ImageOptimizationPolicy } from '../../client/image-optimization.model.ts';
import type { CompiledCapabilityCatalog, CoreOperationCapability } from '../../../../../libs/capabilities/capability.model.ts';
import { bindOperationSdkExample } from '../../client/operation-sdk-example.ui.ts';
import { templateOperationWorkspaceState } from '../../client/template-operation.model.ts';
import { migrateRepeatState, type DocumentStatePatch, type DocumentStateStore } from '../../client/document-state.model.ts';
import type { DataFeatureService } from '../data/data-feature.service.ts';

export interface TemplateFeatureDependencies {
	readonly documentState: DocumentStateStore;
	readonly storage: StorageAdapter;
	readonly dataFeature: DataFeatureService;
	readonly language: () => Lang;
	readonly publicationIntentToken: () => string;
	readonly documentStatePatch: () => DocumentStatePatch;
	readonly syncDocumentState: () => void;
	readonly syncDropdowns: () => void;
	readonly syncHighlight: (input: HTMLTextAreaElement, output: HTMLPreElement, highlighter: (source: string) => string) => void;
	readonly syncRepeatVisibility: () => void;
	readonly syncSizeVisibility: () => void;
	readonly scheduleSourceDiagnostics: () => void;
	readonly clearSourceDiagnostics: () => void;
	readonly scheduleProjectionValidation: (dirty?: boolean) => void;
	readonly markPreviewDirty: () => void;
	readonly cancelPendingFinalRender: () => void;
	readonly applyPageSize: (value: PageSize) => void;
	readonly applyImageOptimization: (policy?: ImageOptimizationPolicy) => void;
	readonly sizeValue: () => PageSize | null;
	readonly templateHtml?: (template: Readonly<Example>) => string;
	readonly onTemplateApplied?: (id: string, restore: boolean) => void;
	readonly renderTemplateIdentity: () => void;
	readonly setExpectedPublicationIdentity: (identity: PublicationIdentity) => void;
	readonly renderFinalDocument: () => Promise<void>;
	readonly setStatus: (key: StringKey, kind: '' | 'ok' | 'error' | 'busy', suffix?: string) => void;
	readonly selectedOperation: () => CoreOperationCapability | null;
	readonly compiledCatalog: () => CompiledCapabilityCatalog | null;
	readonly openMergeDialog: () => void;
}

type TemplateSnapshot = Omit<Example, 'id' | 'builtin' | 'name'>;

function templateSearchKey(value: string): string {
	return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
		.replace(/(\d)\s+(mm|cm|in|pt)(?=\s|[×x]|$)/gu, '$1$2')
		.replace(/(\d(?:mm|cm|in|pt)?)\s*[×x]\s*(?=\d)/g, '$1x');
}

function templateSizeLabel(size: PageSize): string {
	if (size === 'css') return '@page';
	return typeof size === 'string' ? size : size.join(' × ');
}

function templateSearchIndex(example: Example): string {
	const size = templateSizeLabel(example.size);
	// Also accept a shared trailing unit, e.g. 100x150mm. Keep mixed units explicit.
	const compact = size.replace(/(\d)(mm|cm|in|pt) × (\d+(?:\.\d+)?)\2$/, '$1x$3$2');
	return templateSearchKey(`${example.id} ${Object.values(example.name).join(' ')} ${size} ${compact}`);
}

export class TemplateFeatureService {
	private readonly examples: HTMLSelectElement;
	private readonly quickList: HTMLDivElement;
	private readonly quickSearch: HTMLInputElement;
	private readonly quickSearchClear: HTMLButtonElement;
	private readonly quickEmpty: HTMLParagraphElement;
	private readonly renderWorkspace: HTMLElement;
	private readonly transportWorkspace: HTMLElement;
	private readonly operationTitle: HTMLElement;
	private readonly operationDescription: HTMLElement;
	private readonly operationGroup: HTMLElement;
	private readonly operationSource: HTMLElement;
	private readonly operationInputs: HTMLElement;
	private readonly openMergeButton: HTMLButtonElement;
	private readonly pendingThumbnails = new WeakMap<Element, () => void>();
	private readonly thumbnailObserver = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((entries) => {
		for (const { target, isIntersecting } of entries) {
			if (!isIntersecting || !target.isConnected) continue;
			this.thumbnailObserver?.unobserve(target);
			this.pendingThumbnails.get(target)?.();
			this.pendingThumbnails.delete(target);
		}
	});
	private quickSearchItems: Array<{ button: HTMLButtonElement; searchKey: string }> = [];
	private templateStyles?: { css: string; sass: string };

	styleForLanguage(source: string, language: string): string {
		const pair = this.templateStyles;
		if (!pair) return source;
		if (language === 'sass' && source === pair.css) return pair.sass;
		if (language !== 'sass' && source === pair.sass) return pair.css;
		return source;
	}

	private operationTemplateIds = new Set<string>();
	private readonly operationExample: ReturnType<typeof bindOperationSdkExample>;
	private readonly dirtyBadge: HTMLElement;
	private readonly dialog: HTMLDialogElement;
	private readonly name: HTMLInputElement;
	private readonly html: HTMLTextAreaElement;
	private readonly css: HTMLTextAreaElement;
	private readonly styleType: HTMLSelectElement;
	private readonly repeatData: HTMLTextAreaElement;
	private readonly repeatProjection: HTMLTextAreaElement;
	private readonly projectionRuntime: HTMLSelectElement;
	private readonly repeatEnabled: HTMLInputElement;
	private readonly repeatOrderSequential: HTMLInputElement;
	private readonly repeatOrderInterleaved: HTMLInputElement;
	private readonly repeatCount: HTMLInputElement;
	private readonly htmlCount: HTMLElement;
	private readonly styleCount: HTMLElement;
	private readonly htmlPreview: HTMLPreElement;
	private readonly stylePreview: HTMLPreElement;
	private readonly dataCount: HTMLElement;
	private readonly dataPreview: HTMLPreElement;
	private readonly projectionPreview: HTMLPreElement;
	private readonly runtimeLabel: HTMLElement;
	private readonly exportButton: HTMLButtonElement;
	private readonly importButton: HTMLButtonElement;
	private readonly importFile: HTMLInputElement;
	private readonly transferStatus: HTMLParagraphElement;
	private readonly list: HTMLDivElement;
	private readonly listEmpty: HTMLParagraphElement;
	private readonly loadButton: HTMLButtonElement;
	private readonly deleteButton: HTMLButtonElement;
	private readonly overwrite: HTMLInputElement;
	private editingId: string | null = null;
	private selectedId = ACTUAL_TEMPLATE_ID;
	private applyRevision = 0;
	private actualSnapshot: TemplateSnapshot = {
		html: '',
		css: '',
		styleType: 'css',
		size: 'A4',
		dataJson: '[]',
		projection: '',
		projectionRuntime: 'web-ts',
		repeatEnabled: false,
		repeatOrder: 'sequential',
		repeatCount: 1,
		mediaArchive: '',
	};
	private selectedSnapshot: TemplateSnapshot = this.actualSnapshot;

	constructor(private readonly dependencies: TemplateFeatureDependencies) {
		this.examples = this.element('examples');
		this.quickList = this.element('templateQuickList');
		this.quickSearch = this.element('templateQuickSearch');
		this.quickSearchClear = this.element('templateQuickSearchClear');
		this.quickEmpty = this.element('templateQuickEmpty');
		this.renderWorkspace = this.element('templateRenderWorkspace');
		this.transportWorkspace = this.element('templateTransportWorkspace');
		this.operationTitle = this.element('templateOperationTitle');
		this.operationDescription = this.element('templateOperationDescription');
		this.operationGroup = this.element('templateOperationGroup');
		this.operationSource = this.element('templateOperationSource');
		this.operationInputs = this.element('templateOperationInputs');
		this.operationExample = bindOperationSdkExample(dependencies.language);
		this.openMergeButton = this.element<HTMLButtonElement>('templateOpenMergeDialog');
		this.dirtyBadge = this.element('templateDirtyBadge');
		this.dialog = this.element('exampleDialog');
		this.name = this.element('exampleName');
		this.html = this.element('html');
		this.css = this.element('css');
		this.styleType = this.element('styleType');
		this.repeatData = this.element('repeatData');
		this.repeatProjection = this.element('repeatTemplate');
		this.projectionRuntime = this.element('sdkLang');
		this.repeatEnabled = this.element('repeatEnabled');
		this.repeatOrderSequential = this.element('repeatOrderSequential');
		this.repeatOrderInterleaved = this.element('repeatOrderInterleaved');
		this.repeatCount = this.element('repeatCount');
		this.htmlCount = this.element('templateHtmlCount');
		this.styleCount = this.element('templateStyleCount');
		this.htmlPreview = this.element('templateHtmlPreview');
		this.stylePreview = this.element('templateStylePreview');
		this.dataCount = this.element('templateDataCount');
		this.dataPreview = this.element('templateDataPreview');
		this.projectionPreview = this.element('templateProjectionPreview');
		this.runtimeLabel = this.element('templateRuntimeLabel');
		this.exportButton = this.element('exportTemplates');
		this.importButton = this.element('importTemplates');
		this.importFile = this.element('importTemplatesFile');
		this.transferStatus = this.element('templateTransferStatus');
		this.list = this.element('templateList');
		this.listEmpty = this.element('templateListEmpty');
		this.loadButton = this.element('templateLoad');
		this.deleteButton = this.element('templateDelete');
		this.overwrite = this.element('templateOverwrite');
		this.bindCopyControls();
		this.wireEvents();
	}

	private bindCopyControls(): void {
		const bind = (id: string, statusId: string, source: () => string): void => {
			bindCopyCodeControl({
				button: this.element<HTMLButtonElement>(id),
				status: this.element<HTMLElement>(statusId),
				source,
				language: this.dependencies.language,
			});
		};
		bind('copyHtml', 'copyHtmlStatus', () => this.html.value);
		bind('copyStyles', 'copyStylesStatus', () => this.css.value);
		bind('copyTemplateHtml', 'copyTemplateHtmlStatus', () => this.htmlPreview.dataset.copySource ?? '');
		bind('copyTemplateStyles', 'copyTemplateStylesStatus', () => this.stylePreview.dataset.copySource ?? '');
		bind('copyTemplateData', 'copyTemplateDataStatus', () => this.dataPreview.dataset.copySource ?? '');
		bind('copyTemplateProjection', 'copyTemplateProjectionStatus', () => this.projectionPreview.dataset.copySource ?? '');
	}

	get isDialogOpen(): boolean {
		return this.dialog.open;
	}

	async initializeEmptyTemplateIfIdle(): Promise<boolean> {
		const initialHtml = this.html.value;
		const initialCss = this.css.value;
		if (this.applyRevision !== 0 || initialHtml.trim() || initialCss.trim()) return false;
		const inputToken = this.dependencies.documentState.capture();
		await this.dependencies.dataFeature.restoreStoredMedia();
		if (this.applyRevision !== 0 || !this.dependencies.documentState.isCurrent(inputToken)
			|| this.html.value !== initialHtml || this.css.value !== initialCss) return false;
		return this.loadEmptyTemplate(false, { preserveMedia: true });
	}

	private clearTemplateSelection(): void {
		this.examples.value = '';
		this.dependencies.documentState.clearTemplate();
		this.dependencies.onTemplateApplied?.('', false);
	}

	private async applyTemplateToActual(
		example: Omit<Example, 'id' | 'builtin'> | Example,
		dirty = true,
		{ authoredEmpty = false, html = example.html } = {},
	): Promise<boolean> {
		this.dependencies.cancelPendingFinalRender();
		this.dependencies.syncDocumentState();
		const applyRevision = ++this.applyRevision;
		const inputToken = this.dependencies.documentState.capture();
		const publicationIdentity = 'id' in example && typeof example.id === 'string'
			? examplePublicationIdentity(example, this.dependencies.publicationIntentToken())
			: createNeutralPublicationIdentity(this.dependencies.publicationIntentToken());
		const styleLanguage = example.styleType ?? 'css';
		const loadArchive = 'id' in example ? builtinMediaLoader(example) : undefined;
		const loadMedia = async () => {
			if (loadArchive) return loadArchive().then(parseMediaArchive).catch(() => null);
			const inline = example.mediaArchive;
			if (inline === undefined) return this.dependencies.dataFeature.mediaAssets;
			if (!inline) return [];
			return parseMediaArchive(inline).catch(() => this.dependencies.dataFeature.mediaAssets);
		};
		const [formattedHtml, formattedCss, loadedMedia] = await Promise.all([
			authoredEmpty ? html : formatHtml(html).catch(() => html),
			authoredEmpty ? example.css : formatStyle(example.css, styleLanguage).catch(() => example.css),
			loadMedia(),
		]);
		if (applyRevision !== this.applyRevision) return false;
		if (!this.dependencies.documentState.isCurrent(inputToken)) {
			this.clearTemplateSelection();
			this.dependencies.renderTemplateIdentity();
			return false;
		}
		if (loadedMedia === null) {
			this.dependencies.syncDropdowns();
			this.dependencies.setStatus('templateMediaUnavailable', 'error');
			return false;
		}
		const mediaApplied = await this.dependencies.dataFeature.applyTemplateMedia(
			loadedMedia,
			!!loadArchive || typeof example.mediaArchive === 'string',
			() => applyRevision === this.applyRevision && this.dependencies.documentState.isCurrent(inputToken),
		);
		if (!mediaApplied || applyRevision !== this.applyRevision || !this.dependencies.documentState.isCurrent(inputToken)) return false;
		this.html.value = formattedHtml;
		this.templateStyles = 'builtin' in example && example.builtin && styleLanguage === 'css'
			? { css: formattedCss, sass: templateSass(formattedCss) } : undefined;
		this.css.value = formattedCss;
		this.styleType.value = styleLanguage;
		this.dependencies.applyPageSize(example.size);
		this.dependencies.applyImageOptimization(example.imageOptimization);
		if (typeof example.dataJson === 'string') this.repeatData.value = example.dataJson;
		if (typeof example.projection === 'string') this.repeatProjection.value = example.projection;
		if (example.projectionRuntime) this.projectionRuntime.value = example.projectionRuntime;
		const migratedRepeat = migrateRepeatState({
			operation: example.operation,
			repeatEnabled: example.repeatEnabled ?? (example.operation === undefined ? this.repeatEnabled.checked : undefined),
			repeatCount: example.repeatCount ?? Number(this.repeatCount.value),
			repeatOrder: example.repeatOrder,
		});
		this.repeatEnabled.checked = migratedRepeat.repeatEnabled;
		this.repeatOrderSequential.checked = migratedRepeat.repeatOrder === 'sequential';
		this.repeatOrderInterleaved.checked = migratedRepeat.repeatOrder === 'interleaved';
		this.repeatCount.value = String(migratedRepeat.repeatCount);
		if (example.dataJson !== undefined || example.projection !== undefined) this.dependencies.dataFeature.markActualDataCustom();
		this.dependencies.syncHighlight(this.html, this.element('htmlHl'), highlightHtml);
		this.dependencies.syncHighlight(this.css, this.element('cssHl'), highlightCss);
		this.dependencies.syncHighlight(this.repeatData, this.element('repeatDataHl'), highlightJson);
		this.dependencies.syncHighlight(this.repeatProjection, this.element('repeatTemplateHl'), highlightCallback);
		this.dependencies.dataFeature.renderMediaAssets();
		this.dependencies.dataFeature.renderDataSummary();
		this.dependencies.syncRepeatVisibility();
		this.dependencies.syncSizeVisibility();
		this.dependencies.syncDropdowns();
		if (authoredEmpty) this.dependencies.clearSourceDiagnostics();
		else this.dependencies.scheduleSourceDiagnostics();
		if ('id' in example && typeof example.id === 'string') {
			this.dependencies.documentState.applyTemplate(example.id, this.dependencies.documentStatePatch());
		} else {
			this.dependencies.syncDocumentState();
		}
		this.dependencies.setExpectedPublicationIdentity(publicationIdentity);
		this.dependencies.renderTemplateIdentity();
		this.dependencies.scheduleProjectionValidation(false);
		if (dirty) this.dependencies.markPreviewDirty();
		return true;
	}

	fillExamples(): void {
		const current = this.examples.value;
		this.examples.innerHTML = `<option value="">${t('examplesPlaceholder', this.dependencies.language())}</option>`;
		const records = allExamples(this.dependencies.storage);
		const groups: [StringKey, Example[]][] = [
			['builtinGroup', records.filter((example) => example.builtin)],
			['userGroup', loadUserExamples(this.dependencies.storage)],
		];
		for (const [label, list] of groups) {
			if (list.length === 0) continue;
			const group = document.createElement('optgroup');
			group.label = t(label, this.dependencies.language());
			for (const example of list) {
				const option = document.createElement('option');
				option.value = example.id;
				option.textContent = example.name[this.dependencies.language()] || example.name.en;
				group.append(option);
			}
			this.examples.append(group);
		}
		this.examples.value = current;
		const presets = allDataPresets(this.dependencies.storage);
		this.thumbnailObserver?.disconnect();
		this.quickSearchItems = records.map((example) => ({
			button: this.quickItem(example, compatibleDataPresets(presets, example.id).length),
			searchKey: templateSearchIndex(example),
		}));
		this.quickList.replaceChildren(...this.quickSearchItems.map(({ button }) => button));
		this.filterQuickItems();
		this.syncOperationWorkspace();
		this.dependencies.syncDropdowns();
		if (this.dialog.open) this.renderTemplateManager();
	}

	syncOperationWorkspace(): void {
		const operation = this.dependencies.selectedOperation();
		const state = templateOperationWorkspaceState(operation, allExamples(this.dependencies.storage));
		const usesTemplates = state.mode === 'render-templates';
		this.renderWorkspace.hidden = !usesTemplates;
		this.transportWorkspace.hidden = usesTemplates;
		this.operationTemplateIds = new Set(state.templateIds);
		if (operation) {
			const locale = this.dependencies.language();
			this.operationTitle.textContent = operationTitle(locale, operation.id, operation.title);
			this.operationDescription.textContent = locale === 'en' ? operation.description : getOperationGuide(locale, operation.id).goal;
			this.operationGroup.textContent = operationGroupTitle(locale, operation.group);
			this.operationSource.textContent = t(
				operation.source === 'job' ? 'templateSourceJob' : 'templateSourceTransport',
				this.dependencies.language(),
			);
			this.operationInputs.textContent = operation.requiredFields
				.filter((field) => field !== 'contractVersion' && field !== 'operation')
				.join(', ') || '—';
		} else {
			this.operationTitle.textContent = '';
			this.operationDescription.textContent = '';
			this.operationGroup.textContent = '';
			this.operationSource.textContent = '';
			this.operationInputs.textContent = '';
		}
		this.openMergeButton.hidden = !state.showMergeAction;
		this.operationExample(this.dependencies.compiledCatalog(), operation?.id ?? null);
		this.filterQuickItems();
	}

	async loadEmptyTemplate(dirty = true, { preserveMedia = false } = {}): Promise<boolean> {
		const applied = await this.applyTemplateToActual({
			name: { en: 'Empty', es: 'Vacío' },
			html: '<main></main>\n',
			css: '',
			styleType: 'css',
			size: 'A4',
			dataJson: '[]',
			projection: '',
			projectionRuntime: 'web-ts',
			operation: 'off',
			repeatEnabled: false,
			repeatOrder: 'sequential',
			repeatCount: 1,
			mediaArchive: preserveMedia ? undefined : '',
		}, dirty, { authoredEmpty: true });
		if (!applied) return false;
		this.clearTemplateSelection();
		this.dependencies.documentState.clearDataPreset();
		this.dependencies.dataFeature.fillDataPresets();
		this.dependencies.renderTemplateIdentity();
		this.dependencies.syncDropdowns();
		this.dependencies.setStatus('emptyTemplateLoaded', 'ok');
		return true;
	}

	async loadExample(id: string, dirty = true): Promise<void> {
		const example = allExamples(this.dependencies.storage).find((candidate) => candidate.id === id);
		if (!example) return;
		const applied = await this.applyTemplateToActual(example, dirty, { html: this.dependencies.templateHtml?.(example) });
		if (!applied) return;
		this.examples.value = id;
		this.dependencies.dataFeature.fillDataPresets();
		if (example.dataJson === undefined && example.projection === undefined) {
			const currentIsCompatible = compatibleDataPresets(allDataPresets(this.dependencies.storage), id)
				.some((preset) => preset.id === this.dependencies.dataFeature.selectedRepeatPresetId());
			const suggested = suggestDataPreset(id);
			if (!currentIsCompatible && suggested) this.dependencies.dataFeature.applyRepeatPreset(suggested, false);
		}
		// Synchronize the committed selection before restoring any edited draft.
		this.dependencies.documentState.applyTemplate(id, this.dependencies.documentStatePatch());
		this.dependencies.onTemplateApplied?.(id, true);
		for (const button of this.quickList.querySelectorAll<HTMLButtonElement>('[data-example-id]')) {
			const active = button.dataset.exampleId === id;
			button.classList.toggle('is-selected', active);
			button.classList.toggle('template-library__item--active', active);
		}
		this.dependencies.syncDropdowns();
		this.dependencies.renderTemplateIdentity();
		this.dependencies.setStatus('exampleLoaded', 'ok', `: ${example.name[this.dependencies.language()] || example.name.en}`);
		if (dirty) await this.dependencies.renderFinalDocument();
	}

	renderTemplateManager(): void {
		const entries = templateManagerEntries(this.actualSnapshot, allExamples(this.dependencies.storage));
		this.list.replaceChildren(...entries.map((entry) => {
			const button = document.createElement('button');
			button.type = 'button';
			button.className = `record-list-item${entry.kind === 'actual' ? ' is-actual' : ''}`;
			button.dataset.templateId = entry.id;
			button.setAttribute('role', 'option');
			button.textContent = entry.kind === 'actual'
				? t('actualEntry', this.dependencies.language())
				: this.templateRecordName(entry.record);
			return button;
		}));
		this.listEmpty.hidden = entries.length > 1;
		if (!entries.some((entry) => entry.id === this.selectedId)) this.selectedId = ACTUAL_TEMPLATE_ID;
		this.selectTemplateRecord(this.selectedId);
	}

	private element<T extends HTMLElement>(id: string): T {
		const element = document.getElementById(id);
		if (!element) throw new Error(`Missing Template element #${id}`);
		return element as T;
	}

	private wireEvents(): void {
		this.examples.addEventListener('change', () => {
			const requested = this.examples.value;
			if (!requested) {
				void this.loadEmptyTemplate();
				return;
			}
			// A pending selection must not enter the current document snapshot.
			this.examples.value = this.dependencies.documentState.read().templateId ?? '';
			void this.loadExample(requested);
		});
		this.quickList.addEventListener('click', (event) => this.loadQuickItem(event));
		this.quickSearch.addEventListener('input', () => this.filterQuickItems());
		this.quickSearch.addEventListener('keydown', (event) => {
			if (event.key !== 'Escape' || !this.quickSearch.value) return;
			event.preventDefault();
			this.quickSearch.value = '';
			this.filterQuickItems();
		});
		this.quickSearchClear.addEventListener('click', () => {
			this.quickSearch.value = '';
			this.filterQuickItems();
			this.quickSearch.focus();
		});
		this.openMergeButton.addEventListener('click', () => this.dependencies.openMergeDialog());
		this.list.addEventListener('click', (event) => this.selectRecordFromEvent(event));
		this.element<HTMLButtonElement>('saveExample').addEventListener('click', () => this.openManager());
		this.element<HTMLButtonElement>('exampleCancel').addEventListener('click', () => this.dialog.close());
		this.loadButton.addEventListener('click', () => void this.loadSelectedTemplate());
		this.deleteButton.addEventListener('click', () => this.deleteTemplate());
		this.element<HTMLButtonElement>('exampleConfirm').addEventListener('click', () => this.saveTemplate());
		this.exportButton.addEventListener('click', () => this.exportTemplates());
		this.importButton.addEventListener('click', () => this.importFile.click());
		this.importFile.addEventListener('change', () => void this.importTemplates());
	}

	private loadQuickItem(event: Event): void {
		const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-example-id]');
		if (button?.dataset.exampleId) void this.loadExample(button.dataset.exampleId);
	}

	private selectRecordFromEvent(event: Event): void {
		const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-template-id]');
		if (button?.dataset.templateId) this.selectTemplateRecord(button.dataset.templateId);
	}

	private filterQuickItems(): void {
		const query = templateSearchKey(this.quickSearch.value.trim());
		let visible = 0;
		for (const item of this.quickSearchItems) {
			const compatible = this.operationTemplateIds.has(item.button.dataset.exampleId ?? '');
			item.button.hidden = !compatible || Boolean(query && !item.searchKey.includes(query));
			if (!item.button.hidden) visible++;
		}
		this.quickSearchClear.disabled = !this.quickSearch.value.trim();
		this.quickEmpty.hidden = visible > 0;
	}

	private quickItem(example: Example, variantCount: number): HTMLButtonElement {
		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'template-quick-item template-library__item';
		button.dataset.exampleId = example.id;
		button.setAttribute('role', 'listitem');
		const preview = document.createElement('span');
		preview.className = 'template-quick-preview template-library__preview';
		const showThumbnail = (archive: string) => {
			const url = mediaArchivePreviewUrl(archive, `${example.html}\n${example.css}`);
			if (!url) {
				preview.classList.add('is-text', 'template-library__preview--text');
				preview.textContent = 'Aa';
				return;
			}
			const image = document.createElement('img');
			image.alt = '';
			image.loading = 'lazy';
			image.src = url;
			preview.replaceChildren(image);
		};
		const loadArchive = builtinMediaLoader(example);
		if (loadArchive && this.thumbnailObserver) {
			this.pendingThumbnails.set(preview, () => {
				void loadArchive().then(showThumbnail, () => showThumbnail(''));
			});
			this.thumbnailObserver.observe(preview);
		} else {
			showThumbnail(example.mediaArchive ?? '');
		}
		const copy = document.createElement('span');
		copy.className = 'template-quick-copy template-library__copy';
		const title = document.createElement('strong');
		title.textContent = example.name[this.dependencies.language()] || example.name.en;
		const detail = document.createElement('small');
		detail.textContent = `${templateSizeLabel(example.size)} · ${(example.styleType ?? 'css').toUpperCase()} · ${variantCount} ${t('dataVariantsAvailable', this.dependencies.language())}`;
		copy.append(title, detail);
		button.append(preview, copy);
		const active = example.id === this.examples.value;
		button.classList.toggle('is-selected', active);
		button.classList.toggle('template-library__item--active', active);
		return button;
	}

	private templateRecordName(example: Example): string {
		return example.name[this.dependencies.language()] || example.name.en;
	}

	private renderTemplatePreview(snapshot = this.selectedSnapshot): void {
		const dataJson = snapshot.dataJson ?? '[]';
		let dataCount = 0;
		try { dataCount = JSON.parse(dataJson).length; } catch {}
		this.htmlCount.textContent = `${snapshot.html.length}`;
		this.styleCount.textContent = `${(snapshot.styleType ?? 'css').toUpperCase()} · ${snapshot.css.length}`;
		this.dataCount.textContent = `${dataCount}`;
		this.runtimeLabel.textContent = `${snapshot.projectionRuntime ?? 'web-ts'} · ${snapshot.repeatEnabled ? snapshot.repeatOrder ?? 'sequential' : 'single'}`;
		this.htmlPreview.innerHTML = highlightHtml(snapshot.html) + '\n';
		this.stylePreview.innerHTML = highlightCss(snapshot.css) + '\n';
		this.dataPreview.innerHTML = highlightJson(dataJson) + '\n';
		this.projectionPreview.innerHTML = highlightCallback(snapshot.projection ?? '') + '\n';
		this.htmlPreview.dataset.copySource = snapshot.html;
		this.stylePreview.dataset.copySource = snapshot.css;
		this.dataPreview.dataset.copySource = dataJson;
		this.projectionPreview.dataset.copySource = snapshot.projection ?? '';
	}

	private selectTemplateRecord(id: string): void {
		const entry = templateManagerEntries(this.actualSnapshot, allExamples(this.dependencies.storage))
			.find((candidate) => candidate.id === id);
		if (!entry) return;
		this.selectedId = id;
		this.editingId = entry.kind === 'saved' ? id : null;
		this.selectedSnapshot = {
			html: entry.record.html,
			css: entry.record.css,
			styleType: entry.record.styleType ?? 'css',
			size: entry.record.size,
			imageOptimization: entry.record.imageOptimization,
			dataJson: entry.record.dataJson ?? this.actualSnapshot.dataJson ?? '[]',
			projection: entry.record.projection ?? this.actualSnapshot.projection ?? '',
			projectionRuntime: entry.record.projectionRuntime ?? this.actualSnapshot.projectionRuntime ?? 'web-ts',
			repeatEnabled: entry.record.repeatEnabled ?? this.actualSnapshot.repeatEnabled ?? false,
			repeatOrder: entry.record.repeatOrder ?? this.actualSnapshot.repeatOrder ?? 'sequential',
			repeatCount: entry.record.repeatCount ?? this.actualSnapshot.repeatCount ?? 1,
			mediaArchive: entry.record.mediaArchive ?? this.actualSnapshot.mediaArchive ?? '',
		};
		this.name.value = entry.kind === 'saved' ? this.templateRecordName(entry.record) : '';
		this.loadButton.disabled = entry.kind === 'actual';
		this.loadButton.classList.toggle('ghost', entry.kind === 'actual');
		this.deleteButton.disabled = entry.kind !== 'saved';
		this.overwrite.checked = false;
		(this.overwrite.closest('label') as HTMLElement).hidden = true;
		const confirm = this.element<HTMLButtonElement>('exampleConfirm');
		confirm.textContent = t(entry.kind === 'saved' ? 'updateTemplateBtn' : 'saveTemplateBtn', this.dependencies.language());
		confirm.classList.toggle('ghost', entry.kind === 'saved');
		for (const button of Array.from(this.list.querySelectorAll<HTMLButtonElement>('button'))) {
			const selected = button.dataset.templateId === id;
			button.classList.toggle('is-selected', selected);
			button.setAttribute('aria-selected', String(selected));
		}
		this.renderTemplatePreview();
	}

	private openManager(): void {
		const savedSize = this.dependencies.sizeValue();
		if (!savedSize) {
			this.dependencies.setStatus('customSizeInvalid', 'error');
			return;
		}
		this.actualSnapshot = {
			html: this.html.value,
			css: this.css.value,
			styleType: this.styleType.value as StyleLanguage,
			size: savedSize,
			dataJson: this.repeatData.value,
			projection: this.repeatProjection.value,
			projectionRuntime: this.projectionRuntime.value as Example['projectionRuntime'],
			repeatEnabled: this.repeatEnabled.checked,
			repeatOrder: this.repeatOrderInterleaved.checked ? 'interleaved' : 'sequential',
			repeatCount: Number(this.repeatCount.value),
			mediaArchive: this.dependencies.dataFeature.mediaArchive,
			imageOptimization: this.dependencies.documentStatePatch().imageOptimization,
		};
		this.selectedId = ACTUAL_TEMPLATE_ID;
		this.transferStatus.textContent = '';
		this.renderTemplateManager();
		this.dialog.showModal();
		if (this.selectedId === ACTUAL_TEMPLATE_ID) this.name.focus();
	}

	private async loadSelectedTemplate(): Promise<void> {
		const record = allExamples(this.dependencies.storage).find((example) => example.id === this.selectedId);
		if (!record) return;
		this.dialog.close();
		await this.loadExample(record.id);
	}

	private deleteTemplate(): void {
		if (!this.editingId) return;
		deleteUserExample(this.dependencies.storage, this.editingId);
		if (this.examples.value === this.editingId) {
			this.clearTemplateSelection();
		}
		this.editingId = null;
		this.selectedId = ACTUAL_TEMPLATE_ID;
		this.fillExamples();
		this.renderTemplateManager();
		this.dependencies.renderTemplateIdentity();
		this.transferStatus.textContent = t('templateDeleted', this.dependencies.language());
	}

	private saveTemplate(): void {
		const name = this.name.value.trim();
		if (!name) {
			this.name.focus();
			return;
		}
		const lang = this.dependencies.language();
		if (normalizeRecordName(name) === normalizeRecordName(t('actualEntry', lang))) {
			this.transferStatus.textContent = t('templateNameActual', lang);
			this.name.focus();
			return;
		}
		const { documentState, storage } = this.dependencies;
		const editingId = this.editingId;
		const localizedName = { en: name, es: name };
		try {
			const record = editingId ? loadUserExamples(storage).find((example) => example.id === editingId) : null;
			const saved = editingId
				? record && updateUserExample(storage, editingId, { ...record, name: localizedName })
				: saveUserExample(storage, { ...this.selectedSnapshot, name: localizedName }, { overwrite: this.overwrite.checked });
			if (!saved) throw new Error('Template is no longer available');
			this.dialog.close();
			this.fillExamples();
			if (!editingId) {
				this.examples.value = saved.id;
				documentState.applyTemplate(saved.id, this.dependencies.documentStatePatch());
				this.dependencies.onTemplateApplied?.(saved.id, false);
			}
			this.dependencies.renderTemplateIdentity();
			this.dependencies.syncDropdowns();
			this.dependencies.setStatus('exampleSaved', 'ok', `: ${name}`);
		} catch (error) {
			if (error instanceof DuplicateRecordNameError) {
				this.transferStatus.textContent = t('templateNameExists', lang);
				(this.overwrite.closest('label') as HTMLElement).hidden = false;
			} else {
				this.transferStatus.textContent = String((error as Error).message ?? error);
			}
			this.name.focus();
		}
	}

	private exportTemplates(): void {
		if (document.documentElement.hasAttribute('data-static-studio')) {
			const link = document.createElement('a');
			link.download = 'yampdf-templates.json';
			link.href = URL.createObjectURL(new Blob([exportUserExamples(this.dependencies.storage)], { type: 'application/json' }));
			link.click();
			setTimeout(() => URL.revokeObjectURL(link.href), 1000);
			return;
		}
		const frame = document.createElement('iframe');
		frame.name = `template-export-${Date.now()}`;
		frame.hidden = true;
		const form = document.createElement('form');
		form.method = 'post';
		form.action = '/api/templates/export';
		form.target = frame.name;
		const archive = document.createElement('input');
		archive.type = 'hidden';
		archive.name = 'archive';
		archive.value = exportUserExamples(this.dependencies.storage);
		form.append(archive);
		document.body.append(frame, form);
		form.submit();
		setTimeout(() => { form.remove(); frame.remove(); }, 2000);
		this.transferStatus.textContent = `${t('templatesExported', this.dependencies.language())} · ${loadUserExamples(this.dependencies.storage).length}`;
	}

	private async importTemplates(): Promise<void> {
		const file = this.importFile.files?.[0];
		if (!file) return;
		try {
			const source = await file.text();
			const records = parseTemplateArchive(source);
			const actual = records[0];
			if (!actual) throw new Error('No valid YamPdf templates found');
			const result = importUserExamples(this.dependencies.storage, source, { overwrite: this.overwrite.checked });
			if (!await this.applyTemplateToActual(actual)) return;
			// Import edits the current document. Keep the previous selection available for restoration.
			this.dependencies.onTemplateApplied?.('', false);
			this.fillExamples();
			this.dialog.close();
			this.dependencies.setStatus('templatesImported', 'ok', `: ${result.imported}; ${result.skipped} ${t('templatesSkipped', this.dependencies.language())}`);
		} catch {
			this.transferStatus.textContent = t('templateImportInvalid', this.dependencies.language());
		}
		this.importFile.value = '';
	}
}
