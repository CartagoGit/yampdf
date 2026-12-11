import { expect, test } from 'bun:test';
import { expectedMergeRevision, readMergeRequest } from '../src/server/pdf-merge.service.ts';
import { createPreviewServer } from '../src/server/preview.script.ts';
import { onePagePdf } from './synthetic-pdf.helper.ts';

function requestWithBody(body: string): Request {
	return new Request('http://127.0.0.1/api/merge', { method: 'POST', body });
}

test('merge request requires a known session revision and preserves byte order', async () => {
	const valid = requestWithBody('{"inputsBase64":["YQ==","Yg=="]}');
	valid.headers.set('x-yampdf-expected-revision', '3');
	expect(expectedMergeRevision(valid)).toBe(3);
	await expect(readMergeRequest(valid)).resolves.toEqual(['YQ==', 'Yg==']);
	for (const header of [null, '-1', 'Infinity', '1e3']) {
		const request = requestWithBody('{"inputsBase64":["YQ=="]}');
		if (header !== null) request.headers.set('x-yampdf-expected-revision', header);
		expect(() => expectedMergeRevision(request)).toThrow('x-yampdf-expected-revision');
	}
	for (const body of [
		'{}', '{"inputsBase64":[]}', '{"inputsBase64":[42]}',
	]) {
		await expect(readMergeRequest(requestWithBody(body))).rejects.toMatchObject({
			diagnostic: { code: 'INVALID_INPUT', operation: 'merge' },
		});
	}
});

test('merge request counts actual body bytes even without Content-Length', async () => {
	const inputs = ['YQ=='];
	const raw = JSON.stringify({ inputsBase64: inputs });
	const bytes = new TextEncoder().encode(raw);
	const stream = () => new ReadableStream<Uint8Array>({
		start(controller) {
			controller.enqueue(bytes.subarray(0, 10));
			controller.enqueue(bytes.subarray(10));
			controller.close();
		},
	});
	const request = () => new Request('http://127.0.0.1/api/merge', { method: 'POST', body: stream() });
	await expect(readMergeRequest(request(), bytes.length)).resolves.toEqual(inputs);
	await expect(readMergeRequest(request(), bytes.length - 1)).rejects.toThrow('requestBytes');
});

test('merge upload deadline cancels a body that stops delivering data', async () => {
	let cancelled = false;
	const stream = new ReadableStream<Uint8Array>({
		start(controller) { controller.enqueue(new TextEncoder().encode('{"inputsBase64":[')); },
		cancel() { cancelled = true; },
	});
	const request = new Request('http://127.0.0.1/api/merge', { method: 'POST', body: stream });
	await expect(readMergeRequest(request, 1024, 25)).rejects.toMatchObject({
		diagnostic: { code: 'RENDER_TIMEOUT', operation: 'merge' },
	});
	expect(cancelled).toBe(true);
});

test('merge publishes one viewer-only generation and refusals preserve it', async () => {
	const preview = await createPreviewServer({ port: 0 });
	const originalTemp = process.env.TMPDIR;
	process.env.TMPDIR = '/nonexistent-yampdf-preview-merge-temp';
	try {
		const inputs = [onePagePdf(400), onePagePdf(612)];
		const merge = (expectedRevision: number, inputsBase64 = inputs, origin = preview.url) =>
			fetch(`${preview.url}/api/merge`, {
				method: 'POST',
				headers: { origin, 'content-type': 'application/json', 'x-yampdf-expected-revision': String(expectedRevision) },
				body: JSON.stringify({ inputsBase64 }),
			});
		const responses = await Promise.all([merge(0), merge(0)]);
		expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
		const success = responses.find((response) => response.ok)!;
		const stale = responses.find((response) => !response.ok)!;
		expect(await stale.json()).toMatchObject({ code: 'STALE_RENDER' });
		expect(success.headers.get('x-yampdf-source-kind')).toBe('merge');
		const output = Buffer.from(await success.arrayBuffer());
		const session = await fetch(`${preview.url}/api/session`).then((response) => response.json());
		expect(session).toMatchObject({
			revision: 1,
			sourceKind: 'merge',
			job: null,
			info: { pages: 2, boxesMm: [{ w: 141.111 }, { w: 215.9 }] },
			generation: { mergeInputCount: 2, sourceRenderCount: 0, byteLength: output.byteLength },
		});
		const errors = await Promise.all([
			merge(1, [inputs[0]!, Buffer.from('synthetic invalid PDF').toString('base64')]),
			merge(1, Array.from({ length: 65 }, () => inputs[0]!)),
			merge(1, inputs, 'https://example.invalid'),
		]);
		expect(await Promise.all(errors.map((response) => response.json())))
			.toMatchObject([{ code: 'PDF_INVALID' }, { code: 'INVALID_INPUT' }, { code: 'INVALID_ORIGIN' }]);
		expect(await fetch(`${preview.url}/api/session`).then((response) => response.json())).toEqual(session);
		const current = await fetch(`${preview.url}/api/pdf`);
		expect(current.headers.get('x-yampdf-pdf-sha256')).toBe(success.headers.get('x-yampdf-pdf-sha256'));
		expect(Buffer.from(await current.arrayBuffer())).toEqual(output);
	} finally {
		if (originalTemp === undefined) delete process.env.TMPDIR;
		else process.env.TMPDIR = originalTemp;
		preview.stop();
	}
}, 60_000);
