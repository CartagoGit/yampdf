/** @jsx h */
import { h } from 'preact';
import { SiteLayout } from './site-layout.component';
import { copy, type Locale } from '../i18n/site.constant';

export function HomePage({ locale, base, styles }: { locale: Locale; base: string; styles: string }) {
	const t = copy[locale];
	const prefix = locale === 'en' ? base : `${base}es/`;
	return <SiteLayout locale={locale} base={base} title={`YamPdf · ${t.navHome}`} styles={styles}>
		<section class="hero"><p class="eyebrow">{t.eyebrow}</p><h1>{t.title}</h1><p class="lede">{t.intro}</p><a class="button" href={`${prefix}distribution/`}>{t.explore}</a></section>
		<section class="cards"><article><span class="mark">01</span><h2>{t.support}</h2><p>{t.supportNote}</p></article><article><span class="mark">02</span><h2>{t.operations}</h2><p>{t.operationsNote}</p></article></section>
	</SiteLayout>;
}
