/** @jsx h */
import { h } from "preact";
import { AppActionLink } from "../../../../libs/app-shell/app-action.component.tsx";
import { AppBrandBanner } from "../../../../libs/app-shell/app-header.component.tsx";
import { AppPanel } from "../../../../libs/app-shell/app-panel.component.tsx";
import { DOCS_PAGES, docsHref, localPreviewHref } from "../../../../libs/app-shell/navigation.service.ts";
import type { SiteAppVersions } from "../data/app-versions.service";
import { SiteLayout } from "./site-layout.component";
import { copy, type Locale } from "../i18n/site.constant";

export function HomePage({
  locale,
  base,
  routePath,
  appVersions,
}: {
  locale: Locale;
  base: string;
  routePath: string;
  appVersions: SiteAppVersions;
}) {
  const t = copy[locale];
  const destinations = [
    { page: DOCS_PAGES.playground, label: t.navPlayground, version: appVersions.applications.playground.version, description: t.playgroundNote },
    { page: DOCS_PAGES.distribution, label: t.navDistribution, version: appVersions.applications.docs.version, description: t.installNote },
    { page: DOCS_PAGES.benchmarks, label: t.navBenchmarks, version: appVersions.applications.benchmarks.version, description: t.benchmarksNote },
    { page: DOCS_PAGES.downloads, label: t.navDownloads, version: appVersions.applications.downloads.version, description: t.downloadsNote },
  ];
  return (
    <SiteLayout locale={locale} base={base} routePath={routePath} title={`YamPdf · ${t.navHome}`}>
      <section class="dashboard" aria-labelledby="dashboard-title">
        <div class="dashboard__intro">
          <div>
            <h1 id="dashboard-title">{t.title}</h1>
            <p class="lede">{t.intro}</p>
            <a class="dashboard__version" href={`${base}app-versions.json`}>YamPdf {appVersions.projectVersion} · {t.buildVersions}</a>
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
          {destinations.map(({ page, label, description, version }) => (
            <li key={page}>
              <AppPanel as="a" className="dashboard__destination" href={docsHref(base, locale, page)}>
                <h2>{label}</h2>
                <p>{description}</p>
                <small class="dashboard__version" aria-label={`${t.appVersion} ${version}`}>v{version}</small>
                <span aria-hidden="true">→</span>
              </AppPanel>
            </li>
          ))}
        </ul>
      </section>
    </SiteLayout>
  );
}
