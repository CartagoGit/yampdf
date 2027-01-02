import { describe, expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compileCapabilityCatalog, parseCoreCatalog } from '../../../libs/capabilities/capability-compiler.service.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';

const ROOT = join(import.meta.dir, '../../..');
const CORE_CATALOG = join(productPaths(ROOT).core, 'contract/capability.registry.json');
const BINDINGS = join(productPaths(ROOT).bindings.ts, '..');
const BINDING_SCHEMA = join(BINDINGS, 'capability.schema.json');

function capabilityTestRoot(prefix: string): string {
	const root = mkdtempSync(join(tmpdir(), prefix));
	mkdirSync(join(root, 'releases'), { recursive: true });
	writeFileSync(join(root, 'releases/components.json'), JSON.stringify({
		components: {
			core: { path: 'core' },
			ts: { path: 'bindings/ts' },
			python: { path: 'bindings/python' },
			php: { path: 'bindings/php' },
		},
	}));
	return root;
}


test('the checked-in bindings compile to one deterministic catalog of projection and SDK-example languages', async () => {
	const first = await compileCapabilityCatalog(ROOT);
	const second = await compileCapabilityCatalog(ROOT);
	expect(JSON.stringify(first)).toBe(JSON.stringify(second));
	const canonical = JSON.parse(readFileSync(CORE_CATALOG, 'utf8')) as typeof first;
	expect(first.operations.map(({ id }) => id).sort()).toEqual(canonical.operations.map(({ id }) => id).sort());
	const descriptorLanguages = readdirSync(BINDINGS, { withFileTypes: true })
		.filter((entry) => entry.isDirectory())
		.map((entry) => join(BINDINGS, entry.name, 'capability.json'))
		.filter((path) => existsSync(path))
		.flatMap((path) => {
			const descriptor = JSON.parse(readFileSync(path, 'utf8')) as { languages: { id: string }[] };
			return descriptor.languages.map(({ id }) => id);
		});
	expect(first.languages.map(({ id }) => id).sort()).toEqual(descriptorLanguages.sort());
	expect(first.languages.find(({ id }) => id === 'java')).toMatchObject({
		purpose: 'code-example',
		transport: 'local-worker',
		operations: { merge: 'mergeBytes' },
	});
	expect(first.languages.find((language) => language.id === 'go')).toMatchObject({ purpose: 'code-example', transport: 'local-worker', operations: { merge: 'MergeBytes' } });
	expect(first.languages.find((language) => language.id === 'dotnet')).toMatchObject({ purpose: 'code-example', transport: 'local-worker', operations: { merge: 'MergeBytesAsync' } });
	expect(first.languages.find((language) => language.id === 'ts')?.operations).toHaveProperty('merge', 'merge');
	expect(first.languages.find((language) => language.id === 'ts')?.operations).toHaveProperty('arrangePages', 'arrangePages');
	expect(first.operations.find((operation) => operation.id === 'arrangePages')?.supportedTransports).toEqual(['server']);
	expect(first.languages.find((language) => language.id === 'python')?.operations).toHaveProperty('renderBatch', 'render_batch');
	for (const id of ['web-ts', 'web-js']) {
		expect(first.languages.find((language) => language.id === id)?.operations.arrangePages).toBeUndefined();
	}
});

test('binding descriptor schema admits local-worker code examples without widening projection runtimes', () => {
	const schema = JSON.parse(readFileSync(BINDING_SCHEMA, 'utf8')) as {
		properties: { languages: { items: { properties: Record<string, { enum?: string[] }> } } };
	};
	expect(schema.properties.languages.items.properties.transport?.enum).toContain('local-worker');
	expect(schema.properties.languages.items.properties.purpose?.enum).toEqual(['projection', 'code-example']);
	expect(schema.properties.languages.items.properties.packageRef).toBeDefined();
});

test('optional operations require runtime availability and stay absent from HTTP SDK exports', async () => {
	const source = JSON.parse(readFileSync(CORE_CATALOG, 'utf8')) as {
		operations: { id: string; requiredFeature?: string; available?: unknown }[];
	};
	const operation = source.operations.find(({ id }) => id === 'verifySignatures');
	if (!operation) throw new Error('Signature verification capability is missing');
	const staticCatalog = await compileCapabilityCatalog(ROOT);
	expect(staticCatalog.operations.find(({ id }) => id === operation.id)).toMatchObject({
		requiredFeature: 'pdf-signatures',
		available: false,
	});
	expect(staticCatalog.languages.find(({ id }) => id === 'ts')?.operations.verifySignatures).toBe('verifySignatures');
	expect(staticCatalog.languages.find(({ id }) => id === 'web-ts')?.operations.verifySignatures).toBeUndefined();

	const signing = source.operations.find(({ id }) => id === 'signPdf');
	if (!signing) throw new Error('PDF signing capability is missing');
	expect(staticCatalog.operations.find(({ id }) => id === signing.id)).toMatchObject({
		requiredFeature: 'pdf-signatures',
		available: false,
	});
	expect(staticCatalog.languages.find(({ id }) => id === 'ts')?.operations.signPdf).toBe('signPdf');
	expect(staticCatalog.languages.find(({ id }) => id === 'python')?.operations.signPdf).toBe('sign_pdf');
	expect(staticCatalog.languages.find(({ id }) => id === 'php')?.operations.signPdf).toBe('signPdf');
	for (const id of ['web-ts', 'web-js']) {
		expect(staticCatalog.languages.find((language) => language.id === id)?.operations.signPdf).toBeUndefined();
	}

	signing.available = true;
	const configuredWorkerCatalog = await compileCapabilityCatalog(ROOT, { coreCatalog: source });
	expect(configuredWorkerCatalog.operations.find(({ id }) => id === 'signPdf')?.available).toBe(true);

	operation.available = true;
	expect(parseCoreCatalog(source).operations.find(({ id }) => id === operation.id)?.available).toBe(true);
	operation.available = 'true';
	expect(() => parseCoreCatalog(source)).toThrow('available must be a boolean');
});

