/** @jsx h */
import { h, type ButtonHTMLAttributes, type JSX } from 'preact';

type AppActionButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> & { className?: string };
type AppActionLinkAttributes = JSX.IntrinsicElements['a'];
type AppActionLinkWithHref = Extract<AppActionLinkAttributes, { href: unknown }>;
type AppActionLinkWithoutHref = Extract<AppActionLinkAttributes, { href?: undefined }>;
type AppActionLinkProps =
	| (Omit<AppActionLinkWithHref, 'className'> & { className?: string; href: string })
	| (Omit<AppActionLinkWithoutHref, 'className'> & { className?: string; href?: undefined });

function actionClassName(className?: string): string {
	return className ? `app-action ${className}` : 'app-action';
}

export function AppActionButton({ className, ...props }: AppActionButtonProps) {
	return <button {...props} className={actionClassName(className)} />;
}

export function AppActionLink({ className, ...props }: AppActionLinkProps) {
	if (props.href === undefined) {
		return h('a', { ...props, className: actionClassName(className) } as AppActionLinkWithoutHref);
	}
	return h('a', { ...props, className: actionClassName(className) } as AppActionLinkWithHref);
}
