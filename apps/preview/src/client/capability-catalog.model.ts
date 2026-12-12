import type {
	CompiledCapabilityCatalog,
	CoreOperationCapability,
	CompiledLanguageCapability,
} from '../../../../libs/capabilities/capability.model.ts';

export function parseCapabilityCatalog(value: unknown): CompiledCapabilityCatalog {
	if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid capability catalog');
	const catalog = value as Partial<CompiledCapabilityCatalog>;
	if (catalog.format !== 'yampdf-capabilities' || !Number.isInteger(catalog.contractVersion) || !Array.isArray(catalog.operations) || !Array.isArray(catalog.languages)) {
		throw new Error('Invalid capability catalog contract');
	}
	return catalog as CompiledCapabilityCatalog;
}

export function groupedOperationCapabilities(catalog: CompiledCapabilityCatalog): Map<string, CoreOperationCapability[]> {
	const groups = new Map<string, CoreOperationCapability[]>();
	for (const operation of catalog.operations) {
		if (operation.available === false) continue;
		const group = groups.get(operation.group) ?? [];
		group.push(operation);
		groups.set(operation.group, group);
	}
	for (const operations of groups.values()) operations.sort((left, right) => left.title.localeCompare(right.title));
	return groups;
}

export function operationOptionRecords(catalog: CompiledCapabilityCatalog): { operation: CoreOperationCapability; label: string }[] {
	return [...groupedOperationCapabilities(catalog).entries()]
		.flatMap(([group, operations]) => operations.map((operation) => ({ operation, label: `${group} / ${operation.title}` })))
		.sort((left, right) => left.label.localeCompare(right.label));
}

export function languageOptionRecords(catalog: CompiledCapabilityCatalog): CompiledLanguageCapability[] {
	return [...catalog.languages].sort((left, right) => {
		if (left.transport !== right.transport) return left.transport.localeCompare(right.transport);
		return left.title.localeCompare(right.title);
	});
}

export function projectionLanguageRecords(catalog: CompiledCapabilityCatalog): CompiledLanguageCapability[] {
	return languageOptionRecords(catalog).filter((language) => language.purpose !== 'code-example');
}

export function operationJob(
	catalog: CompiledCapabilityCatalog,
	operationId: string,
	values: Record<string, unknown>,
): Record<string, unknown> {
	const operation = catalog.operations.find((candidate) => candidate.id === operationId);
	if (!operation) throw new Error(`Unknown YamPdf operation: ${operationId}`);
	if (operation.available === false) {
		throw new Error(`YamPdf operation ${operationId} requires ${operation.requiredFeature}`);
	}
	const job: Record<string, unknown> = {
		contractVersion: catalog.contractVersion,
		operation: operationId,
	};
	for (const field of operation.requiredFields.concat(operation.optionalFields)) {
		if (field.includes('|')) {
			const alternatives = field.split('|');
			const present = alternatives.find((candidate) => values[candidate] !== undefined && values[candidate] !== '');
			if (present) job[present] = values[present];
			else if (operation.requiredFields.includes(field)) throw new Error(`Operation ${operationId} requires one of: ${alternatives.join(', ')}`);
			continue;
		}
		if (field === 'contractVersion' || field === 'operation') continue;
		const value = values[field];
		if (value !== undefined && value !== '') job[field] = value;
		else if (operation.requiredFields.includes(field)) throw new Error(`Operation ${operationId} requires ${field}`);
	}
	return job;
}
