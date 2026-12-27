/** @jsx h */
import { h } from "preact";
import { AppActionLink } from "../../../../libs/app-shell/app-action.component.tsx";
import { AppBrandBanner } from "../../../../libs/app-shell/app-header.component.tsx";
import { AppPanel } from "../../../../libs/app-shell/app-panel.component.tsx";
import { DOCS_PAGES, docsHref, localPreviewHref } from "../../../../libs/app-shell/navigation.service.ts";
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
  const destinations = [
    { page: DOCS_PAGES.playground, label: t.navPlayground, description: t.playgroundNote },
    { page: DOCS_PAGES.distribution, label: t.navDistribution, description: t.installNote },
    { page: DOCS_PAGES.benchmarks, label: t.navBenchmarks, description: t.benchmarksNote },
    { page: DOCS_PAGES.downloads, label: t.navDownloads, description: t.downloadsNote },
  ];
  return (
    <SiteLayout locale={locale} base={base} routePath={routePath} title={`YamPdf · ${t.navHome}`}>
      <section class="dashboard" aria-labelledby="dashboard-title">
        <div class="dashboard__intro">
          <div>
            <h1 id="dashboard-title">{t.title}</h1>
            <p class="lede">{t.intro}</p>
            <div class="dashboard__preview">
              <AppActionLink data-local-preview href={localPreviewHref(new URLSearchParams({ locale }))} aria-describedby="dashboard-local-preview">
                {t.openLocalPreview}
              </AppActionLink>
              <p id="dashboard-local-preview">{t.localPreviewNote}</p>
            </div>
          </div>
          <AppBrandBanner assetBase={base} />
        </div>
        <ul class="dashboard__destinations">
          {destinations.map(({ page, label, description }) => (
            <li key={page}>
              <AppPanel as="a" className="dashboard__destination" href={docsHref(base, locale, page)}>
                <h2>{label}</h2>
                <p>{description}</p>
                <span aria-hidden="true">→</span>
              </AppPanel>
            </li>
          ))}
        </ul>
      </section>
    </SiteLayout>
  );
}
