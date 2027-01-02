import { t, type Lang, type StringKey } from '../../client/i18n.ui.ts';
import { bindCopyCodeControl } from '../../client/copy-code.ui.ts';
import { highlightJson, highlightProjection } from '../../client/highlight.ui.ts';
import {
	ACTUAL_DATA_PRESET_ID,
	allDataPresets,
	compatibleDataPresets,
	dataPresetManagerEntries,
	deleteUserDataPreset,
	exportUserDataPresets,
	findDataPreset,
	importUserDataPresets,
	loadUserDataPresets,
	parseDataPresetArchive,
	saveUserDataPreset,
	updateUserDataPreset,
	type DataPreset,
} from '../../client/data-presets.ui.ts';
import type { StorageAdapter } from '../../client/examples.ui.ts';
import type { CoreOperationCapability } from '../../../../../libs/capabilities/capability.model.ts';
import { dataPresetCapabilityState, RepeatPresetSelectionMemory } from '../../client/data-preset-capability.ui.ts';
import type { DocumentStatePatch, DocumentStateStore } from '../../client/document-state.model.ts';
import {
	MAX_MEDIA_ARCHIVE_BYTES,
	addMediaAsset,
	assignMediaAsset,
	exportMediaArchive,
	importLocalImage,
	parseMediaArchive,
	resolveMediaReferences,
	type MediaAsset,
} from '../../client/media.ui.ts';
import { DuplicateRecordNameError, normalizeRecordName } from '../../client/template-manager.ui.ts';

const MEDIA_ARCHIVE_KEY = 'yampdf-media';
const MEDIA_ARCHIVE_LOCK = 'yampdf-media-archive';

export interface DataFeatureDependencies {
	readonly documentState: DocumentStateStore;
	readonly storage: StorageAdapter;
	readonly language: () => Lang;
	readonly documentStatePatch: () => DocumentStatePatch;
	readonly syncDropdowns: () => void;
	readonly scheduleProjectionValidation: (dirty?: boolean) => void;
	readonly markPreviewDirty: () => void;
	readonly setStatus: (key: StringKey, kind: '' | 'ok' | 'error' | 'busy', suffix?: string) => void;
	readonly selectedOperation: () => CoreOperationCapability | null;
	readonly downloadSource: (source: string, filename: string, mimeType: string) => void;
	readonly syncHighlight: (input: HTMLTextAreaElement, output: HTMLPreElement, highlighter: (source: string) => string) => void;
}

type DataSnapshot = { dataJson: string; callback: string };

export class DataFeatureService {
	private readonly repeatData: HTMLTextAreaElement;
	private readonly repeatDataHighlight: HTMLPreElement;
	private readonly repeatProjection: HTMLTextAreaElement;
	private readonly runtimeSelect: HTMLSelectElement;
	private readonly presetSelect: HTMLSelectElement;
	private readonly presetOperationNotice: HTMLElement;
	private readonly manageButton: HTMLButtonElement;
	private readonly examplesSelect: HTMLSelectElement;
	private readonly editorData: HTMLTextAreaElement;
	private readonly editorDataHighlight: HTMLPreElement;
	private readonly editorProjection: HTMLTextAreaElement;
	private readonly editorProjectionHighlight: HTMLPreElement;
	private readonly presetSummary: HTMLParagraphElement;
	private readonly presetPreview: HTMLPreElement;
	private readonly dialog: HTMLDialogElement;
	private readonly presetList: HTMLDivElement;
	private readonly presetListEmpty: HTMLParagraphElement;
	private readonly presetName: HTMLInputElement;
	private readonly loadButton: HTMLButtonElement;
	private readonly deleteButton: HTMLButtonElement;
	private readonly overwrite: HTMLInputElement;
	private readonly confirmButton: HTMLButtonElement;
	private readonly transferStatus: HTMLParagraphElement;
	private readonly exportButton: HTMLButtonElement;
	private readonly importButton: HTMLButtonElement;
	private readonly importFile: HTMLInputElement;
	private readonly mediaFile: HTMLInputElement;
	private readonly mediaDropZone: HTMLDivElement;
	private readonly mediaCapacity: HTMLProgressElement;
	private readonly mediaStatus: HTMLParagraphElement;
	private readonly mediaAssetsElement: HTMLDivElement;
	private readonly itemControls: HTMLDivElement;
	private expandedEditor: { block: HTMLElement; grid: HTMLElement; button: HTMLButtonElement; editor: HTMLTextAreaElement } | null = null;
	private selectedPresetId = ACTUAL_DATA_PRESET_ID;
	private editingPresetId: string | null = null;
	private actualSnapshot: DataSnapshot = { dataJson: '[]', callback: '' };
	private selectedSnapshot: DataSnapshot = this.actualSnapshot;
	private assets: readonly MediaAsset[] = [];
	private restoringMedia?: Promise<void>;
	private importingMedia = false;
	private readonly repeatPresetMemory = new RepeatPresetSelectionMemory();

