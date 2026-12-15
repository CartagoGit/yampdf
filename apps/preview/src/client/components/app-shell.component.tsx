import { EditorComponent } from './editor.component.tsx';
import { PdfViewerComponent } from './pdf-viewer.component.tsx';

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
