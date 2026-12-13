import { ModalActionsComponent } from './modal-actions.component.tsx';
import { CopyCodeControlComponent } from './copy-code-control.component.tsx';

export function TemplateLibraryWorkspace() {
	return (
		<section className="template-library-workspace template-library" aria-labelledby="templateLibraryHeading">
			<div id="templateOperationGroups" className="template-operations" role="group" data-i18n-aria-label="operationGroupsLabel" aria-label="Available operations" />
			<div id="templateRenderWorkspace" className="template-library__render-workspace">
				<div className="template-library-head template-library__head">
					<div><h3 id="templateLibraryHeading" data-i18n="examplesLabel">Templates</h3><p data-i18n="templateSectionHint">Complete workspace snapshots: HTML, styles, data, projection and options.</p></div>
					<button id="saveExample" className="ghost icon-text-btn" data-i18n-title="manageTemplates" title="Manage templates" type="button"><span className="button-icon" data-ui-icon="template-save" /><span data-i18n="manageTemplates">Manage templates</span></button>
				</div>
				<div className="template-library__search">
					<label htmlFor="templateQuickSearch" data-i18n="templateSearch">Search templates</label>
					<div className="template-library__search-controls">
						<input id="templateQuickSearch" type="search" aria-controls="templateQuickList" />
						<button id="templateQuickSearchClear" className="ghost" data-i18n="templateSearchClear" type="button" disabled>Clear</button>
					</div>
				</div>
				<p id="templateQuickEmpty" className="template-library__empty" role="status" aria-live="polite" data-i18n="templateSearchEmpty" hidden>No templates match your search.</p>
				<div id="templateQuickList" className="template-quick-list template-library__list" role="list" aria-labelledby="templateLibraryHeading" />
			</div>
			<section id="templateTransportWorkspace" className="template-library__transport" hidden aria-labelledby="templateTransportHeading">
				<div className="template-library__transport-copy">
					<h3 id="templateTransportHeading" data-i18n="templateTransportTitle">PDF operation</h3>
					<strong id="templateOperationTitle" className="template-library__operation-title" />
					<p id="templateOperationDescription" className="template-library__operation-description" />
					<p className="template-library__operation-help" data-i18n="templateNoSourceHelp">This operation works with PDF inputs or transport data. Page templates remain unchanged.</p>
				</div>
				<dl className="template-library__operation-meta">
					<div><dt data-i18n="templateOperationGroupLabel">Capability group</dt><dd id="templateOperationGroup" /></div>
					<div><dt data-i18n="templateOperationSourceLabel">Capability source</dt><dd id="templateOperationSource" /></div>
					<div><dt data-i18n="templateOperationInputsLabel">Required inputs</dt><dd id="templateOperationInputs" /></div>
				</dl>
				<button id="templateOpenMergeDialog" className="btn template-library__transport-action" data-i18n="templateOpenMerge" type="button" hidden>Open PDF merge</button>
				<section id="operationSdkExample" className="template-library__example" aria-labelledby="operationSdkExampleTitle" hidden>
					<div className="template-library__example-toolbar">
						<div><h4 id="operationSdkExampleTitle" data-i18n="mergePdfExampleTitle">Local SDK example</h4>
							<p data-i18n="operationSdkExampleHint">Put the example PDFs next to the script or replace their paths.</p></div>
						<label><span data-i18n="mergePdfExampleLanguage">Language</span><select id="operationSdkExampleLanguage" /></label>
						<CopyCodeControlComponent id="copyOperationSdkExample" statusId="copyOperationSdkExampleStatus" />
					</div>
					<pre className="template-library__example-source"><code id="operationSdkExampleSource" /></pre>
				</section>
			</section>
		</section>
	);
}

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
					<div className="template-code-summary">
						<div><div className="template-code-summary__head"><span data-i18n="htmlLabel">HTML</span><strong id="templateHtmlCount">0</strong><CopyCodeControlComponent id="copyTemplateHtml" statusId="copyTemplateHtmlStatus" /></div><pre id="templateHtmlPreview" /></div>
						<div><div className="template-code-summary__head"><span data-i18n="styleLabel">Stylesheet</span><strong id="templateStyleCount">0</strong><CopyCodeControlComponent id="copyTemplateStyles" statusId="copyTemplateStylesStatus" /></div><pre id="templateStylePreview" /></div>
						<div className="template-data-summary">
							<div className="template-data-head"><span data-i18n="dataSection">Data & Projections</span><strong id="templateDataCount">0</strong><small id="templateRuntimeLabel">web-ts · off</small></div>
							<div className="template-projection-grid">
								<div><div className="template-code-summary__head"><span data-i18n="repeatDataLabel">Data (JSON)</span><CopyCodeControlComponent id="copyTemplateData" statusId="copyTemplateDataStatus" /></div><pre id="templateDataPreview" /></div>
								<div><div className="template-code-summary__head"><span data-i18n="repeatTemplateLabel">Projection</span><CopyCodeControlComponent id="copyTemplateProjection" statusId="copyTemplateProjectionStatus" /></div><pre id="templateProjectionPreview" /></div>
							</div>
						</div>
					</div>
					<div className="manager-actions">
						<button id="templateLoad" className="ghost" data-i18n="loadTemplate" type="button">Load into Actual</button>
						<button id="templateDelete" className="ghost danger" data-i18n="deleteTemplate" type="button">Delete</button>
						<label className="checkline compact-check" hidden><input type="checkbox" id="templateOverwrite" /><span data-i18n="templateOverwrite">Overwrite matching name</span></label>
					</div>
				</section>
			</div>
			<p id="templateTransferStatus" className="template-transfer-status" role="status" aria-live="polite" />
			<ModalActionsComponent
				cancelId="exampleCancel"
				confirmId="exampleConfirm"
				cancelLabelKey="cancel"
				confirmLabelKey="saveTemplateBtn"
				cancelText="Cancel"
				confirmText="Save template"
				leftActions={
					<>
						<button id="exportTemplates" className="ghost icon-text-btn"><span className="button-icon" data-ui-icon="download" /><span data-i18n="exportTemplates">Export templates</span></button>
						<button id="importTemplates" className="ghost icon-text-btn" type="button"><span className="button-icon" data-ui-icon="upload" /><span data-i18n="importTemplates">Import templates</span></button>
						<input id="importTemplatesFile" type="file" accept="application/json,.json" hidden />
					</>
				}
			/>
		</>
	);
}
