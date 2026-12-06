export function DataWorkspaceComponent() {
	return (
		<section className="foldout data-foldout" data-foldout="">
			<div className="foldout-head">
				<button className="foldout-toggle" type="button" data-foldout-toggle="" aria-expanded="false" aria-controls="dataFoldoutContent">
					<span className="foldout-chevron" aria-hidden="true" />
					<span data-i18n="dataSection">Data</span>
				</button>
			</div>
			<div id="dataFoldoutContent" className="foldout-content" aria-hidden="true">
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
							<button id="manageData" className="ghost icon-text-btn" data-i18n="manageData" type="button">Manage data</button>
						</div>
						<p id="dataPresetSummary" className="repeat-hint" />
						<pre id="repeatDataHl" hidden aria-hidden="true" />
						<pre id="repeatTemplateHl" hidden aria-hidden="true" />
						<textarea id="repeatData" hidden spellcheck={false} />
						<textarea id="repeatTemplate" hidden spellcheck={false} />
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
							<div className="editor compact"><pre id="dataEditorJsonHl" aria-hidden="true" /><textarea id="dataEditorJson" spellcheck={false} data-i18n-aria-label="repeatDataLabel" aria-label="Data JSON" /></div>
						</div>
						<div className="editor-block compact-block">
							<div className="editor-label-row"><label htmlFor="dataEditorCallback" data-i18n="repeatTemplateLabel">Browser callback (JS)</label></div>
							<div className="editor compact"><pre id="dataEditorCallbackHl" aria-hidden="true" /><textarea id="dataEditorCallback" spellcheck={false} data-i18n-aria-label="repeatTemplateLabel" aria-label="Template JS" /></div>
						</div>
					</div>
					<details className="secondary-tools advanced-data-tools">
						<summary data-i18n="mediaAndSizes">Images and item sizes</summary>
						<section className="media-manager" aria-labelledby="mediaManagerTitle">
							<div className="media-manager-head"><div><h3 id="mediaManagerTitle" data-i18n="mediaManager">Local images</h3></div><label className="file-button"><span data-i18n="importImages">Import images</span><input id="mediaFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple /></label></div>
							<div id="mediaAssets" className="media-assets" />
						</section>
						<section className="data-items" aria-labelledby="dataItemsTitle">
							<h3 id="dataItemsTitle" data-i18n="dataItemDimensions">Per-item image and dimensions</h3>
							<div id="dataItemControls" className="data-item-controls" />
						</section>
					</details>
					<div className="manager-actions">
						<button id="dataLoad" data-i18n="applyDataActual" type="button">Apply to Actual</button>
						<button id="dataDelete" className="ghost danger" data-i18n="deleteDataPreset" type="button">Delete</button>
						<label className="checkline compact-check" hidden><input type="checkbox" id="dataOverwrite" /><span data-i18n="dataOverwrite">Overwrite matching name</span></label>
					</div>
				</section>
			</div>
			<p id="dataTransferStatus" className="template-transfer-status" role="status" aria-live="polite" />
			<details className="secondary-tools data-transfer-tools">
				<summary data-i18n="dataTools">Import and export</summary>
				<section className="template-transfer" aria-labelledby="dataTransferTitle">
					<h3 id="dataTransferTitle" data-i18n="dataTransferTitle">Move data presets</h3>
					<div className="template-transfer-actions">
						<button id="exportDataPresets" className="ghost icon-text-btn"><span className="button-icon" data-ui-icon="download" /><span data-i18n="exportDataPresets">Export data presets</span></button>
						<button id="importDataPresets" className="ghost icon-text-btn" type="button"><span className="button-icon" data-ui-icon="upload" /><span data-i18n="importDataPresets">Import data presets</span></button>
						<input id="importDataPresetsFile" type="file" accept="application/json,.json" hidden />
					</div>
				</section>
			</details>
			<div className="row">
				<button id="dataCancel" className="ghost" data-i18n="cancel">Cancel</button>
				<button id="dataConfirm" className="ghost" data-i18n="saveDataPreset">Save data preset</button>
			</div>
		</>
	);
}
