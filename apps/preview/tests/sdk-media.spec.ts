import { describe, expect, test } from 'bun:test';
import { highlightCallback, highlightJson } from '../src/client/highlight.ui.ts';
import {
	MAX_MEDIA_IMAGE_BYTES,
	MEDIA_ARCHIVE_FORMAT,
	MEDIA_ARCHIVE_VERSION,
	assignMediaAsset,
	createMediaAsset,
	exportMediaArchive,
	mediaAssetUrl,
	parseMediaArchive,
	resolveMediaReferences,
} from '../src/client/media.ui.ts';
import { SDK_LANGUAGES } from '../src/client/sdk-examples.ui.ts';
import { sdkSourceSet } from '../src/client/sdk-files.ui.ts';
import type { NeutralJob } from '../src/client/sdk-source.registry.ts';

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
			expect(external.files.map((file) => file.path)).toEqual([external.entrypoint, 'job.json']);
			expect(JSON.parse(external.files[1]!.content)).toEqual(RENDER_JOB);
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
