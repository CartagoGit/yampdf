import type { CompiledCapabilityCatalog } from '../../../../../libs/capabilities/capability.model.ts';
import { sdkSetupLabels, t, type Lang, type StringKey } from '../../client/i18n.ui.ts';
import { bindCopyCodeControl } from '../../client/copy-code.ui.ts';
import { highlightCss, highlightHtml, highlightJson, highlightSdk, type SdkHighlightLanguage } from '../../client/highlight.ui.ts';
import { uiIcon } from '../../client/icons.ui.ts';
import type { DocumentStateStore, FinalDocumentSnapshot } from '../../client/document-state.model.ts';
import { associateAuthorStyleSource, sdkExampleSetup, sdkSetupRows, SDK_LANGUAGES } from '../../../../../libs/capabilities/sdk-source.registry.ts';
import { sdkSourceSet, type NeutralJob, type SdkAuthorStyleSource, type SdkSourceFile, type SdkSourceMode, type SdkSourceSet } from '../../client/sdk-files.ui.ts';

export interface SummaryFeatureDependencies {
	readonly documentState: DocumentStateStore;
	readonly language: () => Lang;
	readonly browserDraft?: () => NeutralJob | null;
	readonly catalog: () => CompiledCapabilityCatalog | null;
	readonly executionLanguageTitle: (id: string) => string;
	readonly downloadSource: (source: string | Blob, filename: string, mimeType: string) => void;
}

export class SummaryFeatureService {
	private readonly language: HTMLSelectElement;
	private readonly mode: HTMLSelectElement;
	private readonly setup: HTMLOListElement;
	private readonly files: HTMLDivElement;
	private readonly fileLabel: HTMLElement;
	private readonly fileHint: HTMLParagraphElement;
	private readonly state: HTMLElement;
	private readonly source: HTMLPreElement;
	private readonly copyButton: HTMLButtonElement;
	private readonly copyStatus: HTMLElement;
	private readonly projectButton: HTMLButtonElement;
	private readonly downloadStatus: HTMLElement;
	private readonly executionStatus: HTMLElement;
	private readonly executionDetails: HTMLDListElement;
	private downloadingProject = false;
	private currentSet: SdkSourceSet | null = null;
	private selectedPath = '';

	constructor(private readonly dependencies: SummaryFeatureDependencies) {
		this.language = this.element('summaryLanguage');
		this.mode = this.element('summaryMode');
		this.setup = this.element('summarySetup');
		this.files = this.element('summaryFiles');
		this.fileLabel = this.element('summaryFileLabel');
		this.fileHint = this.element('summaryFileHint');
		this.state = this.element('summaryState');
		this.source = this.element('summarySource');
		this.copyButton = this.element('copySummary');
		this.copyStatus = this.element('summaryCopyStatus');
		this.projectButton = this.element('downloadSummaryProject');
		this.downloadStatus = this.element('summaryDownloadStatus');
		this.executionStatus = this.element('finalExecutionStatus');
		this.executionDetails = this.element('finalExecutionDetails');
		if (dependencies.browserDraft) {
			const panel = this.element('editorSummaryPanel');
			const hint = panel.querySelector<HTMLElement>('[data-i18n="summaryHint"]');
			if (hint) hint.dataset.i18n = 'summaryDraftHint';
			new MutationObserver(() => this.render()).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
		}
		this.projectButton.addEventListener('click', () => void this.downloadProject());
		this.language.addEventListener('change', () => this.render());
		this.mode.addEventListener('change', () => this.render());
		this.files.addEventListener('click', (event) => this.handleFileAction(event));
		bindCopyCodeControl({
			button: this.copyButton,
			panes: () => (this.currentSet?.files ?? []).map(file => ({
				name: file.path,
				source: file.content,
				paint: code => { code.innerHTML = this.highlightFile(file); },
			})),
			status: this.copyStatus,
			source: () => this.currentSet?.files.find((file) => file.path === this.selectedPath)?.content ?? '',
			language: this.dependencies.language,
		});
	}

	get languageSelect(): HTMLSelectElement {
		return this.language;
	}

	get modeSelect(): HTMLSelectElement {
		return this.mode;
	}

