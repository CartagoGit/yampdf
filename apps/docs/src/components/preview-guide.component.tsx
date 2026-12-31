/** @jsx h */
import { h } from 'preact';
import { SiteLayout } from './site-layout.component';
import { previewGuideCopy } from '../i18n/preview-guide.constant';
import type { Locale } from '../i18n/site.constant';
import { AppPanel } from '../../../../libs/app-shell/app-panel.component.tsx';
import { AppActionLink } from '../../../../libs/app-shell/app-action.component.tsx';
import { DOCS_PAGES, docsHref } from '../../../../libs/app-shell/navigation.service.ts';
import registry from '../../../preview/templates/data-variants.registry.json';

const invoice = registry.variants.find(item => item.id === 'invoice-research')!;
export function PreviewGuide({ locale, base, routePath }: { locale: Locale; base: string; routePath: string }) {
  const t = previewGuideCopy[locale];
  return <SiteLayout locale={locale} base={base} routePath={routePath} title={t.title}>
    <div class="preview-guide"><header class="preview-guide__intro"><h1>{t.heading}</h1>
      <AppActionLink href={docsHref(base, locale, DOCS_PAGES.preview) + '?template=invoice'}>{t.open}</AppActionLink>
    </header>
    <AppPanel id="data" aria-labelledby="guide-data"><h2 id="guide-data">{t.data}</h2><h3>{invoice.name[locale]}</h3><p>{t.read}</p>
      <div data-code-language="json" data-code-label={invoice.name[locale]}><pre><code>{JSON.stringify(invoice.data, null, 2)}</code></pre></div>
    </AppPanel>
    <AppPanel id="code" aria-labelledby="guide-code"><h2 id="guide-code">{t.code}</h2>
      <ol><li>{t.edit}</li><li>{t.copy}</li></ol>
      <h3>{t.projection}</h3><p>{t.explain}</p>
      <div data-code-language="javascript" data-code-label={t.projection}><pre><code>{registry.projection}</code></pre></div>
    </AppPanel>
  </div></SiteLayout>;
}
