export function SummaryWorkspaceComponent() {
	return (
		<section className="summary-workspace" aria-labelledby="summaryHeading">
			<div className="summary-heading">
				<div>
					<h3 id="summaryHeading" data-i18n="summaryTitle">Project summary</h3>
					<p data-i18n="summaryHint">Copy or download the exact source for the current final PDF.</p>
				</div>
			</div>
			<div className="summary-toolbar">
				<label className="field summary-language-field">
					<span className="field-label" data-i18n="sdkLanguageLabel">Runtime</span>
					<select id="summaryLanguage">
						<optgroup id="summaryBackendGroup" label="Server SDKs">
							<option value="ts" data-icon-src="/assets/preview/icons/typescript.svg">TypeScript · Server</option>
							<option value="js" data-icon-src="/assets/preview/icons/javascript.svg">JavaScript · Server</option>
							<option value="php" data-icon-src="/assets/preview/icons/php.svg">PHP · Server</option>
							<option value="python" data-icon-src="/assets/preview/icons/python.svg">Python · Server</option>
							<option value="c" data-icon-src="/assets/preview/icons/c.svg">C · Job/ABI</option>
						</optgroup>
						<optgroup id="summaryBrowserGroup" label="Client / local HTTP preview">
							<option value="web-ts" data-icon-src="/assets/preview/icons/typescript.svg">TypeScript · Client</option>
							<option value="web-js" data-icon-src="/assets/preview/icons/javascript.svg">JavaScript · Client</option>
						</optgroup>
					</select>
				</label>
				<label className="field summary-mode-field">
					<span className="field-label" data-i18n="summaryMode">Source mode</span>
					<select id="summaryMode">
						<option value="inline" data-i18n="summaryInline">Inline</option>
						<option value="files" data-i18n="summaryFiles">Separate files</option>
					</select>
				</label>
				<button id="copySummary" className="icon-text-btn" type="button" data-i18n-title="copySummary" title="Copy visible source"><span className="button-icon" data-ui-icon="code" /><span data-i18n="copy">Copy</span></button>
			</div>
			<ol id="summarySetup" className="summary-setup" data-i18n-aria-label="summarySetup" aria-label="Setup steps" />
			<div id="summaryFiles" className="summary-files" role="list" data-i18n-aria-label="summaryFiles" aria-label="Generated files" />
			<div className="summary-editor">
				<div className="summary-editor-head">
					<span id="summaryFileLabel">index.ts</span>
					<span id="summaryState" className="summary-state" role="status" aria-live="polite" data-i18n="summaryUnavailable">Render a final PDF to generate source.</span>
				</div>
				<p id="summaryFileHint" className="summary-file-hint" />
				<pre id="summarySource" tabIndex={0} />
			</div>
		</section>
	);
}
