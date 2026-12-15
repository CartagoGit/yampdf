import { expect, test } from 'bun:test';
import { bindCapabilityCompletion, capabilityCompletionRange, type CapabilityCompletionItem } from '../src/client/capability-completion.ui.ts';

let fakeDocument: { activeElement: FakeElement | null; createElement: (tagName: string) => FakeElement };

class FakeEventTarget {
	readonly listeners = new Map<string, Set<(event: FakeEvent) => void>>();
	addEventListener(type: string, listener: (event: FakeEvent) => void): void {
		const listeners = this.listeners.get(type) ?? new Set();
		listeners.add(listener);
		this.listeners.set(type, listeners);
	}
	removeEventListener(type: string, listener: (event: FakeEvent) => void): void { this.listeners.get(type)?.delete(listener); }
	dispatch(type: string, init: Partial<FakeEvent> = {}): FakeEvent {
		const event = new FakeEvent(type, this, init);
		for (const listener of this.listeners.get(type) ?? []) listener(event);
		return event;
	}
}

class FakeEvent {
	defaultPrevented = false;
	readonly key?: string;
	readonly code?: string;
	readonly ctrlKey?: boolean;
	readonly isComposing?: boolean;
	readonly target: unknown;
	readonly relatedTarget?: unknown;
	constructor(readonly type: string, target: unknown, init: Partial<FakeEvent>) {
		this.target = init.target ?? target;
		this.key = init.key;
		this.code = init.code;
		this.ctrlKey = init.ctrlKey;
		this.isComposing = init.isComposing;
		this.relatedTarget = init.relatedTarget;
	}
	preventDefault(): void { this.defaultPrevented = true; }
}

class FakeElement extends FakeEventTarget {
	readonly attributes = new Map<string, string>();
	readonly children: FakeElement[] = [];
	readonly dataset: Record<string, string> = {};
	readonly classes = new Set<string>();
	readonly classList = {
		add: (name: string) => this.classes.add(name),
		remove: (name: string) => this.classes.delete(name),
	};
	hidden = false;
	id = '';
	type = '';
	className = '';
	textContent = '';
	ownerDocument = fakeDocument;
	constructor(readonly tagName: string) { super(); }
	setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
	getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
	removeAttribute(name: string): void { this.attributes.delete(name); }
	replaceChildren(...children: FakeElement[]): void { this.children.splice(0, this.children.length, ...children); }
	contains(node: unknown): boolean { return this.children.includes(node as FakeElement); }
	focus(): void { fakeDocument.activeElement = this; }
	click(): void { this.dispatch('click'); }
}

class FakeTextarea extends FakeElement {
	value = '';
	selectionStart = 0;
	selectionEnd = 0;
	inputEvents = 0;
	constructor() { super('textarea'); }
	setRangeText(text: string, start: number, end: number, selectionMode: 'end'): void {
		this.value = this.value.slice(0, start) + text + this.value.slice(end);
		this.selectionStart = this.selectionEnd = selectionMode === 'end' ? start + text.length : start;
	}
	dispatchEvent(_event: Event): boolean { this.inputEvents += 1; return true; }
}

fakeDocument = {
	activeElement: null as FakeElement | null,
	createElement: (tagName: string) => new FakeElement(tagName),
};

const bind = (value: string, items: readonly CapabilityCompletionItem[], readRevision: () => number) => {
	const editor = new FakeTextarea();
	editor.value = value;
	editor.selectionStart = editor.selectionEnd = value.indexOf('|');
	editor.value = value.replace('|', '');
	const trigger = new FakeElement('button');
	const list = new FakeElement('div');
	let revision = readRevision();
	const dispose = bindCapabilityCompletion({
		editor: editor as unknown as HTMLTextAreaElement,
		trigger: trigger as unknown as HTMLButtonElement,
		list: list as unknown as HTMLElement,
		listLabel: 'Suggestions',
		getSnapshot: () => ({ revision, items }),
	});
	return { editor, trigger, list, dispose, setRevision: (next: number) => { revision = next; } };
};

