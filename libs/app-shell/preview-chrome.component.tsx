/** @jsx h */
/** @jsxFrag Fragment */
import { h } from 'preact';
import { Fragment, type ComponentChildren } from 'preact';
import { AppFooter, AppHeader, AppIdentity } from './app-header.component.tsx';
import { PreferenceControls } from './preferences.component.tsx';

export interface PreviewChromeProps {
	readonly locale?: 'en' | 'es';
	readonly assetBase?: string;
	readonly translateInPlace?: boolean;
	readonly children?: ComponentChildren;
}

/** The shared, content-free chrome used for Preview's first paint and hydrated shell. */
export function PreviewChrome({ locale = 'en', assetBase = '/', translateInPlace = false, children }: PreviewChromeProps) {
	return <>
		<AppHeader className="topbar app-bar app-shell__bar app-shell__bar--sticky" identity={
			<AppIdentity assetBase={assetBase} locale={locale} name="Preview studio"
				description="Real PDF · real measurements · direct download" label="YamPdf Preview" heading
				translations={{ label: 'title', name: 'brandMode', description: 'subtitle' }} />
		} controls={<PreferenceControls locale={locale} assetBase={assetBase} translateInPlace={translateInPlace} />} />
		{children}
		<AppFooter id="appFooter" />
	</>;
}
