import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import type { CoreOperationCapability } from './capability.model.ts';
import { operationFieldMetadata } from './operation-field-metadata.service.ts';

const operation: CoreOperationCapability = {
	id: 'render',
	source: 'job',
	group: 'generate',
	title: 'Render',
	description: 'Render one document.',
	resultKind: 'pdf',
	bindingExport: 'render',
	requiredFields: ['contractVersion', 'operation', 'html|htmlFile'],
	optionalFields: ['copies', 'label', 'transportOnly'],
	examples: [],
};

test('operation field metadata follows capability fields and current schema without inventing values', () => {
	const schema = {
		type: 'object',
		required: ['contractVersion', 'operation'],
		properties: {
			contractVersion: { const: 0 },
			operation: { enum: ['render'] },
			html: { type: 'string', description: 'Resolved markup.' },
			htmlFile: { type: 'string' },
			copies: { type: 'integer', default: 3, minimum: 1 },
			label: { $ref: '#/definitions/label' },
			unlistedSchemaField: { type: 'string', default: 'ignored' },
		},
		definitions: { label: { type: 'string', enum: ['draft', 'final'], description: 'Output label.' } },
	};
	const fields = operationFieldMetadata(operation, schema);
	expect(fields).toEqual([
		{ name: 'contractVersion', required: true, types: [], enumValues: [0] },
		{ name: 'operation', required: true, types: [], enumValues: ['render'] },
		{ name: 'html', required: true, alternatives: ['html', 'htmlFile'], types: ['string'], description: 'Resolved markup.' },
		{ name: 'htmlFile', required: true, alternatives: ['html', 'htmlFile'], types: ['string'] },
		{ name: 'copies', required: false, types: ['integer'], defaultValue: 3 },
		{ name: 'label', required: false, types: ['string'], enumValues: ['draft', 'final'], description: 'Output label.' },
	]);
	// An absent default stays absent rather than being inferred from type or constraints.
	expect(Object.hasOwn(fields[2]!, 'defaultValue')).toBe(false);
});

test('metadata is deterministic under schema property reordering and reflects supplied schema mutations', () => {
	const initial = {
		type: 'object',
		properties: {
			contractVersion: { const: 0 },
			operation: { enum: ['render'] },
			html: { type: 'string' },
			htmlFile: { type: 'string' },
			copies: { type: 'integer' },
			label: { $ref: '#/definitions/label' },
		},
		definitions: { label: { type: 'string' } },
	};
	const reordered = {
		...initial,
		properties: Object.fromEntries(Object.entries(initial.properties).reverse()),
	};
	expect(operationFieldMetadata(operation, reordered)).toEqual(operationFieldMetadata(operation, initial));

	const extendedOperation: CoreOperationCapability = {
		...operation,
		optionalFields: [...operation.optionalFields, 'layout'],
	};
	const extendedSchema = {
		...initial,
		properties: { ...initial.properties, layout: { enum: ['portrait', 'landscape'], default: 'portrait' } },
	};
	expect(operationFieldMetadata(extendedOperation, extendedSchema).at(-1)).toEqual({
		name: 'layout', required: false, types: [], enumValues: ['portrait', 'landscape'], defaultValue: 'portrait',
	});
});

test('transport capabilities and unsupported transport-only fields are omitted', () => {
	const transport: CoreOperationCapability = {
		...operation,
		id: 'save',
		source: 'transport',
		requiredFields: ['path', 'bytesBase64'],
		optionalFields: ['overwrite'],
	};
	expect(operationFieldMetadata(transport, { type: 'object', properties: { path: { type: 'string' } } })).toEqual([]);
	expect(operationFieldMetadata(operation, { type: 'object', properties: { contractVersion: { const: 0 } } }))
		.toEqual([{ name: 'contractVersion', required: true, types: [], enumValues: [0] }]);
});

test('checked-in render capability exposes schema alternatives and only declared defaults', () => {
	const jobSchema = JSON.parse(readFileSync(new URL('../../product/yampdf/core/contract/job.schema.json', import.meta.url), 'utf8')) as unknown;
	const catalog = JSON.parse(readFileSync(new URL('../../product/yampdf/core/contract/capability.registry.json', import.meta.url), 'utf8')) as {
		operations: CoreOperationCapability[];
	};
	const render = catalog.operations.find((candidate) => candidate.id === 'render');
	expect(render).toBeDefined();
	const fields = operationFieldMetadata(render!, jobSchema);
	expect(fields.find(({ name }) => name === 'html')).toMatchObject({
		required: true,
		alternatives: ['html', 'htmlFile'],
		types: ['string'],
	});
	expect(fields.find(({ name }) => name === 'htmlFile')).toMatchObject({
		required: true,
		alternatives: ['html', 'htmlFile'],
		types: ['string'],
	});
	expect(fields.find(({ name }) => name === 'imageOptimization')).toMatchObject({
		required: false,
		types: ['object'],
		defaultValue: { mode: 'lossless' },
		description: 'Optional image optimization policy. Omission normalizes to lossless; qualityPercent only applies to lossy.',
	});
});
