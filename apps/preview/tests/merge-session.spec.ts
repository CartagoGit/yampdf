import { expect, test } from 'bun:test';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expectedMergeRevision, readMergeRequest } from '../src/server/pdf-merge.service.ts';
import { createPreviewServer } from '../src/server/preview.script.ts';
import { onePagePdf } from './synthetic-pdf.helper.ts';
import type { MergeWork } from '../../../product/yampdf/bindings/ts/src/client.service.ts';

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
	const mergeMetrics: MergeWork[] = [];
	const preview = await createPreviewServer({ port: 0, onMergeMetrics: (metrics) => mergeMetrics.push(metrics) });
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
		expect(mergeMetrics).toHaveLength(1);
		expect(mergeMetrics[0]).toMatchObject({ decodedDocuments: 2, outputBytes: output.byteLength, sourcePages: 2 });
		const session = await fetch(`${preview.url}/api/session`).then((response) => response.json());
		expect(session).toMatchObject({
			revision: 1,
			sourceKind: 'merge',
			job: null,
			info: { pages: 2, boxesMm: [{ w: 141.111 }, { w: 215.9 }] },
			generation: { mergeInputCount: 2, sourceRenderCount: 0, byteLength: output.byteLength },
		});
		const errors = [
			await merge(1, [inputs[0]!, Buffer.from('synthetic invalid PDF').toString('base64')]),
			await merge(1, Array.from({ length: 65 }, () => inputs[0]!)),
			await merge(1, inputs, 'https://example.invalid'),
		];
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

test('cancelling an active merge worker preserves the previously published PDF', async () => {
	const preview = await createPreviewServer({ port: 0 });
	const previousWorker = process.env.YAMPDF_WORKER;
	const directory = mkdtempSync(join(tmpdir(), 'yampdf-preview-merge-cancel-'));
	const worker = join(directory, 'waiting-worker.cjs');
	const pidPath = join(directory, 'worker.pid');
	try {
		const input = onePagePdf(400);
		const initial = await fetch(`${preview.url}/api/merge`, {
			method: 'POST',
			headers: { origin: preview.url, 'content-type': 'application/json', 'x-yampdf-expected-revision': '0' },
			body: JSON.stringify({ inputsBase64: [input] }),
		});
		expect(initial.status).toBe(200);
		const originalBytes = Buffer.from(await initial.arrayBuffer());
		const originalHash = initial.headers.get('x-yampdf-pdf-sha256');
		const source = `#!/usr/bin/env node
const { writeFileSync } = require('node:fs');
process.stdin.resume();
process.stdin.on('end', () => {
  writeFileSync(${JSON.stringify(pidPath)}, String(process.pid));
  setInterval(() => {}, 1000);
});
`;
		writeFileSync(worker, source);
		chmodSync(worker, 0o755);
		process.env.YAMPDF_WORKER = worker;
		const controller = new AbortController();
		const pending = fetch(`${preview.url}/api/merge`, {
			method: 'POST',
			headers: { origin: preview.url, 'content-type': 'application/json', 'x-yampdf-expected-revision': '1' },
			body: JSON.stringify({ inputsBase64: [input] }),
			signal: controller.signal,
		});
		const deadline = Date.now() + 3000;
		while (!existsSync(pidPath) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 5));
		expect(existsSync(pidPath)).toBe(true);
		const pid = Number(readFileSync(pidPath, 'utf8'));
		controller.abort();
		await expect(pending).rejects.toHaveProperty('name', 'AbortError');
		const stopDeadline = Date.now() + 3000;
		let workerStillAlive = true;
		while (workerStillAlive && Date.now() < stopDeadline) {
			try { process.kill(pid, 0); await new Promise((resolve) => setTimeout(resolve, 10)); }
			catch { workerStillAlive = false; }
		}
		expect(workerStillAlive).toBe(false);
		const session = await fetch(`${preview.url}/api/session`).then((response) => response.json());
		const current = await fetch(`${preview.url}/api/pdf`);
		expect(session).toMatchObject({ revision: 1, sourceKind: 'merge' });
		expect(current.headers.get('x-yampdf-pdf-sha256')).toBe(originalHash);
		expect(Buffer.from(await current.arrayBuffer())).toEqual(originalBytes);
	} finally {
		if (previousWorker === undefined) delete process.env.YAMPDF_WORKER;
		else process.env.YAMPDF_WORKER = previousWorker;
		rmSync(directory, { recursive: true, force: true });
		preview.stop();
	}
}, 60_000);