const items: readonly CapabilityCompletionItem[] = [
	{ id: 'merge', label: 'mergeBytes', insertText: 'mergeBytes' },
	{ id: 'inspect', label: 'inspect', insertText: 'inspect' },
];

test('completion replaces only the token at the caret and preserves surrounding source', () => {
	expect(capabilityCompletionRange('alpha.merge| beta', 11, 11)).toEqual({ from: 6, to: 11 });
	expect(capabilityCompletionRange('call(foo)', 5, 8)).toEqual({ from: 5, to: 8 });
	const ui = bind('const job = { operation: mer|ge, suffix: true };', items, () => 4);
	ui.trigger.click();
	expect(ui.list.hidden).toBe(false);
	expect(ui.trigger.getAttribute('aria-expanded')).toBe('true');
	expect(ui.list.children.map(({ textContent }) => textContent)).toEqual(['mergeBytes', 'inspect']);
	ui.list.children[0]!.click();
	expect(ui.editor.value).toBe('const job = { operation: mergeBytes, suffix: true };');
	expect(ui.editor.inputEvents).toBe(1);
	expect(ui.list.hidden).toBe(true);
	expect(fakeDocument.activeElement).toBe(ui.editor);
	ui.dispose();
});

test('keyboard navigation is explicit, Escape returns editor focus, and Tab is not trapped', () => {
	const ui = bind('merge|', items, () => 1);
	ui.trigger.dispatch('keydown', { key: 'ArrowDown' });
	expect(fakeDocument.activeElement).toBe(ui.list.children[0]!);
	const down = ui.list.dispatch('keydown', { key: 'ArrowDown', target: ui.list.children[0] });
	expect(down.defaultPrevented).toBe(true);
	expect(fakeDocument.activeElement).toBe(ui.list.children[1]!);
	const tab = ui.list.dispatch('keydown', { key: 'Tab', target: ui.list.children[1] });
	expect(tab.defaultPrevented).toBe(false);
	ui.list.dispatch('keydown', { key: 'Escape', target: ui.list.children[1] });
	expect(ui.list.hidden).toBe(true);
	expect(ui.trigger.getAttribute('aria-expanded')).toBe('false');
	expect(fakeDocument.activeElement).toBe(ui.editor);
	ui.dispose();
});

test('a stale editor value or capability revision cannot apply an old suggestion', () => {
	const ui = bind('unknown|', items, () => 2);
	ui.trigger.click();
	ui.setRevision(3);
	ui.list.children[0]!.click();
	expect(ui.editor.value).toBe('unknown');
	expect(ui.list.hidden).toBe(true);
	ui.dispose();

	const edited = bind('unknown|', items, () => 2);
	edited.trigger.click();
	edited.editor.value = 'changed';
	edited.list.children[0]!.click();
	expect(edited.editor.value).toBe('changed');
	expect(edited.editor.inputEvents).toBe(0);
	edited.dispose();
});

test('Control+Space opens suggestions from the native textarea only when items are available', () => {
	const ui = bind('mer|ge', items, () => 1);
	const compose = ui.editor.dispatch('keydown', { code: 'Space', ctrlKey: true, isComposing: true });
	expect(compose.defaultPrevented).toBe(false);
	const shortcut = ui.editor.dispatch('keydown', { code: 'Space', ctrlKey: true });
	expect(shortcut.defaultPrevented).toBe(true);
	expect(fakeDocument.activeElement).toBe(ui.list.children[0]!);
	ui.dispose();

	const empty = bind('untouched|', [], () => 1);
	expect(empty.editor.dispatch('keydown', { code: 'Space', ctrlKey: true }).defaultPrevented).toBe(false);
	expect(empty.list.hidden).toBe(true);
	empty.dispose();
});
