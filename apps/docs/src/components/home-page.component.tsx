/** @jsx h */
import { h } from "preact";
import { SiteLayout } from "./site-layout.component";
import { copy, type Locale } from "../i18n/site.constant";

export function HomePage({
  locale,
  base,
  routePath,
}: {
  locale: Locale;
  base: string;
  routePath: string;
}) {
  const t = copy[locale];
  const prefix = locale === "en" ? base : `${base}es/`;
  return (
    <SiteLayout
      locale={locale}
      base={base}
      routePath={routePath}
      title={`YamPdf · ${t.navHome}`}
    >
      <section class="hero">
        <p class="eyebrow">{t.eyebrow}</p>
        <h1>{t.title}</h1>
        <p class="lede">{t.intro}</p>
        <a class="button" href={`${prefix}distribution/`}>
          {t.explore}
        </a>
      </section>
      <section class="cards">
        <article>
          <h2>{t.support}</h2>
          <p>{t.supportNote}</p>
        </article>
        <article>
          <h2>{t.operations}</h2>
          <p>{t.operationsNote}</p>
        </article>
        <article>
          <h2><a href={`${prefix}downloads/`}>{t.navDownloads}</a></h2>
          <p>{t.downloadsNote}</p>
        </article>
      </section>
    </SiteLayout>
  );
}
