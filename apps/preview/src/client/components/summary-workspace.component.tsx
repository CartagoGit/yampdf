import { CopyCodeControlComponent } from './copy-code-control.component.tsx';

export function SummaryWorkspaceComponent() {
	return (
		<section className="summary-workspace" aria-labelledby="summaryHeading">
			<h3 id="summaryHeading" hidden data-i18n="summaryTitle">Project summary</h3>
			<div className="summary-workspace__execution">
				<label className="field">
					<span className="field-label" data-i18n="sdkExecutionLabel">Execute the final PDF with</span>
					<select id="sdkExecution" aria-describedby="sdkExecutionHint sdkExecutionStatus">
						<option value="" data-i18n="sdkExecutionNative">YamPdf native renderer</option>
					</select>
				</label>
				<p id="sdkExecutionStatus" role="status" />
			</div>
			<div className="summary-toolbar summary-workspace__toolbar">
				<label className="field summary-language-field">
					<span className="field-label" data-i18n="summarySourceLanguage">Export language</span>
					<select id="summaryLanguage" disabled>
						<optgroup id="summaryBackendGroup" label="Server SDKs" />
						<optgroup id="summaryBrowserGroup" label="Client / local HTTP preview" />
					</select>
				</label>
				<label className="field summary-mode-field">
					<span className="field-label" data-i18n="summaryMode">Source mode</span>
					<select id="summaryMode">
						<option value="inline" data-i18n="summaryInline">Inline</option>
						<option value="files" data-i18n="summaryFiles">Separate files</option>
					</select>
				</label>
				<div className="summary-workspace__actions">
					<button id="downloadSummaryProject" type="button" className="icon-btn" hidden
						data-i18n-title="summaryProjectDownload" data-i18n-aria-label="summaryProjectDownload"
						title="Download project ZIP" aria-label="Download project ZIP">
						<span className="button-icon" data-ui-icon="download" />
					</button>
				</div>
			</div>
			<button type="button" className="summary-workspace__diagnostic" id="summaryDiagnostic" hidden />
			<p id="summaryDownloadStatus" className="summary-workspace__download-status" role="status" aria-live="polite" />
			<details className="summary-workspace__guide">
				<summary data-i18n="summarySetup">Setup steps</summary>
				<p data-i18n="summaryHint">Copy or download the exact source for the current final PDF.</p>
				<ol id="summarySetup" className="summary-setup summary-workspace__setup" data-i18n-aria-label="summarySetup" aria-label="Setup steps" />
				<p id="summaryFileHint" className="summary-file-hint summary-workspace__hint" />
				<p id="sdkExecutionHint" className="summary-workspace__execution-hint" data-i18n="sdkExecutionHint">Applies when you choose Render PDF. Projection code and export examples have separate controls.</p>
				<div className="summary-workspace__provenance" aria-labelledby="finalExecutionHeading">
					<h4 id="finalExecutionHeading" data-i18n="sdkExecutionFinal">Published PDF execution</h4>
					<p id="finalExecutionStatus" role="status" />
					<dl id="finalExecutionDetails" />
				</div>
			</details>
			<div id="summaryFiles" className="summary-files summary-workspace__files" role="list" data-i18n-aria-label="summaryFiles" aria-label="Generated files" />
			<div className="summary-editor summary-workspace__editor">
				<div className="summary-editor-head summary-workspace__editor-head">
					<span id="summaryFileLabel">index.ts</span>
					<span id="summaryState" className="summary-state summary-workspace__state" role="status" aria-live="polite" data-i18n="summaryUnavailable">Render a final PDF to generate source.</span>
					<CopyCodeControlComponent id="copySummary" statusId="summaryCopyStatus" />
				</div>
				<pre id="summarySource" className="summary-workspace__source" tabIndex={0} />
			</div>
		</section>
	);
}
