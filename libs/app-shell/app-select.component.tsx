/** @jsx h */
import { h } from 'preact';
import type { JSX } from 'preact';

export function AppSelect({ class: classes, className, ...props }: JSX.IntrinsicElements['select']) {
  return <select {...props} className={['app-select', classes ?? className].filter(Boolean).join(' ')} />;
}
