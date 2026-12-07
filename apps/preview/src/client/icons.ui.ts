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

export type ProfileIconName = 'docker' | 'github' | 'linkedin' | 'npm' | 'portfolio';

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

export function applyTechnologyIcon(element: HTMLElement, source: string): void {
	element.classList.add('technology-icon');
	element.dataset.iconKind = 'technology';
	element.style.setProperty('--technology-icon-mask', `url("${source}")`);
}

export function mountTechnologyIcons(root: ParentNode = document): void {
	root.querySelectorAll<HTMLElement>('[data-technology-icon]').forEach((element) => {
		const name = element.dataset.technologyIcon as TechnologyIconName | undefined;
		const source = name ? TECHNOLOGY_ICON_PATHS[name] : undefined;
		if (source) applyTechnologyIcon(element, source);
	});
}

export function preloadTechnologyIcons(root: Document = document): void {
	for (const source of Object.values(TECHNOLOGY_ICON_PATHS)) {
		const loaded = Array.from(root.head.querySelectorAll<HTMLLinkElement>('link[data-technology-preload]'))
			.some((link) => link.getAttribute('href') === source);
		if (loaded) continue;
		const link = root.createElement('link');
		link.rel = 'preload';
		link.as = 'image';
		link.type = 'image/svg+xml';
		link.crossOrigin = 'anonymous';
		link.href = source;
		link.dataset.technologyPreload = 'true';
		root.head.append(link);
	}
}

interface IconDefinition {
	content: string;
	fill?: string;
	mode?: 'fill' | 'stroke';
	viewBox?: string;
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
	language: { content: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>' },
	palette: { content: '<path d="M12 3a9 9 0 0 0 0 18h1.5a2 2 0 0 0 0-4H13a1.5 1.5 0 0 1 0-3h2.5A5.5 5.5 0 0 0 21 8.5 5.5 5.5 0 0 0 15.5 3H12Z"/><circle cx="7.5" cy="10" r=".8"/><circle cx="9.5" cy="6.8" r=".8"/><circle cx="14" cy="6.5" r=".8"/>' },
	save: { content: '<path d="M5 3h12l4 4v14H5z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/>' },
	sparkles: { content: '<path d="m12 3 1.2 3.8L17 8l-3.8 1.2L12 13l-1.2-3.8L7 8l3.8-1.2L12 3Z"/><path d="m18.5 13 1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1 1-2.5ZM5 14l.8 2.2L8 17l-2.2.8L5 20l-.8-2.2L2 17l2.2-.8L5 14Z"/>' },
	'zoom-in': { content: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5M10.5 7.5v6M7.5 10.5h6"/>' },
	'zoom-out': { content: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5M7.5 10.5h6"/>' },
};

const PROFILE_ICONS: Record<ProfileIconName, IconDefinition> = {
	docker: {
		mode: 'fill',
		viewBox: '0 0 1252 757.78',
		content: '<path d="M1077.76,0c-75.81,0-137.27,61.46-137.27,137.27C940.48,61.46,879.02,0,803.21,0h-173.98v110.51c0,84.77,68.72,153.49,153.49,153.49h86.97v82.26h-84.37c-131.59,0-238.28-106.66-238.28-238.25V0H223.46C100.04,0,0,100.03,0,223.43v307.8c0,123.4,100.04,223.43,223.46,223.43h561.87c123.42,0,223.46-100.03,223.46-223.43v-267.23h89.46c84.77,0,153.49-68.72,153.49-153.49V0h-173.98Z"/>',
	},
	github: {
		mode: 'fill',
		content: '<path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.55v-2.17c-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.03 1.75 2.69 1.25 3.34.95.1-.74.4-1.25.72-1.53-2.55-.29-5.23-1.28-5.23-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.78 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.59.24 2.76.12 3.05.74.81 1.18 1.83 1.18 3.09 0 4.41-2.69 5.38-5.25 5.66.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z"/>',
	},
	linkedin: {
		mode: 'fill',
		content: '<path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.36V9h3.41v1.56h.05c.47-.9 1.63-1.85 3.36-1.85 3.6 0 4.27 2.37 4.27 5.45v6.29ZM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12ZM7.12 20.45H3.56V9h3.56v11.45Z"/>',
	},
	npm: { mode: 'fill', content: '<path d="M2 2v20h20V2H2Zm16.2 16.2h-2.9V7.8h-2.9v10.4H5.8V5.8h12.4v12.4Z"/>' },
	portfolio: { mode: 'fill', content: '' },
};

function svgMarkup(definition: IconDefinition, className: string): string {
	const attributes = definition.mode === 'fill'
		? `fill="${definition.fill ?? 'currentColor'}" stroke="none"`
		: 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
	return `<svg class="${className}" viewBox="${definition.viewBox ?? '0 0 24 24'}" ${attributes} aria-hidden="true">${definition.content}</svg>`;
}

export function uiIcon(name: UiIconName, className = 'ui-icon'): string {
	return svgMarkup(UI_ICONS[name], className);
}

export function profileIcon(name: ProfileIconName, className = 'profile-icon'): string {
	if (name === 'portfolio') {
		return `<span class="${className} profile-icon--cartago" aria-hidden="true"></span>`;
	}
	return svgMarkup(PROFILE_ICONS[name], className);
}
