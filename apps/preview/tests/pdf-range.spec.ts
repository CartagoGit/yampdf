import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { createPreviewServer } from '../src/server/preview.script.ts';

const input = Bun.file(join(import.meta.dir, '../../../product/yampdf/core/tests/fixtures/signatures/certification.pdf'));

async function bytes(response: Response): Promise<Buffer> {
	return Buffer.from(await response.arrayBuffer());
}

test('PDF ranges cannot mix bytes from different Preview publications', async () => {
	const preview = await createPreviewServer({ port: 0 });
	try {
		const unavailable = await fetch(`${preview.url}/api/pdf?publicationId=expired`);
		expect(unavailable.status).toBe(404);
		expect(await unavailable.json()).toMatchObject({ code: 'STALE_RENDER' });
		const pdf = Buffer.from(await input.arrayBuffer()).toString('base64');
		const merge = (revision: number, inputsBase64: string[]) => fetch(`${preview.url}/api/merge`, {
			method: 'POST',
			headers: { origin: preview.url, 'content-type': 'application/json', 'x-yampdf-expected-revision': String(revision) },
			body: JSON.stringify({ inputsBase64 }),
		});
		const initial = await merge(0, [pdf, pdf]);
		expect(initial.status).toBe(200);
		const original = await bytes(initial);
		const publicationId = initial.headers.get('x-yampdf-publication-id');
		const etag = initial.headers.get('etag');
		expect(publicationId).toBeTruthy();
		expect(etag).toBe(`"${initial.headers.get('x-yampdf-pdf-sha256')}"`);
		const current = new URL('/api/pdf', preview.url);
		const publication = new URL(current);
		publication.searchParams.set('publicationId', publicationId!);
		publication.searchParams.set('download', '1');
		const head = await fetch(publication, { method: 'HEAD', headers: { range: 'bytes=0-9' } });
		expect(head.status).toBe(200);
		expect(head.headers.get('accept-ranges')).toBe('bytes');
		expect(head.headers.get('content-length')).toBe(String(original.length));
		expect(head.headers.get('content-disposition')).toStartWith('attachment;');
		expect((await bytes(head)).length).toBe(0);
		expect(await bytes(await fetch(publication))).toEqual(original);

		const cases = [
			{ range: 'bytes=0-15', start: 0, end: 16 },
			{ range: 'bytes=16-', start: 16, end: original.length },
			{ range: 'bytes=-12', start: original.length - 12, end: original.length },
			{ range: `bytes=${original.length - 2}-999999999999999999999`, start: original.length - 2, end: original.length },
		];
		for (const { range, start, end } of cases) {
			const response = await fetch(publication, { headers: { range, 'if-range': etag! } });
			expect(response.status).toBe(206);
			expect(response.headers.get('content-range')).toBe(`bytes ${start}-${end - 1}/${original.length}`);
			expect(response.headers.get('content-length')).toBe(String(end - start));
			expect(response.headers.get('x-yampdf-byte-length')).toBe(String(original.length));
			expect(response.headers.get('x-yampdf-page-count')).toBe('2');
			expect(response.headers.get('etag')).toBe(etag);
			expect(await bytes(response)).toEqual(original.subarray(start, end));
		}

		for (const range of [`bytes=${original.length}-`, 'bytes=-0']) {
			const response = await fetch(publication, { headers: { range } });
			expect(response.status).toBe(416);
			expect(response.headers.get('content-range')).toBe(`bytes */${original.length}`);
			expect((await bytes(response)).length).toBe(0);
		}
		const unsupported: HeadersInit[] = [
			{ range: 'items=1-2' },
			{ range: 'bytes=0-4,9-12' },
			{ range: 'bytes=0-4', 'if-range': '"obsolete"' },
		];
		for (const headers of unsupported) {
			const response = await fetch(publication, { headers });
			expect(response.status).toBe(200);
			expect(await bytes(response)).toEqual(original);
		}

		const replacement = await merge(1, [pdf]);
		expect(replacement.status).toBe(200);
		const next = await bytes(replacement);
		expect(next).not.toEqual(original);
		const expired = await fetch(publication, { headers: { range: 'bytes=0-15' } });
		expect(expired.status).toBe(404);
		expect(expired.headers.get('content-range')).toBeNull();
		expect(await expired.json()).toMatchObject({ code: 'STALE_RENDER' });
		expect(await bytes(await fetch(current))).toEqual(next);
	} finally {
		preview.stop();
	}
}, 60_000);
