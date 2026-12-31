import { readLocalPdf } from '../browser/local-pdf-file.service.ts';
import { resolveAppLocale } from '../../../../libs/capabilities/preview-link-preferences.constant.ts';
import { STRINGS, type Lang } from './i18n.ui.ts';
import { inspectLocalPdf } from './pdfview.ui.ts';

const localPdfInput = document.getElementById('localPdfFile') as HTMLInputElement | null;
const openLocalPdfButton = document.getElementById('openLocalPdf') as HTMLButtonElement | null;
const localPdfStatus = document.getElementById('localPdfStatus') as HTMLSpanElement | null;
let localPdfRequest = 0;
let localPdfAbort: AbortController | null = null;

function localPdfMessage(key: 'localPdfReading' | 'localPdfInvalid' | 'localPdfOpenFailed' | 'localPdfOpened'): string {
	const locale: Lang = resolveAppLocale(document.documentElement.lang);
	return STRINGS[key][locale];
}

if (localPdfInput && openLocalPdfButton && localPdfStatus) {
	openLocalPdfButton.addEventListener('click', () => localPdfInput.click());
	localPdfInput.addEventListener('change', () => {
		const file = localPdfInput.files?.[0];
		localPdfInput.value = '';
		if (!file) return;
		document.dispatchEvent(new Event('yampdf:cancel-local-pdf-open'));
		localPdfAbort?.abort();
		const abort = new AbortController();
		localPdfAbort = abort;
		const request = ++localPdfRequest;
		localPdfStatus.hidden = false;
		localPdfStatus.textContent = localPdfMessage('localPdfReading');
		void (async () => {
			let validationComplete = false;
			try {
				const pdf = await readLocalPdf(file);
				abort.signal.throwIfAborted();
				const info = await inspectLocalPdf(new Uint8Array(pdf.slice(0)), abort.signal);
				abort.signal.throwIfAborted();
				validationComplete = true;
				let resolveOpened!: (opened: boolean) => void;
				let rejectOpened!: (error: unknown) => void;
				const result = new Promise<boolean>((resolve, reject) => {
					resolveOpened = resolve;
					rejectOpened = reject;
				});
				document.dispatchEvent(new CustomEvent('yampdf:open-local-pdf', {
					detail: { pdf, info, resolve: resolveOpened, reject: rejectOpened },
				}));
				const opened = await result;
				if (request !== localPdfRequest || abort.signal.aborted) return;
				localPdfStatus.textContent = localPdfMessage(opened ? 'localPdfOpened' : 'localPdfOpenFailed');
			} catch {
				if (request !== localPdfRequest || abort.signal.aborted) return;
				localPdfStatus.textContent = localPdfMessage(validationComplete ? 'localPdfOpenFailed' : 'localPdfInvalid');
			} finally {
				if (localPdfAbort === abort) localPdfAbort = null;
			}
		})();
	});
}
