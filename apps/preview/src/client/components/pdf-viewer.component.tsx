import { toggleMeasurementRail } from '../document-metrics.ui.ts';
import { AppActionButton, AppActionLink } from '../../../../../libs/app-shell/app-action.component.tsx';
import { WorkspaceJump } from './workspace-jump.component.tsx';

export function PdfViewerComponent() {
	return (
		<>
			<div className="panel-head result-panel-head">
				<div className="panel-heading">
					<span className="panel-icon" data-ui-icon="eye" aria-hidden="true" />
					<h2 id="resultTitle" data-i18n="resultPanel" tabIndex={-1}>Result</h2>
					<WorkspaceJump destination="editor" />
				</div>
				<div className="result-viewer__actions">
					<AppActionButton id="tryPdfExample" className="btn" type="button" data-i18n="tryPdfExample" hidden>Try example</AppActionButton>
					<div id="pdfMergeMount" />
				</div>
				<div className="viewer-bar result-viewer__bar">
					<div className="viewer-caption result-viewer__caption">
						<span className="viewer-title" data-i18n="previewFrame">PDF preview</span>
						<span id="viewerSource" className="viewer-source-label" data-i18n="localPdfSource" hidden>Local PDF</span>
						<span id="pageCount" className="page-count" hidden />
						<AppActionButton id="returnToPreview" className="viewer-return-preview" type="button" data-i18n="returnToPreview" hidden>Return to preview</AppActionButton>
						<span id="localPdfStatus" className="viewer-local-status" role="status" aria-live="polite" hidden />
					</div>
					<div className="viewer-tools result-viewer__tools" role="toolbar" data-i18n-aria-label="viewerToolsLabel" aria-label="PDF viewer controls">
						<AppActionButton id="openLocalPdf" className="icon-btn viewer-open-local" type="button" data-i18n-title="openLocalPdfTitle" data-i18n-aria-label="openLocalPdfTitle" title="Open a local PDF" aria-label="Open a local PDF">
							<span className="button-icon" data-ui-icon="upload" />
						</AppActionButton>
						<input id="localPdfFile" type="file" accept="application/pdf,.pdf" hidden />
						<span className="vsep" aria-hidden="true" />
						<div className="viewer-page-jump result-viewer__page-jump" role="group" aria-label="Page navigation">
							<label htmlFor="pageJump" className="page-jump-label" data-i18n="pageSingular">Page</label>
							<input id="pageJump" className="page-jump-input" type="number" min="1" max="1" value="1" inputMode="numeric" data-command="page-jump" aria-describedby="pageJumpTotal" disabled />
							<span className="page-jump-divider" aria-hidden="true">/</span>
							<output id="pageJumpTotal" className="page-jump-total" aria-live="polite">0</output>
						</div>
						<span className="vsep" aria-hidden="true" />
						<AppActionButton id="zoomOut" className="icon-btn" data-command="zoom-out" data-i18n-title="zoomOutTitle" data-i18n-aria-label="zoomOutTitle" title="Zoom out" aria-label="Zoom out" disabled><span className="button-icon" data-ui-icon="zoom-out" /></AppActionButton>
						<input id="zoomLevel" className="zoom-level" data-command="zoom-set" type="text" inputMode="decimal" value="100%" spellcheck={false} data-i18n-title="zoomLevelTitle" data-i18n-aria-label="zoomLevelTitle" title="Set zoom percentage" aria-label="Set zoom percentage" disabled />
						<AppActionButton id="zoomIn" className="icon-btn" data-command="zoom-in" data-i18n-title="zoomInTitle" data-i18n-aria-label="zoomInTitle" title="Zoom in" aria-label="Zoom in" disabled><span className="button-icon" data-ui-icon="zoom-in" /></AppActionButton>
						<AppActionButton id="fitWidth" className="icon-btn" data-command="fit" data-fit-command="width" data-i18n-title="fitWidthTitle" data-i18n-aria-label="fitWidthTitle" title="Fit width" aria-label="Fit width" disabled><span className="button-icon" data-ui-icon="fit-width" /></AppActionButton>
						<AppActionButton id="fitPageHeight" className="icon-btn" data-command="fit" data-fit-command="page-height" data-i18n-title="fitPageHeightTitle" data-i18n-aria-label="fitPageHeightTitle" title="Fit each page to the viewer height" aria-label="Fit each page to the viewer height" disabled><span className="button-icon" data-ui-icon="fit-page-height" /></AppActionButton>
						<AppActionButton id="fitAllPages" className="icon-btn" data-command="fit" data-fit-command="document-height" data-i18n-title="fitAllPagesTitle" data-i18n-aria-label="fitAllPagesTitle" title="Fit all pages to the viewer height" aria-label="Fit all pages to the viewer height" disabled><span className="button-icon" data-ui-icon="fit-all-pages" /></AppActionButton>
						<AppActionButton id="resetView" className="icon-btn" data-command="view-reset" data-i18n-title="resetViewTitle" data-i18n-aria-label="resetViewTitle" title="Reset to the initial view size" aria-label="Reset to the initial view size" disabled><span className="button-icon" data-ui-icon="reset-view" /></AppActionButton>
						<span className="vsep" aria-hidden="true" />
						<AppActionButton id="measurementRailToggle" className="icon-btn measurement-rail-toggle" type="button" data-i18n-title="measurements" data-i18n-aria-label="measurements" title="Measurements" aria-label="Measurements" aria-controls="measurementRail" aria-expanded="false" onClick={(event) => toggleMeasurementRail(event.currentTarget)}><span className="button-icon" data-ui-icon="eye" /></AppActionButton>
						<AppActionButton id="fullscreen" className="icon-btn" data-i18n-title="fullscreenTitle" data-i18n-aria-label="fullscreenTitle" title="Fullscreen reader" aria-label="Fullscreen reader" disabled><span className="button-icon" data-ui-icon="fullscreen" /></AppActionButton>
						<AppActionLink id="openPdf" className="icon-btn disabled" aria-disabled="true" target="_blank" rel="noopener" data-i18n-title="openPdfTitle" data-i18n-aria-label="openPdfTitle" title="Open in browser PDF viewer" aria-label="Open in browser PDF viewer"><span className="button-icon" data-ui-icon="external-link" /></AppActionLink>
						<AppActionLink id="downloadPdf" className="icon-btn disabled" aria-disabled="true" download="yampdf-preview.pdf" data-i18n-title="downloadTitle" data-i18n-aria-label="downloadTitle" title="Download PDF" aria-label="Download PDF"><span className="button-icon" data-ui-icon="download" /></AppActionLink>
					</div>
				</div>
			</div>
			<div className="result-body result-viewer" data-measurement-rail="collapsed">
				<div className="viewer-workspace result-viewer__workspace">
					<div id="viewer" className="frame-wrap result-viewer__surface" role="region" tabIndex={0} data-i18n-aria-label="previewFrame" aria-label="PDF preview">
						<div id="pages" className="pages result-viewer__pages" data-i18n-aria-label="previewFrame" aria-label="PDF preview" />
						<div id="frameEmpty" className="frame-empty result-viewer__empty">
							<svg viewBox="0 0 24 24" width="42" height="42" fill="none" stroke="currentColor" strokeWidth="1.25" aria-hidden="true"><path d="M6 2h9l5 5v15H6z" /><path d="M14 2v6h6" /><path d="M9 13h6M9 17h6" /></svg>
							<span data-i18n="emptyPreview">The rendered PDF will appear here</span>
						</div>
					</div>
				</div>
				<aside id="measurementRail" className="measure-rail result-viewer__measurements" aria-labelledby="measurementsTitle" aria-hidden="true" tabIndex={-1}>
					<h3 id="measurementsTitle" data-i18n="measurements">Measurements</h3>
					<p id="measurementState" className="measurement-state" hidden />
					<table id="measures"><tbody /></table>
					<section className="image-evidence" aria-labelledby="imageEvidenceTitle">
						<h4 id="imageEvidenceTitle" className="image-evidence__heading" data-i18n="imageEvidenceTitle">Image evidence</h4>
						<p id="imageEvidenceStatus" className="image-evidence__status" role="status" aria-live="polite" />
						<ol id="imageEvidenceList" className="image-evidence__list" />
					</section>
				</aside>
			</div>
		</>
	);
}
