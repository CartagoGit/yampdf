import { MAX_PREVIEW_REPEAT_COUNT } from '../document-state.model.ts';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { sdkSetupLabels, t, type Lang } from '../i18n.ui.ts';
import { PDF_MERGE_LIMITS, PdfMergeInputError, PdfMergeModel, LocalPdfMergeModel, planOutputPageRanges, type PdfMergeEntry, type MergeSelection } from '../pdf-merge.model.ts';
import { FILE_MERGE_MAX_FILES, FILE_MERGE_MAX_FILE_BYTES, FILE_MERGE_MAX_INPUT_BYTES, FILE_MERGE_REQUEST_BYTES, type FileMergeProgress, type FileMergeUploadProgress } from '../../domain/file-merge-upload.model.ts';
import { enhanceDropdown, type Dropdown } from '../dropdown.ui.ts';
import { previewLanguageIcon } from '../icons.ui.ts';
import { bindCopyCodeControl } from '../copy-code.ui.ts';
import { buildMergeBytesExample, SDK_EXAMPLE_ONLY_LANGUAGES, SDK_SOURCE_REGISTRY, type SdkMergeBytesLanguage } from '../sdk-source.registry.ts';
import { sdkExampleSetup, sdkSetupRows } from '../../../../../libs/capabilities/sdk-source.registry.ts';
import type { CompiledCapabilityCatalog } from '../../../../../libs/capabilities/capability.model.ts';
import { CopyCodeControlComponent } from './copy-code-control.component.tsx';

interface BrowserPdfTools {
	current: () => (() => File) | null;
	repeat: (entry: PdfMergeEntry, count: number, signal: AbortSignal) => Promise<void>;
}

interface PdfMergeProps {
	browserTools?: BrowserPdfTools;
	lang: Lang;
	catalog: CompiledCapabilityCatalog | null;
	countPages: (bytes: Uint8Array, signal: AbortSignal) => Promise<number>;
	merge: (selection: MergeSelection, signal: AbortSignal, reportProgress: (progress: FileMergeProgress) => void) => Promise<void>;
}

