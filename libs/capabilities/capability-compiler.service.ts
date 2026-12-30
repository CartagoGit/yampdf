import type { PackageInstallation } from '../package-downloads/downloads.model.ts';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { CAPABILITY_TRANSPORTS, SDK_EXECUTION_RUNTIMES, SDK_RENDER_OPERATIONS, sdkLanguageTitle } from './capability.model.ts';
import type {
	BindingCapabilityDescriptor,
	BindingLanguageCapability,
	CompiledCapabilityCatalog,
	CoreCapabilityCatalog,
	SdkExecutionCapability,
} from './capability.model.ts';
import { productPaths } from '../native/product-path.helper.ts';

export interface CapabilityCompilerOptions {
	bindingsDirectory?: string;
	coreCatalog?: unknown;
	installations?: Readonly<Record<string, PackageInstallation>>;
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

function integer(value: unknown, label: string, minimum: number): number {
	if (typeof value !== 'number' || !Number.isInteger(value) || value < minimum) {
		throw new Error(`${label} must be an integer greater than or equal to ${minimum}`);
	}
	return value;
}

function choice<T extends string>(value: unknown, label: string, choices: readonly T[]): T {
	const parsed = text(value, label);
	if (!choices.includes(parsed as T)) throw new Error(`${label} must be one of ${choices.join('/')}`);
	return parsed as T;
}

function ownFields(value: Record<string, unknown>, allowed: readonly string[], label: string): void {
	for (const field of Object.keys(value)) {
		if (!allowed.includes(field)) throw new Error(`${label} has unknown field ${field}`);
	}
}

function identifier(value: unknown, label: string, pattern = /^[a-z0-9][a-z0-9-]*$/u): string {
	const parsed = text(value, label);
	if (!pattern.test(parsed)) throw new Error(`${label} has an invalid identifier: ${parsed}`);
	return parsed;
}

function array(value: unknown, label: string): unknown[] {
	if (!Array.isArray(value)) throw new Error(`${label} must be an array`);
	return value;
}

function parseStringArray(value: unknown, label: string): string[] {
	return array(value, label).map((item, index) => text(item, `${label}[${index}]`));
}

export function parseCoreCatalog(value: unknown): CoreCapabilityCatalog {
	const input = record(value, 'core capability catalog');
	ownFields(input, ['format', 'catalogVersion', 'contractVersion', 'sourceSchema', 'operations'], 'core capability catalog');
	if (input.format !== 'yampdf-capabilities') throw new Error('core capability catalog has an invalid format');
	const operationIds = new Set<string>();
	const operations = array(input.operations, 'core operations').map((operation, index) => {
		const item = record(operation, `core operation ${index}`);
		ownFields(item, ['id', 'source', 'group', 'title', 'description', 'resultKind', 'bindingExport', 'requiredFields', 'optionalFields', 'requiredFeature', 'available', 'supportedTransports', 'examples'], `core operation ${index}`);
		const id = identifier(item.id, `core operation ${index}.id`, /^[A-Za-z][A-Za-z0-9]*$/u);
		if (operationIds.has(id)) throw new Error(`duplicate core operation id: ${id}`);
		operationIds.add(id);
		const requiredFeature = item.requiredFeature === undefined
			? undefined
			: identifier(item.requiredFeature, `core operation ${index}.requiredFeature`);
		const available = item.available;
		if (available !== undefined && (requiredFeature === undefined || typeof available !== 'boolean')) {
			throw new Error(`core operation ${index}.available must be a boolean for a feature-dependent operation`);
		}
		const supportedTransports = item.supportedTransports === undefined
			? undefined
			: array(item.supportedTransports, `core operation ${index}.supportedTransports`).map((transport, transportIndex) =>
				choice(transport, `core operation ${index}.supportedTransports[${transportIndex}]`, CAPABILITY_TRANSPORTS));
		if (supportedTransports && (supportedTransports.length === 0 || new Set(supportedTransports).size !== supportedTransports.length)) throw new Error(`core operation ${index}.supportedTransports must be unique and nonempty`);
		return {
			id,
			source: choice(item.source, `core operation ${index}.source`, ['job', 'transport'] as const),
			group: text(item.group, `core operation ${index}.group`),
			title: text(item.title, `core operation ${index}.title`),
			description: text(item.description, `core operation ${index}.description`),
			resultKind: choice(item.resultKind, `core operation ${index}.resultKind`, ['pdf', 'pdf-list', 'json'] as const),
			bindingExport: text(item.bindingExport, `core operation ${index}.bindingExport`),
			requiredFields: parseStringArray(item.requiredFields, `core operation ${index}.requiredFields`),
			optionalFields: parseStringArray(item.optionalFields, `core operation ${index}.optionalFields`),
			...(requiredFeature === undefined ? {} : { requiredFeature, available: available === true }),
			...(supportedTransports === undefined ? {} : { supportedTransports }),
			examples: array(item.examples, `core operation ${index}.examples`).map((example, exampleIndex) => {
				const source = record(example, `core operation ${index}.examples[${exampleIndex}]`);
				ownFields(source, ['id', 'title'], `core operation ${index}.examples[${exampleIndex}]`);
				return {
					id: identifier(source.id, `core operation ${index}.examples[${exampleIndex}].id`),
					title: text(source.title, `core operation ${index}.examples[${exampleIndex}].title`),
				};
			}),
		};
	});
	return {
		format: 'yampdf-capabilities',
		catalogVersion: integer(input.catalogVersion, 'catalogVersion', 1),
		contractVersion: integer(input.contractVersion, 'contractVersion', 0),
		sourceSchema: text(input.sourceSchema, 'sourceSchema'),
		operations: operations.sort((left, right) => left.id.localeCompare(right.id)),
	};
}

function parseSdkExecution(value: unknown, label: string): SdkExecutionCapability {
	const execution = record(value, label);
	ownFields(execution, ['runtime', 'neutralEntrypoint', 'operations'], label);
	const operations = array(execution.operations, `${label}.operations`).map((operation, index) =>
		choice(operation, `${label}.operations[${index}]`, SDK_RENDER_OPERATIONS));
	if (operations.length === 0 || new Set(operations).size !== operations.length) {
		throw new Error(`${label}.operations must be unique and nonempty`);
	}
	return {
		runtime: choice(execution.runtime, `${label}.runtime`, SDK_EXECUTION_RUNTIMES),
		neutralEntrypoint: identifier(execution.neutralEntrypoint, `${label}.neutralEntrypoint`, /^[A-Za-z][A-Za-z0-9_]*$/u),
		operations,
	};
}

function parseLanguage(value: unknown, bindingId: string, index: number): BindingLanguageCapability {
	const label = `${bindingId}.languages[${index}]`;
	const language = record(value, label);
	ownFields(language, ['id', 'title', 'entrypoint', 'fileExtension', 'transport', 'purpose', 'packageRef', 'sdkExecution', 'setup'], label);
	const purpose = language.purpose === undefined
		? 'projection'
		: choice(language.purpose, `${label}.purpose`, ['projection', 'code-example'] as const);
	const transport = choice(language.transport, `${label}.transport`, CAPABILITY_TRANSPORTS);
	if (purpose === 'projection' && transport === 'local-worker') {
		throw new Error(`${label}.transport local-worker requires purpose code-example`);
	}
	const execution = language.sdkExecution === undefined ? undefined : parseSdkExecution(language.sdkExecution, `${label}.sdkExecution`);
	if (execution) {
		const allowed = execution.runtime === 'dotnet'
			? transport === 'local-worker' && purpose === 'code-example'
			: transport === 'server' && purpose === 'projection';
		if (!allowed) throw new Error(`${label}.sdkExecution has an incompatible language transport`);
	}
	return {
		id: identifier(language.id, `${label}.id`),
		title: sdkLanguageTitle({ title: text(language.title, `${label}.title`), purpose }),
		entrypoint: text(language.entrypoint, `${label}.entrypoint`),
		fileExtension: identifier(language.fileExtension, `${label}.fileExtension`, /^[a-z0-9]+$/u),
		transport,
		purpose,
		...(language.packageRef === undefined ? {} : { packageRef: text(language.packageRef, `${label}.packageRef`) }),
		...(execution === undefined ? {} : { sdkExecution: execution }),
		setup: parseStringArray(language.setup, `${label}.setup`),
	};
}

function parseDescriptor(value: unknown, path: string): BindingCapabilityDescriptor {
	const descriptor = record(value, path);
	ownFields(descriptor, ['format', 'bindingVersion', 'bindingId', 'exportSyntax', 'exportPattern', 'exportSource', 'languages', 'operations'], path);
	if (descriptor.format !== 'yampdf-binding-capabilities') throw new Error(`${path} has an invalid format`);
	const bindingId = identifier(descriptor.bindingId, `${path}.bindingId`);
	const operationRecord = record(descriptor.operations, `${path}.operations`);
	const operations = Object.fromEntries(Object.entries(operationRecord).map(([operation, exportName]) => [
		operation,
		text(exportName, `${path}.operations.${operation}`),
	]));
	const languages = array(descriptor.languages, `${path}.languages`).map((language, index) => parseLanguage(language, bindingId, index));
	return {
		format: 'yampdf-binding-capabilities',
		bindingVersion: integer(descriptor.bindingVersion, `${path}.bindingVersion`, 1),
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
	const paths = productPaths(rootPath);
	const bindingsDirectory = resolve(options.bindingsDirectory ?? join(paths.bindings.ts, '..'));
	const source = options.coreCatalog === undefined
		? JSON.parse(await readFile(join(paths.core, 'contract/capability.registry.json'), 'utf8'))
		: options.coreCatalog;
	const core = parseCoreCatalog(source);
	const operationsById = new Map(core.operations.map((operation) => [operation.id, operation]));
	const descriptors = await loadDescriptors(bindingsDirectory);
	const bindingIds = new Set<string>();
	const languageIds = new Set<string>();
	const languages = [] as CompiledCapabilityCatalog['languages'];

	for (const loaded of descriptors.sort((left, right) => left.value.bindingId.localeCompare(right.value.bindingId))) {
		const descriptor = loaded.value;
		if (bindingIds.has(descriptor.bindingId)) throw new Error(`duplicate binding id: ${descriptor.bindingId}`);
		bindingIds.add(descriptor.bindingId);
		if (!descriptor.exportPattern.includes('{{export}}')) throw new Error(`${descriptor.bindingId}.exportPattern must contain {{export}}`);
		const sourcePath = resolve(loaded.directory, descriptor.exportSource);
		assertRepositoryPath(rootPath, sourcePath, `${descriptor.bindingId}.exportSource`);
		const exportSource = await readFile(sourcePath, 'utf8');
		const verifyExport = (exportName: string): void => {
			const pattern = new RegExp(descriptor.exportPattern.replaceAll('{{export}}', escapeRegex(exportName)), 'm');
			if (!pattern.test(exportSource)) throw new Error(`${descriptor.bindingId} export ${exportName} is missing from ${descriptor.exportSource}`);
		};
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
			if (language.sdkExecution) {
				verifyExport(language.sdkExecution.neutralEntrypoint);
				for (const operation of language.sdkExecution.operations) {
					if (!operationsById.has(operation)) throw new Error(`${language.id}.sdkExecution maps unknown operation ${operation}`);
				}
			}
			if (languageIds.has(language.id)) throw new Error(`duplicate language id: ${language.id}`);
			languageIds.add(language.id);
			const languageOperations = Object.fromEntries(Object.entries(operations).filter(([id]) => {
				const operation = operationsById.get(id)!;
				if (operation.supportedTransports && !operation.supportedTransports.includes(language.transport)) return false;
				return language.transport !== 'local-http' || !operation.requiredFeature;
			}));
			const installation = language.transport === 'local-http' || language.transport === 'c-abi'
				? undefined : options.installations?.[descriptor.bindingId];
			languages.push({ ...language, purpose: language.purpose ?? 'projection', bindingId: descriptor.bindingId,
				operations: languageOperations, ...(installation && { installation }) });
		}
	}
	if (languages.length === 0) throw new Error('no binding capability descriptors were found');
	return {
		...core,
		languages: languages.sort((left, right) => left.id.localeCompare(right.id)),
	};
}
