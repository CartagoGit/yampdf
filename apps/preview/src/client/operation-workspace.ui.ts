import type { CompiledLanguageCapability, CoreOperationCapability } from '../../../../libs/capabilities/capability.model.ts';
import { h } from 'preact';

export interface OperationWorkspaceState {
	operation: CoreOperationCapability;
	languages: CompiledLanguageCapability[];
}

export function OperationWorkspaceComponent() {
	return h('label', { className: 'field operation-selector-field' },
		h('span', { className: 'field-label', 'data-i18n': 'operationLabel' }, 'Operation'),
		h('select', { id: 'operationType', disabled: true, 'data-i18n-aria-label': 'operationLabel', 'aria-label': 'Operation' },
			h('option', { value: '' }, 'Loading capabilities...'),
		),
		h('small', { id: 'operationCapabilitySummary', className: 'operation-capability-summary', 'data-i18n': 'operationLoading' }, 'Loading operations from YamPdf...'),
	);
}
