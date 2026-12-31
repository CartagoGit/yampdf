import { MAX_MEDIA_ARCHIVE_BYTES, MEDIA_IMAGE_TYPES } from '../media.ui.ts';
import { ModalActionsComponent } from './modal-actions.component.tsx';
import { CopyCodeControlComponent } from './copy-code-control.component.tsx';
import type { StringKey } from '../i18n.ui.ts';

export function DataWorkspaceComponent() {
	return (
		<section className="foldout data-foldout data-projections-panel data-workspace is-open">
			<div className="foldout-head projection-head data-workspace__header">
				<div className="projection-title data-workspace__title"><span className="field-icon" data-ui-icon="template-save" aria-hidden="true" /><span data-i18n="dataSection">Data & Projections</span></div>
			</div>
			<div id="dataFoldoutContent" className="foldout-content projection-content data-workspace__content">
				<div className="foldout-inner data-body data-workspace__body">
					<div id="dataFields">
						<div className="data-selector-row data-workspace__selector">
							<label className="field preset-field">
								<span className="field-label" data-i18n="repeatPreset">Data + callback preset</span>
								<select id="repeatPreset">
									<option value="custom" data-i18n="repeatPresetCustom">Custom</option>
									<option value="product-label" data-i18n="presetProductLabel">Product labels</option>
									<option value="invoice-line" data-i18n="presetInvoiceLine">Invoice lines</option>
									<option value="catalog-card" data-i18n="presetCatalogCard">Catalog cards</option>
									<option value="event-badge" data-i18n="presetEventBadge">Event badges</option>
									<option value="document-section" data-i18n="presetDocumentSection">Document sections</option>
								</select>
							</label>
							<button id="manageData" className="icon-btn" data-i18n-title="manageData" data-i18n-aria-label="manageData" title="Manage data" aria-label="Manage data" type="button"><span className="button-icon" data-ui-icon="template-save" /></button>
						</div>
						<p id="dataPresetOperationNotice" className="data-workspace__operation-notice" role="status" aria-live="polite" hidden />
						<p id="dataPresetSummary" className="repeat-hint" />
						<section className="data-variant-preview" aria-labelledby="dataVariantPreviewTitle">
							<h3 id="dataVariantPreviewTitle" className="sr-only" data-i18n="dataVariantPreviewTitle">Registry row preview</h3>
							<label className="field data-variant-preview__row">
								<span className="field-label" data-i18n="dataVariantRowLabel">Preview one data row</span>
								<select id="dataVariantRow" aria-describedby="dataVariantRowStatus">
									<option value="">All rows</option>
								</select>
							</label>
							<div id="dataVariantRowJump" className="data-variant-preview__jump" hidden>
								<label className="field">
									<span className="field-label" data-i18n="dataVariantRowNumber">Row number</span>
									<input id="dataVariantRowNumber" type="number" min="1" step="1" inputMode="numeric" aria-describedby="dataVariantRowStatus" />
								</label>
							</div>
							<button id="clearDataVariantRow" className="ghost mini data-variant-preview__clear" hidden type="button" data-i18n="dataVariantRowClear">Clear row selection</button>
							<p id="dataVariantRowStatus" className="data-variant-preview__status" role="status" aria-live="polite" data-i18n="dataVariantPreviewHint">Choose a row to apply its trusted registry projection to the local preview and final output.</p>
							<p className="data-variant-preview__trust" data-i18n="dataVariantTrustNote">This uses the bundled registry projection locally. Custom callbacks in other languages run through the SDK or CLI.</p>
							<div className="data-variant-preview__html" aria-labelledby="dataVariantHtmlLabel">
								<div className="data-workspace__preset-head"><span id="dataVariantHtmlLabel" className="field-label" data-i18n="dataVariantProjectedHtml">Projected HTML</span><CopyCodeControlComponent id="copyDataVariantHtml" statusId="copyDataVariantHtmlStatus" /></div>
								<pre id="dataVariantProjectedHtml" tabIndex={0} />
							</div>
						</section>
						<div className="data-preset-preview data-workspace__preset" aria-labelledby="dataPresetPreviewLabel">
							<div className="data-workspace__preset-head"><span id="dataPresetPreviewLabel" className="field-label" data-i18n="dataPresetPreview">Preset preview</span><CopyCodeControlComponent id="copyDataPresetPreview" statusId="copyDataPresetPreviewStatus" /></div>
							<pre id="dataPresetPreview" tabIndex={0} />
						</div>
						<label className="field data-runtime-field data-workspace__runtime">
							<span className="field-label" data-i18n="sdkLanguageLabel">Projection runtime</span>
							<select id="sdkLang" disabled>
								<optgroup id="sdkBackendGroup" label="Server SDKs" />
								<optgroup id="sdkBrowserGroup" label="Client / local HTTP preview" />
							</select>
						</label>
						<div className="projection-editors data-workspace__editors">
							<div className="editor-block projection-editor data-workspace__editor">
								<div className="editor-label-row"><label htmlFor="repeatData" data-i18n="repeatDataLabel">Data (JSON)</label><CopyCodeControlComponent id="copyRepeatData" statusId="copyRepeatDataStatus" /></div>
								<div className="editor compact"><pre id="repeatDataHl" aria-hidden="true" /><textarea id="repeatData" spellcheck={false} data-i18n-aria-label="repeatDataLabel" aria-label="Data JSON" /><span id="repeatDataErrorMarker" className="editor-error-marker" hidden /></div>
							</div>
							<div className="editor-block projection-editor data-workspace__editor">
								<div className="editor-label-row"><label htmlFor="repeatTemplate" data-i18n="repeatTemplateLabel">Projection (runtime)</label><div className="editor-label-actions"><ProjectionSuggestionsControl id="repeatSuggestion" /><CopyCodeControlComponent id="copyRepeatProjection" statusId="copyRepeatProjectionStatus" /></div></div>
								<div className="editor compact"><pre id="repeatTemplateHl" aria-hidden="true" /><textarea id="repeatTemplate" spellcheck={false} data-i18n-aria-label="repeatTemplateLabel" aria-label="Projection" /><span id="repeatTemplateErrorMarker" className="editor-error-marker" hidden /></div>
							</div>
						</div>
						<div className="projection-run-row data-workspace__run">
							<p id="projectionValidation" className="projection-validation data-workspace__validation" role="status" aria-live="polite" data-i18n="projectionValidationPending">Waiting for valid projection data.</p>
							<button id="runProjection" className="mini icon-text-btn" data-i18n-title="runProjection" title="Run server projection" type="button" hidden><span className="button-icon" data-ui-icon="refresh" /><span data-i18n="runProjection">Run server projection</span></button>
						</div>
						<section className="media-manager data-workspace__media" aria-labelledby="mediaManagerTitle">
							<div id="mediaDropZone" className="data-workspace__media-upload">
								<div className="data-workspace__media-head">
									<h3 id="mediaManagerTitle" data-i18n="mediaManager">Local images</h3>
									<label className="file-button">
										<span data-i18n="importImages">Add images</span>
										<input id="mediaFile" type="file" accept={MEDIA_IMAGE_TYPES.join(',')} multiple aria-describedby="mediaHelp mediaCapacity" />
									</label>
								</div>
								<p id="mediaHelp" className="dialog-copy" data-i18n="mediaManagerHelp">Drop PNG, JPEG, WebP or GIF here, then select an image for a data item.</p>
								<progress id="mediaCapacity" value={0} max={MAX_MEDIA_ARCHIVE_BYTES} data-i18n-aria-label="mediaCapacity" aria-label="Image storage used" />
								<p id="mediaStatus" className="data-workspace__media-status" role="status" aria-live="polite" />
							</div>
							<div id="mediaAssets" className="media-assets data-workspace__assets" />
						</section>
						<section className="data-items data-workspace__items" aria-labelledby="dataItemsTitle">
							<h3 id="dataItemsTitle" data-i18n="dataItemDimensions">Per-item images and dimensions</h3>
							<div id="dataItemControls" className="data-item-controls data-workspace__item-controls" />
						</section>
					</div>
				</div>
			</div>
		</section>
	);
}

