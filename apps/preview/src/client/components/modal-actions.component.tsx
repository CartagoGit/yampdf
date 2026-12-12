import type { ComponentChildren } from 'preact';

export interface ModalActionsProps {
	leftActions?: ComponentChildren;
	cancelId: string;
	confirmId: string;
	cancelLabelKey: string;
	confirmLabelKey: string;
	cancelText: string;
	confirmText: string;
}

export function ModalActionsComponent({
	leftActions,
	cancelId,
	confirmId,
	cancelLabelKey,
	confirmLabelKey,
	cancelText,
	confirmText,
}: ModalActionsProps) {
	return (
		<div className="modal-actions" data-modal-actions="">
			<div className="modal-actions-start">{leftActions}</div>
			<div className="modal-actions-end">
				<button id={cancelId} className="ghost modal-action modal-action-cancel" data-i18n={cancelLabelKey} type="button">{cancelText}</button>
				<button id={confirmId} className="primary modal-action modal-action-confirm" data-i18n={confirmLabelKey} type="button">{confirmText}</button>
			</div>
		</div>
	);
}
