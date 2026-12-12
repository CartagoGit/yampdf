import jobSchema from '../../../../product/yampdf/core/contract/job.schema.json';
import type { CoreOperationCapability } from '../../../../libs/capabilities/capability.model.ts';
import { operationFieldMetadata } from '../../../../libs/capabilities/operation-field-metadata.service.ts';
import { projectionCallbackContract, type ProjectionCallbackRuntime } from '../domain/projection-callback.contract.ts';
import type { CapabilityCompletionItem } from './capability-completion.ui.ts';
import { t, type Lang } from './i18n.ui.ts';

export function authoringFields(operation: CoreOperationCapability) {
	return operationFieldMetadata(operation, jobSchema).filter(({ name }) => name !== 'contractVersion' && name !== 'operation');
}

export function projectionSuggestions(
	runtime: ProjectionCallbackRuntime,
	source: string,
	lang: Lang,
): CapabilityCompletionItem[] {
	const contract = projectionCallbackContract(runtime);
	if (!contract) return [];
	const result: CapabilityCompletionItem[] = contract.displayLabels.map((label, index) => ({
		id: contract.argumentNames[index]!,
		label,
		insertText: label,
		detail: t('callbackArgument', lang),
	}));
	if (!source.trim()) {
		const insertText = runtime === 'server-php' ? 'return [];' : runtime === 'server-python' ? 'return {}' : 'return {};';
		result.unshift({
			id: 'keep-base-document',
			label: t('callbackUseBase', lang),
			insertText,
			detail: t('callbackUseBaseHelp', lang),
		});
	}
	return result;
}
