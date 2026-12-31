import { useState } from 'preact/hooks';
import { DataWorkspaceComponent } from './data-workspace.component.tsx';
import { SummaryWorkspaceComponent } from './summary-workspace.component.tsx';
import { TemplateLibraryWorkspace } from './template-workspace.component.tsx';
import { OperationFieldsComponent, OperationWorkspaceComponent } from '../operation-workspace.ui.ts';
import { ImageOptimizationComponent } from './image-optimization.component.tsx';
import { CopyCodeControlComponent } from './copy-code-control.component.tsx';
import { WorkspaceJump } from './workspace-jump.component.tsx';
import { previewLanguageIcon } from '../icons.ui.ts';
import { MAX_PREVIEW_REPEAT_COUNT } from '../document-state.model.ts';
import { AppActionButton, AppActionLink } from '../../../../../libs/app-shell/app-action.component.tsx';

type EditorTab = 'html' | 'styles' | 'data' | 'templates' | 'options' | 'summary';
const EDITOR_TABS: EditorTab[] = ['html', 'styles', 'data', 'templates', 'options', 'summary'];
const TAB_IDS: Record<EditorTab, string> = {
	html: 'editorTabHtml',
	styles: 'editorTabStyles',
	data: 'editorTabData',
	templates: 'editorTabTemplates',
	options: 'editorTabOptions',
	summary: 'editorTabSummary',
};

