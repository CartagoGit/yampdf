// Local SVG icon vocabulary shared by the preview shell. Keeping these marks
// inline preserves the preview's offline-only behavior and avoids a UI runtime.
export type UiIconName =
	| 'download'
	| 'external-link'
	| 'fit-width'
	| 'fullscreen'
	| 'language'
	| 'palette'
	| 'save'
	| 'sparkles'
	| 'zoom-in'
	| 'zoom-out';

export type ProfileIconName = 'docker' | 'github' | 'linkedin' | 'npm' | 'portfolio';

interface IconDefinition {
	content: string;
	mode?: 'fill' | 'stroke';
}

const UI_ICONS: Record<UiIconName, IconDefinition> = {
	download: { content: '<path d="M12 3v12m-4-4 4 4 4-4"/><path d="M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>' },
	'external-link': { content: '<path d="M15 3h6v6"/><path d="m10 14 11-11"/><path d="M21 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h6"/>' },
	'fit-width': { content: '<path d="M8 3 4 7l4 4"/><path d="M4 7h5"/><path d="m16 3 4 4-4 4"/><path d="M20 7h-5"/><path d="M4 17h16v4H4z"/>' },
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
		content: '<path d="M13.98 11.08h2.12a.19.19 0 0 0 .19-.19V9.01a.19.19 0 0 0-.19-.18h-2.12a.18.18 0 0 0-.18.18v1.88c0 .1.08.19.18.19Zm-2.95-5.43h2.12a.19.19 0 0 0 .18-.19V3.58a.19.19 0 0 0-.18-.18h-2.12a.18.18 0 0 0-.19.18v1.88c0 .11.09.19.19.19Zm0 2.71h2.12a.19.19 0 0 0 .18-.18V6.29a.19.19 0 0 0-.18-.18h-2.12a.18.18 0 0 0-.19.18v1.89c0 .1.09.18.19.18Zm-2.93 0h2.12a.19.19 0 0 0 .18-.18V6.29a.18.18 0 0 0-.18-.18H8.1a.18.18 0 0 0-.18.18v1.89c0 .1.08.18.18.18Zm-2.96 0h2.11a.19.19 0 0 0 .19-.18V6.29a.18.18 0 0 0-.19-.18H5.14a.19.19 0 0 0-.19.18v1.89c0 .1.09.18.19.18Zm5.89 2.72h2.12a.19.19 0 0 0 .18-.19V9.01a.19.19 0 0 0-.18-.18h-2.12a.18.18 0 0 0-.19.18v1.88c0 .1.09.19.19.19Zm-2.93 0h2.12a.18.18 0 0 0 .18-.19V9.01a.18.18 0 0 0-.18-.18H8.1a.18.18 0 0 0-.18.18v1.88c0 .1.08.19.18.19Zm-2.96 0h2.11a.19.19 0 0 0 .19-.19V9.01a.18.18 0 0 0-.19-.18H5.14a.19.19 0 0 0-.19.18v1.88c0 .1.09.19.19.19Zm12.24 1.49c-.88-.52-2.04-.6-3.05-.35-.13-.95-.7-1.78-1.6-2.43l-.33-.22-.24.31c-.47.6-.66 1.4-.6 2.14.05.55.24 1.11.6 1.53-.28.16-.58.3-.88.4-.62.2-1.3.3-1.95.3H1.62l-.04.42c-.13 1.42.1 2.85.73 4.14l.28.51v.01c1.9 3.13 5.24 4.44 8.9 4.44 7.05 0 12.85-3.11 15.53-9.72 1.79.1 3.62-.42 4.49-2.13l.22-.43-.4-.24c-1.02-.6-2.4-.68-3.53-.32l-.02.01Z"/>',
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
	portfolio: { content: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>' },
};

function svgMarkup(definition: IconDefinition, className: string): string {
	const attributes = definition.mode === 'fill'
		? 'fill="currentColor" stroke="none"'
		: 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
	return `<svg class="${className}" viewBox="0 0 24 24" ${attributes} aria-hidden="true">${definition.content}</svg>`;
}

export function uiIcon(name: UiIconName, className = 'ui-icon'): string {
	return svgMarkup(UI_ICONS[name], className);
}

export function profileIcon(name: ProfileIconName, className = 'profile-icon'): string {
	return svgMarkup(PROFILE_ICONS[name], className);
}