export function PdfMergeComponent({ lang, catalog, countPages, merge, browserTools }: PdfMergeProps) {
	const model = useRef<PdfMergeModel | LocalPdfMergeModel>(new PdfMergeModel());
	const dialog = useRef<HTMLDialogElement>(null);
	const trigger = useRef<HTMLButtonElement>(null);
	const picker = useRef<HTMLInputElement>(null);
	const choose = useRef<HTMLButtonElement>(null);
	const operation = useRef<AbortController | null>(null);
	const list = useRef<HTMLOListElement>(null);
	const previousRows = useRef<Map<string, number> | null>(null);
	const [snapshot, setSnapshot] = useState<MergeSelection>(() => model.current.read());
	const [page, setPage] = useState(0);
	const [copies, setCopies] = useState('2');
	const [current, setCurrent] = useState<(() => File) | null>(null);
	const single = browserTools && snapshot.mode === 'inline' && snapshot.entries.length === 1 ? snapshot.entries[0] : undefined;
	const maxCopies = single ? Math.min(MAX_PREVIEW_REPEAT_COUNT, Math.floor(PDF_MERGE_LIMITS.maxPages / single.pageCount)) : 0;
	const invalidCopies = !Number.isInteger(Number(copies)) || Number(copies) < 2 || Number(copies) > maxCopies;
	const pageSize = 50;
	const pageCount = Math.max(1, Math.ceil(snapshot.entries.length / pageSize));
	const currentPage = Math.min(page, pageCount - 1);
	const local = snapshot.mode === 'local';
	const offset = local ? currentPage * pageSize : 0;
	const focusedMove = useRef<{ id: string; action: number } | null>(null);
	const [status, setStatus] = useState<'idle' | 'reading' | 'merging'>('idle');
	const [error, setError] = useState<'invalid' | 'limit' | 'merge'>();
	const [phase, setPhase] = useState<FileMergeProgress['phase']>();
	const [upload, setUpload] = useState<FileMergeUploadProgress>();
	const requiresConsent = snapshot.mode === 'local' && snapshot.requiresLargeBatch && !snapshot.largeBatchConsent;
	const getText = (key: Parameters<typeof t>[0]) => t(key, lang);
	const busy = status !== 'idle';
	const { format: formatNumber } = new Intl.NumberFormat(lang);
	const outputPageRanges = snapshot.mode === 'inline' ? planOutputPageRanges(snapshot.entries) : [];
	const visibleEntries = snapshot.mode === 'local' ? snapshot.entries.slice(offset, offset + pageSize) : snapshot.entries;
	const limitText = local ? getText('mergePdfLocalLimit')
		.replace('{files}', formatNumber(FILE_MERGE_MAX_FILES))
		.replace('{single}', formatNumber(FILE_MERGE_MAX_FILE_BYTES / 1024 ** 2))
		.replace('{aggregate}', formatNumber(FILE_MERGE_MAX_INPUT_BYTES / 1024 ** 3))
		: getText('mergePdfLimit')
		.replace('{files}', String(PDF_MERGE_LIMITS.maxInputs))
		.replace('{single}', String(PDF_MERGE_LIMITS.maxPdfBytes / 1024 ** 2))
		.replace('{aggregate}', String(PDF_MERGE_LIMITS.maxTotalBytes / 1024 ** 2))
		.replace('{pages}', new Intl.NumberFormat(lang).format(PDF_MERGE_LIMITS.maxPages));

	function captureRows(): void {
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
			previousRows.current = null;
			return;
		}
		const rows = list.current?.querySelectorAll<HTMLLIElement>('.pdf-merge__row[data-entry-id]');
		previousRows.current = rows ? new Map([...rows].map((row) => [row.dataset.entryId!, row.getBoundingClientRect().top])) : null;
	}

	useLayoutEffect(() => {
		const previous = previousRows.current;
		previousRows.current = null;
		if (!previous || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const rows = [...list.current?.querySelectorAll<HTMLLIElement>('.pdf-merge__row[data-entry-id]') ?? []];
		const offsets = rows.flatMap((row) => {
			const before = previous.get(row.dataset.entryId!);
			if (before === undefined) return [];
			return [{ row, offset: before - row.getBoundingClientRect().top }];
		}).filter(({ offset }) => Math.abs(offset) >= 1);
		for (const { row, offset } of offsets) {
			row.style.transition = 'none';
			row.style.transform = `translateY(${offset}px)`;
		}
		if (offsets.length) list.current?.getBoundingClientRect();
		for (const { row } of offsets) {
			row.style.transition = '';
			row.style.transform = '';
		}
	}, [snapshot]);

	useLayoutEffect(() => {
		const target = focusedMove.current;
		if (!target) return;
		focusedMove.current = null;
		const row = [...list.current?.querySelectorAll<HTMLLIElement>('.pdf-merge__row') ?? []].find((item) => item.dataset.entryId === target.id);
		const button = row?.querySelectorAll<HTMLButtonElement>('.pdf-merge__row-actions button')[target.action];
		if (button && !button.disabled) button.focus();
		else row?.querySelector<HTMLButtonElement>('.pdf-merge__row-actions button:not(:disabled)')?.focus();
	}, [snapshot, currentPage]);

	function close(): void {
		operation.current?.abort();
		operation.current = null;
		setCurrent(null);
		setCopies('2');
		model.current = new PdfMergeModel();
		setPage(0);
		setSnapshot(model.current.read());
		setStatus('idle');
		setPhase(undefined);
		setUpload(undefined);
		setError(undefined);
		if (document.activeElement === document.body) trigger.current?.focus();
	}

	async function perform(kind: 'reading' | 'merging', run: (signal: AbortSignal) => Promise<void>): Promise<void> {
		if (operation.current) return;
		const controller = new AbortController();
		operation.current = controller;
		setError(undefined);
		setPhase(undefined);
		setUpload(undefined);
		setStatus(kind);
		try {
			await run(controller.signal);
			if (controller.signal.aborted) return;
			if (kind === 'reading') { captureRows(); setSnapshot(model.current.read()); }
			else dialog.current?.close();
		} catch (failure) {
			if (controller.signal.aborted) return;
			if (kind === 'reading') previousRows.current = null;
			setError(kind === 'merging' ? 'merge' : failure instanceof PdfMergeInputError && failure.code === 'PDF_INVALID'
				? 'invalid' : 'limit');
		} finally {
			if (operation.current === controller) {
				operation.current = null;
				setStatus('idle');
				setPhase(undefined);
				setUpload(undefined);
			}
		}
	}

	function append(files: readonly File[]): void {
		if (!files.length || operation.current) return;
		void perform('reading', async (signal) => {
			if (model.current instanceof LocalPdfMergeModel) model.current.addFiles(files);
			else await model.current.addFiles(files, (bytes) => countPages(bytes, signal));
		});
	}

	function update(run: () => void): void {
		setError(undefined);
		try {
			captureRows();
			run();
			setSnapshot(model.current.read());
		} catch {
			previousRows.current = null;
			setError('limit');
		}
	}

	function moveEntry(entryId: string, index: number, button: HTMLButtonElement): void {
		const row = button.closest<HTMLLIElement>('.pdf-merge__row');
		const restoreFocus = document.activeElement === button;
		if (local && restoreFocus && row) {
			focusedMove.current = { id: entryId, action: [...row.querySelectorAll('button')].indexOf(button) };
		}
		update(() => model.current.move(entryId, index));
		if (local) { setPage(Math.floor(index / pageSize)); return; }
		if (!restoreFocus || !row) return;
		queueMicrotask(() => {
			if (!dialog.current?.open) return;
			if (document.activeElement === button && !button.disabled) return;
			if (document.activeElement !== document.body && document.activeElement !== button) return;
			if (button.isConnected && !button.disabled) {
				button.focus();
				return;
			}
			row.querySelector<HTMLButtonElement>('.pdf-merge__row-actions button:not(:disabled)')?.focus();
		});
	}

	return <>
		<button ref={trigger} type="button" className="btn pdf-merge__trigger" aria-haspopup="dialog"
			onClick={() => {
				setCurrent(() => browserTools?.current() ?? null);
				dialog.current?.showModal();
			}}>{getText(browserTools ? 'pdfTools' : 'mergePdfAction')}</button>
		<dialog ref={dialog} className={busy ? 'pdf-merge pdf-merge--busy' : 'pdf-merge'} aria-labelledby="pdfMergeTitle" onClose={close}>
			<h2 id="pdfMergeTitle">{getText(browserTools ? 'pdfTools' : 'mergePdfAction')}</h2>
			<div className="pdf-merge__body">
			{browserTools ? <div className="pdf-merge__browser">
				<p>{getText('browserPdfHelp')}</p>
				{current && <button type="button" className="btn" disabled={busy} onClick={() => append([current()])}>{getText('useCurrentPdf')}</button>}
			</div> : <fieldset className="pdf-merge__modes" disabled={busy || snapshot.entries.length > 0}>
				<legend>{getText('mergePdfMode')}</legend>
				<label><input type="radio" name="pdfMergeMode" value="inline" checked={!local} onChange={() => {
					model.current = new PdfMergeModel(); setSnapshot(model.current.read()); setPage(0); setError(undefined);
				}} />{getText('mergePdfInlineMode')}</label>
				<label><input type="radio" name="pdfMergeMode" value="local" checked={local} onChange={() => {
					model.current = new LocalPdfMergeModel(); setSnapshot(model.current.read()); setPage(0); setError(undefined);
				}} />{getText('mergePdfLocalMode')}</label>
			</fieldset>}
			{snapshot.mode === 'local' && <>
				<p className="pdf-merge__mode-description">{getText('mergePdfLocalHelp')}</p>
				<div className="pdf-merge__advanced">
					<label><input type="checkbox" checked={snapshot.largeBatchConsent} disabled={busy}
						aria-describedby="pdfMergeAdvancedHelp" onChange={(event) => update(() => {
							if (model.current instanceof LocalPdfMergeModel) model.current.setLargeBatchConsent(event.currentTarget.checked);
						})} />{getText('mergePdfAdvanced').replace('{limit}', formatNumber(FILE_MERGE_REQUEST_BYTES / 1024 ** 2))}</label>
					<p id="pdfMergeAdvancedHelp">{getText('mergePdfAdvancedHelp').replace('{limit}', formatNumber(FILE_MERGE_REQUEST_BYTES / 1024 ** 2))} {limitText}</p>
					{requiresConsent && <p className="pdf-merge__advanced-warning" role="status">{getText('mergePdfConsentRequired')}</p>}
				</div>
			</>}
			<div className="pdf-merge__drop" onDragOver={(event) => {
				if (![...event.dataTransfer?.types ?? []].includes('Files')) return;
				event.preventDefault();
				if (event.dataTransfer) event.dataTransfer.dropEffect = busy ? 'none' : 'copy';
			}} onDrop={(event) => {
				event.preventDefault();
				append(Array.from(event.dataTransfer?.files ?? []));
			}}>
				<p>{getText('mergePdfDrop')}</p>
				<input ref={picker} type="file" accept=".pdf,application/pdf" multiple hidden disabled={busy}
					onChange={(event) => {
						append(Array.from(event.currentTarget.files ?? []));
						event.currentTarget.value = '';
					}} />
				<button ref={choose} type="button" className="btn" disabled={busy}
					onClick={() => picker.current?.click()}>{getText('mergePdfChoose')}</button>
			</div>
			{snapshot.entries.length > 1 && <div className="pdf-merge__sort" role="group" aria-label={getText('mergePdfSortLabel')}>
				<button type="button" disabled={busy} onClick={() => update(() => model.current.sortByName('ascending', lang))}>
					{getText('mergePdfSortAscending')}
				</button>
				<button type="button" disabled={busy} onClick={() => update(() => model.current.sortByName('descending', lang))}>
					{getText('mergePdfSortDescending')}
				</button>
			</div>}
			{snapshot.entries.length > 0 && <ol ref={list} className="pdf-merge__list" start={offset + 1} aria-busy={busy}>
				{visibleEntries.map((entry, visibleIndex) => {
					const index = visibleIndex + offset;
					const pages = outputPageRanges[index];
					const range = pages && (pages.firstPage === pages.lastPage ? formatNumber(pages.firstPage)
						: `${formatNumber(pages.firstPage)}–${formatNumber(pages.lastPage)}`);
					return <li className="pdf-merge__row" data-entry-id={entry.id} key={entry.id} aria-posinset={index + 1} aria-setsize={snapshot.entries.length}>
						<div className="pdf-merge__file">
							<strong>{entry.name}</strong>
							{'pageCount' in entry
								? <><span>{getText('pages')}: {formatNumber(entry.pageCount)}</span>
									<span className="pdf-merge__output-range">{getText('mergePdfOutputPages').replace('{range}', range!)}</span></>
								: <span>{formatNumber(entry.byteLength)} {getText('mergePdfBytes')} · {getText('mergePdfPagesUnknown')}</span>}
						</div>
						<div className="pdf-merge__row-actions">
							<button type="button" disabled={busy || index === 0} aria-label={`${getText('mergePdfUp')}: ${entry.name}`}
								onClick={(event) => moveEntry(entry.id, index - 1, event.currentTarget)}>{getText('mergePdfUp')}</button>
							<button type="button" disabled={busy || index === snapshot.entries.length - 1} aria-label={`${getText('mergePdfDown')}: ${entry.name}`}
								onClick={(event) => moveEntry(entry.id, index + 1, event.currentTarget)}>{getText('mergePdfDown')}</button>
							<button type="button" disabled={busy} aria-label={`${getText('mergePdfDuplicate')}: ${entry.name}`}
								onClick={() => update(() => { model.current.duplicate(entry.id); })}>{getText('mergePdfDuplicate')}</button>
							<button type="button" disabled={busy} aria-label={`${getText('mergePdfRemove')}: ${entry.name}`}
								onClick={() => update(() => { model.current.remove(entry.id); choose.current?.focus(); })}>{getText('mergePdfRemove')}</button>
						</div>
					</li>;
				})}
			</ol>}
			{local && pageCount > 1 && <div className="pdf-merge__pagination" role="group" aria-label={getText('mergePdfQueuePage')}>
				<button type="button" disabled={busy || currentPage === 0} onClick={() => setPage(currentPage - 1)}>{getText('mergePdfPrevious')}</button>
				<label>{getText('mergePdfQueuePage')} <input type="number" min={1} max={pageCount} value={currentPage + 1} disabled={busy}
					onChange={(event) => {
						const value = event.currentTarget.valueAsNumber;
						if (Number.isInteger(value) && value >= 1 && value <= pageCount) setPage(value - 1);
						else event.currentTarget.value = String(currentPage + 1);
					}} /> / {formatNumber(pageCount)}</label>
				<button type="button" disabled={busy || currentPage === pageCount - 1} onClick={() => setPage(currentPage + 1)}>{getText('mergePdfNext')}</button>
			</div>}
			{single && maxCopies < 2 && <p role="alert">{limitText}</p>}
			{single && maxCopies >= 2 && <label className="field pdf-merge__copies">
				<span className="field-label">{getText('repeatCountLabel')} · 2–{formatNumber(maxCopies)}</span>
				<input type="number" min={2} max={maxCopies} required disabled={busy} value={copies}
					aria-invalid={invalidCopies} onInput={event => setCopies(event.currentTarget.value)} />
			</label>}
			<div className={`pdf-merge__status${busy ? ' pdf-merge__status--waiting' : ''}`} role="status" aria-live="polite" aria-atomic="true">
				{status === 'reading' ? getText('mergePdfReading') : status === 'merging' ? ''
					: browserTools && !snapshot.entries.length ? ''
					: !single && snapshot.entries.length < 2 ? getText(snapshot.entries.length === 0 ? 'mergePdfNeedTwo' : 'mergePdfNeedOne')
						: local ? getText('mergePdfLocalSelection').replace('{files}', formatNumber(snapshot.entries.length)).replace('{bytes}', formatNumber(snapshot.inputByteLength))
						: getText('mergePdfSelection')
							.replace('{files}', formatNumber(snapshot.entries.length))
							.replace('{pages}', formatNumber(snapshot.totalPages ?? 0))}
			</div>
			{error && <p className="pdf-merge__error" role="alert">{error === 'limit' ? limitText
				: getText(error === 'invalid' ? 'mergePdfInvalid' : browserTools ? 'browserPdfError' : 'mergePdfFailed')}</p>}
			{snapshot.mode === 'inline' && snapshot.entries.length >= 2 && <MergeSdkExamplesComponent lang={lang} catalog={catalog} entries={snapshot.entries} disabled={busy} />}
			</div>
			{status === 'merging' && upload && <div className="pdf-merge__progress">
					<label htmlFor="pdfMergeUploadProgress" aria-live="polite">{getText('mergePdfUploadProgress').replace('{files}', formatNumber(upload.nextIndex))
						.replace('{totalFiles}', formatNumber(upload.inputCount)).replace('{bytes}', formatNumber(upload.receivedBytes)).replace('{totalBytes}', formatNumber(upload.inputBytes))}</label>
					<progress id="pdfMergeUploadProgress" value={upload.receivedBytes} max={upload.inputBytes} />
				</div>}
			{status === 'merging' && <span className="pdf-merge__operation" role="status">{phase === 'uploading' ? getText('mergePdfUploading') : phase === 'viewer' ? getText('mergePdfLoadingViewer') : getText(single ? 'repeatPdfAction' : 'mergePdfMerging')}</span>}
			<div className="pdf-merge__footer">
				<button type="button" onClick={() => dialog.current?.close()}>{getText('cancel')}</button>
				<button type="button" className="btn primary" disabled={busy || (single ? invalidCopies : snapshot.entries.length < 2) || requiresConsent}
					onClick={() => void perform('merging', (signal) => single && browserTools
						? browserTools.repeat(single, Number(copies), signal)
						: merge(snapshot, signal, (progress) => {
						if (signal.aborted) return;
						setPhase(progress.phase);
						if (progress.phase === 'uploading') setUpload(progress.upload);
					}))}>{getText(single ? 'repeatPdfAction' : 'mergePdfAction')}</button>
			</div>
		</dialog>
	</>;
}

