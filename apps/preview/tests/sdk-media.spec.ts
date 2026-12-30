import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'bun:test';
import { highlightCallback, highlightJson } from '../src/client/highlight.ui.ts';
import {
	MAX_MEDIA_ARCHIVE_BYTES,
	MAX_MEDIA_IMAGE_BYTES,
	MEDIA_ARCHIVE_FORMAT,
	MEDIA_ARCHIVE_VERSION,
	MISSING_MEDIA_IMAGE_DATA_URL,
	addMediaAsset,
	assignMediaAsset,
	createMediaAsset,
	exportMediaArchive,
	importLocalImage,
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
import { BUILTIN_TEMPLATE_IDS, BUILTIN_TEMPLATE_REGISTRY, resolveBuiltinTemplateId } from '../src/client/template-gallery.registry.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const TEMPLATE_ROOT = join(HERE, '../templates');
const ASSET_ROOT = join(HERE, '../public/template-assets');
const TEMPLATE_IDS = [
	'badge', 'case-study', 'catalog', 'certificate', 'delivery-note', 'event-ticket', 'invoice',
	'label', 'labels', 'lookbook', 'magazine', 'menu', 'mixed', 'photo-resume', 'portfolio', 'presentation',
	'proposal', 'recipe', 'report', 'resume', 'service-agreement', 'shipping-label', 'unicode',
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

describe('canonical template registry', () => {
	test('resolves all built-ins and only explicit versioned aliases', () => {
		expect(resolveBuiltinTemplateId('constructor')).toBeNull();
		expect(resolveBuiltinTemplateId('__proto__')).toBeNull();
		expect(BUILTIN_TEMPLATE_IDS).toEqual(TEMPLATE_IDS);
		for (const templateId of TEMPLATE_IDS) {
			const template = readTemplate(templateId);
			const entry = BUILTIN_TEMPLATE_REGISTRY.get(templateId);
			expect(resolveBuiltinTemplateId(template.id, 3)).toBe(templateId);
			expect(entry?.record.templateId).toBe(templateId);
			expect(Object.isFrozen(entry?.archive)).toBe(true);
			expect(Object.isFrozen(entry?.archive.templates)).toBe(true);
		}
		expect(resolveBuiltinTemplateId('grid', 3)).toBe('catalog');
		expect(resolveBuiltinTemplateId('grid', 2)).toBeNull();
		expect(resolveBuiltinTemplateId('architecture', 3)).toBeNull();
	});
});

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
			expect(external.files.map((file) => file.path)).toEqual([external.entrypoint, 'document.html', 'styles-00.css']);
			expect(external.job).toEqual(RENDER_JOB);
			expect(external.files.find((file) => file.path === 'document.html')!.content).toBe(RENDER_JOB.html!);
			expect(external.files.find((file) => file.path === 'styles-00.css')!.content).toBe((RENDER_JOB.styles?.[0] as { content: string }).content);
			expect(external.files.some((file) => file.path === 'data.json')).toBe(false);
			if (language === 'web-ts' || language === 'web-js') {
				expect(external.files[0]!.content).toContain("fetch('/api/render'");
				expect(external.setup[0]).toContain('bun run preview');
				expect(external.setup[0]).toContain('local HTTP');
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

	test('PHP source sets keep the Composer autoload path without claiming a public install', () => {
		for (const mode of ['inline', 'files'] as const) {
			const set = entrypoint('php', mode);
			expect(set.setup).toEqual([]);
			const main = set.files.find((file) => file.path === set.entrypoint)!;
			expect(main.content).toContain("getenv('YAMPDF_PHP_AUTOLOAD')");
			expect(main.content).toContain("?: __DIR__ . '/vendor/autoload.php'");
		}
	});

	test('inline and files preserve the exact count/data neutral job', () => {
		for (const language of SDK_LANGUAGES) {
			for (const job of [REPEAT_JOB, DATA_JOB]) {
				const inline = entrypoint(language, 'inline', job);
				const files = entrypoint(language, 'files', job);
				expect(inline.job).toEqual(job);
				expect(files.job).toEqual(job);
				expect(files.files.map(({ path }) => path)).not.toContain('job.json');
				expect(files.files.some((file) => file.path === 'data.json')).toBe(false);
				const htmlFile = files.files.find((file) => file.path.endsWith('document.html'));
				expect(htmlFile).toBeDefined();
				expect(files.files[0]!.content).toContain(htmlFile!.path);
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
	test('new local images preserve stable references, fit the archive and restore together', async () => {
		const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1]);
		const first = await importLocalImage(new File([png], 'photo.png'));
		png[png.length - 1] = 2;
		const second = await importLocalImage(new File([png], 'photo.png', { type: 'image/png' }));
		const assets = addMediaAsset([first], second);
		expect(assets.map(({ alias }) => alias)).toEqual(['photo', 'photo-2']);
		expect(addMediaAsset(assets, second)).toBe(assets);
		expect(await parseMediaArchive(exportMediaArchive(assets))).toEqual([...assets]);
		const excessive = { ...second, size: MAX_MEDIA_ARCHIVE_BYTES };
		expect(() => addMediaAsset([first], excessive)).toThrow('storage limit');
	});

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
	test('projects business references and addresses as text while preserving totals and barcode', () => {
		const registry = JSON.parse(readFileSync(join(TEMPLATE_ROOT, 'data-variants.registry.json'), 'utf8')) as DataVariantRegistry;
		const project = new Function('item', 'index', 'asset', 'base', registry.projection);
		for (const [id, fields, fixed] of [
			['invoice', ['copy', 'invoiceNumber', 'purchaseOrder'], '€4,422.68'],
			['shipping-label', ['copy', 'street', 'postalCode'], 'Code 128 YM-204-26'],
			['delivery-note', ['copy', 'deliveryNumber', 'purchaseOrder'], '738 lb'],
		] as const) {
			const template = readTemplate(id);
			for (const variant of registry.variants.filter((entry) => entry.templateId === id)) {
				const preset = BUILTIN_DATA_PRESETS.find((entry) => entry.id === variant.id)!;
				for (const field of fields) {
					const label = preset.schema!.find((entry) => entry.field === field)!.label!;
					expect(Object.keys(label).sort()).toEqual(['en', 'es', 'fr', 'pt']);
					expect(new Set(variant.data.map((row) => row[field])).size).toBe(variant.data.length);
					const escaped = project({ [field]: "<i>&\"'" }, 0, null, template);
					expect(escaped.html).toContain('&lt;i&gt;&amp;&quot;&#39;');
				}
				for (const row of variant.data) {
					const { html } = project(row, 0, null, template);
					for (const field of fields) expect(html).toContain(row[field] as string);
					expect(html).toContain(fixed);
					if (id === 'invoice') expect(html.split(row.invoiceNumber).length).toBe(3);
					if (id === 'shipping-label') expect(html.split('YM-204-26').length).toBe(3);
				}
			}
		}
	});

	test('indexes at least three material bilingual ordinary presets for every canonical template', async () => {
		const registry = JSON.parse(readFileSync(join(TEMPLATE_ROOT, 'data-variants.registry.json'), 'utf8')) as DataVariantRegistry;
		expect(registry).toMatchObject({ format: 'yampdf-data-variants', version: 1 });
		expect(registry.projection).toContain('base.html');
		expect(registry.projection).not.toMatch(/https?:\/\//u);
		expect(registry.variants.length).toBeGreaterThanOrEqual(57);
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
					expect(generated.html).not.toContain('data-yampdf-variant');
					expect(generated.html.match(/<img[^>]*>/gu)).toEqual(template.html.match(/<img[^>]*>/gu));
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

	test('image-based templates use distinct visuals and the resume remains text only', async () => {
		const textOnly = new Set(['labels', 'presentation', 'proposal', 'resume', 'unicode']);
		const primaryDigests = new Set<string>();
		for (const templateId of TEMPLATE_IDS) {
			const template = readTemplate(templateId);
			const assets = await parseMediaArchive(template.mediaArchive);
			const byAlias = new Map(assets.map((asset) => [asset.alias, asset]));
			const references = [...`${template.html}\n${template.css}`.matchAll(/asset:([a-zA-Z0-9_-]+)/gu)].map((match) => match[1]!);
			if (textOnly.has(templateId)) {
				expect(assets).toEqual([]);
				expect(references).toEqual([]);
				expect(template.html).not.toMatch(/<img\b/iu);
				continue;
			}
			const sectionDigests = references.map((alias) => {
				const asset = byAlias.get(alias);
				expect(asset, `${templateId} references ${alias}`).toBeDefined();
				return createHash('sha256').update(dataUrlBytes(asset!.dataUrl)).digest('hex');
			});
			expect(sectionDigests.length, `${templateId} needs at least one image`).toBeGreaterThan(0);
			expect(new Set(sectionDigests).size, `${templateId} repeats a visual within its document`).toBe(sectionDigests.length);
			primaryDigests.add(sectionDigests[0]!);
		}
		expect(primaryDigests.size).toBe(TEMPLATE_IDS.length - textOnly.size);
	});

	test('ships compact licensed sources and distinct portable photographs and machine-readable codes with complete provenance', async () => {
		const expectedSources = ['architecture.webp', 'botanical.webp', 'objects.webp', 'people.webp', 'product.webp', 'workspace.webp'];
		const actualFiles = readdirSync(ASSET_ROOT).filter((name) => name.endsWith('.webp')).sort();
		expect(actualFiles).toEqual(expectedSources);
		const provenance = JSON.parse(readFileSync(join(ASSET_ROOT, 'provenance.json'), 'utf8')) as {
			version: number;
			retrievedAt: string;
			assets: Array<Record<string, unknown>>;
		};
		expect(provenance.version).toBe(1);
		expect(provenance.retrievedAt).toBe('2026-12-08');
		const physicalChecksums = new Set<string>();
		for (const filename of expectedSources) {
			const bytes = readFileSync(join(ASSET_ROOT, filename));
			expect(bytes.byteLength).toBeLessThanOrEqual(48 * 1024);
			expect(webpDimensions(bytes)).toEqual({ width: 720, height: 480 });
			const checksum = createHash('sha256').update(bytes).digest('hex');
			expect(physicalChecksums.has(checksum)).toBe(false);
			physicalChecksums.add(checksum);
			const entry = provenance.assets.find((candidate) => candidate.file === filename && !candidate.storage);
			expect(entry).toMatchObject({
				file: filename,
				category: filename.replace('.webp', ''),
				dimensions: { width: 720, height: 480 },
				bytes: bytes.byteLength,
				sha256: checksum,
			});
			expect(String(entry?.sourceUrl ?? '')).toMatch(/^https:\/\//u);
			expect(String(entry?.creator ?? '').trim().length).toBeGreaterThan(1);
			expect(String(entry?.rightsHolder ?? '').trim().length).toBeGreaterThan(1);
			expect(String((entry?.license as { identifier?: string })?.identifier ?? '').trim().length).toBeGreaterThan(1);
			expect(String((entry?.license as { url?: string })?.url ?? '')).toMatch(/^https:\/\//u);
			expect(String(entry?.attribution ?? '').trim().length).toBeGreaterThan(5);
		}
		const registry = JSON.parse(readFileSync(join(TEMPLATE_ROOT, 'data-variants.registry.json'), 'utf8')) as DataVariantRegistry;
		const variantAliases = new Set<string>();
		for (const variant of registry.variants) {
			for (const row of variant.data) if (typeof row.image === 'string') variantAliases.add(row.image);
		}
		let galleryBytes = 0;
		const embeddedAliases = new Set<string>();
		const embeddedChecksums = new Set<string>();
		for (const templateId of TEMPLATE_IDS) {
			const template = readTemplate(templateId);
			const assets = await parseMediaArchive(template.mediaArchive);
			for (const asset of assets) {
				const bytes = dataUrlBytes(asset.dataUrl);
				expect(bytes.byteLength).toBeLessThanOrEqual(128 * 1024);
				const dimensions = webpDimensions(bytes);
				galleryBytes += bytes.byteLength;
				if (asset.alias.endsWith('-symbol')) {
					const symbol = provenance.assets.find((entry) => entry.alias === asset.alias);
					expect(symbol?.category).toBe('symbol');
					expect(bytes.subarray(12, 16).toString('ascii')).toBe('VP8L');
					expect(template.html).toContain(`alt="${symbol?.symbology} ${symbol?.payload}"`);
					expect(dimensions.height).toBeGreaterThanOrEqual(500);
				} else {
					expect(Math.max(dimensions.width, dimensions.height)).toBeGreaterThanOrEqual(880);
					expect(Math.min(dimensions.width, dimensions.height)).toBeGreaterThanOrEqual(480);
				}
				const checksum = createHash('sha256').update(bytes).digest('hex');
				expect(embeddedChecksums.has(checksum), `${templateId}/${asset.alias} duplicates another visual`).toBe(false);
				embeddedChecksums.add(checksum);
				const entry = provenance.assets.find((candidate) => candidate.alias === asset.alias && candidate.sha256 === checksum);
				expect(entry).toMatchObject({
					file: `${asset.alias}.webp`,
					storage: 'template-archive',
					templateId,
					category: templateId === 'invoice' ? 'wordmark' : asset.alias.endsWith('-symbol') ? 'symbol' : 'photograph',
					alias: asset.alias,
					sha256: checksum,
					bytes: bytes.byteLength,
					dimensions,
				});
				const regenerated = await createMediaAsset(asset.name, asset.mimeType, bytes, asset.alias);
				expect(asset).toEqual(regenerated);
				embeddedAliases.add(asset.alias);
			}
		}
		expect(galleryBytes).toBeLessThanOrEqual(1024 * 1024);
		expect(embeddedAliases.size).toBeGreaterThanOrEqual(18);
		expect([...variantAliases].every((alias) => embeddedAliases.has(alias))).toBe(true);
		expect(provenance.assets).toHaveLength(expectedSources.length + embeddedAliases.size);
		expect([...embeddedChecksums].every((checksum) => !physicalChecksums.has(checksum))).toBe(true);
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
