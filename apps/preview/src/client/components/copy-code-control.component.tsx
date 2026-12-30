import { t, type Lang } from '../i18n.ui.ts';

export interface CopyCodeControlComponentProps {
	readonly id: string;
	readonly statusId: string;
	readonly lang?: Lang;
}

export function CopyCodeControlComponent({ id, statusId, lang }: CopyCodeControlComponentProps) {
	const title = lang ? t('copyCodeTitle', lang) : 'Copy source code';
	return (
		<span className="copy-code-control">
			<button id={id} className="mini icon-text-btn copy-code-control__button" type="button"
				{...(lang ? {} : { 'data-i18n-title': 'copyCodeTitle', 'data-i18n-aria-label': 'copyCodeTitle' })}
				title={title} aria-label={title}>
				<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
					<path d="M8 8h12v13H8zM15 5V3H3v13h2" />
				</svg>
			</button>
			<span id={statusId} className="copy-code-control__status" role="status" aria-live="polite" aria-atomic="true" />
		</span>
	);
}
