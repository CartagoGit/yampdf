/** @jsx h */
import { h, type ArticleHTMLAttributes, type HTMLAttributes } from 'preact';

type AppPanelProps =
	| (Omit<HTMLAttributes<HTMLElement>, 'className'> & { as?: 'section'; className?: string })
	| (Omit<ArticleHTMLAttributes<HTMLElement>, 'className'> & { as: 'article'; className?: string })
	| (Omit<HTMLAttributes<HTMLDivElement>, 'className'> & { as: 'div'; className?: string });

function panelClassName(className?: string): string {
	return className ? `app-panel ${className}` : 'app-panel';
}

export function AppPanel(props: AppPanelProps) {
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
