import { expect, test } from 'bun:test';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expectedMergeRevision, readMergeRequest } from '../src/server/pdf-merge.service.ts';
import { createPreviewServer } from '../src/server/preview.script.ts';
import { encryptedOnePagePdf, onePagePdf } from './synthetic-pdf.helper.ts';
import type { MergeWork } from '../../../product/yampdf/bindings/ts/src/client.service.ts';

function pdfFilesUnder(root: string, checkpointArchive = join(root, 'checkpoints')): string[] {
	if (!existsSync(root)) return [];
	return readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
		const path = join(root, entry.name);
		// Checkpoints contain validation artifacts, outside the Preview cache lifecycle.
		if (path === checkpointArchive) return [];
		if (entry.isDirectory()) return pdfFilesUnder(path, checkpointArchive);
		return entry.isFile() && entry.name.toLowerCase().endsWith('.pdf') ? [path] : [];
	}).sort();
}

function requestWithBody(body: string): Request {
	return new Request('http://127.0.0.1/api/merge', { method: 'POST', body });
}

type MergeRequestOutcome = { kind: 'response'; response: Response } | { kind: 'error'; error: unknown };

async function waitForWorkerMarker(
	path: string,
	name: string,
	deadline: number,
	requestOutcome: () => MergeRequestOutcome | undefined,
): Promise<void> {
	while (!existsSync(path)) {
		const outcome = requestOutcome();
		if (outcome) {
			if (outcome.kind === 'response') {
				const body = await outcome.response.text().catch((error: unknown) => `response body unavailable: ${String(error)}`);
				throw new Error(`Merge request responded ${outcome.response.status} before the worker ${name} marker: ${body.slice(0, 500)}`);
			}
			const error = outcome.error instanceof Error ? outcome.error.message : String(outcome.error);
			throw new Error(`Merge request failed before the worker ${name} marker: ${error.slice(0, 500)}`);
		}
		if (performance.now() >= deadline) throw new Error(`Worker ${name} marker did not appear before the deadline: ${path}`);
		await new Promise((resolve) => setTimeout(resolve, 5));
	}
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

test('merge cache snapshots exclude only the archived evidence root', () => {
	const cache = mkdtempSync(join(tmpdir(), 'yampdf-preview-merge-cache-'));
	const archived = join(cache, 'checkpoints', 'composer', '.locks');
	try {
		mkdirSync(archived, { recursive: true });
		writeFileSync(join(archived, 'historical.pdf'), 'synthetic archive witness');
		chmodSync(archived, 0o000);
		const live = join(cache, 'render', 'checkpoints');
		mkdirSync(live, { recursive: true });
		const livePdf = join(live, 'output.pdf');
		writeFileSync(livePdf, 'synthetic product cache witness');
		expect(pdfFilesUnder(cache)).toEqual([livePdf]);
	} finally {
		if (existsSync(archived)) chmodSync(archived, 0o700);
		rmSync(cache, { recursive: true, force: true });
	}
});

test('merge publishes one viewer-only generation and refusals preserve it', async () => {
	const mergeMetrics: MergeWork[] = [];
	const preview = await createPreviewServer({ port: 0, onMergeMetrics: (metrics) => mergeMetrics.push(metrics) });
	const originalTemp = process.env.TMPDIR;
	let privateTemp: string | undefined;
	try {
		privateTemp = mkdtempSync(join(tmpdir(), 'yampdf-preview-merge-no-pdf-'));
		const cache = join(import.meta.dir, '../../../.cache/yampdf');
		const cachePdfsBefore = pdfFilesUnder(cache);
		process.env.TMPDIR = join(privateTemp, 'nonexistent');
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
			await merge(1, [inputs[0]!, encryptedOnePagePdf()]),
			await merge(1, Array.from({ length: 65 }, () => inputs[0]!)),
			await merge(1, inputs, 'https://example.invalid'),
		];
		expect(errors[1]!.status).toBe(400);
		const errorBodies = await Promise.all(errors.map((response) => response.json()));
		expect(errorBodies).toMatchObject([
			{ code: 'PDF_INVALID' },
			{ code: 'PDF_INVALID', message: expect.stringContaining('input 1 is encrypted; decrypt first') },
			{ code: 'INVALID_INPUT' },
			{ code: 'INVALID_ORIGIN' },
		]);
		expect(await fetch(`${preview.url}/api/session`).then((response) => response.json())).toEqual(session);
		const current = await fetch(`${preview.url}/api/pdf`);
		expect(current.headers.get('x-yampdf-pdf-sha256')).toBe(success.headers.get('x-yampdf-pdf-sha256'));
		expect(Buffer.from(await current.arrayBuffer())).toEqual(output);

		process.env.TMPDIR = privateTemp;
		const privateTempMerge = await merge(1, inputs);
		expect(privateTempMerge.status).toBe(200);
		const privateTempPdf = Buffer.from(await privateTempMerge.arrayBuffer());
		expect(privateTempPdf.subarray(0, 5).toString()).toBe('%PDF-');
		expect(await fetch(`${preview.url}/api/session`).then((response) => response.json()))
			.toMatchObject({ revision: 2, sourceKind: 'merge', job: null });
		expect(readdirSync(privateTemp)).toEqual([]);
		expect(pdfFilesUnder(cache)).toEqual(cachePdfsBefore);
	} finally {
		if (originalTemp === undefined) delete process.env.TMPDIR;
		else process.env.TMPDIR = originalTemp;
		preview.stop();
		if (privateTemp) rmSync(privateTemp, { recursive: true, force: true });
	}
}, 60_000);

