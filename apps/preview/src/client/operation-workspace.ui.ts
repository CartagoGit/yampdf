import type { CompiledLanguageCapability, CoreOperationCapability } from '../../../../libs/capabilities/capability.model.ts';
import { h } from 'preact';

export interface OperationWorkspaceState {
	operation: CoreOperationCapability;
	languages: CompiledLanguageCapability[];
}

export function OperationWorkspaceComponent() {
	return h('div', { className: 'operation-workspace' },
		h('label', { htmlFor: 'operationType', className: 'operation-workspace__label', 'data-i18n': 'operationLabel' }, 'Operation'),
		h('select', { id: 'operationType', className: 'operation-workspace__select', disabled: true, 'data-i18n-aria-label': 'operationLabel', 'aria-label': 'Operation' },
			h('option', { value: '' }, 'Loading capabilities...'),
		),
		h('small', { id: 'operationCapabilitySummary', className: 'operation-workspace__summary', 'data-i18n': 'operationLoading' }, 'Loading operations from YamPdf...'),
	);
}

export function OperationFieldsComponent() {
	return h('details', { id: 'operationInputReference', className: 'operation-workspace__reference', hidden: true },
			h('summary', {
				'data-i18n': 'operationInputReference',
				'data-i18n-title': 'operationInputReferenceTitle',
				title: 'Operation capability fields and defaults. Edit document data in the Data tab.',
			}, 'Fields'),
			h('dl', { id: 'operationInputFields', className: 'operation-workspace__fields' }),
	);
}
