export function SdkPanelComponent() {
	return (
		<section className="sdk-example" aria-labelledby="sdkExampleTitle">
			<div className="sdk-toolbar">
				<label className="field sdk-language">
					<span className="field-label" data-i18n="sdkLanguageLabel">Language</span>
					<select id="sdkLang">
						<optgroup id="sdkBackendGroup" label="Backend / Node">
							<option value="ts" data-icon-src="/assets/preview/icons/typescript.svg">TypeScript · Node/Bun</option>
							<option value="js" data-icon-src="/assets/preview/icons/javascript.svg">JavaScript · Node/Bun</option>
							<option value="php" data-icon-src="/assets/preview/icons/php.svg">PHP</option>
							<option value="python" data-icon-src="/assets/preview/icons/python.svg">Python</option>
							<option value="c" data-icon-src="/assets/preview/icons/c.svg">C</option>
						</optgroup>
						<optgroup id="sdkBrowserGroup" label="Browser / API">
							<option value="web-ts" data-icon-src="/assets/preview/icons/typescript.svg">TypeScript · Browser/API</option>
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
