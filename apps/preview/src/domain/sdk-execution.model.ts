import type { CompiledCapabilityCatalog, SdkExecutionCapability } from '../../../../libs/capabilities/capability.model.ts';

export const SDK_RENDER_OPERATIONS = ['render', 'repeat', 'renderBatch'] as const;
export type SdkRenderOperation = (typeof SDK_RENDER_OPERATIONS)[number];

export interface SdkExecutionTarget extends SdkExecutionCapability {
	language: string;
	binding: string;
}

type SdkExecutionSelection =
	| { ok: true; target: SdkExecutionTarget }
	| { ok: false; code: 'UNSUPPORTED_SDK_EXECUTION' | 'UNSUPPORTED_SDK_OPERATION' };

/** Select an installed-SDK candidate separately from an authoring projection or copyable example. */
export function selectSdkExecution(catalog: CompiledCapabilityCatalog, language: string, operation: string): SdkExecutionSelection {
	const binding = catalog.languages.find((candidate) => candidate.id === language);
	if (!binding?.sdkExecution) return { ok: false, code: 'UNSUPPORTED_SDK_EXECUTION' };
	if (!SDK_RENDER_OPERATIONS.some((candidate) => candidate === operation)
		|| !Object.hasOwn(binding.operations, operation)
		|| !catalog.operations.some((candidate) => candidate.id === operation && candidate.available !== false)) {
		return { ok: false, code: 'UNSUPPORTED_SDK_OPERATION' };
	}
	return { ok: true, target: { ...binding.sdkExecution, language: binding.id, binding: binding.bindingId } };
}
