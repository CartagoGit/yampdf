import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderLocalRepeatToFile } from '../src/server/local-repeat-worker.service.ts';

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
			expect(publication.geometry).toEqual({ copyCount: 2, sourcePageCount: 1, totalPageCount: 2, order: 'sequential' });
			expect(publication.byteLength).toBeGreaterThan(0);
			expect(publication.pdfSha256).toMatch(/^[0-9a-f]{64}$/u);
			expect(publication.path).toBe(join(publication.directory, 'publication.pdf'));
			expect(existsSync(publication.path)).toBe(true);
			const full = Buffer.from(await new Response(publication.body(0, publication.byteLength)).arrayBuffer());
			const range = Buffer.from(await new Response(publication.body(0, Math.min(32, publication.byteLength))).arrayBuffer());
			expect(full.byteLength).toBe(publication.byteLength);
			expect(range).toEqual(full.subarray(0, range.byteLength));
		} finally {
			await publication.release();
		}
		expect(existsSync(publication.directory)).toBe(false);
	});

	test('rejects caller-owned output paths before worker execution', async () => {
		await expect(renderLocalRepeatToFile(job(2, join(tmpdir(), 'caller-owned.pdf')), new AbortController().signal)).rejects.toThrow('caller-supplied outputPath');
	});
});
