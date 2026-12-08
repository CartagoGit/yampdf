import type { PreviewStatusKind } from './footer-status.component.tsx';

export interface ViewerProgressProps {
	kind: PreviewStatusKind;
}

export function ViewerProgressComponent({ kind }: ViewerProgressProps) {
	return <span className={`viewer-progress-border ${kind}`} data-state={kind} aria-hidden="true" />;
}