function GuideLink({ section }: { section: 'data' | 'code' }) {
	return <AppActionLink data-preview-guide={section} data-i18n={section === 'data' ? 'guideData' : 'guideCode'}
		target="_blank" rel="noopener">{section === 'data' ? 'Data guide' : 'Code guide'}</AppActionLink>;
}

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
				<div className="panel-heading editor-panel-head__heading">
					<span className="panel-icon" data-ui-icon="code" aria-hidden="true" />
					<h2 id="editorTitle" data-i18n="editorPanel" tabIndex={-1}>Editor</h2>
					<WorkspaceJump destination="result" />
				</div>
				<div className="panel-actions editor-header-actions editor-panel-head__actions">
					<OperationWorkspaceComponent />
					<label className="template-selector-field">
						<span className="template-selector-label" data-i18n="templateSelectorLabel">Starting template</span>
						<span className="template-selector-shell">
							<select id="examples" data-i18n-aria-label="templateSelectorLabel" aria-label="Starting template"><option value="" data-i18n="templateUnnamed">Empty</option></select>
							<span id="templateDirtyBadge" className="template-dirty-badge" data-i18n-title="templateDirtyTooltip" data-i18n-aria-label="templateDirtyTooltip" title="This template has been modified" aria-label="This template has been modified" hidden>!</span>
						</span>
					</label>
					<AppActionButton id="render" className="icon-btn primary" data-i18n-title="renderBtn" data-i18n-aria-label="renderBtn" title="Render final PDF" aria-label="Render final PDF">
						<span className="button-icon" data-ui-icon="refresh" />
						<span className="render-spinner" aria-hidden="true" />
						<span id="renderLabel" className="sr-only" data-i18n="renderBtn">Render final PDF</span>
					</AppActionButton>
				</div>
				<div className="editor-tabs editor-panel-head__tabs" role="tablist" data-i18n-aria-label="editorTabsLabel" aria-label="Editor views" onKeyDown={navigateTabs}>
					<div className="editor-tabs-group" style={{ display: 'flex', flex: '0 0 auto' }}>
						<button id="editorTabHtml" type="button" role="tab" data-i18n="editorTabHtml" aria-controls="editorHtmlPanel" aria-selected={activeTab === 'html'} tabIndex={activeTab === 'html' ? 0 : -1} onClick={() => selectTab('html')}>HTML</button>
						<button id="editorTabStyles" type="button" role="tab" data-i18n="editorTabStyles" aria-controls="editorStylesPanel" aria-selected={activeTab === 'styles'} tabIndex={activeTab === 'styles' ? 0 : -1} onClick={() => selectTab('styles')}>Styles</button>
						<button id="editorTabData" type="button" role="tab" data-i18n="editorTabData" aria-controls="editorDataPanel" aria-selected={activeTab === 'data'} tabIndex={activeTab === 'data' ? 0 : -1} onClick={() => selectTab('data')}>Data</button>
					</div>
					<span className="editor-tabs-spacer" style={{ flex: '1 1 24px', minWidth: '24px' }} aria-hidden="true" />
					<div className="editor-tabs-group editor-tabs-secondary" style={{ display: 'flex', flex: '0 0 auto' }}>
						<button id="editorTabTemplates" type="button" role="tab" data-i18n="editorTabTemplates" data-i18n-title="templateLibraryTabLabel" data-i18n-aria-label="templateLibraryTabLabel" title="Template library" aria-label="Template library" aria-controls="editorTemplatesPanel" aria-selected={activeTab === 'templates'} tabIndex={activeTab === 'templates' ? 0 : -1} onClick={() => selectTab('templates')}>Library</button>
						<button id="editorTabOptions" type="button" role="tab" data-i18n="editorTabOptions" aria-controls="editorOptionsPanel" aria-selected={activeTab === 'options'} tabIndex={activeTab === 'options' ? 0 : -1} onClick={() => selectTab('options')}>Options</button>
						<button id="editorTabSummary" type="button" role="tab" data-i18n="editorTabSummary" aria-controls="editorSummaryPanel" aria-selected={activeTab === 'summary'} tabIndex={activeTab === 'summary' ? 0 : -1} onClick={() => selectTab('summary')}>Summary</button>
					</div>
				</div>
			</div>
			<div className="editor-panel-body">
				<section id="editorHtmlPanel" className="editor-tab-panel editor-code-panel" role="tabpanel" aria-labelledby="editorTabHtml" hidden={activeTab !== 'html'}>
					<div className="editor-view-toolbar">
						<div className="editor-view-title"><img className="tech-logo" src={previewLanguageIcon('html')} alt="" aria-hidden="true" /><span data-i18n="htmlLabel">HTML</span></div>
						<div className="editor-view-actions"><GuideLink section="code" /><CopyCodeControlComponent id="copyHtml" statusId="copyHtmlStatus" /><button id="formatHtml" className="mini icon-text-btn" data-i18n-title="formatHtmlTitle" title="Indent & format HTML (Prettier)"><span className="button-icon" data-ui-icon="sparkles" /><span data-i18n="formatBtn">Format</span></button></div>
					</div>
					<div className="editor"><pre id="htmlHl" aria-hidden="true" /><textarea id="html" spellcheck={false} data-i18n-aria-label="htmlLabel" aria-label="HTML" /><span id="htmlErrorMarker" className="editor-error-marker" hidden /></div>
					<p id="htmlDiagnostic" className="editor-diagnostic" role="status" aria-live="polite" hidden />
				</section>
				<section id="editorStylesPanel" className="editor-tab-panel editor-code-panel" role="tabpanel" aria-labelledby="editorTabStyles" hidden={activeTab !== 'styles'}>
					<div className="editor-view-toolbar">
						<div className="editor-view-title"><span data-i18n="styleLabel">Stylesheet</span></div>
						<div className="editor-view-actions">
							<label className="style-picker"><span className="sr-only" data-i18n="styleLabel">Stylesheet</span><select id="styleType" data-i18n-aria-label="styleLabel" aria-label="Stylesheet"><option value="css" data-icon-src={previewLanguageIcon('css')}>CSS</option><option value="scss" data-icon-src={previewLanguageIcon('scss')}>SCSS</option><option value="less" data-icon-src={previewLanguageIcon('less')}>Less</option><option value="sass" data-icon-src={previewLanguageIcon('sass')}>Sass</option></select></label>
							<CopyCodeControlComponent id="copyStyles" statusId="copyStylesStatus" /><button id="formatCss" className="mini icon-text-btn" data-i18n-title="formatCssTitle" title="Format stylesheet (Prettier)"><span className="button-icon" data-ui-icon="sparkles" /><span data-i18n="formatBtn">Format</span></button>
						</div>
					</div>
					<div className="editor"><pre id="cssHl" aria-hidden="true" /><textarea id="css" spellcheck={false} data-i18n-aria-label="styleLabel" aria-label="Stylesheet" /><span id="cssErrorMarker" className="editor-error-marker" hidden /></div>
					<p id="cssDiagnostic" className="editor-diagnostic" role="status" aria-live="polite" hidden />
				</section>
				<section id="editorDataPanel" className="editor-tab-panel data-tab-panel" role="tabpanel" aria-labelledby="editorTabData" hidden={activeTab !== 'data'}>
					<aside id="projectionTrust" className="data-workspace__trust" data-i18n-aria-label="projectionTrustHeading" aria-label="Projection runtime trust">
						<p id="projectionTrustServer" className="repeat-hint data-workspace__trust-copy" data-i18n="projectionTrustServer" hidden>Server projections run imported code in the local toolbox, where network access is disabled and resources are limited.</p>
						<p id="projectionTrustBrowser" className="repeat-hint data-workspace__trust-copy" data-i18n="projectionTrustBrowser">Browser TS/JS projections run in this page.</p>
						<label id="projectionConsentControl" className="toggle-field data-workspace__consent" hidden>
							<input id="projectionConsent" type="checkbox" aria-describedby="projectionConsentHelp" />
							<span className="toggle-track" aria-hidden="true" />
							<span data-i18n="projectionConsentLabel">I authorize one run of this imported source in the local toolbox.</span>
						</label>
						<p id="projectionConsentHelp" hidden className="repeat-hint data-workspace__consent-help" data-i18n="projectionConsentHelp" role="status" aria-live="polite">Select one-run consent before server validation or execution. Consent clears when source or runtime changes and after one run.</p>
					</aside>
					<OperationFieldsComponent />
					<GuideLink section="data" />
					<DataWorkspaceComponent />
				</section>
				<section id="editorTemplatesPanel" className="editor-tab-panel templates-tab-panel" role="tabpanel" aria-labelledby="editorTabTemplates" hidden={activeTab !== 'templates'}>
					<TemplateLibraryWorkspace />
				</section>
				<section id="editorOptionsPanel" className="editor-tab-panel options-tab-panel" role="tabpanel" aria-labelledby="editorTabOptions" hidden={activeTab !== 'options'}>
					<div className="options-body">
						<div className="options-grid">
							<label className="field size-field"><span className="field-label" data-i18n="sizeLabel">Page size</span><select id="size"><option value="css">CSS @page</option><option value="A4">A4</option><option value="A5">A5</option><option value="Letter">Letter</option><option value="100x50">100×50 mm</option><option value="custom" data-i18n="sizeCustom">Custom size</option></select></label>
							<label className="toggle-field"><input id="livePreview" type="checkbox" defaultChecked /><span className="toggle-track" aria-hidden="true" /><span data-i18n="livePreview">Live preview</span></label>
						</div>
						<div id="customSizeFields" className="custom-size-fields" hidden><label className="field"><span className="field-label" data-i18n="sizeWidth">Width</span><input id="customSizeWidth" type="number" min="0.1" step="0.1" defaultValue="100" data-i18n-aria-label="sizeWidth" /></label><label className="field"><span className="field-label" data-i18n="sizeHeight">Height</span><input id="customSizeHeight" type="number" min="0.1" step="0.1" defaultValue="50" data-i18n-aria-label="sizeHeight" /></label><label className="field"><span className="field-label" data-i18n="sizeUnit">Unit</span><select id="customSizeUnit"><option value="mm">mm</option><option value="cm">cm</option><option value="in">in</option><option value="pt">pt</option></select></label></div>
						<ImageOptimizationComponent />
						<section className="repeat-options" aria-labelledby="repeatOptionsHeading">
							<div className="repeat-options-head"><h3 id="repeatOptionsHeading" data-i18n="repeatOptionsLabel">Repetition</h3><label className="toggle-field"><input id="repeatEnabled" type="checkbox" /><span className="toggle-track" aria-hidden="true" /><span data-i18n="repeatEnabled">Repeat content</span></label></div>
							<label className="field" id="countField"><span className="field-label" data-i18n="repeatCountLabel">Copies</span><input type="number" id="repeatCount" min="1" max={MAX_PREVIEW_REPEAT_COUNT} defaultValue="3" required /></label>
							<div className="field">
								<label className="toggle-field"><input id="allowLargeOutput" type="checkbox" aria-describedby="largeOutputHelp" disabled /><span className="toggle-track" aria-hidden="true" /><span data-i18n="repeatLargeOutput">Allow large local output</span></label>
								<small id="largeOutputHelp" data-i18n="repeatLargeOutputHelp">Available when repeating whole documents. Large PDFs take longer to create and can use more disk space. Local processing limits still apply.</small>
							</div>
							<fieldset className="repeat-order-field"><legend data-i18n="repeatOrderLabel">Page order</legend><div className="segmented-control"><label><input id="repeatOrderSequential" name="repeatOrder" type="radio" value="sequential" defaultChecked /><span data-i18n="repeatOrderSequential">Whole documents</span></label><label><input id="repeatOrderInterleaved" name="repeatOrder" type="radio" value="interleaved" /><span data-i18n="repeatOrderInterleaved">Interleaved pages</span></label></div></fieldset>
						</section>
					</div>
				</section>
				<section id="editorSummaryPanel" className="editor-tab-panel summary-tab-panel" role="tabpanel" aria-labelledby="editorTabSummary" hidden={activeTab !== 'summary'}>
					<GuideLink section="code" />
					<SummaryWorkspaceComponent />
				</section>
				<div className="status-row">
					<p id="status" className="status" role="status" aria-live="polite" data-i18n="nothingYet">Load an example or write HTML, then Render.</p>
					<span id="formatState" className="format-state" role="status" aria-live="polite" hidden />
				</div>
			</div>
		</>
	);
}
