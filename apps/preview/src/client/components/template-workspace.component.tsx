export function TemplateWorkspaceComponent() {
	return (
		<>
			<h2 data-i18n="templateDialogTitle">Templates</h2>
			<div className="record-manager-layout">
				<aside className="record-list-pane" aria-labelledby="templateLibraryTitle">
					<h3 id="templateLibraryTitle" data-i18n="templateLibrary">Templates</h3>
					<div id="templateList" className="record-list" role="listbox" aria-labelledby="templateLibraryTitle" />
					<p id="templateListEmpty" className="record-list-empty" data-i18n="savedTemplatesEmpty" hidden>No saved templates yet.</p>
				</aside>
				<section className="record-editor-pane">
					<label><span data-i18n="templateNameLabel">Template name</span><input type="text" id="exampleName" maxLength={60} /></label>
					<div className="template-code-summary" aria-live="polite">
						<div><span data-i18n="htmlLabel">HTML</span><strong id="templateHtmlCount">0</strong><pre id="templateHtmlPreview" /></div>
						<div><span data-i18n="styleLabel">Stylesheet</span><strong id="templateStyleCount">0</strong><pre id="templateStylePreview" /></div>
					</div>
					<div className="manager-actions">
						<button id="templateLoad" className="ghost" data-i18n="loadTemplate" type="button">Load into Actual</button>
						<button id="templateDelete" className="ghost danger" data-i18n="deleteTemplate" type="button">Delete</button>
						<label className="checkline compact-check" hidden><input type="checkbox" id="templateOverwrite" /><span data-i18n="templateOverwrite">Overwrite matching name</span></label>
					</div>
				</section>
			</div>
			<p id="templateTransferStatus" className="template-transfer-status" role="status" aria-live="polite" />
			<details className="secondary-tools template-tools">
				<summary data-i18n="templateTools">Import and export</summary>
				<section className="template-transfer" aria-labelledby="templateTransferTitle">
					<h3 id="templateTransferTitle" data-i18n="templateTransferTitle">Move templates</h3>
					<div className="template-transfer-actions">
						<button id="exportTemplates" className="ghost icon-text-btn"><span className="button-icon" data-ui-icon="download" /><span data-i18n="exportTemplates">Export templates</span></button>
						<button id="importTemplates" className="ghost icon-text-btn" type="button"><span className="button-icon" data-ui-icon="upload" /><span data-i18n="importTemplates">Import templates</span></button>
						<input id="importTemplatesFile" type="file" accept="application/json,.json" hidden />
					</div>
				</section>
			</details>
			<div className="row">
				<button id="exampleCancel" className="ghost" data-i18n="cancel">Cancel</button>
				<button id="exampleConfirm" data-i18n="saveTemplateBtn">Save template</button>
			</div>
		</>
	);
}
