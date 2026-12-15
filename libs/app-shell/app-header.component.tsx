/** @jsx h */
/** @jsxFrag Fragment */
import { Fragment, h } from 'preact';
import type { ComponentChildren } from 'preact';
import type { AppNavigationItem } from './navigation.service.ts';

interface AppHeaderProps {
  className: string;
  identity: ComponentChildren;
  controls: ComponentChildren;
  navigation?: {
    label: string;
    className: string;
    items: readonly AppNavigationItem[];
  };
}

export function AppHeader({ className, identity, controls, navigation }: AppHeaderProps) {
  return (
    <header className={className}>
      {identity}
      {navigation && (
        <nav className={navigation.className} aria-label={navigation.label}>
          {navigation.items.map(({ href, label, current }) => (
            <a key={href} href={href} aria-current={current}>{label}</a>
          ))}
        </nav>
      )}
      {controls}
    </header>
  );
}

interface AppIdentityProps {
  logoSrc: string;
  name: string;
  description?: string;
  label?: string;
  href?: string;
  heading?: boolean;
  translations?: { label?: string; name?: string; description?: string };
}

export function AppIdentity({
  logoSrc, name, description, label, href, heading, translations,
}: AppIdentityProps) {
  const Title = heading ? 'h1' : 'span';
  const brandClass = 'brandline app-shell__brand';
  const identity = (
    <>
      <span className="brand-mark app-shell__mark" aria-hidden="true">
        <img className="app-logo app-shell__logo" src={logoSrc} alt="" width={52} height={52} />
      </span>
      <div className="brandtext app-shell__brand-copy">
        <Title className="app-shell__name" data-i18n-aria-label={translations?.label} aria-label={heading ? label : undefined}>
          <span className="brand-wordmark">Yam<strong>Pdf</strong></span>
          <span className="brand-mode" data-i18n={translations?.name}>{name}</span>
        </Title>
        {description && <span className="sub" data-i18n={translations?.description}>{description}</span>}
      </div>
    </>
  );
  return (
    <div className="header-identity app-shell__identity">
      {href
        ? <a className={brandClass} href={href} aria-label={label}>{identity}</a>
        : <div className={brandClass}>{identity}</div>}
    </div>
  );
}

export function AppFooter({ id, className, children }: { id?: string; className?: string; children?: ComponentChildren }) {
  const classes = className ? 'app-footer app-shell__footer ' + className : 'app-footer app-shell__footer';
  return <footer id={id} className={classes}>{children}</footer>;
}
