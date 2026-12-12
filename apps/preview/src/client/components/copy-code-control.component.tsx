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
				<span className="button-icon" data-ui-icon="code" aria-hidden="true" />
				<span {...(lang ? {} : { 'data-i18n': 'copy' })}>{lang ? t('copy', lang) : 'Copy'}</span>
			</button>
			<span id={statusId} className="copy-code-control__status" role="status" aria-live="polite" aria-atomic="true" />
		</span>
	);
}
