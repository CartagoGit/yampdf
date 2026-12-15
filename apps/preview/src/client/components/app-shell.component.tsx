import { AppFooter, AppHeader, AppIdentity } from '../../../../../libs/app-shell/app-header.component.tsx';
import { PreferenceControls } from '../../../../../libs/app-shell/preferences.component.tsx';
import { EditorComponent } from './editor.component.tsx';
import { PdfViewerComponent } from './pdf-viewer.component.tsx';

export function AppShellComponent() {
	return (
		<>
			<AppHeader className="topbar app-bar app-shell__bar app-shell__bar--sticky" identity={
				<AppIdentity
					logoSrc="/favicon.svg"
					name="Preview studio"
					description="Real PDF · real measurements · direct download"
					label="YamPdf Preview"
					heading
					translations={{ label: 'title', name: 'brandMode', description: 'subtitle' }}
				/>
			} controls={
				<PreferenceControls translateInPlace />
			} />
			<main className="workspace app-shell__workspace">
				<section id="editorPanel" className="panel editor-panel" aria-labelledby="editorTitle">
					<EditorComponent />
				</section>
				<section id="pdfPanel" className="panel result-panel" aria-labelledby="resultTitle">
					<PdfViewerComponent />
				</section>
			</main>
			<AppFooter id="appFooter" />
		</>
	);
}
