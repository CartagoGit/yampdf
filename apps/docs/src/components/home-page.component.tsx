/** @jsx h */
import { h } from "preact";
import { AppActionLink } from "../../../../libs/app-shell/app-action.component.tsx";
import { AppBrandBanner, DestinationIcon } from "../../../../libs/app-shell/app-header.component.tsx";
import { AppPanel } from "../../../../libs/app-shell/app-panel.component.tsx";
import { DOCS_PAGES, docsHref } from "../../../../libs/app-shell/navigation.service.ts";
import type { SiteAppVersions } from "../data/app-versions.service";
import { BROWSER_PREVIEW_COPY } from "./browser-preview-copy.constant.ts";
import { Reader } from "./reader.component";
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
    { page: DOCS_PAGES.playground, label: t.exploreExamples, version: appVersions.applications.playground.version, description: t.playgroundNote },
    { page: DOCS_PAGES.distribution, label: t.navDistribution, version: appVersions.applications.docs.version, description: t.installNote },
    { page: DOCS_PAGES.benchmarks, label: t.navBenchmarks, version: appVersions.applications.benchmarks.version, description: t.benchmarksNote },
    { page: DOCS_PAGES.downloads, label: t.navDownloads, version: appVersions.applications.downloads.version, description: t.downloadsNote },
  ];
  return (
    <SiteLayout locale={locale} base={base} routePath={routePath} title={`YamPdf · ${t.navHome}`}>
      <section class="dashboard" aria-labelledby="dashboard-title">
        <div class="dashboard__intro">
          <div>
            <a class="dashboard__version" href={`${base}app-versions.json`}>YamPdf {appVersions.projectVersion} · {t.buildVersions}</a>
            <h1 id="dashboard-title">{t.coverLead} <em>{t.coverFocus}</em></h1>
            <p class="lede">{t.intro}</p>
            <div class="dashboard__actions">
              <AppActionLink href={`${docsHref(base, locale, DOCS_PAGES.playground)}?mode=live`}>
                {BROWSER_PREVIEW_COPY[locale].liveEditor}<span aria-hidden="true">→</span>
              </AppActionLink>
              <Reader locale={locale} base={base} />
            </div>
          </div>
          <AppBrandBanner assetBase={base} loading="eager" />
        </div>
        <h2 class="dashboard__contents">{t.title}</h2>
        <ul class="dashboard__destinations">
          {destinations.map(({ page, label, description, version }) => (
            <li key={page}>
              <AppPanel as="a" className="dashboard__destination" href={docsHref(base, locale, page)}>
                <DestinationIcon page={page} />
                <div class="dashboard__meta">
                  <small aria-label={`${t.appVersion} ${version}`}>v{version}</small>
                </div>
                <h3>{label}</h3>
                <p>{description}</p>
              </AppPanel>
            </li>
          ))}
        </ul>
      </section>
    </SiteLayout>
  );
}
