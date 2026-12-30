/** @jsx h */
/** @jsxFrag Fragment */
import { createContext, Fragment, h } from "preact";
import type { ComponentChildren } from "preact";
import { useContext } from "preact/hooks";
import { BROWSER_PREVIEW_COPY } from "./browser-preview-copy.constant.ts";
import { copy, type Locale } from "../i18n/site.constant";
import { brandAssetHref } from "../../../../libs/app-shell/brand-assets.constant.ts";
import { PreviewChrome, WorkspaceHeader } from "../../../../libs/app-shell/preview-chrome.component.tsx";
import { AppActionButton } from "../../../../libs/app-shell/app-action.component.tsx";
import { AppFooter, DestinationIcon, destinationPages } from "../../../../libs/app-shell/app-header.component.tsx";
import { DOCS_PAGES, docsHref, docsRoutePath, docsLocaleSwitch, docsNavigation } from "../../../../libs/app-shell/navigation.service.ts";
import { PREVIEW_LINK_LOCALES, LOCALE_LABELS } from "../../../../libs/capabilities/preview-link-preferences.constant.ts";
import { PreferenceControls } from "../../../../libs/app-shell/preferences.component.tsx";

import { OWNER_NAME, OWNER_YEAR, ownerLinksHtml } from "../../../../libs/app-shell/owner-profiles.ui.ts";
import type { SiteAppVersions } from "../data/app-versions.service";

export const SiteVersions = createContext<SiteAppVersions | null>(null);
export const DocsThemeBootstrap = createContext("");

export function destinationLabels(language: Locale) {
  const t = copy[language];
  return {
    distribution: t.navDistribution,
    preview: t.navPlayground,
    playground: "SDK",
    downloads: t.navDownloads,
    benchmarks: t.navBenchmarks,
  };
}

// The SDK gallery and interactive editor ship together in the Preview release.
export function applicationForRoute(applications: SiteAppVersions["applications"], locale: Locale, routePath: string) {
  if (routePath === docsRoutePath(locale, DOCS_PAGES.preview)) return "playground";
  return (["benchmarks", "downloads", "playground"] as const).find((key) => {
    const prefix = applications[key].routes[locale];
    return routePath === prefix || routePath.startsWith(prefix + "/");
  }) ?? "docs";
}

export type SiteProps = {
  locale: Locale;
  base: string;
  routePath: string;
  title: string;
  children: ComponentChildren;
  studio?: boolean;
};

// Fine engraved curves echo the lower edge of the original banner.
function PageBackdrop() {
  return (
    <svg class="site-current" viewBox="0 0 1600 520" preserveAspectRatio="none" aria-hidden="true" fill="none" stroke="currentColor">
      {Array.from({ length: 19 }, (_, i) => (
        <path key={i} d={`M-20 ${290 + i * 6} C410 ${100 + i * 14} 640 ${675 - i * 8} 1110 ${315 + i * 4} S1490 ${115 + i * 10} 1630 ${55 + i * 11}`} />
      ))}
    </svg>
  );
}

