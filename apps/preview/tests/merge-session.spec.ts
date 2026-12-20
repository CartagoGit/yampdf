import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { fileMergeManifest, FILE_MERGE_CONTENT_TYPE } from '../src/domain/file-merge-upload.model.ts';
import { callWorkerAsync } from '../../../product/yampdf/bindings/ts/src/client.service.ts';
import { mergeLocalFiles } from '../src/server/local-file-merge.service.ts';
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

for (const mode of ['inline', 'file'] as const) test(`cancelling an active merge worker preserves the previously published PDF (${mode})`, async () => {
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
		const file = new Blob([Buffer.from(input, 'base64')]);
		const cache = join(import.meta.dir, '../../../.cache/yampdf');
		const owned = () => existsSync(cache) ? readdirSync(cache).filter((entry) => entry.startsWith('yampdf-preview-merge-')).sort() : [];
		const before = owned();
		pending = fetch(`${preview.url}/api/merge`, {
			method: 'POST',
			headers: { origin: preview.url, 'content-type': mode === 'file' ? FILE_MERGE_CONTENT_TYPE : 'application/json', 'x-yampdf-expected-revision': '1' },
			body: mode === 'file' ? new Blob([fileMergeManifest([file]), file]) : JSON.stringify({ inputsBase64: [input] }),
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
		const cleanupDeadline = performance.now() + 3000;
		while (owned().length !== before.length && performance.now() < cleanupDeadline) await Bun.sleep(10);
		expect(owned()).toEqual(before);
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

test('file merge streams a large ordered batch and preserves the previous publication on failure', async () => {
	const preview = await createPreviewServer({ port: 0 });
	const root = join(import.meta.dir, '../../../.cache/yampdf');
	const previousFiles = pdfFilesUnder(root);
	const files = Array.from({ length: 67 }, (_, index) => new Blob([Buffer.from(onePagePdf(index % 2 === 0 ? 400 : 612), 'base64')]));
	const body = (inputs: readonly Blob[]) => new Blob([fileMergeManifest(inputs), ...inputs]);
	const request = (revision: number, blob: Blob, origin = preview.url) => fetch(`${preview.url}/api/merge`, {
		method: 'POST', headers: { origin, 'content-type': FILE_MERGE_CONTENT_TYPE, 'x-yampdf-expected-revision': String(revision) }, body: blob,
	});
	try {
		const response = await request(0, body(files));
		expect(response.status).toBe(200);
		const receipt = await response.json();
		expect(receipt).toMatchObject({ revision: 1, sourceKind: 'merge', pdfTransport: 'range', info: { pages: 67, boxesMm: [] },
			generation: { finalPageCount: 67, mergeInputCount: 67, sourceRenderCount: 0, workerSha256: expect.stringMatching(/^[a-f0-9]{64}$/) } });
		const pdfUrl = new URL(receipt.pdfUrl, preview.url);
		const pdf = Buffer.from(await (await fetch(pdfUrl)).arrayBuffer());
		expect(receipt.generation.byteLength).toBe(pdf.length);
		expect(receipt.generation.pdfSha256).toBe(createHash('sha256').update(pdf).digest('hex'));
		const [inspection] = await callWorkerAsync([{ contractVersion: 0, operation: 'inspect', bytesBase64: pdf.toString('base64') }]);
		expect((inspection as { boxesMm: { w: number }[] }).boxesMm.map(({ w }) => w))
			.toEqual(files.map((_, index) => index % 2 === 0 ? 141.111 : 215.9));
		const session = await fetch(`${preview.url}/api/session`).then((res) => res.json());
		expect(session).toMatchObject({ revision: 1, sourceKind: 'merge', pdfTransport: 'range', job: null });
		expect(session.info).toEqual({ pages: 67, boxesMm: [], encrypted: false });
		expect(session.generation).toEqual(receipt.generation);
		const range = await fetch(pdfUrl, { headers: { range: 'bytes=10-23' } });
		expect(range.status).toBe(206);
		expect(Buffer.from(await range.arrayBuffer())).toEqual(pdf.subarray(10, 24));
		const head = await fetch(pdfUrl, { method: 'HEAD' });
		expect(head.headers.get('etag')).toBe(`"${receipt.generation.pdfSha256}"`);
		expect(head.headers.get('content-length')).toBe(String(pdf.length));
		const oversized = new Uint8Array(8);
		new DataView(oversized.buffer).setUint32(0, 1);
		new DataView(oversized.buffer).setUint32(4, 0xffffffff);
		for (const [result, code] of [
			[await request(0, body(files)), 'STALE_RENDER'],
			[await request(1, new Blob([oversized])), 'INVALID_INPUT'],
			[await request(1, body([files[0]!, new Blob(['invalid PDF'])])), 'PDF_INVALID'],
			[await request(1, new Blob([body([files[0]!]), 'extra'])), 'INVALID_INPUT'],
			[await request(1, body(files), 'https://example.invalid'), 'INVALID_ORIGIN'],
		] as const) {
			expect(result.ok).toBe(false);
			expect(await result.json()).toMatchObject({ code });
		}
		expect(await fetch(`${preview.url}/api/session`).then((res) => res.json())).toEqual(session);
		expect(pdfFilesUnder(root)).toHaveLength(previousFiles.length + 1);
	} finally { preview.stop(); }
	for (let attempt = 0; attempt < 100 && pdfFilesUnder(root).length !== previousFiles.length; attempt++) await Bun.sleep(20);
	expect(pdfFilesUnder(root)).toEqual(previousFiles);
}, 60_000);

test('interrupted local file staging releases private files on every attempt', async () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-file-merge-abort-'));
	try {
		for (let attempt = 0; attempt < 3; attempt++) {
			const controller = new AbortController();
			let sent = false;
			const stream = new ReadableStream<Uint8Array>({
				async pull(out) {
					if (!sent) { sent = true; out.enqueue(fileMergeManifest([{ size: 20 }])); return; }
					await Bun.sleep(10);
					controller.abort(new Error('cancel upload'));
				},
			});
			const pending = mergeLocalFiles(new Request('http://127.0.0.1/api/merge', { method: 'POST', body: stream }), controller.signal, root,
				() => { throw new Error('incomplete upload reached worker'); });
			await expect(pending).rejects.toThrow('cancel upload');
			expect(readdirSync(root)).toEqual([]);
		}
	} finally { rmSync(root, { recursive: true, force: true }); }
}, 30_000);

test('mixed-size local staging drains bounded writes in order before worker admission', async () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-file-merge-mixed-'));
	try {
		const inputs = Array.from({ length: 70 }, (_, index) => Buffer.alloc(index === 34 ? 256 * 1024 : 173, index));
		const manifest = fileMergeManifest(inputs.map((data) => ({ size: data.length })));
		const framed = Buffer.concat([manifest, ...inputs]);
		let offset = 0;
		const stream = new ReadableStream<Uint8Array>({
			pull(out) {
				if (offset === framed.length) { out.close(); return; }
				const end = Math.min(offset + 701, framed.length);
				out.enqueue(framed.subarray(offset, end));
				offset = end;
			},
		});
		const staged = new Error('test stops after checking staged bytes');
		await expect(mergeLocalFiles(new Request('http://127.0.0.1/api/merge', { method: 'POST', body: stream }),
			new AbortController().signal, root, () => {
				const directory = join(root, readdirSync(root)[0]!, 'inputs');
				expect(readdirSync(directory)).toHaveLength(inputs.length);
				for (const [index, bytes] of inputs.entries()) expect(readFileSync(join(directory, `${index}.pdf`))).toEqual(bytes);
				throw staged;
			})).rejects.toBe(staged);
		expect(readdirSync(root)).toEqual([]);
	} finally { rmSync(root, { recursive: true, force: true }); }
});

test('exclusive small-file staging failure cancels a stalled upload and drains writes before cleanup', async () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-file-merge-write-failure-'));
	try {
		for (let attempt = 0; attempt < 3; attempt++) {
			const inputs = Array.from({ length: 48 }, (_, index) => Buffer.alloc(173, index));
			let cancelled = false;
			let pulls = 0;
			const stream = new ReadableStream<Uint8Array>({
				pull(out) {
					if (pulls++ === 0) {
						out.enqueue(fileMergeManifest(inputs.map((data) => ({ size: data.length }))));
					} else if (pulls === 2) {
						const directory = join(root, readdirSync(root)[0]!, 'inputs');
						writeFileSync(join(directory, '9.pdf'), 'exclusive-write collision');
						out.enqueue(Buffer.concat(inputs.slice(0, 20)));
					}
				},
				cancel() { cancelled = true; },
			}, { highWaterMark: 0 });
			await expect(mergeLocalFiles(new Request('http://127.0.0.1/api/merge', { method: 'POST', body: stream }),
				AbortSignal.timeout(3000), root, () => { throw new Error('failed upload reached worker'); }))
				.rejects.toMatchObject({ code: 'EEXIST' });
			expect(cancelled).toBe(true);
			expect(readdirSync(root)).toEqual([]);
		}
	} finally { rmSync(root, { recursive: true, force: true }); }
}, 15_000);

test('cancellation while small-file writes are pending releases the entire staging lease', async () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-file-merge-pending-abort-'));
	try {
		for (let attempt = 0; attempt < 3; attempt++) {
			const controller = new AbortController();
			const inputs = Array.from({ length: 48 }, (_, index) => Buffer.alloc(173, index));
			let pulls = 0;
			const stream = new ReadableStream<Uint8Array>({
				pull(out) {
					if (pulls++ === 0) {
						out.enqueue(fileMergeManifest(inputs.map((data) => ({ size: data.length }))));
					} else if (pulls === 2) {
						out.enqueue(Buffer.concat(inputs.slice(0, 20)));
					} else {
						controller.abort(new Error('cancel during small-file staging'));
					}
				},
			}, { highWaterMark: 0 });
			await expect(mergeLocalFiles(new Request('http://127.0.0.1/api/merge', { method: 'POST', body: stream }),
				controller.signal, root, () => { throw new Error('cancelled upload reached worker'); }))
				.rejects.toThrow('cancel during small-file staging');
			expect(readdirSync(root)).toEqual([]);
		}
	} finally { rmSync(root, { recursive: true, force: true }); }
}, 15_000);

