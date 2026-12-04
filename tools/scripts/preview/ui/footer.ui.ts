// YamPdf preview — owner footer data (pure module, tested). Copyright plus the
// owner's public profiles, mirroring the portfolio footer: GitHub, npm,
// Docker Hub, LinkedIn and the portfolio itself. Icons are inline SVG marks
// (no external requests; the tool stays fully local). Links open in a new tab
// with rel=noopener — the only outbound navigation, never automatic requests.

export interface ProfileLink {
	id: string;
	label: string;
	href: string;
	/** Inline SVG path content, 24x24 viewBox, currentColor. */
	icon: string;
}

export const OWNER_NAME = 'Mario Cabrero Volarich';
export const OWNER_YEAR = 2026;

export const PROFILE_LINKS: ProfileLink[] = [
	{
		id: 'github',
		label: 'GitHub',
		href: 'https://github.com/CartagoGit',
		icon: '<path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.55v-2.17c-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.03 1.75 2.69 1.25 3.34.95.1-.74.4-1.25.72-1.53-2.55-.29-5.23-1.28-5.23-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.78 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.59.24 2.76.12 3.05.74.81 1.18 1.83 1.18 3.09 0 4.41-2.69 5.38-5.25 5.66.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z"/>',
	},
	{
		id: 'npm',
		label: 'npm',
		href: 'https://www.npmjs.com/~cartago-git',
		icon: '<path d="M2 2v20h20V2H2zm16.2 16.2h-2.9V7.8h-2.9v10.4H5.8V5.8h12.4v12.4z"/>',
	},
	{
		id: 'docker',
		label: 'Docker Hub',
		href: 'https://hub.docker.com/u/cartagodocker',
		icon: '<path d="M13.98 11.08h2.12a.19.19 0 0 0 .19-.19V9.01a.19.19 0 0 0-.19-.18h-2.12a.18.18 0 0 0-.18.18v1.88c0 .1.08.19.18.19zm-2.95-5.43h2.12a.19.19 0 0 0 .18-.19V3.58a.19.19 0 0 0-.18-.18h-2.12a.18.18 0 0 0-.19.18v1.88c0 .11.09.19.19.19zm0 2.71h2.12a.19.19 0 0 0 .18-.18V6.29a.19.19 0 0 0-.18-.18h-2.12a.18.18 0 0 0-.19.18v1.89c0 .1.09.18.19.18zm-2.93 0h2.12a.19.19 0 0 0 .18-.18V6.29a.18.18 0 0 0-.18-.18H8.1a.18.18 0 0 0-.18.18v1.89c0 .1.08.18.18.18zm-2.96 0h2.11a.19.19 0 0 0 .19-.18V6.29a.18.18 0 0 0-.19-.18H5.14a.19.19 0 0 0-.19.18v1.89c0 .1.09.18.19.18zm5.89 2.72h2.12a.19.19 0 0 0 .18-.19V9.01a.19.19 0 0 0-.18-.18h-2.12a.18.18 0 0 0-.19.18v1.88c0 .1.09.19.19.19zm-2.93 0h2.12a.18.18 0 0 0 .18-.19V9.01a.18.18 0 0 0-.18-.18H8.1a.18.18 0 0 0-.18.18v1.88c0 .1.08.19.18.19zm-2.96 0h2.11a.19.19 0 0 0 .19-.19V9.01a.18.18 0 0 0-.19-.18H5.14a.19.19 0 0 0-.19.18v1.88c0 .1.09.19.19.19zm12.24 1.49c-.88-.52-2.04-.6-3.05-.35-.13-.95-.7-1.78-1.6-2.43l-.33-.22-.24.31c-.47.6-.66 1.4-.6 2.14.05.55.24 1.11.6 1.53-.28.16-.58.3-.88.4-.62.2-1.3.3-1.95.3H1.62l-.04.42c-.13 1.42.1 2.85.73 4.14l.28.51v.01c1.9 3.13 5.24 4.44 8.9 4.44 7.05 0 12.85-3.11 15.53-9.72 1.79.1 3.62-.42 4.49-2.13l.22-.43-.4-.24c-1.02-.6-2.4-.68-3.53-.32l-.02.01z" transform="scale(.72) translate(1 1)"/>',
	},
	{
		id: 'linkedin',
		label: 'LinkedIn',
		href: 'https://www.linkedin.com/in/mario-cabrero-volarich',
		icon: '<path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.36V9h3.41v1.56h.05c.47-.9 1.63-1.85 3.36-1.85 3.6 0 4.27 2.37 4.27 5.45v6.29zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45z"/>',
	},
	{
		id: 'portfolio',
		label: 'Portfolio',
		href: 'https://cartagogit.github.io/',
		icon: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm7.93 9h-3.02a15.7 15.7 0 0 0-1.2-5.02A8.02 8.02 0 0 1 19.93 11zM12 4.06c.9 1.2 1.9 3.16 2.24 6.94H9.76C10.1 7.22 11.1 5.26 12 4.06zM4.07 13h3.02c.16 1.9.58 3.6 1.2 5.02A8.02 8.02 0 0 1 4.07 13zm3.02-2H4.07a8.02 8.02 0 0 1 4.22-5.02A15.7 15.7 0 0 0 7.09 11zM12 19.94c-.9-1.2-1.9-3.16-2.24-6.94h4.48c-.34 3.78-1.34 5.74-2.24 6.94zm3.71-1.92c.62-1.42 1.04-3.12 1.2-5.02h3.02a8.02 8.02 0 0 1-4.22 5.02z"/>',
	},
];

export function copyrightLine(lang: 'en' | 'es'): string {
	return `© ${OWNER_YEAR} ${OWNER_NAME}. ${lang === 'es' ? 'Todos los derechos reservados.' : 'All rights reserved.'}`;
}

/** Footer inner HTML (escaped, fixed catalog — no user input). */
export function footerHtml(lang: 'en' | 'es'): string {
	const links = PROFILE_LINKS.map(
		(l) => `<a class="f-link" href="${l.href}" target="_blank" rel="noopener noreferrer" aria-label="${l.label}" title="${l.label}"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">${l.icon}</svg></a>`,
	).join('');
	return `<p class="f-copy">${copyrightLine(lang)}</p><nav class="f-links" aria-label="${lang === 'es' ? 'Perfiles del autor' : 'Author profiles'}">${links}</nav>`;
}