import { DataWorkspaceComponent } from './data-workspace.component.tsx';
import { SdkPanelComponent } from './sdk-panel.component.tsx';

export function EditorComponent() {
	return (
		<>
			<div className="panel-head editor-panel-head">
				<div className="panel-heading"><span className="panel-icon" data-ui-icon="code" aria-hidden="true" /><h2 id="editorTitle" data-i18n="editorPanel">Editor</h2></div>
				<div className="panel-actions">
					<button id="render" className="icon-btn primary" data-i18n-title="renderBtn" data-i18n-aria-label="renderBtn" title="Render PDF" aria-label="Render PDF">
						<span className="button-icon" data-ui-icon="refresh" /><span className="render-spinner" aria-hidden="true" /><span id="renderLabel" className="sr-only" data-i18n="renderBtn">Render PDF</span>
					</button>
				</div>
			</div>
			<div className="editor-panel-body">
				<section className="foldout editor-foldout is-open" data-foldout="">
					<div className="foldout-head">
						<button className="foldout-toggle" type="button" data-foldout-toggle="" aria-expanded="true" aria-controls="htmlFoldoutContent"><span className="foldout-chevron" aria-hidden="true" /><img className="tech-logo" src="/assets/preview/icons/html5.svg" alt="" /><span data-i18n="htmlLabel">HTML</span></button>
						<button id="formatHtml" className="mini icon-text-btn" data-i18n-title="formatHtmlTitle" title="Indent & format HTML (Prettier)"><span className="button-icon" data-ui-icon="sparkles" /><span data-i18n="formatBtn">Format</span></button>
					</div>
					<div id="htmlFoldoutContent" className="foldout-content"><div className="foldout-inner"><div className="editor"><pre id="htmlHl" aria-hidden="true" /><textarea id="html" spellcheck={false} data-i18n-aria-label="htmlLabel" aria-label="HTML" /></div></div></div>
				</section>
				<section className="foldout editor-foldout is-open" data-foldout="">
					<div className="foldout-head">
						<button className="foldout-toggle" type="button" data-foldout-toggle="" aria-expanded="true" aria-controls="cssFoldoutContent"><span className="foldout-chevron" aria-hidden="true" /><span data-i18n="styleLabel">Stylesheet</span></button>
						<div className="foldout-actions">
							<label className="style-picker"><span className="sr-only" data-i18n="styleLabel">Stylesheet</span><select id="styleType" data-i18n-aria-label="styleLabel" aria-label="Stylesheet"><option value="css" data-icon-src="/assets/preview/icons/css3.svg">CSS</option><option value="scss" data-icon-src="/assets/preview/icons/sass.svg">SCSS</option><option value="less" data-icon-src="/assets/preview/icons/less.svg">Less</option><option value="sass" data-icon-src="/assets/preview/icons/sass.svg">Sass</option></select></label>
							<button id="formatCss" className="mini icon-text-btn" data-i18n-title="formatCssTitle" title="Format stylesheet (Prettier)"><span className="button-icon" data-ui-icon="sparkles" /><span data-i18n="formatBtn">Format</span></button>
						</div>
					</div>
					<div id="cssFoldoutContent" className="foldout-content"><div className="foldout-inner"><div className="editor"><pre id="cssHl" aria-hidden="true" /><textarea id="css" spellcheck={false} data-i18n-aria-label="styleLabel" aria-label="Stylesheet" /></div></div></div>
				</section>
				<section className="foldout options-foldout" data-foldout="">
					<div className="foldout-head"><button className="foldout-toggle" type="button" data-foldout-toggle="" aria-expanded="false" aria-controls="optionsFoldoutContent"><span className="foldout-chevron" aria-hidden="true" /><span data-i18n="optionsPanel">Options</span></button></div>
					<div id="optionsFoldoutContent" className="foldout-content" aria-hidden="true"><div className="foldout-inner options-body">
						<div className="options-grid">
							<label className="field"><span className="field-label" data-i18n="repeatMode">Operation</span><select id="repeatMode"><option value="off" data-i18n="repeatOff">Single document</option><option value="count" data-i18n="repeatCount">Repeat identical document</option><option value="data" data-i18n="repeatData">Render batch from data</option></select></label>
							<label className="field size-field"><span className="field-label" data-i18n="sizeLabel">Page size</span><select id="size"><option value="css">CSS @page</option><option value="A4">A4</option><option value="A5">A5</option><option value="Letter">Letter</option><option value="100x50">100×50 mm</option><option value="custom" data-i18n="sizeCustom">Custom size</option></select></label>
							<label className="toggle-field"><input id="livePreview" type="checkbox" checked /><span className="toggle-track" aria-hidden="true" /><span data-i18n="livePreview">Live preview</span></label>
						</div>
						<div id="customSizeFields" className="custom-size-fields" hidden><label className="field"><span className="field-label" data-i18n="sizeWidth">Width</span><input id="customSizeWidth" type="number" min="0.1" step="0.1" value="100" data-i18n-aria-label="sizeWidth" /></label><label className="field"><span className="field-label" data-i18n="sizeHeight">Height</span><input id="customSizeHeight" type="number" min="0.1" step="0.1" value="50" data-i18n-aria-label="sizeHeight" /></label><label className="field"><span className="field-label" data-i18n="sizeUnit">Unit</span><select id="customSizeUnit"><option value="mm">mm</option><option value="cm">cm</option><option value="in">in</option><option value="pt">pt</option></select></label></div>
						<label className="field" id="countField" hidden><span className="field-label" data-i18n="repeatCountLabel">Copies</span><input type="number" id="repeatCount" min="1" max="1000" value="3" /></label>
						<SdkPanelComponent />
					</div></div>
				</section>
				<DataWorkspaceComponent />
				<p id="status" className="status" role="status" aria-live="polite" data-i18n="nothingYet">Load an example or write HTML, then Render.</p>
			</div>
		</>
	);
}
