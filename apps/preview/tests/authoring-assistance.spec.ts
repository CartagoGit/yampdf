import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { compileCapabilityCatalog } from '../../../libs/capabilities/capability-compiler.service.ts';
import { authoringFields, projectionSuggestions } from '../src/client/authoring-assistance.service.ts';
import { resolveBrowserProjection } from '../src/client/projection-adapter.ui.ts';

test('operation reference derives defaults and alternatives from the neutral render schema', async () => {
	const catalog = await compileCapabilityCatalog(join(import.meta.dir, '../../..'));
	const render = catalog.operations.find(({ id }) => id === 'render')!;
	const fields = authoringFields(render);
	expect(fields.find(({ name }) => name === 'html')).toMatchObject({
		required: true, alternatives: ['html', 'htmlFile'],
	});
	expect(fields.find(({ name }) => name === 'imageOptimization')).toMatchObject({
		defaultValue: { mode: 'lossless' },
	});
	expect(fields.some(({ name }) => name === 'contractVersion')).toBe(false);
	expect(authoringFields(catalog.operations.find(({ id }) => id === 'save')!)).toEqual([]);
});

test('callback assistance follows the runtime and keeps existing source outside an explicit insertion', () => {
	const empty = projectionSuggestions('browser-js', '', 'en');
	expect(empty.map(({ label }) => label)).toEqual(['Keep base document', 'item', 'index', 'asset', 'base']);
	const authored = projectionSuggestions('browser-js', 'return { html: base.html };', 'en');
	expect(authored.map(({ id }) => id)).toEqual(['item', 'index', 'asset', 'base']);
	expect(projectionSuggestions('server-python', '', 'es')[0]).toMatchObject({
		label: 'Conservar documento base', insertText: 'return {}',
	});
	expect(projectionSuggestions('server-php', '', 'en').map(({ insertText }) => insertText))
		.toEqual(['return [];', '$item', '$index', '$asset', '$base']);
	expect(projectionSuggestions('c-job', '', 'en')).toEqual([]);

	const baseDocument = { html: '<p>Base layout</p>', size: 'A4' };
	const job = resolveBrowserProjection('browser-js', { baseDocument, data: [{}], code: empty[0]!.insertText });
	expect(job.documents[0]?.html).toBe(baseDocument.html);
});
