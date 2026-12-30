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
	readonly header?: ComponentChildren;
	readonly footer?: ComponentChildren;
}

/** The shared, content-free chrome used for Preview's first paint and hydrated shell. */
export function PreviewChrome({
	locale = 'en', theme, assetBase = '/', responsiveLogo, translateInPlace = false, children, header, footer,
}: PreviewChromeProps) {
	return <>
		<a className="app-shell__skip" href="#preview-content" data-i18n={translateInPlace ? 'skipToContent' : undefined}>
			{PREVIEW_CHROME_TRANSLATIONS.skipToContent[locale]}
		</a>
		{header ?? <WorkspaceHeader locale={locale} theme={theme} assetBase={assetBase} responsiveLogo={responsiveLogo} translateInPlace={translateInPlace} />}
		<main id="preview-content" className="workspace app-shell__workspace" tabIndex={-1}>{children}</main>
		{footer ?? <AppFooter id="appFooter" />}
	</>;
}

export function WorkspaceHeader({
	locale = 'en', theme, assetBase = '/', responsiveLogo, translateInPlace = false,
	home, name, label, description, navigation, controls,
}: PreviewChromeProps & {
	home?: string;
	name?: string;
	label?: string;
	description?: string;
	navigation?: Parameters<typeof AppHeader>[0]['navigation'];
	controls?: ComponentChildren;
}) {
	return <AppHeader className={`topbar app-bar app-shell__bar app-shell__bar--sticky${navigation ? ' site-header app-shell__bar--with-navigation' : ''}`} navigation={navigation} identity={
			<AppIdentity href={home} assetBase={assetBase} responsiveLogo={responsiveLogo} locale={locale} name={name ?? PREVIEW_CHROME_TRANSLATIONS.brandMode[locale]}
				description={description ?? PREVIEW_CHROME_TRANSLATIONS.subtitle[locale]} label={label ?? PREVIEW_CHROME_TRANSLATIONS.title[locale]} heading={translateInPlace}
				translations={translateInPlace && !navigation ? { label: 'title', name: 'brandMode', description: 'subtitle' } : undefined} />
		} controls={controls ?? <PreferenceControls locale={locale} theme={theme} assetBase={assetBase} translateInPlace={translateInPlace} />} />;
}
