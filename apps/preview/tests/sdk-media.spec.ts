import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'bun:test';
import { highlightCallback, highlightJson } from '../src/client/highlight.ui.ts';
import {
	MAX_MEDIA_IMAGE_BYTES,
	MEDIA_ARCHIVE_FORMAT,
	MEDIA_ARCHIVE_VERSION,
	MISSING_MEDIA_IMAGE_DATA_URL,
	assignMediaAsset,
	createMediaAsset,
	exportMediaArchive,
	mediaAssetUrl,
	parseMediaArchive,
	resolveMediaReferences,
	resolveMediaSourceReferences,
} from '../src/client/media.ui.ts';
import {
	BUILTIN_DATA_PRESETS,
	compatibleDataPresets,
	parseDataPresetArchive,
	type DataPreset,
} from '../src/client/data-presets.ui.ts';
import { resolveBrowserProjection } from '../src/client/projection-adapter.ui.ts';
import { SDK_LANGUAGES } from '../src/client/sdk-examples.ui.ts';
import { sdkSourceSet } from '../src/client/sdk-files.ui.ts';
import type { NeutralJob } from '../src/client/sdk-source.registry.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const TEMPLATE_ROOT = join(HERE, '../templates');
const ASSET_ROOT = join(HERE, '../public/template-assets');
const TEMPLATE_IDS = [
	'badge', 'case-study', 'catalog', 'certificate', 'event-ticket', 'invoice',
	'label', 'labels', 'lookbook', 'magazine', 'menu', 'mixed', 'portfolio',
	'proposal', 'recipe', 'report', 'shipping-label', 'unicode',
] as const;

interface TemplateArchiveRecord {
	id: string;
	html: string;
	css: string;
	size: string | [string, string];
	mediaArchive: string;
	dataVariants?: { registry: string; ids: string[] };
}

interface TemplateArchive {
	templates: TemplateArchiveRecord[];
}

interface RegistryVariant {
	id: string;
	templateId: string;
	name: { en: string; es: string };
	suggestedFor: string[];
	data: Array<Record<string, unknown>>;
}

interface DataVariantRegistry {
	format: string;
	version: number;
	projection: string;
	variants: RegistryVariant[];
}

