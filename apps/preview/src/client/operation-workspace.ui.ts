import type { CompiledLanguageCapability, CoreOperationCapability } from '../../../../libs/capabilities/capability.model.ts';
import { h } from 'preact';

export interface OperationWorkspaceState {
	operation: CoreOperationCapability;
	languages: CompiledLanguageCapability[];
}

export function OperationWorkspaceComponent() {
	return h('label', { className: 'operation-workspace' },
		h('span', { className: 'operation-workspace__label', 'data-i18n': 'operationLabel' }, 'Operation'),
		h('select', { id: 'operationType', className: 'operation-workspace__select', disabled: true, 'data-i18n-aria-label': 'operationLabel', 'aria-label': 'Operation' },
			h('option', { value: '' }, 'Loading capabilities...'),
		),
		h('small', { id: 'operationCapabilitySummary', className: 'operation-workspace__summary', 'data-i18n': 'operationLoading' }, 'Loading operations from YamPdf...'),
	);
}
