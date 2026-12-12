export interface CapabilityCompletionItem {
	readonly id: string;
	readonly label: string;
	readonly insertText: string;
	readonly detail?: string;
}

export interface CapabilityCompletionSnapshot {
	readonly revision: string | number;
	readonly items: readonly CapabilityCompletionItem[];
}

export interface CapabilityCompletionRange {
	readonly from: number;
	readonly to: number;
}

export interface CapabilityCompletionOptions {
	readonly editor: HTMLTextAreaElement;
	readonly trigger: HTMLButtonElement;
	readonly list: HTMLElement;
	readonly listLabel: string;
	readonly getSnapshot: () => CapabilityCompletionSnapshot;
	readonly rangeForSelection?: (value: string, start: number, end: number) => CapabilityCompletionRange;
}

const MAX_COMPLETION_ITEMS = 64;
const TOKEN_CHARACTER = /[\p{L}\p{N}_$]/u;
let completionListSequence = 0;

/** Replace the lexical token at the selection, without parsing or executing editor source. */
export function capabilityCompletionRange(value: string, start: number, end: number): CapabilityCompletionRange {
	const lower = Math.max(0, Math.min(value.length, Math.min(start, end)));
	const upper = Math.max(lower, Math.min(value.length, Math.max(start, end)));
	if (lower !== upper) return { from: lower, to: upper };
	let from = lower;
	let to = lower;
	while (from > 0 && TOKEN_CHARACTER.test(value[from - 1]!)) from -= 1;
	while (to < value.length && TOKEN_CHARACTER.test(value[to]!)) to += 1;
	return { from, to };
}

/**
 * Bind a native textarea and disclosure button to caller-owned suggestions.
 * The caller supplies catalog/context results and a revision; this utility only
 * replaces a lexical range and never interprets editor source.
 */
export function bindCapabilityCompletion(options: CapabilityCompletionOptions): () => void {
	const { editor, trigger, list, getSnapshot } = options;
	const document = editor.ownerDocument;
	const listId = list.id || `capability-completion-list-${++completionListSequence}`;
	list.id = listId;
	list.hidden = true;
	list.classList.add('capability-completion__list');
	list.setAttribute('role', 'group');
	list.setAttribute('aria-label', options.listLabel);
	trigger.setAttribute('aria-controls', listId);
	trigger.setAttribute('aria-expanded', 'false');
	trigger.classList.add('capability-completion__trigger');

	let buttons: HTMLButtonElement[] = [];
	let opened: { value: string; start: number; end: number; revision: string | number } | null = null;

	const close = (returnFocus = false): void => {
		opened = null;
		list.hidden = true;
		trigger.setAttribute('aria-expanded', 'false');
		if (returnFocus) editor.focus();
	};

	const choose = (item: CapabilityCompletionItem): void => {
		if (!opened) return;
		const snapshot = getSnapshot();
		if (snapshot.revision !== opened.revision || editor.value !== opened.value ||
			editor.selectionStart !== opened.start || editor.selectionEnd !== opened.end) {
			close();
			return;
		}
		const range = (options.rangeForSelection ?? capabilityCompletionRange)(editor.value, opened.start, opened.end);
		editor.setRangeText(item.insertText, range.from, range.to, 'end');
		editor.dispatchEvent(new Event('input', { bubbles: true }));
		close(true);
	};

	const open = (last = false): void => {
		const snapshot = getSnapshot();
		if (!snapshot.items.length) {
			close();
			return;
		}
		if (snapshot.items.length > MAX_COMPLETION_ITEMS) throw new RangeError(`Completion list exceeds ${MAX_COMPLETION_ITEMS} items`);
		const start = editor.selectionStart;
		const end = editor.selectionEnd;
		opened = { value: editor.value, start, end, revision: snapshot.revision };
		buttons = snapshot.items.map((item, index) => {
			const button = document.createElement('button');
			button.type = 'button';
			button.className = 'capability-completion__item';
			button.dataset.completionId = item.id;
			button.dataset.completionIndex = String(index);
			button.textContent = item.label;
			if (item.detail) button.setAttribute('aria-description', item.detail);
			button.addEventListener('click', () => choose(item));
			return button;
		});
		list.replaceChildren(...buttons);
		list.hidden = false;
		trigger.setAttribute('aria-expanded', 'true');
		buttons[last ? buttons.length - 1 : 0]?.focus();
	};

	const onEditorKeydown = (event: KeyboardEvent): void => {
		if (event.code !== 'Space' || !event.ctrlKey || event.altKey || event.metaKey || event.isComposing
			|| !getSnapshot().items.length) return;
		event.preventDefault();
		open();
	};
	const onTriggerClick = (): void => {
		if (opened) {
			close();
			return;
		}
		open();
	};
	const onTriggerKeydown = (event: KeyboardEvent): void => {
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			open(event.key === 'ArrowUp');
		} else if (event.key === 'Escape' && opened) {
			event.preventDefault();
			close(true);
		}
	};
	const onListKeydown = (event: KeyboardEvent): void => {
		if (!opened) return;
		if (event.key === 'Escape') {
			event.preventDefault();
			close(true);
			return;
		}
		const targetIndex = buttons.indexOf(event.target as HTMLButtonElement);
		if (targetIndex < 0 || !buttons.length) return;
		let next = targetIndex;
		if (event.key === 'ArrowDown') next = (targetIndex + 1) % buttons.length;
		else if (event.key === 'ArrowUp') next = (targetIndex + buttons.length - 1) % buttons.length;
		else if (event.key === 'Home') next = 0;
		else if (event.key === 'End') next = buttons.length - 1;
		else return;
		event.preventDefault();
		buttons[next]?.focus();
	};
	const onListFocusout = (event: FocusEvent): void => {
		const next = event.relatedTarget;
		if (next !== trigger && !list.contains(next as Node | null)) close();
	};

	editor.addEventListener('keydown', onEditorKeydown);
	trigger.addEventListener('click', onTriggerClick);
	trigger.addEventListener('keydown', onTriggerKeydown);
	list.addEventListener('keydown', onListKeydown);
	list.addEventListener('focusout', onListFocusout);

	return () => {
		close();
		editor.removeEventListener('keydown', onEditorKeydown);
		trigger.removeEventListener('click', onTriggerClick);
		trigger.removeEventListener('keydown', onTriggerKeydown);
		list.removeEventListener('keydown', onListKeydown);
		list.removeEventListener('focusout', onListFocusout);
		trigger.removeAttribute('aria-controls');
		trigger.removeAttribute('aria-expanded');
		list.removeAttribute('role');
		list.removeAttribute('aria-label');
		list.classList.remove('capability-completion__list');
		trigger.classList.remove('capability-completion__trigger');
		list.hidden = false;
	};
}
