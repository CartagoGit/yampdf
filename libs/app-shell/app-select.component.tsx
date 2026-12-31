/** @jsx h */
import { h } from 'preact';
import type { JSX } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { enhanceDropdown, type Dropdown } from './dropdown.ui.ts';

type SelectProps = JSX.IntrinsicElements['select'];

export function AppSelect({ class: classes, className, selectRef, ...props }: SelectProps & { selectRef?: SelectProps['ref'] }) {
  return <select {...props} ref={selectRef} className={['app-select', classes ?? className].filter(Boolean).join(' ')} />;
}

// Keep the server-rendered select usable until hydration and let Preact own its options.
export function AppDropdown(props: Omit<SelectProps, 'ref'>) {
  const selector = useRef<HTMLSelectElement>(null);
  const control = useRef<Dropdown | null>(null);
  useLayoutEffect(() => {
    const dropdown = enhanceDropdown(selector.current!);
    control.current = dropdown;
    return () => {
      dropdown.destroy();
      control.current = null;
    };
  }, []);
  useLayoutEffect(() => { control.current?.refresh(); });
  return <span class="app-dropdown"><AppSelect {...props} selectRef={selector} /></span>;
}
