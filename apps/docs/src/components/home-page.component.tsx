/** @jsx h */
import { h } from "preact";
import { AppActionLink } from "../../../../libs/app-shell/app-action.component.tsx";
import { AppBrandBanner, DestinationIcon } from "../../../../libs/app-shell/app-header.component.tsx";
import { AppPanel } from "../../../../libs/app-shell/app-panel.component.tsx";
import { DOCS_NAVIGATION, DOCS_PAGES, docsHref, docsRoutePath } from "../../../../libs/app-shell/navigation.service.ts";
import type { SiteAppVersions } from "../data/app-versions.service";
import { BROWSER_PREVIEW_COPY } from "./browser-preview-copy.constant.ts";
import type { PlaygroundExample } from "./playground-page.component";
import { Reader } from "./reader.component";
import { applicationForRoute, destinationLabels, SiteLayout } from "./site-layout.component";
import { copy, type Locale } from "../i18n/site.constant";

function SdkTasks({ locale, base, examples }: {
  locale: Locale;
  base: string;
  examples: readonly PlaygroundExample[];
}) {
  const t = copy[locale];
  const tasks = [
    ["render-label", t.generateLabel],
    ["merge-documents", t.mergeDocuments],
    ["split-ranges", t.splitPages],
    ["inspect-pages", t.inspectPages],
  ] as const;
  const links = new Map<string, string>();
  for (const [id, label] of tasks) {
    const matches = examples.filter(item => item.example === id);
    const selected = matches.find(item => item.result) ?? matches.find(item => item.language === "ts") ?? matches[0];
    if (!selected) continue;
    const { operation, language, example } = selected;
    const query = new URLSearchParams({ operation, language, example });
    links.set(label, `${docsHref(base, locale, DOCS_PAGES.playground)}?${query}`);
  }
  if (!links.size) return <p class="lede">{t.intro}</p>;
  const list = new Intl.ListFormat(locale, { type: "disjunction" }).formatToParts(links.keys());
  return <p class="lede">{t.sdkLead} {list.map(({ type, value }) =>
    type === "element" ? <a key={value} href={links.get(value)}>{value}</a> : value)}.</p>;
}

export function HomePage({
  locale,
  base,
  routePath,
  appVersions,
  examples,
}: {
  locale: Locale;
  base: string;
  routePath: string;
  appVersions: SiteAppVersions;
  examples: readonly PlaygroundExample[];
}) {
  const t = copy[locale];
  const labels = destinationLabels(locale);
  const descriptions = {
    distribution: t.installNote,
    playground: t.playgroundNote,
    preview: t.previewNote,
    downloads: t.downloadsNote,
    benchmarks: t.benchmarksNote,
  };
  const destinations = DOCS_NAVIGATION.map(page => {
    const section = applicationForRoute(appVersions.applications, locale, docsRoutePath(locale, page));
    return { page, label: labels[page], description: descriptions[page], version: appVersions.applications[section].version };
  });
  return (
    <SiteLayout locale={locale} base={base} routePath={routePath} title={`YamPdf · ${t.navHome}`}>
      <section class="dashboard" aria-labelledby="dashboard-title">
        <div class="dashboard__intro">
          <div>
            <a class="dashboard__version" href={`${base}app-versions.json`}>YamPdf {appVersions.projectVersion} · {t.buildVersions}</a>
            <h1 id="dashboard-title">{t.coverLead} <em>{t.coverFocus}</em></h1>
            <SdkTasks locale={locale} base={base} examples={examples} />
            <div class="dashboard__actions">
              <AppActionLink href={`${docsHref(base, locale, DOCS_PAGES.preview)}`}>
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
