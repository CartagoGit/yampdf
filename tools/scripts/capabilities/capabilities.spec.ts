import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compileCapabilityCatalog } from '../../../libs/capabilities/capability-compiler.service.ts';

const ROOT = join(import.meta.dir, '../../..');

test('the checked-in bindings compile to one deterministic seven-language catalog', async () => {
	const first = await compileCapabilityCatalog(ROOT);
	const second = await compileCapabilityCatalog(ROOT);
	expect(JSON.stringify(first)).toBe(JSON.stringify(second));
	expect(first.operations.map((operation) => operation.id)).toEqual([
		'compose', 'inspect', 'merge', 'render', 'renderBatch', 'repeat', 'save', 'split',
	]);
	expect(first.languages.map((language) => language.id)).toEqual(['c', 'js', 'php', 'python', 'ts', 'web-js', 'web-ts']);
	expect(first.languages.find((language) => language.id === 'ts')?.operations).toHaveProperty('merge', 'merge');
	expect(first.languages.find((language) => language.id === 'python')?.operations).toHaveProperty('renderBatch', 'render_batch');
});

test('a new binding descriptor is discovered without editing a central language list', async () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-capabilities-'));
	mkdirSync(join(root, 'core/contract'), { recursive: true });
	mkdirSync(join(root, 'bindings/ruby/src'), { recursive: true });
	writeFileSync(join(root, 'core/contract/capability.registry.json'), readFileSync(join(ROOT, 'core/contract/capability.registry.json')));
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
	const root = mkdtempSync(join(tmpdir(), 'yampdf-capabilities-invalid-'));
	mkdirSync(join(root, 'core/contract'), { recursive: true });
	mkdirSync(join(root, 'bindings/rust/src'), { recursive: true });
	writeFileSync(join(root, 'core/contract/capability.registry.json'), readFileSync(join(ROOT, 'core/contract/capability.registry.json')));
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
