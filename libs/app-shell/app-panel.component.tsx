/** @jsx h */
import { h, type ArticleHTMLAttributes, type DetailsHTMLAttributes, type HTMLAttributes, type JSX } from 'preact';

type AppPanelAnchorAttributes = Extract<JSX.IntrinsicElements['a'], { href: unknown }>;

type AppPanelProps =
  | (Omit<AppPanelAnchorAttributes, 'className'> & { as: 'a'; className?: string; href: string })
  | (Omit<DetailsHTMLAttributes<HTMLDetailsElement>, 'className'> & { as: 'details'; className?: string })
  | (Omit<HTMLAttributes<HTMLElement>, 'className'> & { as: 'figure'; className?: string })
	| (Omit<HTMLAttributes<HTMLElement>, 'className'> & { as?: 'section'; className?: string })
	| (Omit<ArticleHTMLAttributes<HTMLElement>, 'className'> & { as: 'article'; className?: string })
	| (Omit<HTMLAttributes<HTMLDivElement>, 'className'> & { as: 'div'; className?: string });

function panelClassName(className?: string): string {
	return className ? `app-panel ${className}` : 'app-panel';
}

export function AppPanel(props: AppPanelProps) {
	if (props.as === 'details') {
		const { as: _as, className, ...attributes } = props;
		return <details {...attributes} className={panelClassName(className)} />;
	}
  if (props.as === 'figure') {
    const { as: _as, className, ...attributes } = props;
    return <figure {...attributes} className={panelClassName(className)} />;
  }
  if (props.as === 'a') {
    const { as: _as, className, role, ...attributes } = props;
		const anchorAttributes = { ...attributes, role, className: panelClassName(className) } as AppPanelAnchorAttributes;
		return h('a', anchorAttributes);
  }
	if (props.as === 'article') {
		const { as: _as, className, ...attributes } = props;
		return <article {...attributes} className={panelClassName(className)} />;
	}
	if (props.as === 'div') {
		const { as: _as, className, ...attributes } = props;
		return <div {...attributes} className={panelClassName(className)} />;
	}
	const { as: _as, className, ...attributes } = props;
	return <section {...attributes} className={panelClassName(className)} />;
}