	constructor(private readonly dependencies: DataFeatureDependencies) {
		this.repeatData = this.element('repeatData');
		this.repeatDataHighlight = this.element('repeatDataHl');
		this.repeatProjection = this.element('repeatTemplate');
		this.runtimeSelect = this.element('sdkLang');
		this.presetSelect = this.element('repeatPreset');
		this.presetOperationNotice = this.element('dataPresetOperationNotice');
		this.examplesSelect = this.element('examples');
		this.editorData = this.element('dataEditorJson');
		this.editorDataHighlight = this.element('dataEditorJsonHl');
		this.editorProjection = this.element('dataEditorCallback');
		this.editorProjectionHighlight = this.element('dataEditorCallbackHl');
		this.manageButton = this.element('manageData');
		this.presetSummary = this.element('dataPresetSummary');
		this.presetPreview = this.element('dataPresetPreview');
		this.dialog = this.element('dataDialog');
		this.presetList = this.element('dataPresetList');
		this.presetListEmpty = this.element('dataPresetListEmpty');
		this.presetName = this.element('dataPresetName');
		this.loadButton = this.element('dataLoad');
		this.deleteButton = this.element('dataDelete');
		this.overwrite = this.element('dataOverwrite');
		this.confirmButton = this.element('dataConfirm');
		this.transferStatus = this.element('dataTransferStatus');
		this.exportButton = this.element('exportDataPresets');
		this.importButton = this.element('importDataPresets');
		this.importFile = this.element('importDataPresetsFile');
		this.mediaFile = this.element('mediaFile');
		this.mediaDropZone = this.element('mediaDropZone');
		this.mediaCapacity = this.element('mediaCapacity');
		this.mediaStatus = this.element('mediaStatus');
		this.mediaAssetsElement = this.element('mediaAssets');
		this.itemControls = this.element('dataItemControls');
		this.bindCopyControls();
		this.bindEditorExpansion('expandManagedData', 'dataEditorJson');
		this.bindEditorExpansion('expandManagedProjection', 'dataEditorCallback');
		this.dialog.addEventListener('keydown', (event) => {
			if (event.key !== 'Escape' || !this.expandedEditor) return;
			event.preventDefault();
			event.stopPropagation();
			this.collapseEditor();
		});
		this.dialog.addEventListener('close', () => this.collapseEditor(false));
		this.runtimeSelect.addEventListener('change', () => {
			this.syncDataEditors();
			this.renderDataSummary();
		});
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
		bind('copyDataPresetPreview', 'copyDataPresetPreviewStatus', () => this.presetPreview.textContent ?? '');
		bind('copyRepeatData', 'copyRepeatDataStatus', () => this.repeatData.value);
		bind('copyRepeatProjection', 'copyRepeatProjectionStatus', () => this.repeatProjection.value);
		bind('copyManagedData', 'copyManagedDataStatus', () => this.editorData.value);
		bind('copyManagedProjection', 'copyManagedProjectionStatus', () => this.editorProjection.value);
	}

	get mediaAssets(): readonly MediaAsset[] {
		return this.assets;
	}

	get mediaArchive(): string {
		return exportMediaArchive(this.assets);
	}

	get isDialogOpen(): boolean {
		return this.dialog.open;
	}

	fillDataPresets(): void {
		const presets = allDataPresets(this.dependencies.storage);
		const selected = this.repeatPresetMemory.value;
		if (selected && !presets.some(({ id, capabilityOperationId }) => id === selected && (capabilityOperationId ?? 'repeat') === 'repeat')) {
			this.repeatPresetMemory.clear();
		}
		const operationState = dataPresetCapabilityState(this.dependencies.selectedOperation(), presets);
		const compatible = operationState.availability === 'available'
			? compatibleDataPresets(operationState.presets, this.examplesSelect.value || null)
			: [];
		this.presetOperationNotice.hidden = operationState.availability === 'available';
		this.presetOperationNotice.textContent = t(
			operationState.availability === 'unavailable' ? 'dataPresetOperationUnavailable' : 'dataPresetOperationNoSource',
			this.dependencies.language(),
		);
		this.presetSelect.disabled = operationState.availability !== 'available';
		const custom = document.createElement('option');
		custom.value = 'custom';
		custom.textContent = t('repeatPresetCustom', this.dependencies.language());
		this.presetSelect.replaceChildren(custom);
		for (const [label, list] of [
			['builtinGroup', compatible.filter((preset) => preset.builtin)],
			['userGroup', compatible.filter((preset) => !preset.builtin)],
		] as const) {
			if (list.length === 0) continue;
			const group = document.createElement('optgroup');
			group.label = t(label, this.dependencies.language());
			for (const preset of list) {
				const option = document.createElement('option');
				option.value = preset.id;
				option.textContent = preset.name[this.dependencies.language()] || preset.name.en;
				group.append(option);
			}
			this.presetSelect.append(group);
		}
		const preferred = operationState.availability === 'available' ? this.repeatPresetMemory.value : null;
		if (preferred && Array.from(this.presetSelect.options).some((option) => option.value === preferred)) this.presetSelect.value = preferred;
		else this.presetSelect.value = 'custom';
		this.dependencies.syncDropdowns();
		this.renderDataSummary();
	}

