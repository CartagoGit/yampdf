/** @jsx h */
import { h } from 'preact';
import type { ComponentChildren } from 'preact';
import { copy, type Locale } from '../i18n/site.constant';

export type SiteProps = { locale: Locale; base: string; title: string; styles: string; children: ComponentChildren };

export function SiteLayout({ locale, base, title, styles, children }: SiteProps) {
	const t = copy[locale];
	const prefix = locale === 'en' ? base : `${base}es/`;
	return <html lang={locale} data-theme="brand">
		<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width" /><meta name="description" content={t.intro} /><title>{title}</title><style dangerouslySetInnerHTML={{ __html: styles }} /></head>
		<body><header class="site-header"><a class="wordmark" href={prefix}>Yam<span>Pdf</span></a><nav aria-label={t.navHome}><a href={`${prefix}distribution/`}>{t.navDistribution}</a><a href="https://github.com/CartagoGit/yampdf">{t.navRepository}</a></nav><div class="controls"><a class="control" href={locale === 'en' ? `${base}es/` : base}> {locale === 'en' ? 'ES' : 'EN'} </a><button type="button" data-theme-toggle>Theme</button></div></header><main>{children}</main><footer>YamPdf · source-led documentation · <a href={`${prefix}distribution/`}>{t.navDistribution}</a></footer><script src={`${base}assets/site-controls.ui.js`} defer /></body>
	</html>;
}
