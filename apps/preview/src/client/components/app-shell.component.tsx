import { PreviewChrome } from '../../../../../libs/app-shell/preview-chrome.component.tsx';
import { EditorComponent } from './editor.component.tsx';
import { PdfViewerComponent } from './pdf-viewer.component.tsx';

export function AppShellComponent() {
	return (
		<PreviewChrome translateInPlace>
			<AppShellContent />
		</PreviewChrome>
	);
}

export function AppShellContent() {
	return <main className="workspace app-shell__workspace">
		<section id="editorPanel" className="panel editor-panel" aria-labelledby="editorTitle">
			<EditorComponent />
		</section>
		<section id="pdfPanel" className="panel result-panel" aria-labelledby="resultTitle">
			<PdfViewerComponent />
		</section>
	</main>;
}
