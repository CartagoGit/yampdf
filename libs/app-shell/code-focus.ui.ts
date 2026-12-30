import { writeCodeToClipboard } from './clipboard.ui.ts';

const labels = {
	en: ['Expand code', 'Restore size', 'Copy code', 'Copied', 'Copy failed', 'Show only this file', 'Show all files'],
	es: ['Ampliar código', 'Restaurar tamaño', 'Copiar código', 'Copiado', 'No se pudo copiar', 'Ver solo este archivo', 'Ver todos los archivos'],
	fr: ['Agrandir le code', 'Rétablir la taille', 'Copier le code', 'Copié', 'Échec de la copie', 'Afficher ce fichier seul', 'Afficher tous les fichiers'],
	pt: ['Ampliar código', 'Restaurar tamanho', 'Copiar código', 'Copiado', 'Falha ao copiar', 'Ver apenas este ficheiro', 'Ver todos os ficheiros'],
} as const;

export interface SourcePane {
	name: string;
	source: string;
	paint: (code: HTMLElement) => void;
}

const paths = {
	expand: 'M8 3H3v5M16 3h5v5M3 16v5h5m8 0h5v-5',
	restore: 'M3 8h5V3m8 0v5h5M3 16h5v5m8 0v-5h5',
	single: 'M3 4h18v16H3zM7 8h10M7 12h8',
	all: 'M3 4h18v16H3zM9 4v16M15 4v16',
	copy: 'M8 8h12v13H8zM15 5V3H3v13h2',
};

function iconButton(icon: keyof typeof paths, title: string) {
	const button = document.createElement('button');
	button.type = 'button';
	button.className = 'code-focus__action';
	button.dataset.codeAction = icon;
	button.setAttribute('aria-label', title);
	button.title = title;
	button.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[icon]}"/></svg>`;
	return button;
}

function sourcePanel(file: SourcePane, text: typeof labels[keyof typeof labels], multiple: boolean) {
	const section = document.createElement('section');
	section.className = 'code-focus__pane';
	const header = document.createElement('header');
	const name = document.createElement('strong');
	name.textContent = file.name;
	const status = document.createElement('span');
	status.setAttribute('role', 'status');
	const copy = iconButton('copy', file.name ? text[2] + ' · ' + file.name : text[2]);
	copy.addEventListener('click', async () => {
		status.textContent = '';
		try {
			await writeCodeToClipboard(file.source);
			status.textContent = text[3];
		} catch {
			status.textContent = text[4];
		}
	});
	header.append(name, status);
	if (multiple) {
		const showFile = file.name ? text[5] + ' · ' + file.name : text[5];
		const toggle = iconButton('single', showFile);
		let comparisonPosition: { element: HTMLElement; left: number; top: number }[] = [];
		toggle.addEventListener('click', () => {
			const grid = section.parentElement!;
			const only = toggle.dataset.codeAction === 'single';
			if (only) {
				comparisonPosition = [...grid.querySelectorAll('pre'), grid].map(element => ({
					element, left: element.scrollLeft, top: element.scrollTop,
				}));
			}
			for (const sibling of grid.children) {
				if (sibling instanceof HTMLElement) sibling.hidden = only && sibling !== section;
			}
			const action = only ? 'all' : 'single';
			toggle.dataset.codeAction = action;
			toggle.title = only ? text[6] : showFile;
			toggle.setAttribute('aria-label', toggle.title);
			toggle.querySelector('path')!.setAttribute('d', paths[action]);
			if (only) {
				section.scrollIntoView({ block: 'nearest' });
			} else {
				for (const { element, left, top } of comparisonPosition) {
					element.scrollTo({ left, top, behavior: 'instant' });
				}
				comparisonPosition = [];
			}
		});
		header.append(toggle);
	}
	header.append(copy);
	const pre = document.createElement('pre');
	pre.tabIndex = 0;
	const code = document.createElement('code');
	file.paint(code);
	pre.append(code);
	section.append(header, pre);
	return section;
}

/** Read the current source only on demand. A modal keeps the underlying editor and selection intact. */
export function bindCodeFocus(copy: HTMLButtonElement, read: () => SourcePane[], locale = () => document.documentElement.lang) {
	const strings = () => labels[locale().split('-')[0] as keyof typeof labels] ?? labels.en;
	const launch = iconButton('expand', strings()[0]);
	launch.setAttribute('aria-haspopup', 'dialog');
	copy.after(launch);
	const sync = () => {
		launch.disabled = copy.disabled;
		launch.title = strings()[0];
		launch.setAttribute('aria-label', launch.title);
	};
	sync();
	const observer = new MutationObserver(sync);
	observer.observe(copy, { attributes: true, attributeFilter: ['disabled', 'title'] });
	let active: HTMLDialogElement | undefined;
	launch.addEventListener('click', () => {
		if (active?.open) return;
		const files = read();
		if (!files.length) return;
		const text = strings();
		const dialog = document.createElement('dialog');
		active = dialog;
		dialog.className = 'code-focus';
		dialog.setAttribute('aria-label', text[0]);
		const restore = iconButton('restore', text[1]);
		restore.autofocus = true;
		restore.addEventListener('click', () => dialog.close());
		const grid = document.createElement('div');
		grid.className = 'code-focus__files';
		grid.append(...files.map(file => sourcePanel(file, text, files.length > 1)));
		dialog.append(restore, grid);
		dialog.addEventListener('close', () => {
			dialog.remove();
			active = undefined;
			launch.focus({ preventScroll: true });
		}, { once: true });
		document.body.append(dialog);
		dialog.showModal();
	});
	return () => {
		observer.disconnect();
		active?.close();
		launch.remove();
	};
}