export function DataPresetDialog() {
	return (
		<>
			<h2 data-i18n="dataDialogTitle">Data preset manager</h2>
			<div className="record-manager-layout data-manager-layout">
				<aside className="record-list-pane" aria-labelledby="dataLibraryTitle">
					<h3 id="dataLibraryTitle" data-i18n="dataLibrary">Data presets</h3>
					<div id="dataPresetList" className="record-list" role="listbox" aria-labelledby="dataLibraryTitle" />
					<p id="dataPresetListEmpty" className="record-list-empty" data-i18n="savedDataEmpty" hidden>No saved data presets yet.</p>
				</aside>
				<section className="record-editor-pane data-editor-pane">
					<label><span data-i18n="dataPresetName">Data preset name</span><input type="text" id="dataPresetName" maxLength={60} /></label>
					<div className="data-editor-grid">
						<PresetEditorComponent id="dataEditorJson" label="Data (JSON)" labelKey="repeatDataLabel" copyId="copyManagedData" expandId="expandManagedData" />
						<PresetEditorComponent id="dataEditorCallback" label="Projection (runtime)" labelKey="repeatTemplateLabel" copyId="copyManagedProjection" expandId="expandManagedProjection" />
					</div>
					<div className="manager-actions">
						<button id="dataLoad" data-i18n="applyDataActual" type="button">Apply to Actual</button>
						<button id="dataDelete" className="ghost danger" data-i18n="deleteDataPreset" type="button">Delete</button>
						<label className="checkline compact-check" hidden><input type="checkbox" id="dataOverwrite" /><span data-i18n="dataOverwrite">Overwrite matching name</span></label>
					</div>
				</section>
			</div>
			<p id="dataTransferStatus" className="template-transfer-status" role="status" aria-live="polite" />
			<ModalActionsComponent
				cancelId="dataCancel"
				confirmId="dataConfirm"
				cancelLabelKey="cancel"
				confirmLabelKey="saveDataPreset"
				cancelText="Cancel"
				confirmText="Save data preset"
				leftActions={
					<>
						<button id="exportDataPresets" className="ghost icon-text-btn"><span className="button-icon" data-ui-icon="download" /><span data-i18n="exportDataPresets">Export data presets</span></button>
						<button id="importDataPresets" className="ghost icon-text-btn" type="button"><span className="button-icon" data-ui-icon="upload" /><span data-i18n="importDataPresets">Import data presets</span></button>
						<input id="importDataPresetsFile" type="file" accept="application/json,.json" hidden />
					</>
				}
			/>
		</>
	);
}