test('a new binding descriptor is discovered without editing a central language list', async () => {
	const root = capabilityTestRoot('yampdf-capabilities-');
	mkdirSync(join(root, 'core/contract'), { recursive: true });
	mkdirSync(join(root, 'bindings/ruby/src'), { recursive: true });
	writeFileSync(join(root, 'core/contract/capability.registry.json'), readFileSync(CORE_CATALOG));
	writeFileSync(join(root, 'bindings/ruby/src/client.rb'), 'def render(job)\n  job\nend\n');
	writeFileSync(join(root, 'bindings/ruby/capability.json'), JSON.stringify({
		format: 'yampdf-binding-capabilities',
		bindingVersion: 1,
		bindingId: 'ruby',
		exportSyntax: 'ruby',
		exportPattern: 'def\\s+{{export}}\\b',
		exportSource: 'src/client.rb',
		languages: [{ id: 'ruby', title: 'Ruby', entrypoint: 'main.rb', fileExtension: 'rb', transport: 'server', setup: ['gem install yampdf'] }],
		operations: { render: 'render' },
	}));

	const catalog = await compileCapabilityCatalog(root);
	expect(catalog.languages).toHaveLength(1);
	expect(catalog.languages[0]).toMatchObject({ id: 'ruby', bindingId: 'ruby', transport: 'server' });
});

test('a descriptor cannot announce an export absent from its implementation', async () => {
	const root = capabilityTestRoot('yampdf-capabilities-invalid-');
	mkdirSync(join(root, 'core/contract'), { recursive: true });
	mkdirSync(join(root, 'bindings/rust/src'), { recursive: true });
	writeFileSync(join(root, 'core/contract/capability.registry.json'), readFileSync(CORE_CATALOG));
	writeFileSync(join(root, 'bindings/rust/src/lib.rs'), 'pub fn save() {}\n');
	writeFileSync(join(root, 'bindings/rust/capability.json'), JSON.stringify({
		format: 'yampdf-binding-capabilities',
		bindingVersion: 1,
		bindingId: 'rust',
		exportSyntax: 'rust',
		exportPattern: 'pub\\s+fn\\s+{{export}}\\b',
		exportSource: 'src/lib.rs',
		languages: [{ id: 'rust', title: 'Rust', entrypoint: 'main.rs', fileExtension: 'rs', transport: 'server', setup: [] }],
		operations: { render: 'render' },
	}));

	await expect(compileCapabilityCatalog(root)).rejects.toThrow(/export render is missing/);
});

test('duplicate binding and language IDs fail closed', async () => {
	const root = capabilityTestRoot('yampdf-capabilities-duplicates-');
	mkdirSync(join(root, 'core/contract'), { recursive: true });
	writeFileSync(join(root, 'core/contract/capability.registry.json'), readFileSync(CORE_CATALOG));
	for (const directory of ['first', 'second']) {
		mkdirSync(join(root, 'bindings', directory, 'src'), { recursive: true });
		writeFileSync(join(root, 'bindings', directory, 'src/client.ts'), `export const render = () => null;\n`);
		writeFileSync(join(root, 'bindings', directory, 'capability.json'), JSON.stringify({
			format: 'yampdf-binding-capabilities',
			bindingVersion: 1,
			bindingId: 'duplicate-binding',
			exportSyntax: 'typescript',
			exportPattern: 'export\\s+const\\s+{{export}}\\b',
			exportSource: 'src/client.ts',
			languages: [{ id: 'duplicate-language', title: 'Duplicate', entrypoint: 'index.ts', fileExtension: 'ts', transport: 'server', setup: [] }],
			operations: { render: 'render' },
		}));
	}

	await expect(compileCapabilityCatalog(root)).rejects.toThrow(/duplicate binding id: duplicate-binding/);
});

