/** @jsx h */
import { h } from "preact";
import { AppActionButton } from "../../../../libs/app-shell/app-action.component.tsx";
import { copy, type Locale } from "../i18n/site.constant";

export function Reader({ locale, base }: { locale: Locale; base: string }) {
  const t = copy[locale].reader;
  return (
    <div class="reader" data-reader-assets={`${base}assets/`}>
      <AppActionButton className="reader__open" data-reader-open hidden aria-haspopup="dialog">{t.open}</AppActionButton>
      <dialog class="reader__dialog" aria-labelledby="reader-title" aria-describedby="reader-privacy">
        <div class="reader__header">
          <h2 id="reader-title">{t.title}</h2>
          <form method="dialog"><AppActionButton className="reader__close">{t.close}</AppActionButton></form>
        </div>
        <p id="reader-privacy">{t.privacy}</p>
        <input type="file" accept="application/pdf,.pdf" aria-label={t.open} />
        <div class="reader__controls" hidden>
          <AppActionButton data-reader-previous aria-label={t.previous}>←</AppActionButton>
          <label>{t.page} <input type="number" inputMode="numeric" min="1" value="1" /> / <span data-reader-total /></label>
          <AppActionButton data-reader-next aria-label={t.next}>→</AppActionButton>
        </div>
        <p role="status" data-loading={t.loading} data-error={t.error} />
        {process.env.YAMPDF_BROWSER_WASM && (
          <output class="reader__inspection" data-reader-inspection data-label={t.pages} data-unavailable={t.unavailable} />
        )}
        <div class="reader__sheet" />
      </dialog>
      <script defer src={`${base}assets/reader.ui.js`} />
    </div>
  );
}
