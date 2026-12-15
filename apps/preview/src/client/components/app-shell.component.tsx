import { PreviewChrome } from '../../../../../libs/app-shell/preview-chrome.component.tsx';
import { EditorComponent } from './editor.component.tsx';
import { PdfViewerComponent } from './pdf-viewer.component.tsx';

export function AppShellComponent() {
	return (
		<PreviewChrome translateInPlace>
			<main id="preview-content" className="workspace app-shell__workspace"><AppShellContent /></main>
		</PreviewChrome>
	);
}

export function AppShellContent() {
	return <>
		<section id="editorPanel" className="panel editor-panel" aria-labelledby="editorTitle">
			<EditorComponent />
		</section>
		<section id="pdfPanel" className="panel result-panel" aria-labelledby="resultTitle">
			<PdfViewerComponent />
		</section>
	</>;
}
