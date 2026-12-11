import { afterEach, expect, test } from 'bun:test';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { callWorkerAsync } from '../src/client.service.ts';
import { repeat } from '../src/index.ts';

const previousWorker = process.env.YAMPDF_WORKER;
let temporaryDirectory: string;

afterEach(() => {
	if (previousWorker === undefined) delete process.env.YAMPDF_WORKER;
	else process.env.YAMPDF_WORKER = previousWorker;
	if (temporaryDirectory) rmSync(temporaryDirectory, { recursive: true, force: true });
});

test('repeat(data) preserves callback order while the worker reply is pending', async () => {
	temporaryDirectory = mkdtempSync(join(tmpdir(), 'yampdf-async-repeat-'));
	const worker = join(temporaryDirectory, 'delayed-worker.cjs');
	const started = join(temporaryDirectory, 'worker-started');
	const finished = join(temporaryDirectory, 'worker-finished');
	const requestPath = join(temporaryDirectory, 'request.jsonl');
	writeFileSync(worker, `#!/usr/bin/env node
const { writeFileSync } = require('node:fs');
let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => { input += chunk; });
process.stdin.on('end', () => {
  writeFileSync(${JSON.stringify(requestPath)}, input);
  writeFileSync(${JSON.stringify(started)}, 'started');
  setTimeout(() => {
  const payload = Buffer.from('%PDF-');
  const header = Buffer.from(JSON.stringify({ ok: true, kind: 'pdf', payloadLength: payload.length }));
  const length = Buffer.alloc(4);
  length.writeUInt32BE(header.length);
  writeFileSync(${JSON.stringify(finished)}, 'finished');
  process.stdout.write(Buffer.concat([length, header, payload]));
  }, 160);
});
`);
	chmodSync(worker, 0o755);
	process.env.YAMPDF_WORKER = worker;
	const order: string[] = [];
	let tickedDuringWorker = false;
	const heartbeat = setInterval(() => {
		if (existsSync(started) && !existsSync(finished)) tickedDuringWorker = true;
	}, 5);
	let pdf: Buffer | Promise<Buffer>;
	try {
		pdf = await repeat({ repeat: { data: [1, 2], template: async (item) => {
			order.push(`start-${item}`);
			if (item === 1) await new Promise((resolve) => setTimeout(resolve, 10));
			order.push(`end-${item}`);
			return { html: `<p>${item}</p>` };
		} } });
	} finally { clearInterval(heartbeat); }
	expect(order).toEqual(['start-1', 'end-1', 'start-2', 'end-2']);
	const request = JSON.parse(readFileSync(requestPath, 'utf8'));
	expect(request.documents.map((document: { html: string }) => document.html)).toEqual(['<p>1</p>', '<p>2</p>']);
	expect(tickedDuringWorker).toBe(true);
	expect(Buffer.isBuffer(pdf)).toBe(true);
	expect((pdf as Buffer).toString()).toBe('%PDF-');
}, 10000);

test('async worker timeout keeps the shared timeout diagnostic', async () => {
	temporaryDirectory = mkdtempSync(join(tmpdir(), 'yampdf-async-timeout-'));
	const worker = join(temporaryDirectory, 'sleeping-worker.cjs');
	writeFileSync(worker, '#!/usr/bin/env node\nsetTimeout(() => {}, 30000);\n');
	chmodSync(worker, 0o755);
	process.env.YAMPDF_WORKER = worker;
	const startedAt = Date.now();
	await expect(callWorkerAsync([{ operation: 'render' }], { timeoutMs: 40 })).rejects.toMatchObject({
		diagnostic: { code: 'RENDER_TIMEOUT', operation: 'worker' },
	});
	expect(Date.now() - startedAt).toBeLessThan(1000);
}, 10000);
