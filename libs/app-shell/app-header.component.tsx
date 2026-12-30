/** @jsx h */
import { h } from 'preact';
import type { ComponentChildren } from 'preact';
import type { PreviewLinkLocale } from '../capabilities/preview-link.model.ts';
import { BRAND_LOGO_WIDTH, brandAssetHref, brandLogoSrcSet } from './brand-assets.constant.ts';
import type { AppNavigationItem } from './navigation.service.ts';
import { PREFERENCE_TRANSLATIONS } from './preferences.service.ts';

const destinationIcons = {
  preview: "M3 3h18v18H3zM3 8h18M10 8v13M6 5.5h1M13 12h5m-5 4h3",
  playground: "m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16",
  distribution: "m12 2 9 5-9 5-9-5 9-5ZM3 7v10l9 5 9-5V7m-9 5v10M7.5 4.5l9 5",
  benchmarks: "M3 3v18h18M8 16v-5m5 5V5m5 11V8",
  downloads: "M3 17v3h18v-3M12 3v12m-5-5 5 5 5-5",
} as const;

export const destinationPages = Object.keys(destinationIcons) as (keyof typeof destinationIcons)[];

export function DestinationIcon({ page }: { page: keyof typeof destinationIcons }) {
  return (
    <svg class="app-shell__destination-icon" width="18" height="18" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
      <path d={destinationIcons[page]} />
    </svg>
  );
}

interface AppHeaderProps {
  className: string;
  identity: ComponentChildren;
  controls: ComponentChildren;
  navigation?: {
    label: string;
    className: string;
    items: readonly (AppNavigationItem & { icon?: ComponentChildren })[];
  };
}

export function AppHeader({ className, identity, controls, navigation }: AppHeaderProps) {
  return (
    <header className={className}>
      {identity}
      {navigation && (
        <nav className={navigation.className} aria-label={navigation.label}>
          {navigation.items.map(({ href, label, current, icon }) => (
            <a key={href} href={href} aria-current={current}>{icon}{label}</a>
          ))}
        </nav>
      )}
      {controls}
    </header>
  );
}

interface AppIdentityProps {
  assetBase?: string;
  locale?: PreviewLinkLocale;
  name: string;
  description?: string;
  label?: string;
  href?: string;
  heading?: boolean;
  responsiveLogo?: boolean;
  translations?: { label?: string; name?: string; description?: string };
}

export function AppBrandBanner({ assetBase = '/', loading = 'lazy' }: { assetBase?: string; loading?: 'lazy' | 'eager' }) {
  return <img className="app-shell__banner-image" src={brandAssetHref(assetBase, 'banner')}
    width={1672} height={698} alt="YamPdf" loading={loading} decoding="async" />;
}

export function AppIdentity({
  assetBase = '/', locale = 'en', name, description, label, href, heading, responsiveLogo = true, translations,
}: AppIdentityProps) {
  const Title = heading ? 'h1' : 'span';
  const bannerLabel = PREFERENCE_TRANSLATIONS.brandBanner[locale];
  const bannerTranslation = translations ? 'brandBanner' : undefined;
  const logoSrc = brandAssetHref(assetBase, 'logo');
  const identity = (
    <div className="brandtext app-shell__brand-copy">
      <Title className="app-shell__name" data-i18n-aria-label={translations?.label} aria-label={heading ? label : undefined}>
        <span className="brand-wordmark">Yam<strong>Pdf</strong></span>
        <span className="brand-mode" data-i18n={translations?.name}>{name}</span>
      </Title>
      {description && <span className="sub" data-i18n={translations?.description}>{description}</span>}
    </div>
  );
  return (
    <div className="header-identity app-shell__identity">
      <div className="brandline app-shell__brand">
        <details className="app-shell__banner-disclosure">
          <summary className="brand-mark app-shell__mark" aria-label={bannerLabel} title={bannerLabel}
            data-i18n-aria-label={bannerTranslation} data-i18n-title={bannerTranslation}>
            <img className="app-logo app-shell__logo" src={logoSrc} srcSet={responsiveLogo ? brandLogoSrcSet(assetBase) : undefined}
              alt="" width={BRAND_LOGO_WIDTH} height={BRAND_LOGO_WIDTH} decoding="async" />
          </summary>
          <div className="app-shell__banner-preview"><AppBrandBanner assetBase={assetBase} /></div>
        </details>
        {href ? <a className="app-shell__home" href={href} aria-label={label}>{identity}</a> : identity}
      </div>
    </div>
  );
}

export function AppFooter({ id, className, children }: { id?: string; className?: string; children?: ComponentChildren }) {
  const classes = className ? 'app-footer app-shell__footer ' + className : 'app-footer app-shell__footer';
  return <footer id={id} className={classes}>{children}</footer>;
}