	applyRepeatPreset(id: string, dirty = true): void {
		const preset = findDataPreset(this.dependencies.storage, id);
		if (!preset) return;
		if (preset.capabilityOperationId !== 'repeat') return;
		this.repeatPresetMemory.remember(id);
		this.presetSelect.value = id;
		this.repeatData.value = JSON.stringify(preset.data, null, 2);
		this.repeatProjection.value = preset.callback;
		if (this.dialog.open && this.selectedPresetId === ACTUAL_DATA_PRESET_ID) {
			this.actualSnapshot = { dataJson: this.repeatData.value, callback: this.repeatProjection.value };
			this.selectDataPresetRecord(ACTUAL_DATA_PRESET_ID);
		}
		this.renderDataSummary();
		this.dependencies.documentState.applyDataPreset(id, this.dependencies.documentStatePatch());
		if (dirty) this.dependencies.scheduleProjectionValidation();
		this.dependencies.syncDropdowns();
	}

	currentRepeatData(): unknown[] | null {
		return this.parseArray(this.repeatData.value);
	}

	selectedRepeatPresetId(): string | null {
		return this.repeatPresetMemory.value;
	}

	/** Restore preset identity only; snapshot data and callback remain authoritative. */
	restoreRepeatPresetSelection(value: string): void {
		const preset = value === 'custom' ? undefined : findDataPreset(this.dependencies.storage, value);
		if (!preset || (preset.capabilityOperationId ?? 'repeat') !== 'repeat') {
			this.repeatPresetMemory.clear();
			this.presetSelect.value = 'custom';
			return;
		}
		this.repeatPresetMemory.remember(value);
		this.presetSelect.value = Array.from(this.presetSelect.options).some(({ value: id }) => id === value)
			? value
			: 'custom';
	}

	currentManagedData(): unknown[] | null {
		return this.parseArray(this.editorData.value);
	}

	currentActualData(): unknown[] | null {
		return this.currentRepeatData();
	}

	writeActualData(data: unknown[]): void {
		this.markActualDataCustom();
		this.repeatData.value = JSON.stringify(data, null, 2);
		this.dependencies.syncHighlight(this.repeatData, this.repeatDataHighlight, highlightJson);
		this.renderDataSummary();
		this.dependencies.scheduleProjectionValidation();
	}

	markActualDataCustom(): void {
		const selectionChanged = this.presetSelect.value !== 'custom';
		this.repeatPresetMemory.clear();
		this.presetSelect.value = 'custom';
		this.dependencies.documentState.clearDataPreset();
		if (selectionChanged) this.dependencies.syncDropdowns();
		this.renderDataSummary();
	}

	renderDataSummary(): void {
		const selected = this.presetSelect.selectedOptions[0];
		const data = this.currentRepeatData();
		const count = data?.length ?? 0;
		const lang = this.dependencies.language();
		const compatibility = this.examplesSelect.value ? t('dataPresetCompatibleOnly', lang) : t('dataPresetAllAvailable', lang);
		this.presetSummary.textContent = `${selected?.textContent ?? t('dataPresetUndefined', lang)} · ${count} ${t('dataItemsCount', lang)} · ${compatibility}`;
		const sample = data?.[0];
		const sampleText = sample === undefined ? '[]' : JSON.stringify(sample, null, 2);
		const projection = this.repeatProjection.value.trim().slice(0, 1600);
		const runtime = this.runtimeSelect.value;
		this.presetPreview.innerHTML = `${highlightJson(sampleText)}\n\n${highlightProjection(projection, runtime)}`;
		this.renderDataItemControls();
	}

