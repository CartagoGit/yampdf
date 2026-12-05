// YamPdf preview — owner footer data (pure module, tested). Copyright plus the
// owner's public profiles, mirroring the portfolio footer: GitHub, npm,
// Docker Hub, LinkedIn and the portfolio itself. Marks are served locally;
// the Cartago portfolio logo uses the canonical same-origin branding asset.
// Links open in a new tab
// with rel=noopener — the only outbound navigation, never automatic requests.
import { profileIcon, type ProfileIconName } from './icons.ui.ts';
import { t, type Lang } from './i18n.ui.ts';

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

export function copyrightLine(lang: Lang): string {
	return `© ${OWNER_YEAR} ${OWNER_NAME}. ${t('allRights', lang)}`;
}

/** Footer inner HTML (escaped, fixed catalog — no user input). */
export function footerHtml(lang: Lang): string {
	const links = PROFILE_LINKS.map(
		(link) => `<a class="f-link" href="${link.href}" target="_blank" rel="noopener noreferrer" aria-label="${link.label}" title="${link.label}">${profileIcon(link.icon)}</a>`,
	).join('');
	return `<p class="f-copy">${copyrightLine(lang)}</p><div class="f-session-status"><p class="f-note">${t('footerLocalNote', lang)}</p><span id="health" class="health" role="status" aria-live="polite"><span class="dot" aria-hidden="true"></span><span id="healthText">…</span></span></div><nav class="f-links" aria-label="${t('authorProfiles', lang)}">${links}</nav>`;
}