test('malformed descriptor values and duplicate language IDs fail closed', async () => {
	const invalidDescriptors: { label: string; mutate: (descriptor: Record<string, unknown>) => void; message: RegExp }[] = [
		{ label: 'string-version', mutate: (descriptor) => { descriptor.bindingVersion = '1'; }, message: /bindingVersion must be an integer/ },
		{ label: 'unknown-transport', mutate: (descriptor) => { (descriptor.languages as Record<string, unknown>[])[0]!.transport = 'worker'; }, message: /transport must be one of/ },
		{ label: 'unknown-property', mutate: (descriptor) => { descriptor.untrusted = true; }, message: /unknown field untrusted/ },
	];
	for (const scenario of invalidDescriptors) {
		const root = capabilityTestRoot(`yampdf-capabilities-${scenario.label}-`);
		mkdirSync(join(root, 'core/contract'), { recursive: true });
		mkdirSync(join(root, 'bindings/invalid/src'), { recursive: true });
		writeFileSync(join(root, 'core/contract/capability.registry.json'), readFileSync(CORE_CATALOG));
		writeFileSync(join(root, 'bindings/invalid/src/client.ts'), 'export const render = () => null;\n');
		const descriptor: Record<string, unknown> = {
			format: 'yampdf-binding-capabilities',
			bindingVersion: 1,
			bindingId: 'invalid',
			exportSyntax: 'typescript',
			exportPattern: 'export\\s+const\\s+{{export}}\\b',
			exportSource: 'src/client.ts',
			languages: [{ id: 'invalid', title: 'Invalid', entrypoint: 'index.ts', fileExtension: 'ts', transport: 'server', setup: [] }],
			operations: { render: 'render' },
		};
		scenario.mutate(descriptor);
		writeFileSync(join(root, 'bindings/invalid/capability.json'), JSON.stringify(descriptor));
		await expect(compileCapabilityCatalog(root), scenario.label).rejects.toThrow(scenario.message);
	}

	const root = capabilityTestRoot('yampdf-capabilities-duplicate-languages-');
	mkdirSync(join(root, 'core/contract'), { recursive: true });
	writeFileSync(join(root, 'core/contract/capability.registry.json'), readFileSync(CORE_CATALOG));
	for (const bindingId of ['first-language-owner', 'second-language-owner']) {
		mkdirSync(join(root, 'bindings', bindingId, 'src'), { recursive: true });
		writeFileSync(join(root, 'bindings', bindingId, 'src/client.ts'), 'export const render = () => null;\n');
		writeFileSync(join(root, 'bindings', bindingId, 'capability.json'), JSON.stringify({
			format: 'yampdf-binding-capabilities',
			bindingVersion: 1,
			bindingId,
			exportSyntax: 'typescript',
			exportPattern: 'export\\s+const\\s+{{export}}\\b',
			exportSource: 'src/client.ts',
			languages: [{ id: 'shared-language', title: 'Shared', entrypoint: 'index.ts', fileExtension: 'ts', transport: 'server', setup: [] }],
			operations: { render: 'render' },
		}));
	}
	await expect(compileCapabilityCatalog(root)).rejects.toThrow(/duplicate language id: shared-language/);
});

test('the core catalog rejects malformed versions, enums and duplicate operations', async () => {
	const scenarios: { label: string; mutate: (registry: Record<string, unknown>) => void; message: RegExp }[] = [
		{ label: 'string-catalog-version', mutate: (registry) => { registry.catalogVersion = '1'; }, message: /catalogVersion must be an integer/ },
		{ label: 'unknown-result-kind', mutate: (registry) => { (registry.operations as Record<string, unknown>[])[0]!.resultKind = 'html'; }, message: /resultKind must be one of/ },
		{ label: 'duplicate-operation', mutate: (registry) => { const operations = registry.operations as Record<string, unknown>[]; operations.push({ ...operations[0] }); }, message: /duplicate core operation id/ },
	];
	for (const scenario of scenarios) {
		const root = capabilityTestRoot(`yampdf-core-capabilities-${scenario.label}-`);
		mkdirSync(join(root, 'core/contract'), { recursive: true });
		mkdirSync(join(root, 'bindings/valid/src'), { recursive: true });
		const registry = JSON.parse(readFileSync(CORE_CATALOG, 'utf8')) as Record<string, unknown>;
		scenario.mutate(registry);
		writeFileSync(join(root, 'core/contract/capability.registry.json'), JSON.stringify(registry));
		writeFileSync(join(root, 'bindings/valid/src/client.ts'), 'export const render = () => null;\n');
		writeFileSync(join(root, 'bindings/valid/capability.json'), JSON.stringify({
			format: 'yampdf-binding-capabilities',
			bindingVersion: 1,
			bindingId: 'valid',
			exportSyntax: 'typescript',
			exportPattern: 'export\\s+const\\s+{{export}}\\b',
			exportSource: 'src/client.ts',
			languages: [{ id: 'valid', title: 'Valid', entrypoint: 'index.ts', fileExtension: 'ts', transport: 'server', setup: [] }],
			operations: { render: 'render' },
		}));
		await expect(compileCapabilityCatalog(root), scenario.label).rejects.toThrow(scenario.message);
	}
});
