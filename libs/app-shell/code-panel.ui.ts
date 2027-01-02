import { bindCodeFocus } from './code-focus.ui.ts';
import { writeCodeToClipboard } from './clipboard.ui.ts';

type Highlight = (code: HTMLElement, language: string) => void;

function bindPanel(panel: HTMLElement, code: HTMLElement, actions: HTMLTemplateElement) {
	const controls = actions.content.cloneNode(true) as DocumentFragment;
	const button = controls.querySelector('button')!;
	const status = controls.querySelector<HTMLElement>('[role="status"]')!;
	const label = panel.dataset.codeLabel;
	if (label) button.setAttribute('aria-label', button.title + ' · ' + label);
	if (code.hasAttribute('data-playground-code')) button.dataset.playgroundCopy = '';
	let request = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;
	const reset = () => {
		clearTimeout(timer);
		request++;
		status.textContent = '';
	};
	button.addEventListener('click', async () => {
		reset();
		const current = request;
		let message: string | undefined;
		try {
			await writeCodeToClipboard(code.textContent ?? '');
			message = button.dataset.copied;
		} catch {
			message = button.dataset.copyFailed;
		}
		if (current !== request || !panel.isConnected) return;
		status.textContent = message ?? '';
		timer = setTimeout(reset, 4000);
	});
	panel.classList.add('code-panel');
	panel.append(controls);
	bindCodeFocus(button, () => [{
		name: label ?? panel.dataset.codeLanguage ?? '',
		source: code.textContent ?? '',
		paint: target => target.replaceChildren(...Array.from(code.childNodes, node => node.cloneNode(true))),
	}]);
	return reset;
}

/** One action per block. Hidden SDK records stay inert until selected. */
export function mountCodePanels(actions: HTMLTemplateElement, highlight: Highlight) {
	const bound = new WeakMap<HTMLElement, () => void>();
	function enhance(root: ParentNode) {
		for (const panel of root.querySelectorAll<HTMLElement>('[data-code-language], [data-native-sdk] p:has(> code:only-child)')) {
			// Hydration replaces the command's children. The ready observer enhances it afterwards.
			if (panel.closest('#benchmark-studio:not([data-ready])')) continue;
			const code = panel.querySelector('code');
			// A checksum or version embedded in prose is not a command.
			if (!code || (!panel.dataset.codeLanguage && panel.firstChild !== code)) continue;
			if (bound.has(panel)) continue;
			highlight(code, panel.dataset.codeLanguage ?? 'shell');
			bound.set(panel, bindPanel(panel, code, actions));
		}
	}
	enhance(document);
	// The package filter can mount a new native SDK card. Enhance its command on disclosure.
	document.addEventListener('toggle', event => {
		if (event.target instanceof HTMLDetailsElement && event.target.open) enhance(event.target);
	}, true);
	return {
		enhance,
		clear(root: ParentNode) {
			for (const panel of root.querySelectorAll<HTMLElement>('.code-panel')) bound.get(panel)?.();
		},
		refresh(code: HTMLElement, language: string, source: string) {
			const panel = code.closest<HTMLElement>('[data-code-language]');
			if (panel) {
				panel.dataset.codeLanguage = language;
				bound.get(panel)?.();
			}
			code.textContent = source;
			highlight(code, language);
		},
	};
}
