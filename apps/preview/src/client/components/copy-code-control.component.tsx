export interface CopyCodeControlComponentProps {
	readonly id: string;
	readonly statusId: string;
}

export function CopyCodeControlComponent({ id, statusId }: CopyCodeControlComponentProps) {
	return (
		<span className="copy-code-control">
			<button id={id} className="mini icon-text-btn copy-code-control__button" type="button" data-i18n-title="copyCodeTitle" data-i18n-aria-label="copyCodeTitle" title="Copy source code" aria-label="Copy source code">
				<span className="button-icon" data-ui-icon="code" aria-hidden="true" />
				<span data-i18n="copy">Copy</span>
			</button>
			<span id={statusId} className="copy-code-control__status" role="status" aria-live="polite" aria-atomic="true" />
		</span>
	);
}
