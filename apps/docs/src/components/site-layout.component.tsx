/** @jsx h */
import { h } from "preact";
import type { ComponentChildren } from "preact";
import { copy, type Locale } from "../i18n/site.constant";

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
  const prefix = locale === "en" ? base : `${base}es/`;
  const alternatePath =
    locale === "en" ? `es/${routePath}` : routePath.replace(/^es\/?/, "");
  const alternateTarget = `${base}${alternatePath}`;
  const alternateHref = alternateTarget.endsWith("/")
    ? alternateTarget
    : `${alternateTarget}/`;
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
        <header class="site-header">
          <a class="wordmark" href={prefix}>
            Yam<span>Pdf</span>
          </a>
          <nav aria-label={t.navHome}>
            <a href={`${prefix}distribution/`}>{t.navDistribution}</a>
            <a href={`${prefix}playground/`}>{t.navPlayground}</a>
            <a href="https://github.com/CartagoGit/yampdf">{t.navRepository}</a>
          </nav>
          <div class="site-controls">
            <a class="site-controls__locale" href={alternateHref}>
              {locale === "en" ? "ES" : "EN"}
            </a>
            <button type="button" data-theme="light">
              Light
            </button>
            <button type="button" data-theme="dark">
              Dark
            </button>
            <button type="button" data-theme="brand">
              Brand
            </button>
          </div>
        </header>
        <main>{children}</main>
        <footer>
          YamPdf · source-led documentation ·{" "}
          <a href={`${prefix}distribution/`}>{t.navDistribution}</a>
        </footer>
        <script src={`${base}assets/site-controls.ui.js`} defer />
      </body>
    </html>
  );
}