export function SiteLayout({
  locale,
  base,
  routePath,
  title,
  children,
  studio = false,
}: SiteProps) {
  const t = copy[locale];
  const manifest = useContext(SiteVersions);
  if (!manifest) throw new Error("Missing site version manifest");
  const { applications, projectVersion } = manifest;
  const section = applicationForRoute(applications, locale, routePath);
  const labels = { docs: t.footerDescription, playground: t.navPlayground, downloads: t.navDownloads, benchmarks: t.navBenchmarks };
  const { component, version } = applications[section];
  const repository = "https://github.com/CartagoGit/yampdf";
  const releaseLink = (label: string, tag: string) => (
    <span class="site-footer__version" key={tag}>
      {label}
      <a class="f-link" href={`${repository}/releases/tag/${tag}`} aria-label={label} title={label}>
        <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="none" aria-hidden="true">
          <path d="M3 3h9l9 9-9 9-9-9z"/><circle cx="8" cy="8" r="1.5"/>
        </svg>
      </a>
    </span>
  );
  const themeBootstrap = useContext(DocsThemeBootstrap);
  const alternatives = PREVIEW_LINK_LOCALES.filter((target) => target !== locale)
    .map((target) => ({ target, href: docsLocaleSwitch(base, locale, routePath, target) }));
  const localeLinks = Object.fromEntries(alternatives.map(({ target, href }) => [target, href]));
  const navigation = (language: Locale) => docsNavigation(base, language, routePath, destinationLabels(language));
  const items = navigation(locale).map(item => {
    const page = destinationPages.find(page => docsHref(base, locale, page) === item.href);
    return { ...item, icon: page && <DestinationIcon page={page} /> };
  });
  const browser = BROWSER_PREVIEW_COPY[locale];
  const header = (
        <WorkspaceHeader locale={locale} assetBase={base} home={docsHref(base, locale)}
          name={items.find(({ current }) => current)?.label ?? t.navHome} label={title}
          description={studio ? browser.title : t.footerDescription} translateInPlace={studio}
          navigation={{ items, label: t.navLabel, className: "app-shell__navigation" }}
          controls={<Fragment>
            <PreferenceControls locale={locale} assetBase={base} localeLinks={localeLinks} translateInPlace={studio} />
            <button type="button" class="site-menu" aria-label={t.navLabel} aria-expanded="false"
              aria-haspopup="dialog" aria-controls="site-drawer" hidden>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                <path d="M3 5h18M3 12h18M3 19h18" />
              </svg>
            </button>
            <dialog id="site-drawer" class="site-drawer" aria-label={t.navLabel}>
              <div class="site-drawer__heading">
                <strong>{t.navLabel}</strong>
                <button type="button" class="site-menu" aria-label={t.reader.close}>
                  <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                    <path d="m5 5 14 14M19 5 5 19" />
                  </svg>
                </button>
              </div>
            </dialog>
          </Fragment>}
        />
  );
  const footer = (
        <AppFooter id={studio ? "appFooter" : undefined} className="site-footer">
          <div class="site-footer__identity">
            {releaseLink(`${labels[section]} v${version}`, `${component}/v${version}`)}
            {releaseLink(`YamPdf v${projectVersion}`, `v${projectVersion}`)}
          </div>
          <nav class="site-footer__links" aria-label={t.navLabel}>
            <a class="f-link" href={docsHref(base, locale)} aria-label={t.navHome} title={t.navHome}>
              <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="none" aria-hidden="true">
                <path d="M3 10 12 3l9 7v11h-6v-7H9v7H3z"/>
              </svg>
            </a>
            {items.map(({ href, label, icon }) => (
              <a key={href} class="f-link" href={href} aria-label={label} title={label}>{icon}</a>
            ))}
            <a class="f-link" href={repository} aria-label={t.navRepository} title={t.navRepository}>
              <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="none" aria-hidden="true">
                <path d="M4 20V5a2 2 0 0 1 2-2h14v14H6a2 2 0 0 0 0 4h14M9 3v14"/>
              </svg>
            </a>
          </nav>
          <div class="site-footer__owner">
            <small>© {OWNER_YEAR} {OWNER_NAME}</small>
            <nav class="f-links" aria-label={OWNER_NAME} dangerouslySetInnerHTML={{ __html: ownerLinksHtml() }} />
          </div>
        </AppFooter>
  );
  const studioData = studio ? {
    "data-static-studio": "",
    "data-studio-locales": JSON.stringify(Object.fromEntries(PREVIEW_LINK_LOCALES.map(language => {
      const { title, tooLong, print, printStarted, staticNote } = BROWSER_PREVIEW_COPY[language];
      return [language, {
        title, tooLong, print, printStarted, staticNote, home: docsHref(base, language), homeLabel: copy[language].navHome,
        menu: copy[language].navLabel, close: copy[language].reader.close, version: `${copy[language].navPlayground} v${version}`,
        items: navigation(language).map(({ label, href }) => ({ label, href })),
      }];
    }))),
    "data-too-long": browser.tooLong,
    "data-print-started": browser.printStarted,
    "data-print": browser.print,
    "data-reader-assets": `${base}assets/`,
  } : {};
  return (
    <html lang={locale} data-theme="brand" {...studioData}>
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width" />
        <meta name="description" content={t.intro} />
        <title>{title}</title>
        {alternatives.map(({ target, href }) => <link key={target} rel="alternate" hreflang={target} href={href} />)}
        <link rel="icon" href={brandAssetHref(base, "favicon")} />
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
        {/* Preview can paint its empty shell before the editor stylesheet has loaded. */}
        {studio && <style media="(prefers-reduced-motion: no-preference)">{"@view-transition { navigation: auto; }"}</style>}
        <link rel="stylesheet" href={`${base}assets/${studio ? "studio/style.css" : "site.css"}`} />
      </head>
      <body>
        {studio ? <>
          <div class="app-shell"><div id="preview-chrome">
            <PreviewChrome locale={locale} header={header} footer={footer} translateInPlace />
          </div></div>
          <dialog id="exampleDialog" class="template-dialog" />
          <dialog id="dataDialog" class="data-dialog" />
          <script type="module" src={`${base}assets/studio/app.js`} />
        </> : <>
        <a class="site-skip"  href="#site-content">{t.skipToContent}</a>
        <PageBackdrop />
        <div class="app-shell">
          {header}
          <noscript>{alternatives.map(({ target, href }) => (
            <a key={target} class="site-locale-fallback" href={href} lang={target}>{LOCALE_LABELS[target]}</a>
          ))}</noscript>
          <main id="site-content" tabIndex={-1}>{children}</main>
          {footer}
        </div>
        <template id="code-actions">
          <AppActionButton type="button" className="code-panel__copy"
            title={t.playgroundCopy} aria-label={t.playgroundCopy} data-copied={t.playgroundCopied} data-copy-failed={t.playgroundCopyFailed}>
            <svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="8" y="8" width="13" height="13" rx="2" /><path d="M5 16H3V3h13v2" />
            </svg>
            <span>{t.playgroundCopy}</span>
          </AppActionButton>
          <span role="status" class="code-panel__status" />
        </template>
        <script type="module" src={`${base}assets/site-controls.ui.js`} />
        </>}
      </body>
    </html>
  );
}
