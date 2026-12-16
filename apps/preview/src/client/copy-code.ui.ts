import { t, type Lang } from './i18n.ui.ts';

export interface CopyCodeControlBinding {
	readonly button: HTMLButtonElement;
	readonly status: HTMLElement;
	readonly source: () => string;
	readonly language: () => Lang;
}

export function bindCopyCodeControl(binding: CopyCodeControlBinding): () => void {
	const onClick = () => {
		void copyCode(binding.source(), binding.status, binding.language());
	};
	binding.button.addEventListener('click', onClick);
	return () => binding.button.removeEventListener('click', onClick);
}

export async function writeCodeToClipboard(source: string): Promise<void> {
	if (navigator.clipboard?.writeText) {
		await navigator.clipboard.writeText(source);
		return;
	}

	const field = document.createElement('textarea');
	field.value = source;
	field.setAttribute('readonly', '');
	field.style.position = 'fixed';
	field.style.inset = '0 auto auto 0';
	field.style.width = '1px';
	field.style.height = '1px';
	field.style.opacity = '0';
	const previouslyFocused = document.activeElement instanceof HTMLElement
		? document.activeElement
		: null;
	document.body.append(field);
	try {
		field.select();
		if (!document.execCommand('copy')) throw new Error('Clipboard copy was rejected');
	} finally {
		field.remove();
		previouslyFocused?.focus({ preventScroll: true });
	}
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