	render(): void {
		const { browserDraft, documentState } = this.dependencies;
		if (browserDraft && this.element('editorSummaryPanel').hidden) {
			if (this.currentSet) this.clearSource('summaryDraftUnavailable');
			return;
		}
		const publication = browserDraft ? null : documentState.readFinal();
		this.renderExecution(publication);
		const job = publication?.neutralJob ?? browserDraft?.();
		if (!this.isNeutralJob(job)) {
			this.clearSource(browserDraft ? 'summaryDraftUnavailable' : 'summaryUnavailable');
			return;
		}
		const language = SDK_LANGUAGES.find((candidate) => candidate === this.language.value);
		if (!language) {
			this.clearSource('summaryLanguageUnavailable');
			return;
		}
		const draft = browserDraft && documentState.read();
		const selectedStyleSource = draft?.styleType === 'less'
			? { language: draft.styleType, content: draft.css }
			: publication?.selectedStyleSource;
		const authorStyles = selectedStyleSource ? [associateAuthorStyleSource(job, { type: selectedStyleSource.language, content: selectedStyleSource.content })] : [];
		const sourceSet = sdkSourceSet(language, this.mode.value as SdkSourceMode, { job, authorStyles });
		this.currentSet = sourceSet;
		this.updateProjectButton();
		const setup = sdkExampleSetup(this.dependencies.catalog(), language, job.operation ?? 'render');
		this.setup.replaceChildren(...sdkSetupRows(setup, sdkSetupLabels(this.dependencies.language())).map((row) => {
			const item = document.createElement('li');
			item.dataset.sdkSetup = row.kind;
			if (row.url) {
				const link = document.createElement('a');
				link.href = row.url;
				link.textContent = row.label;
				item.append(link);
			} else item.textContent = row.label;
			if (row.code) {
				const code = document.createElement('code');
				code.textContent = row.code;
				item.append(' ', code);
			}
			return item;
		}));
		this.files.replaceChildren(...sourceSet.files.map((file) => this.fileItem(file)));
		const selected = sourceSet.files.find((file) => file.path === this.selectedPath)
			?? sourceSet.files.find((file) => file.path === sourceSet.entrypoint)
			?? sourceSet.files[0];
		if (selected) this.renderFile(selected);
		this.state.textContent = t(
			!publication ? 'summaryDraft' : publication.revision === documentState.version ? 'summaryCurrent' : 'summaryPrevious',
			this.dependencies.language(),
		);
		this.copyButton.disabled = false;
		this.copyStatus.textContent = '';
	}

	private clearSource(message: 'summaryUnavailable' | 'summaryDraftUnavailable' | 'summaryLanguageUnavailable'): void {
		this.currentSet = null;
		this.updateProjectButton();
		this.selectedPath = '';
		this.setup.replaceChildren();
		this.files.replaceChildren();
		this.fileLabel.textContent = '';
		this.fileHint.textContent = '';
		this.source.textContent = '';
		this.state.textContent = t(message, this.dependencies.language());
		this.copyButton.disabled = true;
		this.copyStatus.textContent = '';
	}

	private renderExecution(publication: Readonly<FinalDocumentSnapshot> | null): void {
		const locale = this.dependencies.language();
		const receipt = publication?.execution;
		const revisionStatus = publication?.revision === this.dependencies.documentState.version ? 'summaryCurrent' : 'summaryPrevious';
		const executionTitle = receipt ? this.dependencies.executionLanguageTitle(receipt.language) : t('sdkExecutionNative', locale);
		const status = publication ? [t(revisionStatus, locale), executionTitle].join(' · ') : t('sdkExecutionNone', locale);
		if (this.executionStatus.textContent !== status) this.executionStatus.textContent = status;
		const fields: readonly (readonly [StringKey, string])[] = receipt ? [
			['sdkExecutionSdkVersion', `${receipt.sdkVersion} · ${t(receipt.source === 'package' ? 'sdkExecutionPackage' : 'sdkExecutionWorkspace', locale)}`],
			['sdkExecutionRuntime', `${receipt.runtime} ${receipt.runtimeVersion}`],
			['sdkExecutionPlatform', `${receipt.system} · ${receipt.architecture}`],
			['sdkExecutionWorker', receipt.worker.version],
			['sdkExecutionEngine', receipt.engine.version],
		] : [];
		this.executionDetails.replaceChildren(...fields.flatMap(([label, value]) => {
			const term = document.createElement('dt');
			term.textContent = t(label, locale);
			const detail = document.createElement('dd');
			detail.textContent = value;
			return [term, detail];
		}));
	}

	private updateProjectButton(): void {
		this.projectButton.hidden = this.currentSet?.mode !== 'files' || this.currentSet.files.length <= 1;
		this.projectButton.disabled = this.downloadingProject;
		if (this.projectButton.hidden && !this.downloadingProject) this.downloadStatus.textContent = '';
	}

