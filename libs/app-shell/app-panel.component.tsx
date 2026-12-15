/** @jsx h */
import { h, type AnchorHTMLAttributes, type ArticleHTMLAttributes, type DetailsHTMLAttributes, type HTMLAttributes } from 'preact';

type AppPanelAnchorRole = 'link' | 'switch' | 'button' | 'menuitem' | 'option' | 'checkbox' | 'radio' | 'menuitemcheckbox' | 'menuitemradio' | 'tab' | 'treeitem' | 'doc-backlink' | 'doc-biblioref' | 'doc-glossref' | 'doc-noteref';

type AppPanelProps =
  | (Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'className'> & { as: 'a'; className?: string; href: string })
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
    return <a {...attributes} role={role as AppPanelAnchorRole | undefined} className={panelClassName(className)} />;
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
