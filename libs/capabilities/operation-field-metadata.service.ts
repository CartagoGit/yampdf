import type { CoreOperationCapability } from './capability.model.ts';

export interface OperationFieldMetadata {
	name: string;
	required: boolean;
	/** The field names in the capability's mutually exclusive `a|b` group. */
	alternatives?: string[];
	types: string[];
	enumValues?: unknown[];
	defaultValue?: unknown;
	description?: string;
}

type JsonRecord = Record<string, unknown>;

function record(value: unknown): JsonRecord | null {
	return value !== null && typeof value === 'object' && !Array.isArray(value)
		? value as JsonRecord
		: null;
}

function localReference(root: JsonRecord, reference: string): unknown {
	if (!reference.startsWith('#/')) return undefined;
	let value: unknown = root;
	for (const part of reference.slice(2).split('/').map((item) => item.replace(/~1/g, '/').replace(/~0/g, '~'))) {
		const current = record(value);
		if (!current || !Object.hasOwn(current, part)) return undefined;
		value = current[part];
	}
	return value;
}

function stableKey(value: unknown): string {
	try { return JSON.stringify(value); } catch { return String(value); }
}

function mergeUnique<T>(target: T[], values: readonly T[], key: (value: T) => string): void {
	const keys = new Set(target.map(key));
	for (const value of values) {
		const itemKey = key(value);
		if (keys.has(itemKey)) continue;
		keys.add(itemKey);
		target.push(value);
	}
}

function inspectSchema(
	value: unknown,
	root: JsonRecord,
	visitedReferences = new Set<string>(),
): Pick<OperationFieldMetadata, 'types' | 'enumValues' | 'defaultValue' | 'description'> {
	const schema = record(value);
	if (!schema) return { types: [] };
	const types: string[] = [];
	const enumValues: unknown[] = [];
	let defaultValue: unknown;
	let hasDefault = false;
	let description: string | undefined;
	const reference = typeof schema.$ref === 'string' ? schema.$ref : undefined;
	if (reference && !visitedReferences.has(reference)) {
		const target = localReference(root, reference);
		if (target !== undefined) {
			const nextReferences = new Set(visitedReferences);
			nextReferences.add(reference);
			const resolved = inspectSchema(target, root, nextReferences);
			mergeUnique(types, resolved.types, String);
			mergeUnique(enumValues, resolved.enumValues ?? [], stableKey);
			if (Object.hasOwn(resolved, 'defaultValue')) {
				defaultValue = resolved.defaultValue;
				hasDefault = true;
			}
			description = resolved.description;
		}
	}
	if (typeof schema.type === 'string') mergeUnique(types, [schema.type], String);
	else if (Array.isArray(schema.type)) {
		mergeUnique(types, schema.type.filter((item): item is string => typeof item === 'string'), String);
	}
	if (Object.hasOwn(schema, 'const')) enumValues.push(schema.const);
	if (Array.isArray(schema.enum)) mergeUnique(enumValues, schema.enum, stableKey);
	for (const key of ['oneOf', 'anyOf'] as const) {
		if (!Array.isArray(schema[key])) continue;
		for (const variant of schema[key]) {
			const nested = inspectSchema(variant, root, visitedReferences);
			mergeUnique(types, nested.types, String);
			mergeUnique(enumValues, nested.enumValues ?? [], stableKey);
		}
	}
	if (Object.hasOwn(schema, 'default')) {
		defaultValue = schema.default;
		hasDefault = true;
	}
	if (typeof schema.description === 'string') description = schema.description;
	return {
		types,
		...(enumValues.length ? { enumValues } : {}),
		...(hasDefault ? { defaultValue } : {}),
		...(description === undefined ? {} : { description }),
	};
}

function capabilityFields(fields: readonly string[], requiredFields: readonly string[]): Array<{ name: string; required: boolean; alternatives?: string[] }> {
	const result: Array<{ name: string; required: boolean; alternatives?: string[] }> = [];
	const byName = new Map<string, { name: string; required: boolean; alternatives?: string[] }>();
	for (const fieldGroup of fields) {
		const alternatives = fieldGroup.split('|').map((name) => name.trim()).filter(Boolean);
		const isRequired = requiredFields.includes(fieldGroup);
		for (const name of alternatives) {
			const existing = byName.get(name);
			if (existing) {
				existing.required ||= isRequired;
				continue;
			}
			const field = {
				name,
				required: isRequired,
				...(alternatives.length > 1 ? { alternatives: [...alternatives] } : {}),
			};
			byName.set(name, field);
			result.push(field);
		}
	}
	return result;
}

/**
 * Extract only fields named by a job operation capability and described by
 * the supplied neutral job schema. No defaults or types are inferred. Fields
 * belonging to transport operations or absent from the job schema are omitted.
 */
export function operationFieldMetadata(
	operation: CoreOperationCapability,
	jobSchema: unknown,
): OperationFieldMetadata[] {
	if (operation.source !== 'job') return [];
	const root = record(jobSchema);
	const properties = record(root?.properties);
	if (!root || !properties) return [];
	const required = new Set(operation.requiredFields);
	const fields = capabilityFields(
		[...operation.requiredFields, ...operation.optionalFields],
		[...required],
	);
	const result: OperationFieldMetadata[] = [];
	for (const field of fields) {
		if (!Object.hasOwn(properties, field.name)) continue;
		const schema = inspectSchema(properties[field.name], root);
		result.push({
			...field,
			types: schema.types,
			...(schema.enumValues ? { enumValues: schema.enumValues } : {}),
			...(Object.hasOwn(schema, 'defaultValue') ? { defaultValue: schema.defaultValue } : {}),
			...(schema.description === undefined ? {} : { description: schema.description }),
		});
	}
	return result;
}
