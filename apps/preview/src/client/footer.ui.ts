import { OWNER_NAME, OWNER_YEAR, ownerLinksHtml } from '../../../../libs/app-shell/owner-profiles.ui.ts';
export { OWNER_NAME, OWNER_YEAR, PROFILE_LINKS, type ProfileLink } from '../../../../libs/app-shell/owner-profiles.ui.ts';
import { PREVIEW_VERSION } from '../server/version.constant.ts';
import { t, type Lang } from './i18n.ui.ts';

export function copyrightLine(lang: Lang): string {
	return `© ${OWNER_YEAR} ${OWNER_NAME}. ${t('allRights', lang)}`;
}

/** Footer inner HTML (escaped, fixed catalog — no user input). */
export function footerHtml(lang: Lang): string {
	return `<p class="f-copy">${copyrightLine(lang)} · Preview v${PREVIEW_VERSION}</p><div class="f-session-status"><p class="f-note">${t('footerLocalNote', lang)}</p><span id="health" class="health" role="status" aria-live="polite"><span class="dot" aria-hidden="true"></span><span id="healthText">…</span></span></div><nav class="f-links" aria-label="${t('authorProfiles', lang)}">${ownerLinksHtml()}</nav>`;
}
