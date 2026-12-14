/** @jsx h */
import { h } from "preact";
import type { ComponentChildren } from "preact";
import { copy, type Locale } from "../i18n/site.constant";
import { AppHeader } from "../../../../libs/app-shell/app-header.component.tsx";
import { DOCS_PAGES, docsHref, docsLocaleSwitch, docsNavigation } from "../../../../libs/app-shell/navigation.service.ts";
import { PREVIEW_LINK_THEMES } from "../../../../libs/capabilities/preview-link.model.ts";

export type SiteProps = {
  locale: Locale;
  base: string;
  routePath: string;
  title: string;
  children: ComponentChildren;
};

export function SiteLayout({
  locale,
  base,
  routePath,
  title,
  children,
}: SiteProps) {
  const t = copy[locale];
  const alternateHref = docsLocaleSwitch(base, locale, routePath);
  const themes = { brand: t.themeBrand, light: t.themeLight, dark: t.themeDark };
  const items = docsNavigation(base, locale, routePath, {
    distribution: t.navDistribution,
    playground: t.navPlayground,
    downloads: t.navDownloads,
    benchmarks: t.navBenchmarks,
  });
  return (
    <html lang={locale} data-theme="brand">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width" />
        <meta name="description" content={t.intro} />
        <title>{title}</title>
        <link rel="stylesheet" href={`${base}assets/site.css`} />
      </head>
      <body>
        <a class="site-skip" href="#site-content">{t.skipToContent}</a>
        <AppHeader
          className="site-header"
          identity={<a class="wordmark" href={docsHref(base, locale)} aria-label={`YamPdf · ${t.navHome}`}>Yam<span>Pdf</span></a>}
          navigation={{ items, label: t.navLabel, className: "site-header__navigation" }}
          controls={
            <div class="site-controls">
              <a class="site-controls__locale" href={alternateHref} hreflang={locale === "en" ? "es" : "en"} lang={locale === "en" ? "es" : "en"} aria-label={t.switchLanguage}>
                {locale === "en" ? "ES" : "EN"}
              </a>
              <div class="site-controls__themes" role="group" aria-label={t.themeLabel}>
                {PREVIEW_LINK_THEMES.map((theme) => (
                  <button key={theme} type="button" data-theme={theme} aria-pressed={theme === "brand"}>
                    {themes[theme]}
                  </button>
                ))}
              </div>
            </div>
          }
        />
        <main id="site-content" tabIndex={-1}>{children}</main>
        <footer>
          YamPdf · {t.footerDescription} ·{" "}
          <a href={docsHref(base, locale, DOCS_PAGES.distribution)}>{t.navDistribution}</a> ·{" "}
          <a href="https://github.com/CartagoGit/yampdf">{t.navRepository}</a>
        </footer>
        <script src={`${base}assets/site-controls.ui.js`} defer />
      </body>
    </html>
  );
}
