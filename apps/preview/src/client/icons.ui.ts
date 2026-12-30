import { languageIconHref } from '../../../../libs/app-shell/language-icons.constant.ts';
import { applyTechnologyIcon } from '../../../../libs/app-shell/dropdown.ui.ts';
import { PREFERENCE_ICONS } from '../../../../libs/app-shell/preferences.component.tsx';

// Local SVG icon vocabulary shared by the preview shell. Keeping these marks
// inline preserves the preview's offline-only behavior and avoids a UI runtime.
export type UiIconName =
	| 'code'
	| 'download'
	| 'external-link'
	| 'eye'
	| 'fit-width'
	| 'fit-page-height'
	| 'fit-all-pages'
	| 'reset-view'
	| 'refresh'
	| 'template-save'
	| 'upload'
	| 'fullscreen'
	| 'language'
	| 'palette'
	| 'save'
	| 'sparkles'
	| 'zoom-in'
	| 'zoom-out';

import { svgMarkup, type IconDefinition } from '../../../../libs/app-shell/owner-profiles.ui.ts';
export { profileIcon, type ProfileIconName } from '../../../../libs/app-shell/owner-profiles.ui.ts';

export const LANGUAGE_FLAG_PATHS = {
	ar: '/assets/preview/flags/ar.svg',
	bn: '/assets/preview/flags/bn.svg',
	de: '/assets/preview/flags/de.svg',
	en: '/assets/preview/flags/en.svg',
	es: '/assets/preview/flags/es.svg',
	fr: '/assets/preview/flags/fr.svg',
	hi: '/assets/preview/flags/hi.svg',
	hr: '/assets/preview/flags/hr.svg',
	id: '/assets/preview/flags/id.svg',
	it: '/assets/preview/flags/it.svg',
	ja: '/assets/preview/flags/ja.svg',
	ko: '/assets/preview/flags/ko.svg',
	pl: '/assets/preview/flags/pl.svg',
	pt: '/assets/preview/flags/pt.svg',
	ru: '/assets/preview/flags/ru.svg',
	tr: '/assets/preview/flags/tr.svg',
	uk: '/assets/preview/flags/uk.svg',
	'zh-cn': '/assets/preview/flags/zh-cn.svg',
	'zh-tw': '/assets/preview/flags/zh-tw.svg',
} as const;

export const TECHNOLOGY_ICON_PATHS = {
	c: '/assets/preview/icons/c.svg',
	css: '/assets/preview/icons/css3.svg',
	html: '/assets/preview/icons/html5.svg',
	javascript: '/assets/preview/icons/javascript.svg',
	less: '/assets/preview/icons/less.svg',
	php: '/assets/preview/icons/php.svg',
	python: '/assets/preview/icons/python.svg',
	sass: '/assets/preview/icons/sass.svg',
	typescript: '/assets/preview/icons/typescript.svg',
} as const;

export type TechnologyIconName = keyof typeof TECHNOLOGY_ICON_PATHS;

function technologyUrl(source: string): string {
	const assets = document.documentElement.dataset.readerAssets;
	return assets ? source.replace(/^\/assets\//, assets) : source;
}

export function sdkLanguageIcon(id: string, assets = typeof document === 'undefined' ? undefined : document.documentElement.dataset.readerAssets): string | undefined {
	const base = assets?.replace(/assets\/$/u, '') ?? '/';
	return languageIconHref(base, id.replace(/^web-/u, ''));
}

export function mountTechnologyIcons(root: ParentNode = document): void {
	root.querySelectorAll<HTMLElement>('[data-technology-icon]').forEach((element) => {
		const name = element.dataset.technologyIcon as TechnologyIconName | undefined;
		const source = name ? TECHNOLOGY_ICON_PATHS[name] : undefined;
		if (source) applyTechnologyIcon(element, technologyUrl(source));
	});
}

const preloadedTechnologyImages = new Map<string, HTMLImageElement>();

export function preloadTechnologyIcons(root: Document = document): void {
	for (const source of Object.values(TECHNOLOGY_ICON_PATHS)) {
		if (preloadedTechnologyImages.has(source)) continue;
		const image = root.createElement('img');
		image.decoding = 'async';
		image.src = technologyUrl(source);
		preloadedTechnologyImages.set(source, image);
	}
	root.documentElement.dataset.technologyPreloads = String(preloadedTechnologyImages.size);
}

const UI_ICONS: Record<UiIconName, IconDefinition> = {
	code: { content: '<path d="m8 9-4 3 4 3"/><path d="m16 9 4 3-4 3"/><path d="m14.5 5-5 14"/>' },
	download: { content: '<path d="M12 3v12m-4-4 4 4 4-4"/><path d="M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>' },
	'external-link': { content: '<path d="M15 3h6v6"/><path d="m10 14 11-11"/><path d="M21 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h6"/>' },
	eye: { content: '<path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0Z"/><circle cx="12" cy="12" r="3"/>' },
	'fit-width': { content: '<path d="M8 3 4 7l4 4"/><path d="M4 7h5"/><path d="m16 3 4 4-4 4"/><path d="M20 7h-5"/><path d="M4 17h16v4H4z"/>' },
	'fit-page-height': { content: '<rect x="5" y="3" width="14" height="18" rx="1"/><path d="m9 8 3-3 3 3M9 16l3 3 3-3M12 5v14"/>' },
	'fit-all-pages': { content: '<path d="M8 3h11v15H8zM5 6H3v15h11"/><path d="m10 8 3-3 3 3M10 13l3 3 3-3M13 5v11"/>' },
	'reset-view': { content: '<path d="M4 4v5h5M4.8 9A8 8 0 1 1 5 17"/><path d="M9 9h6v6H9z"/>' },
	refresh: { content: '<path d="M20 6v5h-5"/><path d="M4 18v-5h5"/><path d="M5.6 9a7 7 0 0 1 11.7-2.7L20 11M4 13l2.7 4.7A7 7 0 0 0 18.4 15"/>' },
	'template-save': { content: '<path d="M5 3h10l4 4v14H5z"/><path d="M8 3v6h6M8 15h8M12 11v8"/>' },
	upload: { content: '<path d="M12 16V4m-4 4 4-4 4 4"/><path d="M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>' },
	fullscreen: { content: '<path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"/>' },
	language: { content: PREFERENCE_ICONS.language },
	palette: { content: PREFERENCE_ICONS.palette },
	save: { content: '<path d="M5 3h12l4 4v14H5z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/>' },
	sparkles: { content: '<path d="m12 3 1.2 3.8L17 8l-3.8 1.2L12 13l-1.2-3.8L7 8l3.8-1.2L12 3Z"/><path d="m18.5 13 1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1 1-2.5ZM5 14l.8 2.2L8 17l-2.2.8L5 20l-.8-2.2L2 17l2.2-.8L5 14Z"/>' },
	'zoom-in': { content: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5M10.5 7.5v6M7.5 10.5h6"/>' },
	'zoom-out': { content: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5M7.5 10.5h6"/>' },
};

export function uiIcon(name: UiIconName, className = 'ui-icon'): string {
	return svgMarkup(UI_ICONS[name], className);
}
