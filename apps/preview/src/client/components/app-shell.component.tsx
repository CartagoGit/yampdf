import { AppPanel } from '../../../../../libs/app-shell/app-panel.component.tsx';
import { EditorComponent } from './editor.component.tsx';
import { PdfViewerComponent } from './pdf-viewer.component.tsx';

export function AppShellContent() {
	return <>
		<AppPanel id="editorPanel" className="panel editor-panel" aria-labelledby="editorTitle">
			<EditorComponent />
		</AppPanel>
		<AppPanel id="pdfPanel" className="panel result-panel" aria-labelledby="resultTitle">
			<PdfViewerComponent />
		</AppPanel>
	</>;
}
