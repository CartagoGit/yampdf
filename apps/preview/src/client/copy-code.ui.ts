import { writeCodeToClipboard } from '../../../../libs/app-shell/clipboard.ui.ts';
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

async function copyCode(source: string, status: HTMLElement, language: Lang): Promise<void> {
	status.textContent = '';
	try {
		await writeCodeToClipboard(source);
		status.textContent = t('codeCopied', language);
	} catch {
		status.textContent = t('codeCopyFailed', language);
	}
}
