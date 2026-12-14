/** @jsx h */
import { h, type AnchorHTMLAttributes, type ButtonHTMLAttributes } from 'preact';

export function AppActionButton(props: ButtonHTMLAttributes<HTMLButtonElement>) {
	return <button {...props} />;
}

export function AppActionLink(props: AnchorHTMLAttributes<HTMLAnchorElement>) {
	return <a {...props} />;
}
