import type { CompiledCapabilityCatalog, SdkExecutionCapability } from './capability.model.ts';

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
	if (!binding.sdkExecution.operations.some((candidate) => candidate === operation)
		|| !catalog.operations.some((candidate) => candidate.id === operation && candidate.available !== false)) {
		return { ok: false, code: 'UNSUPPORTED_SDK_OPERATION' };
	}
	return { ok: true, target: { ...binding.sdkExecution, language: binding.id, binding: binding.bindingId } };
}
