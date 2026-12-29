/** @jsx h */
/** @jsxFrag Fragment */
import { h } from 'preact';
import { Fragment, type ComponentChildren } from 'preact';
import { AppFooter, AppHeader, AppIdentity } from './app-header.component.tsx';
import { PREVIEW_CHROME_TRANSLATIONS } from './preview-chrome.constant.ts';
import type { PreviewLinkLocale, PreviewLinkTheme } from '../capabilities/preview-link.model.ts';
import { PreferenceControls } from './preferences.component.tsx';

export interface PreviewChromeProps {
	readonly locale?: PreviewLinkLocale;
	readonly theme?: PreviewLinkTheme;
	readonly assetBase?: string;
	readonly responsiveLogo?: boolean;
	readonly translateInPlace?: boolean;
	readonly children?: ComponentChildren;
}

/** The shared, content-free chrome used for Preview's first paint and hydrated shell. */
export function PreviewChrome({
	locale = 'en', theme, assetBase = '/', responsiveLogo, translateInPlace = false, children,
}: PreviewChromeProps) {
	return <>
		<a className="app-shell__skip" href="#preview-content" data-i18n={translateInPlace ? 'skipToContent' : undefined}>
			{PREVIEW_CHROME_TRANSLATIONS.skipToContent[locale]}
		</a>
		<AppHeader className="topbar app-bar app-shell__bar app-shell__bar--sticky" identity={
			<AppIdentity assetBase={assetBase} responsiveLogo={responsiveLogo} locale={locale} name={PREVIEW_CHROME_TRANSLATIONS.brandMode[locale]}
				description={PREVIEW_CHROME_TRANSLATIONS.subtitle[locale]} label={PREVIEW_CHROME_TRANSLATIONS.title[locale]} heading
				translations={{ label: 'title', name: 'brandMode', description: 'subtitle' }} />
		} controls={<PreferenceControls locale={locale} theme={theme} assetBase={assetBase} translateInPlace={translateInPlace} />} />
		<main id="preview-content" className="workspace app-shell__workspace" tabIndex={-1}>{children}</main>
		<AppFooter id="appFooter" />
	</>;
}
