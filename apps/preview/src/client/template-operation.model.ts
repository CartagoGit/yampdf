import type { CoreOperationCapability } from '../../../../libs/capabilities/capability.model.ts';
import type { TemplateRecord } from './template-manager.ui.ts';

export interface TemplateOperationWorkspaceState {
	readonly mode: 'render-templates' | 'pdf-transport';
	readonly templateIds: readonly string[];
	readonly operation: CoreOperationCapability | null;
	readonly showMergeAction: boolean;
}

/** Resolve render-source compatibility from the compiled operation catalog and portable template shape. */
export function templateOperationWorkspaceState(
	operation: CoreOperationCapability | null,
	templates: readonly TemplateRecord[],
): TemplateOperationWorkspaceState {
	const renderCompatible = templates.filter((template) =>
		typeof template.html === 'string' && typeof template.css === 'string');
	const usesRenderSources = operation === null || (
		operation.source === 'job' && operation.group === 'generate' && operation.resultKind === 'pdf'
	);
	return {
		mode: usesRenderSources ? 'render-templates' : 'pdf-transport',
		templateIds: usesRenderSources ? renderCompatible.map(({ id }) => id) : [],
		operation,
		showMergeAction: operation?.id === 'merge' && operation.source === 'job',
	};
}
