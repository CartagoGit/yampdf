/** @jsx h */
import { h, type HTMLAttributes } from 'preact';

type PanelElement = 'section' | 'article' | 'div';

export function AppPanel({ as: Element = 'section', ...props }: HTMLAttributes<HTMLElement> & { as?: PanelElement }) {
	// This narrow cast keeps the native tag union while forwarding the shared
	// HTML attributes unchanged; each allowed tag remains a semantic element.
	return h(Element as never, props as never);
}
