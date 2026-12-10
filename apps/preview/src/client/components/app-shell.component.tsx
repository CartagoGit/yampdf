import { EditorComponent } from './editor.component.tsx';
import { PdfViewerComponent } from './pdf-viewer.component.tsx';

export function AppShellComponent() {
	return (
		<>
			<header className="topbar app-bar">
				<div className="header-identity">
					<div className="brandline">
						<span className="brand-mark" aria-hidden="true">
							<img className="app-logo" src="/favicon.svg" alt="" width="48" height="48" />
						</span>
						<div className="brandtext">
							<h1 data-i18n-aria-label="title" aria-label="YamPdf Preview">
								<span className="brand-wordmark"><span>Yam</span><strong>Pdf</strong></span>
								<span className="brand-mode" data-i18n="brandMode">Preview studio</span>
							</h1>
							<p className="sub" data-i18n="subtitle">Real PDF · real measurements · direct download</p>
						</div>
					</div>
				</div>
				<div className="header-tools">
					<div className="global-controls">
						<label className="field field-compact">
							<span className="field-label">
								<span className="field-icon" data-ui-icon="language" />
								<span data-i18n="language">Language</span>
							</span>
							<select id="lang">
								<option value="en" data-icon-src="/assets/preview/flags/en.svg">English</option>
								<option value="es" data-icon-src="/assets/preview/flags/es.svg">Español</option>
							</select>
						</label>
						<label className="field field-compact">
							<span className="field-label">
								<span className="field-icon" data-ui-icon="palette" />
								<span data-i18n="theme">Theme</span>
							</span>
							<select id="theme">
								<option value="brand" data-i18n="themeBrand" data-swatch="#7FD6CC">Brand</option>
								<option value="light" data-i18n="themeLight" data-swatch="#2E6FD8">Light</option>
								<option value="dark" data-i18n="themeDark" data-swatch="#3FE0D0">Dark</option>
							</select>
						</label>
					</div>
				</div>
			</header>
			<main className="workspace">
				<section id="editorPanel" className="panel editor-panel" aria-labelledby="editorTitle">
					<EditorComponent />
				</section>
				<section id="pdfPanel" className="panel result-panel" aria-labelledby="resultTitle">
					<PdfViewerComponent />
				</section>
			</main>
			<footer className="app-footer" id="appFooter" />
		</>
	);
}