function readTemplate(id: string): TemplateArchiveRecord {
	const source = readFileSync(join(TEMPLATE_ROOT, `${id}.template.json`), 'utf8');
	const archive = JSON.parse(source) as TemplateArchive;
	expect(source).not.toMatch(/https?:\/\//u);
	expect(archive.templates).toHaveLength(1);
	return archive.templates[0]!;
}

function dataUrlBytes(value: string): Buffer {
	const match = /^data:image\/webp;base64,([A-Za-z0-9+/=]+)$/u.exec(value);
	expect(match).not.toBeNull();
	return Buffer.from(match![1]!, 'base64');
}

function webpDimensions(bytes: Buffer): { width: number; height: number } {
	expect(bytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
	expect(bytes.subarray(8, 12).toString('ascii')).toBe('WEBP');
	const chunk = bytes.subarray(12, 16).toString('ascii');
	if (chunk === 'VP8X') {
		return {
			width: 1 + bytes.readUIntLE(24, 3),
			height: 1 + bytes.readUIntLE(27, 3),
		};
	}
	if (chunk === 'VP8L') {
		const packed = bytes.readUInt32LE(21);
		return {
			width: (packed & 0x3fff) + 1,
			height: ((packed >>> 14) & 0x3fff) + 1,
		};
	}
	if (chunk === 'VP8 ') {
		return {
			width: bytes.readUInt16LE(26) & 0x3fff,
			height: bytes.readUInt16LE(28) & 0x3fff,
		};
	}
	throw new Error(`Unsupported WebP chunk ${chunk}`);
}

const RENDER_JOB: NeutralJob = {
	contractVersion: 0,
	operation: 'render',
	html: '<main><h1>Preview</h1></main>',
	styles: [{ type: 'css', content: 'main { color: #0A1E5E; }' }],
	size: ['100mm', '50mm'],
};
const REPEAT_JOB: NeutralJob = { ...RENDER_JOB, operation: 'repeat', repeat: { count: 3 } };
const DATA_JOB: NeutralJob = {
	contractVersion: 0,
	operation: 'renderBatch',
	documents: [
		{ contractVersion: 0, operation: 'render', html: '<main>Ada</main>', styles: RENDER_JOB.styles, size: RENDER_JOB.size },
		{ contractVersion: 0, operation: 'render', html: '<main>Grace</main>', styles: RENDER_JOB.styles, size: RENDER_JOB.size },
	],
};

function entrypoint(language: typeof SDK_LANGUAGES[number], mode: 'inline' | 'files', job: NeutralJob = RENDER_JOB): ReturnType<typeof sdkSourceSet> {
	return sdkSourceSet(language, mode, job);
}

describe('SDK source sets', () => {
	test('exposes server SDKs and distinct TS/JS local-HTTP client modes', () => {
		expect(SDK_LANGUAGES).toEqual(['ts', 'js', 'web-ts', 'web-js', 'php', 'python', 'c']);
		for (const language of SDK_LANGUAGES) {
			const inline = entrypoint(language, 'inline');
			expect(inline.files).toHaveLength(1);
			expect(inline.files[0]!.path).toBe(inline.entrypoint);
			expect(inline.files[0]!.content.length).toBeGreaterThan(80);
			const external = entrypoint(language, 'files');
			expect(external.files.map((file) => file.path)).toEqual([external.entrypoint, 'job.json', 'document.html', 'styles.css', 'data.json']);
			expect(JSON.parse(external.files.find((file) => file.path === 'job.json')!.content)).toEqual(RENDER_JOB);
			expect(external.files.find((file) => file.path === 'document.html')!.content).toBe(RENDER_JOB.html!);
			expect(external.files.find((file) => file.path === 'styles.css')!.content).toBe((RENDER_JOB.styles?.[0] as { content: string }).content);
			expect(JSON.parse(external.files.find((file) => file.path === 'data.json')!.content)).toEqual([]);
			if (language === 'web-ts' || language === 'web-js') {
				expect(external.files[0]!.content).toContain("fetch('/api/render'");
				expect(external.setup[0]).toContain('local HTTP preview');
			}
		}
	});

	test('Python inline JSON values and C strings keep language-safe escaping', () => {
		const typedJob: NeutralJob = {
			contractVersion: 0,
			operation: 'renderBatch',
			documents: [{ contractVersion: 0, operation: 'render', html: '<main>A\u0000B</main>', size: 'A4', metadata: { active: true, note: null } } as never],
		};
		const python = entrypoint('python', 'inline', typedJob).files[0]!.content;
		expect(python).toContain('"active": True');
		expect(python).toContain('"note": None');
		const c = entrypoint('c', 'inline', typedJob).files[0]!.content;
		expect(c).toContain('\\u0000');
		expect(c).not.toContain('\\x0000');
	});

	test('PHP source sets state Composer setup before the vendor autoload path', () => {
		for (const mode of ['inline', 'files'] as const) {
			const set = entrypoint('php', mode);
			expect(set.setup).toContain('composer require yampdf/yampdf');
			const main = set.files.find((file) => file.path === set.entrypoint)!;
			expect(main.content).toContain("require __DIR__ . '/vendor/autoload.php'");
		}
	});

	test('inline and files preserve the exact count/data neutral job', () => {
		for (const language of SDK_LANGUAGES) {
			for (const job of [REPEAT_JOB, DATA_JOB]) {
				const inline = entrypoint(language, 'inline', job);
				const files = entrypoint(language, 'files', job);
				expect(inline.job).toEqual(job);
				expect(files.job).toEqual(job);
				expect(JSON.parse(files.files[1]!.content)).toEqual(job);
				if (language === 'web-ts' || language === 'web-js') {
					expect(files.files[0]!.content).toContain("fetch(new URL('./job.json', import.meta.url))");
				} else {
					expect(files.files[0]!.content).toContain('job.json');
				}
			}
		}
	});
});

function pngFixture(): Uint8Array {
	const base64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M8AAAQBAgDg4uQ0AAAAAElFTkSuQmCC';
	const binary = atob(base64);
	return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

describe('local media records', () => {
	test('uses bounded raster data, stable content ids, and aliases that survive archives', async () => {
		const bytes = pngFixture();
		const first = await createMediaAsset('../Logo.PNG', 'image/png', bytes, 'Company Logo');
		const second = await createMediaAsset('renamed.png', 'image/png', bytes, 'logo');
		expect(first.id).toBe(second.id);
		expect(first.name).toBe('Logo.PNG');
		expect(first.alias).toBe('company-logo');
		expect(first.id).toMatch(/^media-[a-f0-9]{24}$/);
		expect(first.dataUrl.startsWith('data:image/png;base64,')).toBe(true);
		expect(first.size).toBe(bytes.byteLength);
		const archive = exportMediaArchive([first]);
		const parsedArchive = JSON.parse(archive) as { format: string; version: number };
		expect(parsedArchive.format).toBe(MEDIA_ARCHIVE_FORMAT);
		expect(parsedArchive.version).toBe(MEDIA_ARCHIVE_VERSION);
		const restored = await parseMediaArchive(archive);
		expect(restored).toHaveLength(1);
		expect(restored[0]!.id).toBe(first.id);
		expect(restored[0]!.dataUrl).toBe(first.dataUrl);
		expect(mediaAssetUrl([first], first.id)).toBe(first.dataUrl);
		expect(mediaAssetUrl([first], first.alias)).toBe(first.dataUrl);
	});

	test('rejects oversized and mislabeled media and refuses tampered archive ids', async () => {
		await expect(createMediaAsset('fake.png', 'image/png', new Uint8Array([1, 2, 3]))).rejects.toThrow('do not match');
		await expect(createMediaAsset('huge.png', 'image/png', new Uint8Array(MAX_MEDIA_IMAGE_BYTES + 1))).rejects.toThrow('between 1 byte');
		const asset = await createMediaAsset('logo.png', 'image/png', pngFixture());
		const tampered = JSON.parse(exportMediaArchive([asset])) as { assets: Record<string, unknown>[] };
		tampered.assets[0]!.id = 'media-000000000000000000000000';
		await expect(parseMediaArchive(JSON.stringify(tampered))).rejects.toThrow('No valid YamPdf media assets');
	});

	test('assigns stable ids into data without mutating rows and resolves ids/aliases to data URLs', async () => {
		const asset = await createMediaAsset('logo.png', 'image/png', pngFixture(), 'logo');
		const data = [{ sku: 'A-1' }, { sku: 'B-2' }];
		const assigned = assignMediaAsset(data, 1, 'image', asset);
		expect(data[1]).toEqual({ sku: 'B-2' });
		expect(assigned[1]).toEqual({ sku: 'B-2', image: asset.id });
		expect(resolveMediaReferences(assigned, [asset])).toEqual([
			{ sku: 'A-1' },
			{ sku: 'B-2', image: asset.dataUrl },
		]);
		expect(resolveMediaReferences({ image: 'logo' }, [asset])).toEqual({ image: asset.dataUrl });
		expect(() => assignMediaAsset(data, 0, '__proto__', asset)).toThrow('Invalid media field');
	});

	test('uses deterministic local fallback data for missing media and rejects remote runtime URLs', () => {
		expect(resolveMediaSourceReferences('<img src="asset:missing">', [])).toBe(
			`<img src="${MISSING_MEDIA_IMAGE_DATA_URL}">`,
		);
		const remoteImage = ['https:', '//example.invalid/photo.webp'].join('');
		expect(() => resolveMediaSourceReferences(`<img src="${remoteImage}">`, []))
			.toThrow('Remote runtime URLs');
	});
});

describe('portable built-in data variants', () => {
	test('indexes at least three material bilingual ordinary presets for every canonical template', async () => {
		const registry = JSON.parse(readFileSync(join(TEMPLATE_ROOT, 'data-variants.registry.json'), 'utf8')) as DataVariantRegistry;
		expect(registry).toMatchObject({ format: 'yampdf-data-variants', version: 1 });
		expect(registry.projection).toContain('base.html');
		expect(registry.projection).not.toMatch(/https?:\/\//u);
		expect(registry.variants.length).toBeGreaterThanOrEqual(54);
		expect(new Set(registry.variants.map((variant) => variant.id)).size).toBe(registry.variants.length);
		const indexed = new Map(BUILTIN_DATA_PRESETS.map((preset) => [preset.id, preset]));
		for (const templateId of TEMPLATE_IDS) {
			const template = readTemplate(templateId);
			expect(template.dataVariants?.registry).toBe('data-variants.registry.json');
			expect(template.dataVariants!.ids.length).toBeGreaterThanOrEqual(3);
			const variants = template.dataVariants!.ids.map((id) => registry.variants.find((variant) => variant.id === id)!);
			expect(variants.every(Boolean)).toBe(true);
			expect(new Set(variants.map((variant) => JSON.stringify(variant.data))).size).toBe(variants.length);
			expect(variants.some((variant) => variant.data.some((row) => 'size' in row))).toBe(true);
			expect(variants.some((variant) => variant.data.some((row) => !('size' in row)))).toBe(true);
			for (const variant of variants) {
				expect(variant.templateId).toBe(templateId);
				expect(variant.suggestedFor).toContain(templateId);
				expect(variant.name.en.trim().length).toBeGreaterThan(2);
				expect(variant.name.es.trim().length).toBeGreaterThan(2);
				expect(variant.data.length).toBeGreaterThan(0);
				const preset = indexed.get(variant.id) as (DataPreset & {
					schema?: unknown[];
					help?: { en: string; es: string };
				}) | undefined;
				expect(preset).toBeDefined();
				expect(preset!.callback).toBe(registry.projection);
				expect(preset!.schema!.length).toBeGreaterThan(0);
				expect(preset!.help?.en.length).toBeGreaterThan(2);
				expect(preset!.help?.es.length).toBeGreaterThan(2);
				const projectedRows = [];
				for (const row of variant.data) {
					const project = new Function('item', 'index', 'asset', 'base', preset!.callback);
					const generated = project(row, 0, (reference: unknown) => String(reference), {
						html: template.html,
						styles: [{ type: template.id, content: template.css }],
						size: template.size,
					});
					expect(generated.html).not.toBe(template.html);
					expect(JSON.stringify(generated)).not.toMatch(/https?:\/\//u);
					projectedRows.push(generated.html);
				}
				expect(new Set(projectedRows).size).toBe(variant.data.length);
				const archive = JSON.stringify({ format: 'yampdf-data-presets', version: 1, presets: [preset] });
				const restored = parseDataPresetArchive(archive)[0] as DataPreset & { schema?: unknown[]; help?: unknown };
				expect(restored).toMatchObject({
					id: preset!.id,
					name: preset!.name,
					data: preset!.data,
					callback: preset!.callback,
					suggestedFor: preset!.suggestedFor,
				});
				expect(restored.schema).toEqual(preset!.schema);
				expect(restored.help).toEqual(preset!.help);
			}
			const compatibleIds = new Set(compatibleDataPresets(BUILTIN_DATA_PRESETS, templateId).map((preset) => preset.id));
			for (const id of template.dataVariants!.ids) expect(compatibleIds.has(id)).toBe(true);
			for (const variant of registry.variants.filter((candidate) => candidate.templateId !== templateId)) {
				expect(compatibleIds.has(variant.id)).toBe(false);
			}
		}
		expect(registry.variants.some((variant) => variant.data.some((row) => 'size' in row))).toBe(true);
		const selected = indexed.get(registry.variants[0]!.id)!;
		const selectedTemplate = readTemplate(registry.variants[0]!.templateId);
		const job = resolveBrowserProjection('browser-ts', {
			data: selected.data,
			code: selected.callback,
			baseDocument: {
				html: selectedTemplate.html,
				styles: [{ type: 'css', content: selectedTemplate.css }],
				size: selectedTemplate.size,
			},
		});
		expect(job.operation).toBe('renderBatch');
		expect(JSON.stringify(job)).not.toMatch(/https?:\/\//u);
	});

	test('ships six deduplicated representative local WebPs with complete provenance and matching archives', async () => {
		const expectedAssets = ['architecture.webp', 'botanical.webp', 'objects.webp', 'people.webp', 'product.webp', 'workspace.webp'];
		const actualFiles = readdirSync(ASSET_ROOT).filter((name) => name.endsWith('.webp')).sort();
		expect(actualFiles).toEqual(expectedAssets);
		const provenance = JSON.parse(readFileSync(join(ASSET_ROOT, 'provenance.json'), 'utf8')) as {
			version: number;
			retrievedAt: string;
			assets: Array<Record<string, unknown>>;
		};
		expect(provenance.version).toBe(1);
		expect(provenance.retrievedAt).toBe('2026-12-08');
		expect(provenance.assets).toHaveLength(expectedAssets.length);
		const checksums = new Set<string>();
		const aliases = new Set<string>();
		const stableAliasIds = new Map<string, string>();
		for (const filename of expectedAssets) {
			const bytes = readFileSync(join(ASSET_ROOT, filename));
			expect(bytes.byteLength).toBeLessThanOrEqual(100 * 1024);
			expect(webpDimensions(bytes)).toEqual({ width: 1200, height: 800 });
			const checksum = createHash('sha256').update(bytes).digest('hex');
			expect(checksums.has(checksum)).toBe(false);
			checksums.add(checksum);
			const entry = provenance.assets.find((candidate) => candidate.file === filename)!;
			expect(entry).toBeDefined();
			expect(entry).toMatchObject({
				file: filename,
				category: filename.replace('.webp', ''),
				dimensions: { width: 1200, height: 800 },
				bytes: bytes.byteLength,
				sha256: checksum,
			});
			expect(String(entry.sourceUrl)).toMatch(/^https:\/\//u);
			expect(String(entry.creator ?? '').trim().length).toBeGreaterThan(1);
			expect(String(entry.rightsHolder ?? '').trim().length).toBeGreaterThan(1);
			expect(String((entry.license as { identifier?: string }).identifier ?? '').trim().length).toBeGreaterThan(1);
			expect(String((entry.license as { url?: string }).url ?? '')).toMatch(/^https:\/\//u);
			expect(String(entry.attribution ?? '').trim().length).toBeGreaterThan(5);
			expect(String(entry.transformation ?? '')).toContain('1200x800');
			aliases.add(filename.replace('.webp', ''));
		}
		const referencedAliases = new Set<string>();
		const registry = JSON.parse(readFileSync(join(TEMPLATE_ROOT, 'data-variants.registry.json'), 'utf8')) as DataVariantRegistry;
		for (const variant of registry.variants) {
			for (const row of variant.data) if (typeof row.image === 'string') referencedAliases.add(row.image);
		}
		expect([...aliases].every((alias) => referencedAliases.has(alias))).toBe(true);
		for (const templateId of TEMPLATE_IDS) {
			const template = readTemplate(templateId);
			const assets = await parseMediaArchive(template.mediaArchive);
			for (const asset of assets) {
				const local = readFileSync(join(ASSET_ROOT, `${asset.alias}.webp`));
				expect(asset.name).toBe(`${asset.alias}.webp`);
				expect(asset.mimeType).toBe('image/webp');
				expect(dataUrlBytes(asset.dataUrl)).toEqual(local);
				const regenerated = await createMediaAsset(asset.name, asset.mimeType, local, asset.alias);
				expect(asset).toEqual(regenerated);
				const priorId = stableAliasIds.get(asset.alias);
				if (priorId) expect(asset.id).toBe(priorId);
				else stableAliasIds.set(asset.alias, asset.id);
			}
		}
		expect([...stableAliasIds.keys()].sort()).toEqual([...aliases].sort());
	});
});

describe('JSON and callback highlighting', () => {
	test('escapes hostile strings while retaining JSON and JavaScript tokens', () => {
		const json = highlightJson(JSON.stringify({ html: '<script>alert(1)</script>', count: 3, active: true }));
		expect(json).toContain('tk-st');
		expect(json).toContain('tk-nm');
		expect(json).toContain('tk-kw');
		expect(json).not.toContain('<script>');
		expect(json).toContain('&lt;script&gt;');
		const callback = highlightCallback("return { html: `<main>${item.name}</main>` };");
		expect(callback).toContain('tk-kw');
		expect(callback).toContain('tk-st');
		expect(callback).not.toContain('<main>');
	});
});
