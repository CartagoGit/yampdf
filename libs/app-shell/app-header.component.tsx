/** @jsx h */
import { h } from 'preact';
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