test('cancelling an active merge worker preserves the previously published PDF', async () => {
	const preview = await createPreviewServer({ port: 0 });
	const previousWorker = process.env.YAMPDF_WORKER;
	const directory = mkdtempSync(join(tmpdir(), 'yampdf-preview-merge-cancel-'));
	const worker = join(directory, 'waiting-worker.cjs');
	const pidPath = join(directory, 'worker.started.pid');
	const stdinEndedPath = join(directory, 'worker.stdin-ended');
	let controller: AbortController | undefined;
	let pending: Promise<Response> | undefined;
	let requestOutcome: MergeRequestOutcome | undefined;
	let requestSettled: Promise<void> | undefined;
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
const { renameSync, writeFileSync } = require('node:fs');
function publish(target, contents) {
  const staged = target + '.pending';
  writeFileSync(staged, contents, { flag: 'wx' });
  renameSync(staged, target);
}
publish(${JSON.stringify(pidPath)}, String(process.pid));
setTimeout(() => process.exit(0), 15000).unref();
process.stdin.on('end', () => {
  publish(${JSON.stringify(stdinEndedPath)}, 'stdin-ended');
  setInterval(() => {}, 1000);
});
process.stdin.resume();
`;
		writeFileSync(worker, source);
		chmodSync(worker, 0o755);
		process.env.YAMPDF_WORKER = worker;
		controller = new AbortController();
		pending = fetch(`${preview.url}/api/merge`, {
			method: 'POST',
			headers: { origin: preview.url, 'content-type': 'application/json', 'x-yampdf-expected-revision': '1' },
			body: JSON.stringify({ inputsBase64: [input] }),
			signal: controller.signal,
		});
		requestSettled = pending.then(
			(response) => { requestOutcome = { kind: 'response', response }; },
			(error: unknown) => { requestOutcome = { kind: 'error', error }; },
		);
		// Worker readiness includes request, spawn and stdin scheduling on hosted runners.
		const deadline = performance.now() + 10_000;
		await waitForWorkerMarker(pidPath, 'startup', deadline, () => requestOutcome);
		const pid = Number(readFileSync(pidPath, 'utf8'));
		expect(Number.isSafeInteger(pid) && pid > 0 && pid !== process.pid).toBe(true);
		await waitForWorkerMarker(stdinEndedPath, 'stdin-end', deadline, () => requestOutcome);
		expect(readFileSync(stdinEndedPath, 'utf8')).toBe('stdin-ended');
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
		controller?.abort();
		if (requestSettled) {
			let cleanupTimer: ReturnType<typeof setTimeout> | undefined;
			await Promise.race([
				requestSettled,
				new Promise<void>((resolve) => { cleanupTimer = setTimeout(resolve, 3000); }),
			]);
			if (cleanupTimer) clearTimeout(cleanupTimer);
		}
		if (previousWorker === undefined) delete process.env.YAMPDF_WORKER;
		else process.env.YAMPDF_WORKER = previousWorker;
		rmSync(directory, { recursive: true, force: true });
		preview.stop();
	}
}, 60_000);