	private async downloadProject(): Promise<void> {
		const source = this.currentSet;
		if (!source || this.projectButton.hidden || this.downloadingProject) return;
		this.downloadingProject = true;
		this.updateProjectButton();
		this.downloadStatus.textContent = t('summaryProjectPreparing', this.dependencies.language());
		try {
			const { zipProjectSources } = await import('./project-archive.service.ts');
			const archive = await zipProjectSources(source.files);
			this.dependencies.downloadSource(archive, `yampdf-${source.language}-project.zip`, 'application/zip');
			this.downloadStatus.textContent = t('summaryProjectReady', this.dependencies.language());
		} catch {
			this.downloadStatus.textContent = t('summaryProjectError', this.dependencies.language());
		} finally {
			this.downloadingProject = false;
			this.updateProjectButton();
		}
	}

	private element<T extends HTMLElement>(id: string): T {
		const element = document.getElementById(id);
		if (!element) throw new Error(`Missing Summary element #${id}`);
		return element as T;
	}

	private fileItem(file: SdkSourceFile): HTMLDivElement {
		const item = document.createElement('div');
		item.className = 'summary-file summary-workspace__file';
		item.setAttribute('role', 'listitem');
		const selectButton = document.createElement('button');
		selectButton.type = 'button';
		selectButton.className = 'summary-file-select summary-workspace__file-select';
		selectButton.dataset.summaryFile = file.path;
		selectButton.textContent = file.path;
		const downloadButton = document.createElement('button');
		downloadButton.type = 'button';
		downloadButton.className = 'summary-file-download summary-workspace__file-download icon-btn';
		downloadButton.dataset.summaryDownload = file.path;
		downloadButton.title = t('downloadFile', this.dependencies.language());
		downloadButton.setAttribute('aria-label', `${t('downloadFile', this.dependencies.language())}: ${file.path}`);
		downloadButton.innerHTML = `<span class="button-icon">${uiIcon('download')}</span>`;
		item.append(selectButton, downloadButton);
		return item;
	}

	private highlightFile(file: SdkSourceFile): string {
		let highlighted = file.content;
		if (file.language === 'html') highlighted = highlightHtml(file.content);
		else if (['css', 'less', 'scss', 'sass'].includes(file.language)) highlighted = highlightCss(file.content);
		else if (file.language === 'json') highlighted = highlightJson(file.content);
		else highlighted = highlightSdk(file.content, file.language === 'web-ts' ? 'ts' : file.language === 'web-js' ? 'js' : file.language as SdkHighlightLanguage);
		return highlighted;
	}

	private renderFile(file: SdkSourceFile): void {
		this.selectedPath = file.path;
		this.copyStatus.textContent = '';
		this.fileLabel.textContent = file.path;
		this.source.innerHTML = this.highlightFile(file);
		this.source.scrollTo(0, 0);
		const hintKey = file.path === 'job.json'
			? 'summaryJobHint'
			: file.language === 'html'
				? 'summaryHtmlHint'
				: ['css', 'less', 'scss', 'sass'].includes(file.language)
					? 'summaryCssHint'
					: file.path === 'data.json' ? 'summaryDataHint' : 'summaryEntryHint';
		this.fileHint.textContent = t(hintKey, this.dependencies.language());
		for (const button of this.files.querySelectorAll<HTMLButtonElement>('[data-summary-file]')) {
			const active = button.dataset.summaryFile === file.path;
			button.setAttribute('aria-current', String(active));
			button.classList.toggle('summary-workspace__file-select--active', active);
		}
	}

	private handleFileAction(event: Event): void {
		const target = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-summary-file], [data-summary-download]');
		const path = target?.dataset.summaryFile ?? target?.dataset.summaryDownload;
		const file = this.currentSet?.files.find((candidate) => candidate.path === path);
		if (!file || !target) return;
		if (target.dataset.summaryDownload) {
			this.dependencies.downloadSource(file.content, file.path, this.sourceMimeType(file));
		} else {
			this.renderFile(file);
		}
	}

	private sourceMimeType(file: SdkSourceFile): string {
		if (file.language === 'html') return 'text/html;charset=utf-8';
		if (file.language === 'css') return 'text/css;charset=utf-8';
		if (file.language === 'less') return 'text/x-less;charset=utf-8';
		if (file.language === 'scss' || file.language === 'sass') return 'text/x-scss;charset=utf-8';
		if (file.language === 'json') return 'application/json';
		return 'text/plain;charset=utf-8';
	}

	private isNeutralJob(value: unknown): value is NeutralJob {
		if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
		return ['render', 'renderBatch', 'repeat'].includes(String((value as { operation?: unknown }).operation));
	}

}