function PresetEditorComponent({ id, label, labelKey, copyId, expandId }: {
	id: string;
	label: string;
	labelKey: StringKey;
	copyId: string;
	expandId: string;
}) {
	return (
		<div className="editor-block compact-block">
			<div className="editor-label-row">
				<label htmlFor={id} data-i18n={labelKey}>{label}</label>
				<div className="editor-label-actions">
					{id === 'dataEditorCallback' && <ProjectionSuggestionsControl id="managedSuggestion" />}
				<CopyCodeControlComponent id={copyId} statusId={`${copyId}Status`} />
					<button id={expandId} className="mini icon-text-btn" type="button" aria-controls={id} aria-expanded={false}>
						<span className="button-icon" data-ui-icon="fullscreen" aria-hidden="true" />
						<span data-i18n="expandEditor">Enlarge editor</span>
					</button>
				</div>
			</div>
			<div className="editor compact">
				<pre id={`${id}Hl`} aria-hidden="true" />
				<textarea id={id} spellcheck={false} />
				<span id={`${id}ErrorMarker`} className="editor-error-marker" hidden />
			</div>
		</div>
	);
}

function ProjectionSuggestionsControl({ id }: { id: string }) {
	return (
		<div id={id} className="capability-completion" hidden>
			<button id={`${id}Trigger`} className="mini" type="button" aria-expanded={false} aria-controls={`${id}List`} data-i18n="callbackSuggestions">Suggestions</button>
			<div id={`${id}List`} className="capability-completion__list" data-i18n-aria-label="callbackSuggestions" hidden />
		</div>
	);
}
