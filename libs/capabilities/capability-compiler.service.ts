import { readdir, readFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import type {
	BindingCapabilityDescriptor,
	BindingLanguageCapability,
	CompiledCapabilityCatalog,
	CoreCapabilityCatalog,
} from './capability.model.ts';

export interface CapabilityCompilerOptions {
	bindingsDirectory?: string;
}

interface LoadedDescriptor {
	directory: string;
	value: BindingCapabilityDescriptor;
}

function record(value: unknown, label: string): Record<string, unknown> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label} must be an object`);
	return value as Record<string, unknown>;
}

function text(value: unknown, label: string): string {
	if (typeof value !== 'string' || value.trim().length === 0) throw new Error(`${label} must be a non-empty string`);
	return value;
}

function array(value: unknown, label: string): unknown[] {
	if (!Array.isArray(value)) throw new Error(`${label} must be an array`);
	return value;
}

function parseStringArray(value: unknown, label: string): string[] {
	return array(value, label).map((item, index) => text(item, `${label}[${index}]`));
}

function parseCoreCatalog(value: unknown): CoreCapabilityCatalog {
	const input = record(value, 'core capability catalog');
	if (input.format !== 'yampdf-capabilities') throw new Error('core capability catalog has an invalid format');
	const operations = array(input.operations, 'core operations').map((operation, index) => {
		const item = record(operation, `core operation ${index}`);
		return {
			id: text(item.id, `core operation ${index}.id`),
			source: text(item.source, `core operation ${index}.source`) as 'job' | 'transport',
			group: text(item.group, `core operation ${index}.group`),
			title: text(item.title, `core operation ${index}.title`),
			description: text(item.description, `core operation ${index}.description`),
			resultKind: text(item.resultKind, `core operation ${index}.resultKind`) as 'pdf' | 'pdf-list' | 'json',
			bindingExport: text(item.bindingExport, `core operation ${index}.bindingExport`),
			requiredFields: parseStringArray(item.requiredFields, `core operation ${index}.requiredFields`),
			optionalFields: parseStringArray(item.optionalFields, `core operation ${index}.optionalFields`),
			examples: array(item.examples, `core operation ${index}.examples`).map((example, exampleIndex) => {
				const source = record(example, `core operation ${index}.examples[${exampleIndex}]`);
				return {
					id: text(source.id, `core operation ${index}.examples[${exampleIndex}].id`),
					title: text(source.title, `core operation ${index}.examples[${exampleIndex}].title`),
				};
			}),
		};
	});
	return {
		format: 'yampdf-capabilities',
		catalogVersion: Number(input.catalogVersion),
		contractVersion: Number(input.contractVersion),
		sourceSchema: text(input.sourceSchema, 'sourceSchema'),
		operations,
	};
}

function parseLanguage(value: unknown, bindingId: string, index: number): BindingLanguageCapability {
	const language = record(value, `${bindingId}.languages[${index}]`);
	return {
		id: text(language.id, `${bindingId}.languages[${index}].id`),
		title: text(language.title, `${bindingId}.languages[${index}].title`),
		entrypoint: text(language.entrypoint, `${bindingId}.languages[${index}].entrypoint`),
		fileExtension: text(language.fileExtension, `${bindingId}.languages[${index}].fileExtension`),
		transport: text(language.transport, `${bindingId}.languages[${index}].transport`) as BindingLanguageCapability['transport'],
		setup: parseStringArray(language.setup, `${bindingId}.languages[${index}].setup`),
	};
}

function parseDescriptor(value: unknown, path: string): BindingCapabilityDescriptor {
	const descriptor = record(value, path);
	if (descriptor.format !== 'yampdf-binding-capabilities') throw new Error(`${path} has an invalid format`);
	const bindingId = text(descriptor.bindingId, `${path}.bindingId`);
	const operationRecord = record(descriptor.operations, `${path}.operations`);
	const operations = Object.fromEntries(Object.entries(operationRecord).map(([operation, exportName]) => [
		operation,
		text(exportName, `${path}.operations.${operation}`),
	]));
	const languages = array(descriptor.languages, `${path}.languages`).map((language, index) => parseLanguage(language, bindingId, index));
	return {
		format: 'yampdf-binding-capabilities',
		bindingVersion: Number(descriptor.bindingVersion),
		bindingId,
		exportSyntax: text(descriptor.exportSyntax, `${path}.exportSyntax`),
		exportPattern: text(descriptor.exportPattern, `${path}.exportPattern`),
		exportSource: text(descriptor.exportSource, `${path}.exportSource`),
		languages,
		operations,
	};
}

function escapeRegex(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function assertRepositoryPath(root: string, target: string, label: string): void {
	const inside = relative(resolve(root), target);
	if (inside === '' || (!inside.startsWith('..') && !inside.startsWith('/'))) return;
	throw new Error(`${label} resolves outside the repository: ${target}`);
}

async function loadDescriptors(bindingsDirectory: string): Promise<LoadedDescriptor[]> {
	const entries = await readdir(bindingsDirectory, { withFileTypes: true });
	const descriptors: LoadedDescriptor[] = [];
	for (const entry of entries) {
		if (!entry.isDirectory()) continue;
		const directory = join(bindingsDirectory, entry.name);
		try {
			const source = await readFile(join(directory, 'capability.json'), 'utf8');
			descriptors.push({ directory, value: parseDescriptor(JSON.parse(source), entry.name) });
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
			throw error;
		}
	}
	return descriptors;
}

export async function compileCapabilityCatalog(
	root: string,
	options: CapabilityCompilerOptions = {},
): Promise<CompiledCapabilityCatalog> {
	const rootPath = resolve(root);
	const bindingsDirectory = resolve(options.bindingsDirectory ?? join(rootPath, 'bindings'));
	const core = parseCoreCatalog(JSON.parse(await readFile(join(rootPath, 'core/contract/capability.registry.json'), 'utf8')));
	const operationsById = new Map(core.operations.map((operation) => [operation.id, operation]));
	const descriptors = await loadDescriptors(bindingsDirectory);
	const bindingIds = new Set<string>();
	const languageIds = new Set<string>();
	const languages = [] as CompiledCapabilityCatalog['languages'];

	for (const loaded of descriptors.sort((left, right) => left.value.bindingId.localeCompare(right.value.bindingId))) {
		const descriptor = loaded.value;
		if (!bindingIds.add(descriptor.bindingId)) throw new Error(`duplicate binding id: ${descriptor.bindingId}`);
		if (!descriptor.exportPattern.includes('{{export}}')) throw new Error(`${descriptor.bindingId}.exportPattern must contain {{export}}`);
		const sourcePath = resolve(loaded.directory, descriptor.exportSource);
		assertRepositoryPath(rootPath, sourcePath, `${descriptor.bindingId}.exportSource`);
		const exportSource = await readFile(sourcePath, 'utf8');
		const operations = Object.fromEntries(
			Object.entries(descriptor.operations)
				.sort(([left], [right]) => left.localeCompare(right))
				.map(([operationId, exportName]) => {
					if (!operationsById.has(operationId)) throw new Error(`${descriptor.bindingId} maps unknown operation ${operationId}`);
					const pattern = new RegExp(descriptor.exportPattern.replaceAll('{{export}}', escapeRegex(exportName)), 'm');
					if (!pattern.test(exportSource)) throw new Error(`${descriptor.bindingId} export ${exportName} is missing from ${descriptor.exportSource}`);
					return [operationId, exportName];
				}),
		);
		if (Object.keys(operations).length === 0) throw new Error(`${descriptor.bindingId} must expose at least one operation`);
		for (const language of descriptor.languages) {
			if (!languageIds.add(language.id)) throw new Error(`duplicate language id: ${language.id}`);
			languages.push({ ...language, bindingId: descriptor.bindingId, operations });
		}
	}
	if (languages.length === 0) throw new Error('no binding capability descriptors were found');
	return {
		...core,
		operations: [...core.operations].sort((left, right) => left.id.localeCompare(right.id)),
		languages: languages.sort((left, right) => left.id.localeCompare(right.id)),
	};
}