test('stale revision immediately after staging never invokes the native worker and deletes inputs', async () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-file-merge-stale-'));
	try {
		const file = new Blob([Buffer.from(onePagePdf(400), 'base64')]);
		const body = new Blob([fileMergeManifest([file]), file]);
		const stale = new Error('stale revision at staging boundary');
		let checked = false;
		await expect(mergeLocalFiles(new Request('http://127.0.0.1/api/merge', { method: 'POST', body }), new AbortController().signal, root,
			() => { checked = true; throw stale; })).rejects.toBe(stale);
		expect(checked).toBe(true);
		expect(readdirSync(root)).toEqual([]);
	} finally { rmSync(root, { recursive: true, force: true }); }
});

test('stopping Preview cancels an uncompleted file upload and removes its staging directory', async () => {
	const preview = await createPreviewServer({ port: 0 });
	const root = join(import.meta.dir, '../../../.cache/yampdf');
	const staged = () => existsSync(root) ? readdirSync(root).filter((entry) => entry.startsWith('yampdf-preview-merge-')).sort() : [];
	const baseline = staged();
	const controller = new AbortController();
	const source = new ReadableStream<Uint8Array>({
		start(out) {
			out.enqueue(fileMergeManifest([{ size: 1024 * 1024 }]));
			out.enqueue(new Uint8Array(32));
		},
	});
	const pending = fetch(`${preview.url}/api/merge`, {
		method: 'POST', headers: { origin: preview.url, 'content-type': FILE_MERGE_CONTENT_TYPE, 'x-yampdf-expected-revision': '0' },
		body: source, signal: controller.signal,
	}).then((response) => response.status, () => 0);
	try {
		const deadline = performance.now() + 5000;
		while (staged().length === baseline.length && performance.now() < deadline) await Bun.sleep(10);
		expect(staged().length).toBe(baseline.length + 1);
		preview.stop();
		const cleanupDeadline = performance.now() + 3000;
		while (staged().length !== baseline.length && performance.now() < cleanupDeadline) await Bun.sleep(10);
		expect(staged()).toEqual(baseline);
	} finally {
		controller.abort();
		preview.stop();
		await pending;
	}
}, 15_000);
