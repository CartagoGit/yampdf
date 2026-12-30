// YamPdf custom accessible dropdown. Replaces a native <select>
// (kept hidden for value/state) with a styled button + animated listbox so
// every open/close/hover carries the app's motion tokens. Pure DOM: works in
// the Bun bundle and uses the select-only ARIA combobox pattern.
// Keyboard: Enter/Space/Arrows open, Arrows move, Enter picks, Esc closes,
// Home/End jump, typeahead by first letter.

import { isAppTheme } from './preferences.service.ts';

export interface DropdownOption {
	value: string;
	label: string;
	group?: string;
	disabled?: boolean;
	iconSrc?: string;
	iconAlt?: string;
	swatch?: string;
	detail?: string;
}

export interface Dropdown {
	/** Rebuild the menu from the hidden select's current options. */
	refresh(): void;
	/** Current value (mirrors the hidden select). */
	readonly value: string;
	setValue(v: string): void;
	destroy(): void;
}

export function normalizeDropdownIconSrc(value: string | undefined): string | undefined {
	return value && /^\/(?:[a-z0-9_-]+\/)*assets\/(?:preview\/flags|languages)\/[a-z0-9-]+\.svg$/i.test(value) ? value : undefined;
}
export function normalizeDropdownSwatch(value: string | undefined): string | undefined {
	return isAppTheme(value)
		? `var(--theme-swatch-${value})`
		: undefined;
}
export function normalizeDropdownText(value: string | undefined): string | undefined {
	const normalized = value?.normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
	return normalized ? normalized.slice(0, 120) : undefined;
}
function optionFromElement(option: HTMLOptionElement, group?: string): DropdownOption {
	return {
		value: option.value,
		label: option.textContent ?? option.value,
		disabled: option.matches(':disabled'),
		group,
		iconSrc: normalizeDropdownIconSrc(option.dataset.iconSrc),
		iconAlt: normalizeDropdownText(option.dataset.iconAlt),
		swatch: normalizeDropdownSwatch(option.dataset.swatch),
		detail: normalizeDropdownText(option.dataset.detail),
	};
}
function collectOptions(select: HTMLSelectElement): DropdownOption[] {
	const out: DropdownOption[] = [];
	for (const child of Array.from(select.children)) {
		if (child instanceof HTMLOptGroupElement) {
			for (const opt of Array.from(child.children)) {
				if (opt instanceof HTMLOptionElement) out.push(optionFromElement(opt, child.label));
			}
		} else if (child instanceof HTMLOptionElement) {
			out.push(optionFromElement(child));
		}
	}
	return out;
}

function sameOptionVisual(previous: DropdownOption, next: DropdownOption): boolean {
	return previous.iconSrc === next.iconSrc && previous.iconAlt === next.iconAlt && previous.swatch === next.swatch;
}

function sameOption(previous: DropdownOption, next: DropdownOption): boolean {
	return previous.value === next.value && previous.label === next.label && previous.detail === next.detail
		&& previous.group === next.group && previous.disabled === next.disabled && sameOptionVisual(previous, next);
}

function optionVisual(option: DropdownOption): HTMLElement | null {
	if (option.iconSrc) {
		const image = document.createElement('img');
		image.className = 'dd-option-icon';
		image.dataset.iconKind = option.iconSrc.includes('/assets/languages/') ? 'language' : 'flag';
		image.src = option.iconSrc;
		image.alt = option.iconAlt ?? '';
		image.style.width = '18px';
		image.style.height = '18px';
		image.style.objectFit = 'contain';
		image.style.flex = '0 0 18px';
		image.setAttribute('aria-hidden', option.iconAlt ? 'false' : 'true');
		return image;
	}
	if (option.swatch) {
		const swatch = document.createElement('span');
		swatch.className = 'dd-option-swatch';
		swatch.style.backgroundColor = option.swatch;
		swatch.style.width = '14px';
		swatch.style.height = '14px';
		swatch.style.borderRadius = '3px';
		swatch.style.flex = '0 0 14px';
		swatch.setAttribute('aria-hidden', 'true');
		return swatch;
	}
	return null;
}
function optionText(option: DropdownOption, className: string): HTMLSpanElement {
	const text = document.createElement('span');
	text.className = className;
	text.style.display = 'flex';
	text.style.flexDirection = 'column';
	text.style.minWidth = '0';
	const label = document.createElement('span');
	label.className = 'dd-option-label';
	label.textContent = option.label;
	text.append(label);
	if (option.detail) {
		const detail = document.createElement('small');
		detail.className = 'dd-option-detail';
		detail.textContent = option.detail;
		text.append(detail);
	}
	return text;
}

