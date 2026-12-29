// Fixed public profiles and inline marks shared by the browser and CLI shells.
export type ProfileIconName = 'docker' | 'github' | 'linkedin' | 'npm' | 'portfolio';

export interface ProfileLink {
	id: string;
	label: string;
	href: string;
	icon: ProfileIconName;
}

export const OWNER_NAME = 'Mario Cabrero Volarich';
export const OWNER_YEAR = 2026;

export const PROFILE_LINKS: ProfileLink[] = [
	{
		id: 'github',
		label: 'GitHub',
		href: 'https://github.com/CartagoGit',
		icon: 'github',
	},
	{
		id: 'npm',
		label: 'npm',
		href: 'https://www.npmjs.com/~cartago-git',
		icon: 'npm',
	},
	{
		id: 'docker',
		label: 'Docker Hub',
		href: 'https://hub.docker.com/u/cartagodocker',
		icon: 'docker',
	},
	{
		id: 'linkedin',
		label: 'LinkedIn',
		href: 'https://www.linkedin.com/in/mario-cabrero-volarich',
		icon: 'linkedin',
	},
	{
		id: 'portfolio',
		label: 'Portfolio',
		href: 'https://cartagogit.github.io/',
		icon: 'portfolio',
	},
];

export interface IconDefinition {
	content: string;
	fill?: string;
	mode?: 'fill' | 'stroke';
	viewBox?: string;
}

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

export function svgMarkup(definition: IconDefinition, className: string): string {
	const attributes = definition.mode === 'fill'
		? `fill="${definition.fill ?? 'currentColor'}" stroke="none"`
		: 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
	return `<svg class="${className}" viewBox="${definition.viewBox ?? '0 0 24 24'}" ${attributes} aria-hidden="true">${definition.content}</svg>`;
}

export function profileIcon(name: ProfileIconName, className = 'profile-icon'): string {
	if (name === 'portfolio') {
		return `<span class="${className} profile-icon--cartago" aria-hidden="true"></span>`;
	}
	return svgMarkup(PROFILE_ICONS[name], className);
}

export function ownerLinksHtml(): string {
	return PROFILE_LINKS.map(
		(link) => `<a class="f-link" href="${link.href}" target="_blank" rel="noopener noreferrer" aria-label="${link.label}" title="${link.label}">${profileIcon(link.icon)}</a>`,
	).join('');
}
