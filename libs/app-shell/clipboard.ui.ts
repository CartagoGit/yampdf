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
	// A modal dialog makes elements outside it inert, including a temporary clipboard field.
	(previouslyFocused?.closest('dialog[open]') ?? document.body).append(field);
	try {
		field.select();
		if (!document.execCommand('copy')) throw new Error('Clipboard copy was rejected');
	} finally {
		field.remove();
		previouslyFocused?.focus({ preventScroll: true });
	}
}
