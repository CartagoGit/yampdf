export type PreviewStatusKind = 'idle' | 'busy' | 'ok' | 'error';

export interface FooterStatusProps {
	kind: PreviewStatusKind;
	label: string;
}

export function FooterStatusComponent({ kind, label }: FooterStatusProps) {
	return (
		<span
			id="footerStatus"
			className={`footer-status-badge ${kind}`}
			data-state={kind}
			role="status"
			aria-live="polite"
			aria-busy={kind === 'busy'}
		>
			<span className="footer-status-dot" aria-hidden="true" />
			<span className="footer-status-label">{label}</span>
		</span>
	);
}
