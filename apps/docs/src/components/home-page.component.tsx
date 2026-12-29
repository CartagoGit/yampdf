/** @jsx h */
import { h } from "preact";
import { AppActionLink } from "../../../../libs/app-shell/app-action.component.tsx";
import { AppBrandBanner } from "../../../../libs/app-shell/app-header.component.tsx";
import { AppPanel } from "../../../../libs/app-shell/app-panel.component.tsx";
import { DOCS_PAGES, docsHref } from "../../../../libs/app-shell/navigation.service.ts";
import type { SiteAppVersions } from "../data/app-versions.service";
import { Reader } from "./reader.component";
import { SiteLayout } from "./site-layout.component";
import { copy, type Locale } from "../i18n/site.constant";

const destinationIcons = {
  playground: "m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16",
  distribution: "m12 2 9 5-9 5-9-5 9-5ZM3 7v10l9 5 9-5V7m-9 5v10M7.5 4.5l9 5",
  benchmarks: "M3 3v18h18M8 16v-5m5 5V5m5 11V8",
  downloads: "M3 17v3h18v-3M12 3v12m-5-5 5 5 5-5",
} as const;

function DestinationIcon({ page }: { page: keyof typeof destinationIcons }) {
  return (
    <svg class="dashboard__icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
      <path d={destinationIcons[page]} />
    </svg>
  );
}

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
            <a class="dashboard__version" href={`${base}app-versions.json`}>YamPdf {appVersions.projectVersion} · {t.buildVersions}</a>
            <h1 id="dashboard-title">{t.title}</h1>
            <p class="lede">{t.intro}</p>
            <div class="dashboard__actions">
              <AppActionLink href={docsHref(base, locale, DOCS_PAGES.playground)}>
                {t.exploreExamples}<span aria-hidden="true">→</span>
              </AppActionLink>
              <Reader locale={locale} base={base} />
            </div>
          </div>
          <AppBrandBanner assetBase={base} loading="eager" />
        </div>
        <ul class="dashboard__destinations">
          {destinations.map(({ page, label, description, version }) => (
            <li key={page}>
              <AppPanel as="a" className="dashboard__destination" href={docsHref(base, locale, page)}>
                <div class="dashboard__meta">
                  <DestinationIcon page={page} />
                  <small aria-label={`${t.appVersion} ${version}`}>v{version}</small>
                </div>
                <h2>{label}</h2>
                <p>{description}</p>
              </AppPanel>
            </li>
          ))}
        </ul>
      </section>
    </SiteLayout>
  );
}
