/** @jsx h */
import { h } from 'preact';
import { LOCALE_LABELS } from '../capabilities/preview-link-preferences.constant.ts';
import { AppSelect } from './app-select.component.tsx';
import { PREFERENCE_TRANSLATIONS } from './preferences.service.ts';
import { PREVIEW_LINK_LOCALES, PREVIEW_LINK_THEMES, type PreviewLinkLocale, type PreviewLinkTheme } from '../capabilities/preview-link.model.ts';

export const PREFERENCE_ICONS = {
  language: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>',
  palette: '<path d="M12 3a9 9 0 0 0 0 18h1.5a2 2 0 0 0 0-4H13a1.5 1.5 0 0 1 0-3h2.5A5.5 5.5 0 0 0 21 8.5 5.5 5.5 0 0 0 15.5 3H12Z"/><circle cx="7.5" cy="10" r=".8"/><circle cx="9.5" cy="6.8" r=".8"/><circle cx="14" cy="6.5" r=".8"/>',
} as const;

const THEME_KEYS = { brand: 'themeBrand', light: 'themeLight', dark: 'themeDark', forest: 'themeForest', paper: 'themePaper', iris: 'themeIris' } as const satisfies Record<PreviewLinkTheme, keyof typeof PREFERENCE_TRANSLATIONS>;

export function PreferenceControls({
  locale = 'en', theme: selectedTheme = 'brand', assetBase = '/', localeLinks, translateInPlace = false,
}: {
  locale?: PreviewLinkLocale;
  theme?: PreviewLinkTheme;
  assetBase?: string;
  localeLinks?: Partial<Record<PreviewLinkLocale, string>>;
  translateInPlace?: boolean;
}) {
  return (
    <div className="header-tools app-shell__tools">
      <div className="global-controls app-shell__controls app-shell__controls--compact">
        <label className="field field-compact">
          <span className="field-label">
            <PreferenceIcon name="language" />
            <span data-i18n={translateInPlace ? 'language' : undefined}>{PREFERENCE_TRANSLATIONS.language[locale]}</span>
          </span>
          <AppSelect id="lang">
            {PREVIEW_LINK_LOCALES.map((value) => (
              <option key={value} value={value} selected={value === locale} data-href={localeLinks?.[value]}
                data-icon-src={`${assetBase}assets/preview/flags/${value}.svg`}>{LOCALE_LABELS[value]}</option>
            ))}
          </AppSelect>
        </label>
        <label className="field field-compact">
          <span className="field-label">
            <PreferenceIcon name="palette" />
            <span data-i18n={translateInPlace ? 'theme' : undefined}>{PREFERENCE_TRANSLATIONS.theme[locale]}</span>
          </span>
          <AppSelect id="theme">
            {PREVIEW_LINK_THEMES.map((theme) => (
              <option key={theme} value={theme} selected={theme === selectedTheme} data-i18n={translateInPlace ? THEME_KEYS[theme] : undefined}
                data-swatch={theme}>{PREFERENCE_TRANSLATIONS[THEME_KEYS[theme]][locale]}</option>
            ))}
          </AppSelect>
        </label>
      </div>
    </div>
  );
}

function PreferenceIcon({ name }: { name: keyof typeof PREFERENCE_ICONS }) {
  return <span className="field-icon" aria-hidden="true">
    <svg className="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"
      stroke-linecap="round" stroke-linejoin="round" dangerouslySetInnerHTML={{ __html: PREFERENCE_ICONS[name] }} />
  </span>;
}