	private bindEditorExpansion(buttonId: string, editorId: string): void {
		const button = this.element<HTMLButtonElement>(buttonId);
		const editor = this.element<HTMLTextAreaElement>(editorId);
		const block = editor.closest<HTMLElement>('.editor-block');
		const grid = editor.closest<HTMLElement>('.data-editor-grid');
		if (!block || !grid) throw new Error(`Missing editor layout for ${editorId}`);
		this.setEditorExpansionState(button, false);
		button.addEventListener('click', () => {
			if (this.expandedEditor?.block === block) {
				this.collapseEditor();
				return;
			}
			this.collapseEditor();
			block.classList.add('editor-block--expanded');
			grid.classList.add('data-editor-grid--expanded');
			this.dialog.classList.add('data-dialog--editor-expanded');
			this.setEditorExpansionState(button, true);
			this.expandedEditor = { block, grid, button, editor };
			requestAnimationFrame(() => {
				if (this.expandedEditor?.editor === editor) editor.focus();
			});
		});
	}

	private collapseEditor(restoreFocus = true): void {
		const expanded = this.expandedEditor;
		if (!expanded) return;
		expanded.block.classList.remove('editor-block--expanded');
		expanded.grid.classList.remove('data-editor-grid--expanded');
		this.dialog.classList.remove('data-dialog--editor-expanded');
		this.setEditorExpansionState(expanded.button, false);
		this.expandedEditor = null;
		if (restoreFocus) expanded.button.focus();
	}

	private setEditorExpansionState(button: HTMLButtonElement, expanded: boolean): void {
		const key = expanded ? 'collapseEditor' : 'expandEditor';
		const label = t(key, this.dependencies.language());
		const text = button.querySelector<HTMLElement>('[data-i18n]');
		if (text) {
			text.dataset.i18n = key;
			text.textContent = label;
		}
		button.dataset.i18nTitle = key;
		button.dataset.i18nAriaLabel = key;
		button.title = label;
		button.setAttribute('aria-label', label);
		button.setAttribute('aria-expanded', String(expanded));
	}

	renderDataPresetManager(): void {
		const actualData = this.currentRepeatDataFromSnapshot(this.actualSnapshot);
		const entries = dataPresetManagerEntries(actualData, loadUserDataPresets(this.dependencies.storage), this.examplesSelect.value || null, this.dependencies.selectedOperation());
		const lang = this.dependencies.language();
		this.presetList.replaceChildren(...entries.map((entry) => {
			const button = document.createElement('button');
			button.type = 'button';
			button.className = `record-list-item${entry.kind === 'actual' ? ' is-actual' : ''}`;
			button.dataset.presetId = entry.id;
			button.setAttribute('role', 'option');
			button.textContent = entry.kind === 'actual' ? t('dataPresetUndefined', lang) : this.dataPresetRecordName(entry.record);
			return button;
		}));
		this.presetListEmpty.hidden = entries.length > 1;
		if (!entries.some((entry) => entry.id === this.selectedPresetId)) this.selectedPresetId = ACTUAL_DATA_PRESET_ID;
		this.selectDataPresetRecord(this.selectedPresetId);
	}

	applyTemplateMedia(
		assets: readonly MediaAsset[],
		explicitArchive: boolean,
		isCurrent: () => boolean,
	): Promise<boolean> {
		return this.withMediaArchiveLock(async () => {
			if (!isCurrent()) return false;
			// A missing archive means preserve the current library. In particular,
			// initial empty-template setup must not persist a stale page snapshot.
			if (!explicitArchive) return true;
			this.assets = assets;
			try {
				this.dependencies.storage.set(MEDIA_ARCHIVE_KEY, exportMediaArchive(assets));
			} catch {
				this.mediaStatus.textContent = t('mediaStorageFailed', this.dependencies.language());
			}
			return true;
		});
	}

	renderMediaAssets(): void {
		this.mediaCapacity.value = this.assets.reduce((total, asset) => total + asset.size, 0);
		this.mediaAssetsElement.replaceChildren(...this.assets.map((asset) => {
			const item = document.createElement('div');
			item.className = 'media-asset data-workspace__asset';
			const image = document.createElement('img');
			image.src = asset.dataUrl;
			image.alt = asset.name;
			const name = document.createElement('span');
			name.textContent = asset.alias;
			name.title = asset.name;
			item.append(image, name);
			return item;
		}));
		this.renderDataItemControls();
	}

	restoreStoredMedia(): Promise<void> {
		return this.restoringMedia ??= this.loadStoredMedia();
	}

	private async loadStoredMedia(): Promise<void> {
		try {
			const stored = this.dependencies.storage.get(MEDIA_ARCHIVE_KEY);
			if (!stored) return;
			const current = this.assets;
			const restored = await parseMediaArchive(stored);
			if (this.assets === current) {
				this.assets = restored;
				this.renderMediaAssets();
			}
		} catch {}
	}

