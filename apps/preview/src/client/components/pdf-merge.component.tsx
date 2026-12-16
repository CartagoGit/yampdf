import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { sdkSetupLabels, t, type Lang } from '../i18n.ui.ts';
import { PDF_MERGE_LIMITS, PdfMergeInputError, PdfMergeModel, planOutputPageRanges, type PdfMergeEntry } from '../pdf-merge.model.ts';
import { bindCopyCodeControl } from '../copy-code.ui.ts';
import { buildMergeBytesExample, SDK_EXAMPLE_ONLY_LANGUAGES, SDK_SOURCE_REGISTRY, type SdkMergeBytesLanguage } from '../sdk-source.registry.ts';
import { sdkExampleSetup, sdkSetupRows } from '../../../../../libs/capabilities/sdk-source.registry.ts';
import type { CompiledCapabilityCatalog } from '../../../../../libs/capabilities/capability.model.ts';
import { CopyCodeControlComponent } from './copy-code-control.component.tsx';

interface PdfMergeProps {
	lang: Lang;
	catalog: CompiledCapabilityCatalog | null;
	countPages: (bytes: Uint8Array, signal: AbortSignal) => Promise<number>;
	merge: (entries: readonly PdfMergeEntry[], signal: AbortSignal) => Promise<void>;
}

export function PdfMergeComponent({ lang, catalog, countPages, merge }: PdfMergeProps) {
	const model = useRef(new PdfMergeModel());
	const dialog = useRef<HTMLDialogElement>(null);
	const trigger = useRef<HTMLButtonElement>(null);
	const picker = useRef<HTMLInputElement>(null);
	const choose = useRef<HTMLButtonElement>(null);
	const operation = useRef<AbortController | null>(null);
	const list = useRef<HTMLOListElement>(null);
	const previousRows = useRef<Map<string, number> | null>(null);
	const [snapshot, setSnapshot] = useState(() => model.current.read());
	const [status, setStatus] = useState<'idle' | 'reading' | 'merging'>('idle');
	const [error, setError] = useState<'invalid' | 'limit' | 'merge'>();
	const getText = (key: Parameters<typeof t>[0]) => t(key, lang);
	const busy = status !== 'idle';
	const { format: formatNumber } = new Intl.NumberFormat(lang);
	const outputPageRanges = planOutputPageRanges(snapshot.entries);
	const limitText = getText('mergePdfLimit')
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

	function close(): void {
		operation.current?.abort();
		operation.current = null;
		model.current = new PdfMergeModel();
		setSnapshot(model.current.read());
		setStatus('idle');
		setError(undefined);
		if (document.activeElement === document.body) trigger.current?.focus();
	}

	async function perform(kind: 'reading' | 'merging', run: (signal: AbortSignal) => Promise<void>): Promise<void> {
		if (operation.current) return;
		const controller = new AbortController();
		operation.current = controller;
		setError(undefined);
		setStatus(kind);
		try {
			await run(controller.signal);
			if (controller.signal.aborted) return;
			if (kind === 'reading') captureRows();
			setSnapshot(model.current.read());
			if (kind === 'merging') dialog.current?.close();
		} catch (failure) {
			if (controller.signal.aborted) return;
			if (kind === 'reading') previousRows.current = null;
			setError(kind === 'merging' ? 'merge' : failure instanceof PdfMergeInputError && failure.code === 'PDF_INVALID'
				? 'invalid' : 'limit');
		} finally {
			if (operation.current === controller) {
				operation.current = null;
				setStatus('idle');
			}
		}
	}

	function append(files: readonly File[]): void {
		if (!files.length || operation.current) return;
		void perform('reading', async (signal) => { await model.current.addFiles(files, (bytes) => countPages(bytes, signal)); });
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
		update(() => model.current.move(entryId, index));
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
			onClick={() => dialog.current?.showModal()}>{getText('mergePdfAction')}</button>
		<dialog ref={dialog} className={busy ? 'pdf-merge pdf-merge--busy' : 'pdf-merge'} aria-labelledby="pdfMergeTitle" onClose={close}>
			<h2 id="pdfMergeTitle">{getText('mergePdfAction')}</h2>
			<div className="pdf-merge__body">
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
			{snapshot.entries.length > 0 && <ol ref={list} className="pdf-merge__list" aria-busy={busy}>
				{outputPageRanges.map(({ entry, firstPage, lastPage }, index) => {
					const first = formatNumber(firstPage);
					const range = firstPage === lastPage ? first : `${first}–${formatNumber(lastPage)}`;
					return <li className="pdf-merge__row" data-entry-id={entry.id} key={entry.id}>
						<div className="pdf-merge__file">
							<strong>{entry.name}</strong>
							<span>{getText('pages')}: {formatNumber(entry.pageCount)}</span>
							<span className="pdf-merge__output-range">{getText('mergePdfOutputPages').replace('{range}', range)}</span>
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
			<div className={`pdf-merge__status${busy ? ' pdf-merge__status--waiting' : ''}`} role="status" aria-live="polite" aria-atomic="true">
				{status === 'reading' ? getText('mergePdfReading') : status === 'merging' ? getText('mergePdfMerging')
					: snapshot.entries.length < 2 ? getText(snapshot.entries.length === 0 ? 'mergePdfNeedTwo' : 'mergePdfNeedOne')
						: getText('mergePdfSelection')
							.replace('{files}', formatNumber(snapshot.entries.length))
							.replace('{pages}', formatNumber(snapshot.totalPages))}
			</div>
			{error && <p className="pdf-merge__error" role="alert">{error === 'limit' ? limitText
				: getText(error === 'invalid' ? 'mergePdfInvalid' : 'mergePdfFailed')}</p>}
			{snapshot.entries.length >= 2 && <MergeSdkExamplesComponent lang={lang} catalog={catalog} entries={snapshot.entries} disabled={busy} />}
			</div>
			<div className="pdf-merge__footer">
				<button type="button" onClick={() => dialog.current?.close()}>{getText('cancel')}</button>
				<button type="button" className="btn primary" disabled={busy || snapshot.entries.length < 2}
					onClick={() => void perform('merging', (signal) => merge(snapshot.entries, signal))}>{getText('mergePdfAction')}</button>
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
				<select id="mergeSdkLanguage" value={language} disabled={disabled} onChange={(event) => setLanguage(event.currentTarget.value as SdkMergeBytesLanguage)}>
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
