import { useState } from 'preact/hooks';
import { DataWorkspaceComponent } from './data-workspace.component.tsx';
import { SdkPanelComponent } from './sdk-panel.component.tsx';

type EditorTab = 'html' | 'styles' | 'data' | 'options' | 'export';
const EDITOR_TABS: EditorTab[] = ['html', 'styles', 'data', 'options', 'export'];
const TAB_IDS: Record<EditorTab, string> = {
	html: 'editorTabHtml',
	styles: 'editorTabStyles',
	data: 'editorTabData',
	options: 'editorTabOptions',
	export: 'editorTabExport',
};

function initialEditorTab(): EditorTab {
	const stored = localStorage.getItem('yampdf-editor-tab');
	if (stored === 'code') return 'html';
	return EDITOR_TABS.includes(stored as EditorTab) ? stored as EditorTab : 'html';
}

export function EditorComponent() {
	const [activeTab, setActiveTab] = useState<EditorTab>(initialEditorTab);
	const selectTab = (tab: EditorTab) => {
		setActiveTab(tab);
		localStorage.setItem('yampdf-editor-tab', tab);
	};
	const navigateTabs = (event: KeyboardEvent) => {
		if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
		event.preventDefault();
		const current = EDITOR_TABS.indexOf(activeTab);
		const nextIndex = event.key === 'Home'
			? 0
			: event.key === 'End'
				? EDITOR_TABS.length - 1
				: (current + (event.key === 'ArrowRight' ? 1 : -1) + EDITOR_TABS.length) % EDITOR_TABS.length;
		const nextTab = EDITOR_TABS[nextIndex]!;
		selectTab(nextTab);
		requestAnimationFrame(() => document.getElementById(TAB_IDS[nextTab])?.focus());
	};
	return (
		<>
			<div className="panel-head editor-panel-head">
				<div className="panel-heading">
					<span className="panel-icon" data-ui-icon="code" aria-hidden="true" />
					<h2 id="editorTitle" data-i18n="editorPanel">Editor</h2>
				</div>
				<div className="editor-tabs" role="tablist" data-i18n-aria-label="editorTabsLabel" aria-label="Editor views" onKeyDown={navigateTabs}>
					<button id="editorTabHtml" type="button" role="tab" data-i18n="editorTabHtml" aria-controls="editorHtmlPanel" aria-selected={activeTab === 'html'} tabIndex={activeTab === 'html' ? 0 : -1} onClick={() => selectTab('html')}>HTML</button>
					<button id="editorTabStyles" type="button" role="tab" data-i18n="editorTabStyles" aria-controls="editorStylesPanel" aria-selected={activeTab === 'styles'} tabIndex={activeTab === 'styles' ? 0 : -1} onClick={() => selectTab('styles')}>Styles</button>
					<button id="editorTabData" type="button" role="tab" data-i18n="editorTabData" aria-controls="editorDataPanel" aria-selected={activeTab === 'data'} tabIndex={activeTab === 'data' ? 0 : -1} onClick={() => selectTab('data')}>Data</button>
					<button id="editorTabOptions" type="button" role="tab" data-i18n="editorTabOptions" aria-controls="editorOptionsPanel" aria-selected={activeTab === 'options'} tabIndex={activeTab === 'options' ? 0 : -1} onClick={() => selectTab('options')}>Options</button>
					<button id="editorTabExport" type="button" role="tab" data-i18n="editorTabExport" aria-controls="editorExportPanel" aria-selected={activeTab === 'export'} tabIndex={activeTab === 'export' ? 0 : -1} onClick={() => selectTab('export')}>Export</button>
				</div>
				<div className="panel-actions editor-header-actions">
					<label className="template-selector-field">
						<span className="template-selector-label" data-i18n="templateSelectorLabel">Template</span>
						<span className="template-selector-shell">
							<select id="examples" data-i18n-aria-label="templateSelectorLabel" aria-label="Template"><option value="" data-i18n="templateUnnamed">Unnamed</option></select>
							<span id="templateDirtyBadge" className="template-dirty-badge" data-i18n-title="templateDirtyTooltip" data-i18n-aria-label="templateDirtyTooltip" title="This template has been modified" aria-label="This template has been modified" hidden>!</span>
						</span>
					</label>
					<button id="render" className="icon-btn primary" data-i18n-title="renderBtn" data-i18n-aria-label="renderBtn" title="Render PDF" aria-label="Render PDF">
						<span className="button-icon" data-ui-icon="refresh" />
						<span className="render-spinner" aria-hidden="true" />
						<span id="renderLabel" className="sr-only" data-i18n="renderBtn">Render PDF</span>
					</button>
				</div>
			</div>
			<div className="editor-panel-body">
				<section id="editorHtmlPanel" className="editor-tab-panel editor-code-panel" role="tabpanel" aria-labelledby="editorTabHtml" hidden={activeTab !== 'html'}>
					<div className="editor-view-toolbar">
						<div className="editor-view-title"><span className="tech-logo technology-icon" data-technology-icon="html" aria-hidden="true" /><span data-i18n="htmlLabel">HTML</span></div>
						<button id="formatHtml" className="mini icon-text-btn" data-i18n-title="formatHtmlTitle" title="Indent & format HTML (Prettier)"><span className="button-icon" data-ui-icon="sparkles" /><span data-i18n="formatBtn">Format</span></button>
					</div>
					<div className="editor"><pre id="htmlHl" aria-hidden="true" /><textarea id="html" spellcheck={false} data-i18n-aria-label="htmlLabel" aria-label="HTML" /></div>
				</section>
				<section id="editorStylesPanel" className="editor-tab-panel editor-code-panel" role="tabpanel" aria-labelledby="editorTabStyles" hidden={activeTab !== 'styles'}>
					<div className="editor-view-toolbar">
						<div className="editor-view-title"><span data-i18n="styleLabel">Stylesheet</span></div>
						<div className="editor-view-actions">
							<label className="style-picker"><span className="sr-only" data-i18n="styleLabel">Stylesheet</span><select id="styleType" data-i18n-aria-label="styleLabel" aria-label="Stylesheet"><option value="css" data-icon-src="/assets/preview/icons/css3.svg">CSS</option><option value="scss" data-icon-src="/assets/preview/icons/sass.svg">SCSS</option><option value="less" data-icon-src="/assets/preview/icons/less.svg">Less</option><option value="sass" data-icon-src="/assets/preview/icons/sass.svg">Sass</option></select></label>
							<button id="formatCss" className="mini icon-text-btn" data-i18n-title="formatCssTitle" title="Format stylesheet (Prettier)"><span className="button-icon" data-ui-icon="sparkles" /><span data-i18n="formatBtn">Format</span></button>
						</div>
					</div>
					<div className="editor"><pre id="cssHl" aria-hidden="true" /><textarea id="css" spellcheck={false} data-i18n-aria-label="styleLabel" aria-label="Stylesheet" /></div>
				</section>
				<section id="editorDataPanel" className="editor-tab-panel data-tab-panel" role="tabpanel" aria-labelledby="editorTabData" hidden={activeTab !== 'data'}>
					<DataWorkspaceComponent />
				</section>
				<section id="editorOptionsPanel" className="editor-tab-panel options-tab-panel" role="tabpanel" aria-labelledby="editorTabOptions" hidden={activeTab !== 'options'}>
					<div className="options-body">
						<section className="template-library-section" aria-labelledby="templateLibraryHeading">
							<div className="template-library-head">
								<div><h3 id="templateLibraryHeading" data-i18n="examplesLabel">Templates</h3><p data-i18n="templateSectionHint">Complete workspace snapshots: HTML, styles, data, projection and options.</p></div>
								<button id="saveExample" className="ghost icon-text-btn" data-i18n-title="saveExampleTitle" title="Save the complete workspace as a template" type="button"><span className="button-icon" data-ui-icon="template-save" /><span data-i18n="saveWorkspaceTemplate">Save template</span></button>
							</div>
							<div id="templateQuickList" className="template-quick-list" role="list" aria-labelledby="templateLibraryHeading" />
						</section>
						<div className="options-grid">
							<label className="field size-field"><span className="field-label" data-i18n="sizeLabel">Page size</span><select id="size"><option value="css">CSS @page</option><option value="A4">A4</option><option value="A5">A5</option><option value="Letter">Letter</option><option value="100x50">100×50 mm</option><option value="custom" data-i18n="sizeCustom">Custom size</option></select></label>
							<label className="toggle-field"><input id="livePreview" type="checkbox" checked /><span className="toggle-track" aria-hidden="true" /><span data-i18n="livePreview">Live preview</span></label>
						</div>
						<div id="customSizeFields" className="custom-size-fields" hidden><label className="field"><span className="field-label" data-i18n="sizeWidth">Width</span><input id="customSizeWidth" type="number" min="0.1" step="0.1" value="100" data-i18n-aria-label="sizeWidth" /></label><label className="field"><span className="field-label" data-i18n="sizeHeight">Height</span><input id="customSizeHeight" type="number" min="0.1" step="0.1" value="50" data-i18n-aria-label="sizeHeight" /></label><label className="field"><span className="field-label" data-i18n="sizeUnit">Unit</span><select id="customSizeUnit"><option value="mm">mm</option><option value="cm">cm</option><option value="in">in</option><option value="pt">pt</option></select></label></div>
						<section className="repeat-options" aria-labelledby="repeatOptionsHeading">
							<div className="repeat-options-head"><h3 id="repeatOptionsHeading" data-i18n="repeatOptionsLabel">Repetition</h3><label className="toggle-field"><input id="repeatEnabled" type="checkbox" /><span className="toggle-track" aria-hidden="true" /><span data-i18n="repeatEnabled">Repeat content</span></label></div>
							<label className="field" id="countField"><span className="field-label" data-i18n="repeatCountLabel">Copies</span><input type="number" id="repeatCount" min="1" max="1000" value="3" /></label>
							<fieldset className="repeat-order-field"><legend data-i18n="repeatOrderLabel">Page order</legend><div className="segmented-control"><label><input id="repeatOrderSequential" name="repeatOrder" type="radio" value="sequential" checked /><span data-i18n="repeatOrderSequential">Whole documents</span></label><label><input id="repeatOrderInterleaved" name="repeatOrder" type="radio" value="interleaved" /><span data-i18n="repeatOrderInterleaved">Interleaved pages</span></label></div></fieldset>
						</section>
					</div>
				</section>
				<section id="editorExportPanel" className="editor-tab-panel export-tab-panel" role="tabpanel" aria-labelledby="editorTabExport" hidden={activeTab !== 'export'}>
					<div className="export-actions" aria-labelledby="exportPanelTitle">
						<h3 id="exportPanelTitle" data-i18n="exportPanel">Export PDF</h3>
						<div className="export-action-row">
							<button id="exportSave" className="icon-text-btn" type="button" disabled><span className="button-icon" data-ui-icon="save" /><span data-i18n="saveBtn">Save PDF</span></button>
							<button id="exportOpen" className="ghost icon-text-btn" type="button" disabled><span className="button-icon" data-ui-icon="external-link" /><span data-i18n="openPdfTitle">Open in browser PDF viewer</span></button>
							<button id="exportDownload" className="ghost icon-text-btn" type="button" disabled><span className="button-icon" data-ui-icon="download" /><span data-i18n="downloadTitle">Download PDF</span></button>
						</div>
					</div>
					<SdkPanelComponent />
				</section>
				<p id="status" className="status" role="status" aria-live="polite" data-i18n="nothingYet">Load an example or write HTML, then Render.</p>
			</div>
		</>
	);
}