	private element<T extends HTMLElement>(id: string): T {
		const element = document.getElementById(id);
		if (!element) throw new Error(`Missing Data element #${id}`);
		return element as T;
	}

	private parseArray(source: string): unknown[] | null {
		try {
			const parsed = JSON.parse(source);
			return Array.isArray(parsed) ? parsed : null;
		} catch {
			return null;
		}
	}

	private wireEvents(): void {
		this.manageButton.addEventListener('click', () => this.openManager());
		this.element<HTMLButtonElement>('dataCancel').addEventListener('click', () => this.dialog.close());
		this.presetList.addEventListener('click', (event) => this.selectPresetFromEvent(event));
		this.loadButton.addEventListener('click', () => this.loadManagedData());
		this.deleteButton.addEventListener('click', () => this.deletePreset());
		this.confirmButton.addEventListener('click', () => this.savePreset());
		this.exportButton.addEventListener('click', () => this.exportPresets());
		this.importButton.addEventListener('click', () => this.importFile.click());
		this.importFile.addEventListener('change', () => void this.importPresets());
		this.mediaFile.addEventListener('change', () => {
			void this.importMedia(Array.from(this.mediaFile.files ?? []));
			this.mediaFile.value = '';
		});
		const markDrag = (dragging: boolean): void => {
			this.mediaDropZone.classList.toggle('data-workspace__media-upload--dragging', dragging);
		};
		this.mediaDropZone.addEventListener('dragover', (event) => {
			if (!event.dataTransfer?.types.includes('Files')) return;
			event.preventDefault();
			event.dataTransfer.dropEffect = this.importingMedia ? 'none' : 'copy';
			markDrag(!this.importingMedia);
		});
		this.mediaDropZone.addEventListener('dragleave', (event) => {
			if (!(event.relatedTarget instanceof Node && this.mediaDropZone.contains(event.relatedTarget))) markDrag(false);
		});
		this.mediaDropZone.addEventListener('drop', (event) => {
			if (!event.dataTransfer?.types.includes('Files')) return;
			event.preventDefault();
			markDrag(false);
			void this.importMedia(Array.from(event.dataTransfer.files));
		});
		this.presetSelect.addEventListener('change', () => this.handlePresetChange());
	}

	private openManager(): void {
		this.actualSnapshot = { dataJson: this.repeatData.value, callback: this.repeatProjection.value };
		this.selectedPresetId = this.presetSelect.value !== 'custom'
			&& allDataPresets(this.dependencies.storage).some((preset) => preset.id === this.presetSelect.value)
			? this.presetSelect.value
			: ACTUAL_DATA_PRESET_ID;
		this.transferStatus.textContent = '';
		this.renderDataPresetManager();
		this.dialog.showModal();
		if (this.selectedPresetId === ACTUAL_DATA_PRESET_ID) this.presetName.focus();
	}

