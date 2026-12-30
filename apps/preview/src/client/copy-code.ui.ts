import { bindCodeFocus, type SourcePane } from '../../../../libs/app-shell/code-focus.ui.ts';
import { highlightCss, highlightHtml, highlightJson, highlightProjection, highlightSdk, isSdkHighlightLanguage } from './highlight.ui.ts';
import { writeCodeToClipboard } from '../../../../libs/app-shell/clipboard.ui.ts';
import { t, type Lang } from './i18n.ui.ts';

export interface CopyCodeControlBinding {
	readonly button: HTMLButtonElement;
	readonly status: HTMLElement;
	readonly source: () => string;
	readonly panes?: () => SourcePane[];
	readonly language: () => Lang;
}

function focusSource(id: string, source: string): SourcePane {
	const selector = (key: string) => (document.getElementById(key) as HTMLSelectElement | null)?.value ?? '';
	const name = id.includes('Html') ? 'HTML'
		: id.includes('Styles') ? selector('styleType').toUpperCase() || 'CSS'
		: id.includes('Projection') ? selector('sdkLang')
		: id === 'copyOperationSdkExample' ? selector('operationSdkExampleLanguage')
		: id === 'copyMergeSdkExample' ? selector('mergeSdkLanguage') : 'JSON';
	return { name, source, paint: code => {
		if (id.includes('Html')) code.innerHTML = highlightHtml(source);
		else if (id.includes('Styles')) code.innerHTML = highlightCss(source);
		else if (name === 'JSON') code.innerHTML = highlightJson(source);
		else if (isSdkHighlightLanguage(name)) code.innerHTML = highlightSdk(source, name);
		else code.innerHTML = highlightProjection(source, name);
	} };
}

export function bindCopyCodeControl(binding: CopyCodeControlBinding): () => void {
	const onClick = () => {
		void copyCode(binding.source(), binding.status, binding.language());
	};
	binding.button.addEventListener('click', onClick);
	// The two managed data editors already expand in place and remain editable.
	const unbind = !binding.button.parentElement || binding.button.id.startsWith('copyManaged') ? undefined
		: bindCodeFocus(binding.button, binding.panes ?? (() => [focusSource(binding.button.id, binding.source())]), binding.language);
	return () => {
		unbind?.();
		binding.button.removeEventListener('click', onClick);
	};
}

async function copyCode(source: string, status: HTMLElement, language: Lang): Promise<void> {
	status.textContent = '';
	try {
		await writeCodeToClipboard(source);
		status.textContent = t('codeCopied', language);
	} catch {
		status.textContent = t('codeCopyFailed', language);
	}
}
