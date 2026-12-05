// YamPdf preview — custom accessible dropdown. Replaces a native <select>
// (kept hidden for value/state) with a styled button + animated listbox so
// every open/close/hover carries the app's motion tokens. Pure DOM: works in
// the Bun bundle and is testable with a minimal fake document in bun test.
// Keyboard: Enter/Space/Arrows open, Arrows move, Enter picks, Esc closes,
// Home/End jump, typeahead by first letter. ARIA combobox pattern.

export interface DropdownOption {
	value: string;
	label: string;
	group?: string;
}

export interface Dropdown {
	/** Rebuild the menu from the hidden select's current options. */
	refresh(): void;
	/** Current value (mirrors the hidden select). */
	readonly value: string;
	setValue(v: string): void;
	destroy(): void;
}

function collectOptions(select: HTMLSelectElement): DropdownOption[] {
	const out: DropdownOption[] = [];
	for (const child of Array.from(select.children)) {
		if (child instanceof HTMLOptGroupElement) {
			for (const opt of Array.from(child.children)) {
				if (opt instanceof HTMLOptionElement) out.push({ value: opt.value, label: opt.textContent ?? opt.value, group: child.label });
			}
		} else if (child instanceof HTMLOptionElement) {
			out.push({ value: child.value, label: child.textContent ?? child.value });
		}
	}
	return out;
}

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
	btn.setAttribute('aria-haspopup', 'listbox');
	btn.setAttribute('aria-expanded', 'false');
	const btnLabel = document.createElement('span');
	btnLabel.className = 'dd-value';
	const caret = document.createElement('span');
	caret.className = 'dd-caret';
	caret.setAttribute('aria-hidden', 'true');
	caret.innerHTML = '<svg viewBox="0 0 10 6" width="10" height="6"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
	btn.append(btnLabel, caret);

	const menu = document.createElement('div');
	menu.className = 'dd-menu';
	menu.setAttribute('role', 'listbox');
	menu.tabIndex = -1;
	wrap.append(btn, menu);

	let options: DropdownOption[] = [];
	let open = false;
	let active = -1;

	function currentLabel(): string {
		const cur = options.find((o) => o.value === select.value);
		return cur && cur.value !== '' ? cur.label : (opts.placeholder ?? cur?.label ?? '');
	}
	function syncButton(): void {
		btnLabel.textContent = currentLabel();
		btn.classList.toggle('dd-placeholder', select.value === '');
	}
	function renderMenu(): void {
		menu.innerHTML = '';
		let lastGroup: string | undefined;
		options.forEach((o, i) => {
			if (o.group && o.group !== lastGroup) {
				const g = document.createElement('div');
				g.className = 'dd-group';
				g.textContent = o.group;
				menu.appendChild(g);
				lastGroup = o.group;
			}
			const item = document.createElement('div');
			item.className = 'dd-option';
			item.setAttribute('role', 'option');
			item.id = `${select.id}-opt-${i}`;
			item.dataset.value = o.value;
			item.textContent = o.label;
			item.setAttribute('aria-selected', String(o.value === select.value));
			item.classList.toggle('selected', o.value === select.value);
			item.addEventListener('pointerenter', () => setActive(i, false));
			item.addEventListener('click', () => { pick(i); close(); btn.focus(); });
			menu.appendChild(item);
		});
	}
	function setActive(i: number, scroll = true): void {
		active = i;
		const items = menu.querySelectorAll<HTMLElement>('.dd-option');
		items.forEach((el, j) => el.classList.toggle('active', j === i));
		if (scroll && items[i]) items[i].scrollIntoView({ block: 'nearest' });
		if (items[i]) btn.setAttribute('aria-activedescendant', items[i].id);
		else btn.removeAttribute('aria-activedescendant');
	}
	function pick(i: number): void {
		const o = options[i];
		if (!o) return;
		select.value = o.value;
		select.dispatchEvent(new Event('change', { bubbles: true }));
		syncButton();
		renderMenu();
	}
	function openMenu(): void {
		if (open) return;
		open = true;
		renderMenu();
		wrap.classList.add('open');
		btn.setAttribute('aria-expanded', 'true');
		setActive(Math.max(0, options.findIndex((o) => o.value === select.value)));
	}
	function close(): void {
		if (!open) return;
		open = false;
		wrap.classList.remove('open');
		btn.setAttribute('aria-expanded', 'false');
		btn.removeAttribute('aria-activedescendant');
	}
	function onDocPointer(ev: Event): void {
		if (!wrap.contains(ev.target as Node)) close();
	}
	btn.addEventListener('click', () => (open ? close() : openMenu()));
	btn.addEventListener('keydown', (ev) => {
		const selectable = options.map((o, i) => ({ o, i })).filter(({ o }) => o.value !== '');
		switch (ev.key) {
			case 'ArrowDown': case 'ArrowUp': case 'Enter': case ' ':
				ev.preventDefault();
				if (!open) { openMenu(); return; }
				if (ev.key === 'Enter' || ev.key === ' ') { pick(active); close(); return; }
				setActive(Math.min(options.length - 1, Math.max(0, active + (ev.key === 'ArrowDown' ? 1 : -1))));
				return;
			case 'Escape': ev.preventDefault(); close(); return;
			case 'Home': if (open) { ev.preventDefault(); setActive(selectable[0]?.i ?? 0); } return;
			case 'End': if (open) { ev.preventDefault(); setActive(selectable[selectable.length - 1]?.i ?? options.length - 1); } return;
			case 'Tab': close(); return;
			default:
				if (ev.key.length === 1 && /\S/.test(ev.key)) {
					const k = ev.key.toLowerCase();
					const hit = options.find((o) => o.value !== '' && o.label.toLowerCase().startsWith(k));
					if (hit) { if (!open) openMenu(); setActive(options.indexOf(hit)); }
				}
		}
	});
	document.addEventListener('pointerdown', onDocPointer);

	const api: Dropdown = {
		refresh() { options = collectOptions(select); syncButton(); if (open) renderMenu(); },
		get value() { return select.value; },
		setValue(v: string) { select.value = v; syncButton(); renderMenu(); },
		destroy() {
			document.removeEventListener('pointerdown', onDocPointer);
			select.classList.remove('dd-native');
			wrap.parentNode?.insertBefore(select, wrap);
			wrap.remove();
		},
	};
	api.refresh();
	return api;
}