function MergeSdkExamplesComponent({ lang, catalog, entries, disabled }: {
	lang: Lang;
	catalog: CompiledCapabilityCatalog | null;
	entries: readonly PdfMergeEntry[];
	disabled: boolean;
}) {
	const [language, setLanguage] = useState<SdkMergeBytesLanguage>(SDK_EXAMPLE_ONLY_LANGUAGES[0]);
	const exampleRoot = useRef<HTMLElement>(null);
	const selector = useRef<HTMLSelectElement>(null);
	const dropdown = useRef<Dropdown | null>(null);
	useLayoutEffect(() => {
		const select = selector.current!;
		for (const option of select.options) {
			const icon = previewLanguageIcon(option.value);
			if (icon) option.dataset.iconSrc = icon;
		}
		const control = enhanceDropdown(select);
		dropdown.current = control;
		return () => { control.destroy(); dropdown.current = null; };
	}, []);
	useLayoutEffect(() => dropdown.current?.refresh(), [language, lang, disabled]);
	const source = useRef('');
	const currentLanguage = useRef(lang);
	currentLanguage.current = lang;
	const counts = new Map<string, number>();
	for (const entry of entries) counts.set(entry.name, (counts.get(entry.name) ?? 0) + 1);
	const hasDuplicateNames = [...counts.values()].some((count) => count > 1);
	const paths = hasDuplicateNames
		? entries.map((_, index) => `merge-input-${index + 1}.pdf`)
		: entries.map((entry) => entry.name);
	const example = buildMergeBytesExample(language, paths);
	source.current = example.source;

	useEffect(() => {
		const root = exampleRoot.current;
		const button = root?.querySelector<HTMLButtonElement>('#copyMergeSdkExample');
		const status = root?.querySelector<HTMLElement>('#mergeSdkExampleCopyStatus');
		if (!button || !status) return;
		return bindCopyCodeControl({ button, status, source: () => source.current, language: () => currentLanguage.current });
	}, []);

	const setup = sdkSetupRows(sdkExampleSetup(catalog, language, 'merge'), sdkSetupLabels(lang));
	return <section ref={exampleRoot} className="pdf-merge__examples" aria-labelledby="mergeSdkExampleTitle">
		<div className="pdf-merge__example-heading">
			<div>
				<h3 id="mergeSdkExampleTitle">{t('mergePdfExampleTitle', lang)}</h3>
				<p>{t('mergePdfExampleHelp', lang)}</p>
			</div>
			<label className="pdf-merge__example-language">
				<span>{t('mergePdfExampleLanguage', lang)}</span>
				<select ref={selector} id="mergeSdkLanguage" value={language} disabled={disabled} onChange={(event) => setLanguage(event.currentTarget.value as SdkMergeBytesLanguage)}>
					{SDK_EXAMPLE_ONLY_LANGUAGES.map((id) => <option key={id} value={id}>{SDK_SOURCE_REGISTRY[id].title}</option>)}
				</select>
			</label>
		</div>
		{hasDuplicateNames && <p className="pdf-merge__example-note" role="note">{t('mergePdfExampleDuplicateNames', lang)}</p>}
		<div className="pdf-merge__example-toolbar">
			<strong>{example.entrypoint}</strong>
			<CopyCodeControlComponent id="copyMergeSdkExample" statusId="mergeSdkExampleCopyStatus" lang={lang} />
		</div>
		<pre className="pdf-merge__example-source" tabIndex={0} aria-label={t('mergePdfExampleCode', lang)}><code>{example.source}</code></pre>
		<details className="pdf-merge__example-setup">
			<summary>{t('mergePdfExampleSetup', lang)}</summary>
			<ol>{setup.map((row) => <li key={`${row.kind}:${row.label}`} data-sdk-setup={row.kind}>
				{row.url ? <a href={row.url}>{row.label}</a> : row.label}
				{row.code && <> <code>{row.code}</code></>}
			</li>)}</ol>
		</details>
	</section>;
}
