import { ModalActionsComponent } from './modal-actions.component.tsx';

export function DataWorkspaceComponent() {
	return (
		<section className="foldout data-foldout data-projections-panel is-open">
			<div className="foldout-head projection-head">
				<div className="projection-title"><span className="field-icon" data-ui-icon="template-save" aria-hidden="true" /><span data-i18n="dataSection">Data & Projections</span></div>
			</div>
			<div id="dataFoldoutContent" className="foldout-content projection-content">
				<div className="foldout-inner data-body">
					<div id="dataFields">
						<div className="data-selector-row">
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
						<p id="dataPresetSummary" className="repeat-hint" />
						<div className="data-preset-preview" aria-labelledby="dataPresetPreviewLabel">
							<span id="dataPresetPreviewLabel" className="field-label" data-i18n="dataPresetPreview">Preset preview</span>
							<pre id="dataPresetPreview" tabIndex={0} />
						</div>
						<label className="field data-runtime-field">
							<span className="field-label" data-i18n="sdkLanguageLabel">Projection runtime</span>
							<select id="sdkLang">
								<optgroup id="sdkBackendGroup" label="Server SDKs"><option value="ts" data-icon-src="/assets/preview/icons/typescript.svg" data-i18n="sdkTypeScriptServer">TypeScript · Server</option><option value="js" data-icon-src="/assets/preview/icons/javascript.svg" data-i18n="sdkJavaScriptServer">JavaScript · Server</option><option value="php" data-icon-src="/assets/preview/icons/php.svg" data-i18n="sdkPhpServer">PHP · Server</option><option value="python" data-icon-src="/assets/preview/icons/python.svg" data-i18n="sdkPythonServer">Python · Server</option><option value="c" data-icon-src="/assets/preview/icons/c.svg" data-i18n="sdkCJob">C · Job/ABI</option></optgroup>
								<optgroup id="sdkBrowserGroup" label="Client / local HTTP preview"><option value="web-ts" data-icon-src="/assets/preview/icons/typescript.svg" data-i18n="sdkTypeScriptClient">TypeScript · Client</option><option value="web-js" data-icon-src="/assets/preview/icons/javascript.svg" data-i18n="sdkJavaScriptClient">JavaScript · Client</option></optgroup>
							</select>
						</label>
						<div className="projection-editors">
							<div className="editor-block projection-editor">
								<div className="editor-label-row"><label htmlFor="repeatData" data-i18n="repeatDataLabel">Data (JSON)</label></div>
								<div className="editor compact"><pre id="repeatDataHl" aria-hidden="true" /><textarea id="repeatData" spellcheck={false} data-i18n-aria-label="repeatDataLabel" aria-label="Data JSON" /><span id="repeatDataErrorMarker" className="editor-error-marker" hidden /></div>
							</div>
							<div className="editor-block projection-editor">
								<div className="editor-label-row"><label htmlFor="repeatTemplate" data-i18n="repeatTemplateLabel">Projection (runtime)</label></div>
								<div className="editor compact"><pre id="repeatTemplateHl" aria-hidden="true" /><textarea id="repeatTemplate" spellcheck={false} data-i18n-aria-label="repeatTemplateLabel" aria-label="Projection" /><span id="repeatTemplateErrorMarker" className="editor-error-marker" hidden /></div>
							</div>
						</div>
						<div className="projection-run-row">
							<p id="projectionValidation" className="projection-validation" role="status" aria-live="polite" data-i18n="projectionValidationPending">Waiting for valid projection data.</p>
							<button id="runProjection" className="mini icon-text-btn" data-i18n-title="runProjection" title="Run server projection" type="button" hidden><span className="button-icon" data-ui-icon="refresh" /><span data-i18n="runProjection">Run server projection</span></button>
						</div>
						<section className="media-manager" aria-labelledby="mediaManagerTitle">
							<div className="media-manager-head"><div><h3 id="mediaManagerTitle" data-i18n="mediaManager">Local images</h3></div><label className="file-button"><span data-i18n="importImages">Import images</span><input id="mediaFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple /></label></div>
							<div id="mediaAssets" className="media-assets" />
						</section>
						<section className="data-items" aria-labelledby="dataItemsTitle">
							<h3 id="dataItemsTitle" data-i18n="dataItemDimensions">Per-item images and dimensions</h3>
							<div id="dataItemControls" className="data-item-controls" />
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
						<div className="editor-block compact-block">
							<div className="editor-label-row"><label htmlFor="dataEditorJson" data-i18n="repeatDataLabel">Data (JSON)</label></div>
							<div className="editor compact"><pre id="dataEditorJsonHl" aria-hidden="true" /><textarea id="dataEditorJson" spellcheck={false} data-i18n-aria-label="repeatDataLabel" aria-label="Data JSON" /><span id="dataEditorJsonErrorMarker" className="editor-error-marker" hidden /></div>
						</div>
						<div className="editor-block compact-block">
							<div className="editor-label-row"><label htmlFor="dataEditorCallback" data-i18n="repeatTemplateLabel">Browser callback (JS)</label></div>
							<div className="editor compact"><pre id="dataEditorCallbackHl" aria-hidden="true" /><textarea id="dataEditorCallback" spellcheck={false} data-i18n-aria-label="repeatTemplateLabel" aria-label="Template JS" /><span id="dataEditorCallbackErrorMarker" className="editor-error-marker" hidden /></div>
						</div>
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