	private selectPresetFromEvent(event: Event): void {
		const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-preset-id]');
		if (button?.dataset.presetId) this.selectDataPresetRecord(button.dataset.presetId);
	}

	private selectDataPresetRecord(id: string): void {
		const actualData = this.currentRepeatDataFromSnapshot(this.actualSnapshot);
		const entry = dataPresetManagerEntries(actualData, loadUserDataPresets(this.dependencies.storage), this.examplesSelect.value || null, this.dependencies.selectedOperation())
			.find((candidate) => candidate.id === id);
		if (!entry) return;
		this.selectedPresetId = id;
		this.editingPresetId = entry.kind === 'saved' ? id : null;
		this.selectedSnapshot = entry.kind === 'actual'
			? { ...this.actualSnapshot }
			: { dataJson: JSON.stringify(entry.record.data, null, 2), callback: entry.record.callback };
		this.editorData.value = this.selectedSnapshot.dataJson;
		this.editorProjection.value = this.selectedSnapshot.callback;
		this.presetName.value = entry.kind === 'saved' ? this.dataPresetRecordName(entry.record) : '';
		this.presetName.placeholder = t('dataPresetUndefined', this.dependencies.language());
		this.loadButton.disabled = false;
		this.deleteButton.disabled = entry.kind !== 'saved';
		this.overwrite.checked = false;
		(this.overwrite.closest('label') as HTMLElement).hidden = true;
		this.confirmButton.textContent = t(entry.kind === 'saved' ? 'updateDataPreset' : 'saveDataPreset', this.dependencies.language());
		this.confirmButton.classList.toggle('ghost', true);
		for (const button of Array.from(this.presetList.querySelectorAll<HTMLButtonElement>('button'))) {
			const selected = button.dataset.presetId === id;
			button.classList.toggle('is-selected', selected);
			button.setAttribute('aria-selected', String(selected));
		}
		this.syncDataEditors();
	}

	private syncDataEditors(): void {
		this.dependencies.syncHighlight(this.editorData, this.editorDataHighlight, highlightJson);
		const runtime = this.runtimeSelect.value;
		this.dependencies.syncHighlight(this.editorProjection, this.editorProjectionHighlight, (source) => highlightProjection(source, runtime));
	}

	private dataPresetRecordName(preset: DataPreset): string {
		return preset.name[this.dependencies.language()] || preset.name.en;
	}

	private currentRepeatDataFromSnapshot(snapshot: DataSnapshot): Omit<DataPreset, 'id' | 'builtin' | 'name'> {
		let data: unknown[] = [];
		try {
			const parsed = JSON.parse(snapshot.dataJson);
			if (Array.isArray(parsed)) data = parsed;
		} catch {}
		return { data, callback: snapshot.callback };
	}

	private loadManagedData(): void {
		const data = this.currentManagedData();
		if (!data) {
			this.transferStatus.textContent = t('repeatBadData', this.dependencies.language());
			return;
		}
		this.repeatData.value = this.editorData.value;
		this.repeatProjection.value = this.editorProjection.value;
		this.markActualDataCustom();
		this.dependencies.scheduleProjectionValidation();
		this.dialog.close();
	}

	private deletePreset(): void {
		if (!this.editingPresetId) return;
		deleteUserDataPreset(this.dependencies.storage, this.editingPresetId);
		this.selectedPresetId = ACTUAL_DATA_PRESET_ID;
		this.fillDataPresets();
		this.renderDataPresetManager();
		this.transferStatus.textContent = t('dataDeleted', this.dependencies.language());
	}

	private savePreset(): void {
		const name = this.presetName.value.trim();
		if (!name) {
			this.presetName.focus();
			return;
		}
		const lang = this.dependencies.language();
		if (normalizeRecordName(name) === normalizeRecordName(t('actualEntry', lang))
			|| normalizeRecordName(name) === normalizeRecordName(t('dataPresetUndefined', lang))) {
			this.transferStatus.textContent = t('templateNameActual', lang);
			return;
		}
		const data = this.currentManagedData();
		if (!data) {
			this.transferStatus.textContent = t('repeatBadData', lang);
			return;
		}
		const fields = {
			name: { en: name, es: name },
			data,
			callback: this.editorProjection.value,
			suggestedFor: this.examplesSelect.value ? [this.examplesSelect.value] : undefined,
		};
		try {
			const saved = this.editingPresetId
				? updateUserDataPreset(this.dependencies.storage, this.editingPresetId, fields)
				: saveUserDataPreset(this.dependencies.storage, fields, { overwrite: this.overwrite.checked });
			if (!saved) throw new Error('Data preset is no longer available');
			this.fillDataPresets();
			this.dialog.close();
			this.dependencies.setStatus('dataPresetSaved', 'ok', `: ${name}`);
		} catch (error) {
			if (error instanceof DuplicateRecordNameError) {
				this.transferStatus.textContent = t('dataNameExists', lang);
				(this.overwrite.closest('label') as HTMLElement).hidden = false;
			} else {
				this.transferStatus.textContent = String((error as Error).message ?? error);
			}
		}
	}

	private exportPresets(): void {
		const archive = JSON.parse(exportUserDataPresets(this.dependencies.storage)) as { presets: { data: unknown[] }[] } & Record<string, unknown>;
		archive.presets = archive.presets.map((preset) => ({
			...preset,
			data: resolveMediaReferences(preset.data, this.assets) as unknown[],
		}));
		archive.media = JSON.parse(this.mediaArchive);
		this.dependencies.downloadSource(JSON.stringify(archive, null, 2), 'yampdf-data-presets.json', 'application/json');
		this.transferStatus.textContent = t('dataPresetsExported', this.dependencies.language());
	}

	private async importPresets(): Promise<void> {
		const file = this.importFile.files?.[0];
		if (!file) return;
		try {
			const source = await file.text();
			const records = parseDataPresetArchive(source);
			const actual = records[0];
			if (!actual) throw new Error('No valid YamPdf data presets found');
			const result = importUserDataPresets(this.dependencies.storage, source, { overwrite: this.overwrite.checked });
			this.repeatData.value = JSON.stringify(actual.data, null, 2);
			this.repeatProjection.value = actual.callback;
			this.markActualDataCustom();
			this.fillDataPresets();
			this.renderDataSummary();
			this.dialog.close();
			this.dependencies.scheduleProjectionValidation();
			this.dependencies.setStatus('dataImported', 'ok', `: ${result.imported}`);
		} catch {
			this.transferStatus.textContent = t('dataImportInvalid', this.dependencies.language());
		}
		this.importFile.value = '';
	}

	private async importMedia(files: readonly File[]): Promise<void> {
		if (!files.length || this.importingMedia) return;
		this.importingMedia = true;
		this.mediaFile.disabled = true;
		let added = 0;
		let duplicates = 0;
		let rejected = 0;
		let full = 0;
		try {
			await this.restoreStoredMedia();
			const priorAssets = this.assets;
			const candidates: MediaAsset[] = [];
			let retainedBytes = priorAssets.reduce((total, asset) => total + asset.size, 0);
			for (const file of files) {
				try {
					const asset = await importLocalImage(file);
					if (priorAssets.some(({ id }) => id === asset.id) || candidates.some(({ id }) => id === asset.id)) {
						duplicates++;
						continue;
					}
					if (retainedBytes + asset.size > MAX_MEDIA_ARCHIVE_BYTES) {
						full++;
						continue;
					}
					candidates.push(asset);
					retainedBytes += asset.size;
				} catch {
					rejected++;
				}
			}
			if (this.assets !== priorAssets) {
				this.mediaStatus.textContent = t('mediaWorkspaceChanged', this.dependencies.language());
				return;
			}
			let persisted = true;
			try {
				const result = await this.withMediaArchiveLock(async () => {
					if (this.assets !== priorAssets) return { workspaceChanged: true } as const;
					let merged = await this.readStoredMedia();
					// Use the latest persisted aliases first, then retain this page's
					// assets that another tab has not persisted yet.
					for (const asset of priorAssets) merged = addMediaAsset(merged, asset);
					let nextAdded = 0;
					let nextDuplicates = 0;
					let nextFull = 0;
					for (const asset of candidates) {
						try {
							const next = addMediaAsset(merged, asset);
							if (next === merged) nextDuplicates++;
							else {
								merged = next;
								nextAdded++;
							}
						} catch {
							nextFull++;
						}
					}
					if (this.assets !== priorAssets) return { workspaceChanged: true } as const;
					const changed = merged.length !== priorAssets.length || merged.some((asset, index) => {
						const current = priorAssets[index];
						return !current
							|| current.id !== asset.id
							|| current.name !== asset.name
							|| current.alias !== asset.alias
							|| current.mimeType !== asset.mimeType
							|| current.size !== asset.size
							|| current.dataUrl !== asset.dataUrl;
					});
					if (nextAdded > 0) {
						this.dependencies.storage.set(MEDIA_ARCHIVE_KEY, exportMediaArchive(merged));
					}
					this.assets = merged;
					added = nextAdded;
					duplicates += nextDuplicates;
					full += nextFull;
					if (changed) {
						this.renderMediaAssets();
						this.dependencies.markPreviewDirty();
					}
					return { workspaceChanged: false } as const;
				});
				if (result.workspaceChanged) {
					this.mediaStatus.textContent = t('mediaWorkspaceChanged', this.dependencies.language());
					return;
				}
			} catch {
				persisted = false;
				added = 0;
			}
			if (!persisted) {
				this.mediaStatus.textContent = t('mediaStorageFailed', this.dependencies.language());
			}
			const lang = this.dependencies.language();
			const amounts = [['mediaAdded', added], ['mediaDuplicates', duplicates], ['mediaRejected', rejected], ['mediaFull', full]] as const;
			const status = amounts.filter(([, count]) => count > 0).map(([key, count]) => `${t(key, lang)} (${count})`);
			if (!persisted) status.push(t('mediaStorageFailed', lang));
			this.mediaStatus.textContent = status.join(' · ');
		} finally {
			this.mediaFile.disabled = false;
			this.importingMedia = false;
		}
	}

	private withMediaArchiveLock<T>(action: () => Promise<T>): Promise<T> {
		const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
		// The DOM/Bun lock typings use the callback's raw return type, while the
		// browser API awaits the callback Promise before releasing the lock.
		return locks
			? locks.request<Promise<T>>(MEDIA_ARCHIVE_LOCK, action) as unknown as Promise<T>
			: action();
	}

	private async readStoredMedia(): Promise<readonly MediaAsset[]> {
		const stored = this.dependencies.storage.get(MEDIA_ARCHIVE_KEY);
		return stored ? parseMediaArchive(stored) : [];
	}

	private handlePresetChange(): void {
		if (this.presetSelect.value !== 'custom') this.applyRepeatPreset(this.presetSelect.value);
		else {
			this.markActualDataCustom();
		}
	}

	private dimensionParts(size: unknown): { value: string; unit: string }[] {
		const values = Array.isArray(size) ? size.slice(0, 2) : [];
		return [0, 1].map((index) => {
			const match = typeof values[index] === 'string'
				? /^([0-9]+(?:\.[0-9]+)?)(mm|cm|in|pt)$/.exec(values[index] as string)
				: null;
			return match ? { value: match[1]!, unit: match[2]! } : { value: '', unit: 'mm' };
		});
	}

	private updateDataItem(index: number, update: (record: Record<string, unknown>) => void): void {
		const data = this.currentActualData();
		if (!data) return;
		const current = data[index];
		if (!current || typeof current !== 'object' || Array.isArray(current)) return;
		const record = { ...(current as Record<string, unknown>) };
		update(record);
		data[index] = record;
		this.writeActualData(data);
	}

	private renderDataItemControls(): void {
		const data = this.currentActualData();
		if (!data) {
			this.itemControls.replaceChildren();
			return;
		}
		const lang = this.dependencies.language();
		const rows = data.map((item, index) => {
			const row = document.createElement('div');
			row.className = 'data-item-row data-workspace__item';
			const title = document.createElement('div');
			title.className = 'field data-item-title';
			const titleLabel = document.createElement('span');
			titleLabel.className = 'field-label';
			titleLabel.textContent = `${t('dataItem', lang)} ${index + 1}`;
			const titleValue = document.createElement('strong');
			titleValue.textContent = item && typeof item === 'object' && 'name' in item
				? String((item as { name?: unknown }).name ?? index + 1)
				: String(item ?? index + 1);
			title.append(titleLabel, titleValue);
			row.append(title);
			if (!item || typeof item !== 'object' || Array.isArray(item)) {
				const note = document.createElement('p');
				note.className = 'dialog-copy';
				note.textContent = t('primitiveDataItem', lang);
				row.append(note);
				return row;
			}
			const record = item as Record<string, unknown>;
			const imageField = document.createElement('label');
			imageField.className = 'field';
			const imageLabel = document.createElement('span');
			imageLabel.className = 'field-label';
			imageLabel.textContent = t('dataImage', lang);
			const imageSelect = document.createElement('select');
			const none = document.createElement('option');
			none.value = '';
			none.textContent = t('noImage', lang);
			imageSelect.append(none);
			for (const asset of this.assets) {
				const option = document.createElement('option');
				option.value = asset.id;
				option.textContent = asset.alias;
				imageSelect.append(option);
			}
			imageSelect.value = typeof record.image === 'string' ? record.image : '';
			imageSelect.addEventListener('change', () => {
				const asset = this.assets.find((candidate) => candidate.id === imageSelect.value);
				if (asset) {
					const updated = this.currentActualData();
					if (updated) this.writeActualData(assignMediaAsset(updated, index, 'image', asset));
				} else {
					this.updateDataItem(index, (target) => { delete target.image; });
				}
			});
			imageField.append(imageLabel, imageSelect);
			row.append(imageField);
			const dimensions = this.dimensionParts(record.size);
			const unit = dimensions[0]!.unit === dimensions[1]!.unit ? dimensions[0]!.unit : 'mm';
			const width = document.createElement('input');
			width.type = 'number';
			width.min = '0.1';
			width.step = '0.1';
			width.value = dimensions[0]!.value;
			const height = document.createElement('input');
			height.type = 'number';
			height.min = '0.1';
			height.step = '0.1';
			height.value = dimensions[1]!.value;
			const unitSelect = document.createElement('select');
			for (const value of ['mm', 'cm', 'in', 'pt']) {
				const option = document.createElement('option');
				option.value = value;
				option.textContent = value;
				unitSelect.append(option);
			}
			unitSelect.value = unit;
			const dimensionChange = () => this.updateDataItem(index, (target) => {
				const widthValue = Number(width.value);
				const heightValue = Number(height.value);
				if (widthValue > 0 && heightValue > 0) target.size = [`${width.value}${unitSelect.value}`, `${height.value}${unitSelect.value}`];
				else delete target.size;
			});
			width.addEventListener('change', dimensionChange);
			height.addEventListener('change', dimensionChange);
			unitSelect.addEventListener('change', dimensionChange);
			for (const [labelText, control] of [[t('itemWidth', lang), width], [t('itemHeight', lang), height], [t('itemUnit', lang), unitSelect]] as const) {
				const field = document.createElement('label');
				field.className = 'field';
				const label = document.createElement('span');
				label.className = 'field-label';
				label.textContent = labelText;
				field.append(label, control);
				row.append(field);
			}
			return row;
		});
		this.itemControls.replaceChildren(...rows);
	}
}
