import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { BUILTIN_TEMPLATE_REGISTRY, builtinMediaLoader } from '../src/client/template-gallery.registry.ts';
import { buildPreviewClient } from '../src/server/client-build.service.ts';
import { INLINE_MEDIA_LIMIT } from '../src/server/gallery-media.plugin.ts';

test('the studio entry omits full-size gallery media and emits each portable archive as a hashed chunk', async () => {
	const { bundle } = await buildPreviewClient(join(import.meta.dir, '../src/client'));
	const entry = await bundle.outputs.find((output) => output.path === './app.js')!.text();
	const chunks = bundle.outputs.filter(({ path }) => path.startsWith('./preview-chunks/gallery-'));
	const external = [...BUILTIN_TEMPLATE_REGISTRY.values()].filter(({ record }) => (record.mediaArchive?.length ?? 0) > INLINE_MEDIA_LIMIT);
	expect(external.length).toBeGreaterThan(0);
	expect(chunks).toHaveLength(external.length);
	// The initial editor should stay far below the original 1.14 MB compressed payload.
	expect(gzipSync(entry).byteLength).toBeLessThan(250_000);
	for (const { templateId, record } of external) {
		const chunk = chunks.find(({ path }) => path.startsWith(`./preview-chunks/gallery-${templateId}-`))!;
		expect(chunk.kind).toBe('chunk');
		expect(chunk.path).toMatch(/^\.\/preview-chunks\/gallery-[\w-]+-[a-z0-9]+\.js$/);
		expect(entry).toContain(chunk.path.slice(2));
		const module = await import('data:text/javascript;base64,' + Buffer.from(await chunk.arrayBuffer()).toString('base64'));
		expect(module.default === record.mediaArchive).toBe(true);
		for (const asset of JSON.parse(record.mediaArchive!).assets) {
			expect(entry.includes(asset.dataUrl)).toBe(false);
		}
		expect(builtinMediaLoader({ ...record, builtin: false })).toBeUndefined();
	}
}, 30_000);
