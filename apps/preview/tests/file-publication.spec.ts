import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { chmod } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderLocalRepeatToFile, sourceBoxMetadata } from '../src/server/local-repeat-worker.service.ts';
import { groupRepeatedPageMeasurements } from '../src/client/document-metrics.ui.ts';
import { createPreviewServer } from '../src/server/preview.script.ts';

const job = (count: number, outputPath?: string) => ({
	contractVersion: 0,
	operation: 'repeat',
	html: '<main>owned repeat</main>',
	size: ['20mm', '12mm'],
	styles: [{ type: 'css', content: '@page{size:20mm 12mm;margin:0}main{font:7pt sans-serif}' }],
	repeat: { count, allowLargeOutput: true },
	...(outputPath === undefined ? {} : { outputPath }),
});

describe('worker-owned file publication', () => {
	test('returns compact exact geometry, digest and private output ownership', async () => {
		const publication = await renderLocalRepeatToFile(job(2), new AbortController().signal);
		try {
			expect(publication.geometry).toMatchObject({
				copyCount: 2,
				sourcePageCount: 1,
				totalPageCount: 2,
				order: 'sequential',
				sourceBoxesComplete: true,
				sourceBoxesMm: [{ pages: 1 }],
			});
			expect(publication.geometry.sourceBoxesMm?.[0]?.w).toBeGreaterThan(0);
			expect(publication.geometry.sourceBoxesMm?.[0]?.h).toBeGreaterThan(0);
			expect(publication.byteLength).toBeGreaterThan(0);
			expect(publication.pdfSha256).toMatch(/^[0-9a-f]{64}$/u);
			expect(publication.path).toBe(join(publication.directory, 'publication.pdf'));
			expect(existsSync(publication.path)).toBe(true);
			const full = Buffer.from(await new Response(publication.body(0, publication.byteLength)).arrayBuffer());
			const range = Buffer.from(await new Response(publication.body(0, Math.min(32, publication.byteLength))).arrayBuffer());
			expect(full.byteLength).toBe(publication.byteLength);
			expect(range).toEqual(full.subarray(0, range.byteLength));
			const held = publication.body(0, publication.byteLength);
			const cancelled = publication.body(0, publication.byteLength) as ReadableStream<Uint8Array>;
			const release = publication.release();
			expect(publication.release()).toBe(release);
			expect(() => publication.body(0, 1)).toThrow('has been retired');
			await cancelled.cancel();
			expect(existsSync(publication.path)).toBe(true);
			expect(Buffer.from(await new Response(held).arrayBuffer()).byteLength).toBe(publication.byteLength);
			await release;
			expect(existsSync(publication.directory)).toBe(false);
		} finally {
			await publication.release();
		}
		expect(existsSync(publication.directory)).toBe(false);
	}, 30_000);

	test.skipIf(process.platform === 'win32' || process.getuid?.() === 0)('reports denied disposal and retries after permissions are restored', async () => {
		const publication = await renderLocalRepeatToFile(job(2), new AbortController().signal);
		try {
			await chmod(publication.directory, 0o500);
			const removal = publication.release();
			expect(publication.release()).toBe(removal);
			await expect(removal).rejects.toMatchObject({ code: 'EACCES' });
			expect(existsSync(publication.path)).toBe(true);
			const retry = publication.release();
			const restore = Bun.sleep(20).then(() => chmod(publication.directory, 0o700));
			await Promise.all([retry, restore]);
		} finally {
			if (existsSync(publication.directory)) await chmod(publication.directory, 0o700);
			await publication.release();
		}
		expect(existsSync(publication.directory)).toBe(false);
	}, 30_000);

	test('groups mixed repeated source runs without expanding output pages', () => {
		const grouped = groupRepeatedPageMeasurements({
			copyCount: 200_000,
			sourcePageCount: 2,
			totalPageCount: 400_000,
			order: 'sequential',
			sourceBoxesMm: [
				{ w: 210, h: 297, pages: 1 },
				{ w: 297, h: 210, pages: 1 },
			],
			sourceBoxesComplete: true,
		});
		expect(grouped.totalPages).toBe(400_000);
		expect(grouped.ranges).toHaveLength(2);
		expect(grouped.ranges.map(({ firstPage, lastPage, totalOccurrences }) => ({ firstPage, lastPage, totalOccurrences }))).toEqual([
			{ firstPage: 1, lastPage: 1, totalOccurrences: 200_000 },
			{ firstPage: 2, lastPage: 2, totalOccurrences: 200_000 },
		]);
		expect(grouped.repeat).toMatchObject({ measuredSourcePageCount: 2, complete: true });

		const legacy = groupRepeatedPageMeasurements({
			copyCount: 2, sourcePageCount: 3, totalPageCount: 6, order: 'sequential',
		});
		expect(legacy.totalPages).toBe(6);
		expect(legacy.ranges).toEqual([]);
		expect(legacy.repeat?.complete).toBe(false);

		const truncated = groupRepeatedPageMeasurements({
			copyCount: 2,
			sourcePageCount: 3,
			totalPageCount: 6,
			order: 'sequential',
			sourceBoxesMm: [{ w: 210, h: 297, pages: 1 }],
			sourceBoxesComplete: false,
		});
		expect(truncated.totalPages).toBe(6);
		expect(truncated.ranges).toHaveLength(1);
		expect(truncated.ranges[0]?.totalOccurrences).toBe(2);
		expect(truncated.repeat?.complete).toBe(false);
	});

	test('ignores malformed optional worker geometry while retaining legacy receipt support', () => {
		expect(sourceBoxMetadata(undefined, undefined, 2)).toEqual({ sourceBoxesComplete: false });
		expect(sourceBoxMetadata([{ width: 210, height: 297, pages: 2 }], true, 2)).toEqual({
			sourceBoxesMm: [{ w: 210, h: 297, pages: 2 }],
			sourceBoxesComplete: true,
		});
		expect(sourceBoxMetadata([{ width: 210, height: 297, pages: 1 }], false, 2)).toEqual({
			sourceBoxesMm: [{ w: 210, h: 297, pages: 1 }],
			sourceBoxesComplete: false,
		});
		expect(sourceBoxMetadata([{ width: 0, height: 297, pages: 2 }], true, 2)).toEqual({ sourceBoxesComplete: false });
	});

	test('rejects caller-owned output paths before worker execution', async () => {
		await expect(renderLocalRepeatToFile(job(2, join(tmpdir(), 'caller-owned.pdf')), new AbortController().signal)).rejects.toThrow('caller-supplied outputPath');
	});

	test('publishes the explicit repeat through the real HTTP range contract', async () => {
		const preview = await createPreviewServer({ port: 0 });
		try {
			const request = (count: number, receipt = false) => fetch(`${preview.url}/api/render?largeRepeat=1${receipt ? '&receipt=1' : ''}`, {
				method: 'POST', headers: { origin: preview.url, 'content-type': 'application/json' }, body: JSON.stringify(job(count)),
			});
			const first = await request(2, true);
			expect(first.status, await first.clone().text()).toBe(200);
			expect(first.headers.get('content-type')).toContain('application/json');
			const receipt = await first.json();
			expect(receipt.pdfUrl).toContain('/api/pdf?publicationId=');
			expect(receipt.generation.publicationId).toBe(new URL(receipt.pdfUrl, preview.url).searchParams.get('publicationId'));
			expect(receipt.generation.pdfSha256).toMatch(/^[0-9a-f]{64}$/u);
			const firstResponse = await fetch(new URL(receipt.pdfUrl, preview.url));
			const firstBuffer = await firstResponse.arrayBuffer() as unknown as ArrayBuffer;
			const firstBytes = Buffer.from(new Uint8Array(firstBuffer));
			const session = await fetch(`${preview.url}/api/session`).then((response) => response.json());
			expect(session.generation.repeat).toMatchObject({
				copyCount: 2,
				sourcePageCount: 1,
				totalPageCount: 2,
				order: 'sequential',
				sourceBoxesComplete: true,
			});
			expect(session.info.repeatGeometry).toMatchObject({ sourceBoxesComplete: true, sourceBoxesMm: [{ pages: 1 }] });
			const id = receipt.generation.publicationId as string;
			const full = await fetch(`${preview.url}/api/pdf?publicationId=${encodeURIComponent(id)}`);
			expect(full.status).toBe(200);
			expect(Buffer.from(new Uint8Array(await full.arrayBuffer()))).toEqual(firstBytes);
			expect((await fetch(`${preview.url}/api/pdf?publicationId=${encodeURIComponent(id)}`, { method: 'HEAD' })).headers.get('content-length')).toBe(String(firstBytes.length));
			const range = await fetch(`${preview.url}/api/pdf?publicationId=${encodeURIComponent(id)}`, { headers: { range: 'bytes=0-31' } });
			expect(range.status).toBe(206);
			expect(Buffer.from(new Uint8Array(await range.arrayBuffer()))).toEqual(firstBytes.subarray(0, 32));
			const invalid = await request(0);
			expect(invalid.ok).toBe(false);
			const retained = await fetch(new URL(receipt.pdfUrl, preview.url));
			expect(retained.status).toBe(200);
			expect(Buffer.from(new Uint8Array(await retained.arrayBuffer()))).toEqual(firstBytes);
			const second = await request(3);
			expect(second.status).toBe(200);
			expect((await fetch(`${preview.url}/api/pdf?publicationId=${encodeURIComponent(id)}`)).status).toBe(404);
		} finally { preview.stop(); }
	}, 180_000);
});
