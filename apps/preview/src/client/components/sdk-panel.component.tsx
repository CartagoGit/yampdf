export function SdkPanelComponent() {
	return (
		<section className="sdk-example" aria-labelledby="sdkExampleTitle">
			<div className="sdk-toolbar">
				<label className="field sdk-language">
					<span className="field-label" data-i18n="sdkLanguageLabel">Language</span>
					<select id="sdkLang">
						<optgroup id="sdkBackendGroup" label="Server SDKs">
							<option value="ts" data-icon-src="/assets/preview/icons/typescript.svg" data-i18n="sdkTypeScriptServer">TypeScript · Server</option>
							<option value="js" data-icon-src="/assets/preview/icons/javascript.svg" data-i18n="sdkJavaScriptServer">JavaScript · Server</option>
							<option value="php" data-icon-src="/assets/preview/icons/php.svg" data-i18n="sdkPhpServer">PHP · Server</option>
							<option value="python" data-icon-src="/assets/preview/icons/python.svg" data-i18n="sdkPythonServer">Python · Server</option>
							<option value="c" data-icon-src="/assets/preview/icons/c.svg" data-i18n="sdkCJob">C · Job/ABI</option>
						</optgroup>
						<optgroup id="sdkBrowserGroup" label="Client / local HTTP preview">
							<option value="web-ts" data-icon-src="/assets/preview/icons/typescript.svg" data-i18n="sdkTypeScriptClient">TypeScript · Client</option>
							<option value="web-js" data-icon-src="/assets/preview/icons/javascript.svg" data-i18n="sdkJavaScriptClient">JavaScript · Client</option>
						</optgroup>
					</select>
				</label>
				<div id="sdkModeTabs" className="segmented-control" role="tablist" data-i18n-aria-label="sdkModeLabel" aria-label="Source mode">
					<button id="sdkModeInline" type="button" role="tab" data-sdk-mode="inline" data-i18n="sdkModeInline">Inline</button>
					<button id="sdkModeFiles" type="button" role="tab" data-sdk-mode="files" data-i18n="sdkModeFiles">Files</button>
				</div>
			</div>
			<div className="sdk-example-head">
				<h3 id="sdkExampleTitle" data-i18n="sdkExampleLabel">Usage example</h3>
				<p id="sdkSetup" className="sdk-setup" />
			</div>
			<div id="sdkFileTabs" className="file-tabs" role="tablist" hidden />
			<pre id="sdkExample" className="sdk-example-code" aria-live="polite" />
		</section>
	);
}
