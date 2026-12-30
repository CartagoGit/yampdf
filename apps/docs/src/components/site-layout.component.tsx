/** @jsx h */
import { createContext, Fragment, h } from "preact";
import type { ComponentChildren } from "preact";
import { useContext } from "preact/hooks";
import { BROWSER_PREVIEW_COPY } from "./browser-preview-copy.constant.ts";
import { copy, type Locale } from "../i18n/site.constant";
import { brandAssetHref } from "../../../../libs/app-shell/brand-assets.constant.ts";
import { AppFooter, AppHeader, AppIdentity, DestinationIcon, destinationPages } from "../../../../libs/app-shell/app-header.component.tsx";
import { DOCS_PAGES, docsHref, docsRoutePath, docsLocaleSwitch, docsNavigation } from "../../../../libs/app-shell/navigation.service.ts";
import { PREVIEW_LINK_LOCALES, LOCALE_LABELS } from "../../../../libs/capabilities/preview-link-preferences.constant.ts";
import { PreferenceControls } from "../../../../libs/app-shell/preferences.component.tsx";

import { OWNER_NAME, OWNER_YEAR, ownerLinksHtml } from "../../../../libs/app-shell/owner-profiles.ui.ts";
import type { SiteAppVersions } from "../data/app-versions.service";

export const SiteVersions = createContext<SiteAppVersions | null>(null);
export const DocsThemeBootstrap = createContext("");

export type SiteProps = {
  locale: Locale;
  base: string;
  routePath: string;
  title: string;
  children: ComponentChildren;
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
}: SiteProps) {
  const t = copy[locale];
  const manifest = useContext(SiteVersions);
  if (!manifest) throw new Error("Missing site version manifest");
  const { applications, projectVersion } = manifest;
  const section = routePath === docsRoutePath(locale, DOCS_PAGES.preview) ? "playground" : (["benchmarks", "downloads", "playground"] as const).find((key) => {
    const prefix = applications[key].routes[locale];
    return routePath === prefix || routePath.startsWith(prefix + "/");
  }) ?? "docs";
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
  const items = docsNavigation(base, locale, routePath, {
    distribution: t.navDistribution,
    preview: t.navPlayground,
    playground: BROWSER_PREVIEW_COPY[locale].sdkExamples,
    downloads: t.navDownloads,
    benchmarks: t.navBenchmarks,
  }).map(item => {
    const page = destinationPages.find(page => docsHref(base, locale, page) === item.href);
    return { ...item, icon: page && <DestinationIcon page={page} /> };
  });
  return (
    <html lang={locale} data-theme="brand">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width" />
        <meta name="description" content={t.intro} />
        <title>{title}</title>
        {alternatives.map(({ target, href }) => <link key={target} rel="alternate" hreflang={target} href={href} />)}
        <link rel="icon" href={brandAssetHref(base, "favicon")} />
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
        <link rel="stylesheet" href={`${base}assets/site.css`} />
      </head>
      <body>
        <a class="site-skip" href="#site-content">{t.skipToContent}</a>
        <PageBackdrop />
        <AppHeader
          className="site-header app-shell__bar app-shell__bar--with-navigation"
          identity={<AppIdentity assetBase={base} locale={locale} href={docsHref(base, locale)}
            name={items.find(({ current }) => current)?.label ?? t.navHome} label={`YamPdf · ${t.navHome}`} />}
          navigation={{ items, label: t.navLabel, className: "app-shell__navigation" }}
          controls={<Fragment>
            <PreferenceControls locale={locale} assetBase={base} localeLinks={localeLinks} />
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
        <noscript>{alternatives.map(({ target, href }) => (
          <a key={target} class="site-locale-fallback" href={href} lang={target}>{LOCALE_LABELS[target]}</a>
        ))}</noscript>
        <main id="site-content" tabIndex={-1}>{children}</main>
        <AppFooter className="site-footer">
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
        <script type="module" src={`${base}assets/site-controls.ui.js`} />
      </body>
    </html>
  );
}