function nativeLabelText(label: HTMLLabelElement, wrap: HTMLElement): string {
	const text = label.ownerDocument.createTreeWalker(label, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
		acceptNode(node) {
			if (node === wrap || (node instanceof Element && node.matches('[hidden], [aria-hidden="true"]'))) {
				return NodeFilter.FILTER_REJECT;
			}
			return node.nodeType === Node.TEXT_NODE ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
		},
	});
	let content = '';
	while (text.nextNode()) content += text.currentNode.textContent;
	return content.replace(/\s+/gu, ' ').trim();
}

let dropdownSequence = 0;

/**
 * Enhance a native select into a styled dropdown. The select stays in the DOM
 * (hidden) so existing `.value` reads/writes and 'change' listeners keep
 * working; picking an option sets select.value and dispatches 'change'.
 */
export function enhanceDropdown(select: HTMLSelectElement, opts: { placeholder?: string } = {}): Dropdown {
	const wrap = document.createElement('div');
	wrap.className = 'dd';
	select.classList.add('dd-native');
	select.parentNode!.insertBefore(wrap, select);
	wrap.appendChild(select);

	const btn = document.createElement('button');
	btn.type = 'button';
	btn.className = 'dd-btn';
	btn.setAttribute('role', 'combobox');
	btn.setAttribute('aria-haspopup', 'listbox');
	btn.setAttribute('aria-expanded', 'false');
	const btnVisual = document.createElement('span');
	btnVisual.className = 'dd-visual';
	const btnLabel = document.createElement('span');
	btnLabel.className = 'dd-value';
	const caret = document.createElement('span');
	caret.className = 'dd-caret';
	caret.setAttribute('aria-hidden', 'true');
	caret.innerHTML = '<svg viewBox="0 0 10 6" width="10" height="6"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
	btn.append(btnVisual, btnLabel, caret);

	const menu = document.createElement('div');
	menu.className = 'dd-menu';
	menu.id = `yampdf-dropdown-${++dropdownSequence}`;
	menu.inert = true;
	menu.setAttribute('role', 'listbox');
	menu.tabIndex = -1;
	btn.setAttribute('aria-controls', menu.id);
	wrap.append(btn, menu);

	let options: DropdownOption[] = [];
	let buttonOption: DropdownOption | undefined;
	let renderedOptions: DropdownOption[] | undefined;
	let menuItems: HTMLElement[] = [];
	let menuSelection = -1;
	let open = false;
	let active = -1;

	function syncNativeState(): void {
		btn.disabled = select.matches(':disabled');
		btn.tabIndex = select.tabIndex;
		if (btn.disabled) close();

		const description = select.getAttribute('aria-describedby');
		if (description) btn.setAttribute('aria-describedby', description);
		else btn.removeAttribute('aria-describedby');
		const labelledBy = select.getAttribute('aria-labelledby')?.trim();
		if (labelledBy) btn.setAttribute('aria-labelledby', labelledBy);
		else btn.removeAttribute('aria-labelledby');
		const label = select.getAttribute('aria-label')?.trim()
			|| Array.from(select.labels ?? [], (node) => nativeLabelText(node, wrap)).filter(Boolean).join(' ')
			|| select.title.trim();
		if (label) btn.setAttribute('aria-label', label);
		else btn.removeAttribute('aria-label');
	}

	const nativeObserver = new MutationObserver((mutations) => {
		if (mutations.some(({ target }) => target === select || !wrap.contains(target))) syncNativeState();
	});

	const knownLabels = new Set<HTMLLabelElement>();
	let boundLabels = new AbortController();
	function onLabelClick(event: MouseEvent): void {
		const label = event.currentTarget;
		const target = event.target;
		if (event.defaultPrevented || select.matches(':disabled') || !(label instanceof HTMLLabelElement)
			|| label.control !== select || !(target instanceof Element) || wrap.contains(target)
			|| target.closest('a, button, input, select, textarea')) return;
		event.preventDefault();
		btn.focus();
	}
	function observeNativeState(): void {
		nativeObserver.disconnect();
		boundLabels.abort();
		boundLabels = new AbortController();
		nativeObserver.observe(select, { attributeFilter: ['disabled', 'aria-label', 'aria-labelledby', 'aria-describedby', 'title', 'tabindex'] });
		// Keep watching labels whose "for" temporarily points at another control.
		for (const label of knownLabels) if (!label.isConnected) knownLabels.delete(label);
		for (const label of select.labels ?? []) knownLabels.add(label);
		for (const label of knownLabels) {
			label.addEventListener('click', onLabelClick, { signal: boundLabels.signal });
			nativeObserver.observe(label, {
				attributeFilter: ['for', 'hidden', 'aria-hidden'],
				childList: true,
				characterData: true,
				subtree: true,
			});
		}
		for (let ancestor = select.parentElement; ancestor; ancestor = ancestor.parentElement) {
			if (ancestor instanceof HTMLFieldSetElement) nativeObserver.observe(ancestor, { attributeFilter: ['disabled'] });
		}
	}

	function currentLabel(): string {
		const cur = options[select.selectedIndex];
		return cur && cur.value !== '' ? cur.label : (opts.placeholder ?? cur?.label ?? '');
	}
	function syncButton(): void {
		const option = options[select.selectedIndex] ?? { value: select.value, label: currentLabel() };
		if (!buttonOption || !sameOptionVisual(buttonOption, option)) {
			const visual = optionVisual(option);
			btnVisual.replaceChildren(...(visual ? [visual] : []));
			btnVisual.hidden = !visual;
		}
		if (!buttonOption || buttonOption.label !== option.label || buttonOption.detail !== option.detail) {
			btnLabel.replaceChildren(optionText(option, 'dd-option-copy'));
		}
		buttonOption = option;
		btn.classList.toggle('dd-placeholder', select.value === '');
	}
	function renderMenu(): void {
		const selectedIndex = select.selectedIndex;
		if (renderedOptions === options) {
			if (menuSelection === selectedIndex) return;
			menuItems[menuSelection]?.setAttribute('aria-selected', 'false');
			menuItems[menuSelection]?.classList.remove('selected');
			menuItems[selectedIndex]?.setAttribute('aria-selected', 'true');
			menuItems[selectedIndex]?.classList.add('selected');
			menuSelection = selectedIndex;
			return;
		}
		menu.innerHTML = '';
		let lastGroup: string | undefined;
		menuItems = options.map((o, i) => {
			if (o.group && o.group !== lastGroup) {
				const g = document.createElement('div');
				g.className = 'dd-group';
				g.textContent = o.group;
				menu.appendChild(g);
				lastGroup = o.group;
			}
			const item = document.createElement('div');
			item.className = 'dd-option';
			item.style.display = 'flex';
			item.style.alignItems = 'center';
			item.style.gap = '8px';
			item.setAttribute('role', 'option');
			item.id = `${menu.id}-option-${i}`;
			item.dataset.value = o.value;
			const visual = optionVisual(o);
			if (visual) item.append(visual);
			item.append(optionText(o, 'dd-option-copy'));
			if (o.disabled) item.setAttribute('aria-disabled', 'true');
			item.setAttribute('aria-selected', String(i === selectedIndex));
			item.classList.toggle('selected', i === selectedIndex);
			item.addEventListener('pointerenter', () => setActive(i, false));
			item.addEventListener('click', () => { if (open && !o.disabled) { pick(i); close(); btn.focus(); } });
			menu.appendChild(item);
			return item;
		});
		renderedOptions = options;
		menuSelection = selectedIndex;
	}
	function setActive(i: number, scroll = true): void {
		active = i;
		menuItems.forEach((el, j) => el.classList.toggle('active', j === i));
		if (scroll && menuItems[i]) menuItems[i].scrollIntoView({ block: 'nearest' });
		if (menuItems[i]) btn.setAttribute('aria-activedescendant', menuItems[i].id);
		else btn.removeAttribute('aria-activedescendant');
	}
	function pick(i: number): void {
		const o = options[i];
		if (!o || o.disabled || select.matches(':disabled')) return;
		select.value = o.value;
		select.dispatchEvent(new Event('change', { bubbles: true }));
		syncButton();
		renderMenu();
	}
	function openMenu(): void {
		if (open || select.matches(':disabled')) return;
		open = true;
		menu.inert = false;
		renderMenu();
		wrap.classList.add('open');
		btn.setAttribute('aria-expanded', 'true');
		setActive(Math.max(0, select.selectedIndex));
	}
	function close(): void {
		if (!open) return;
		open = false;
		menu.inert = true;
		wrap.classList.remove('open');
		btn.setAttribute('aria-expanded', 'false');
		btn.removeAttribute('aria-activedescendant');
	}
	function onDocPointer(ev: Event): void {
		if (!wrap.contains(ev.target as Node)) close();
	}
	btn.addEventListener('click', () => (open ? close() : openMenu()));
	btn.addEventListener('keydown', (ev) => {
		if (select.matches(':disabled')) return;
		const selectable = options.map((o, i) => ({ o, i })).filter(({ o }) => !o.disabled && o.value !== '');
		switch (ev.key) {
			case 'ArrowDown': case 'ArrowUp': case 'Enter': case ' ':
				ev.preventDefault();
				if (!open) { openMenu(); return; }
				if (ev.key === 'Enter' || ev.key === ' ') {
					if (!options[active]?.disabled) { pick(active); close(); }
					return;
				}
				setActive(Math.min(options.length - 1, Math.max(0, active + (ev.key === 'ArrowDown' ? 1 : -1))));
				return;
			case 'Escape': ev.preventDefault(); close(); return;
			case 'Home': if (open) { ev.preventDefault(); setActive(selectable[0]?.i ?? 0); } return;
			case 'End': if (open) { ev.preventDefault(); setActive(selectable[selectable.length - 1]?.i ?? options.length - 1); } return;
			case 'Tab': close(); return;
			default:
				if (ev.key.length === 1 && /\S/.test(ev.key)) {
					const k = ev.key.toLowerCase();
					const hit = options.find((o) => !o.disabled && o.value !== '' && o.label.toLowerCase().startsWith(k));
					if (hit) { if (!open) openMenu(); setActive(options.indexOf(hit)); }
				}
		}
	});
	document.addEventListener('pointerdown', onDocPointer);

	const api: Dropdown = {
		refresh() {
			const next = collectOptions(select);
			if (next.length !== options.length || next.some((option, i) => !sameOption(option, options[i]!))) {
				options = next;
			}
			syncNativeState();
			syncButton();
			if (open) {
				renderMenu();
				setActive(Math.min(active, options.length - 1), false);
			}
			observeNativeState();
		},
		get value() { return select.value; },
		setValue(v: string) { select.value = v; syncButton(); renderMenu(); },
		destroy() {
			nativeObserver.disconnect();
			boundLabels.abort();
			document.removeEventListener('pointerdown', onDocPointer);
			select.classList.remove('dd-native');
			wrap.parentNode?.insertBefore(select, wrap);
			wrap.remove();
		},
	};
	api.refresh();
	return api;
}
