import { afterEach, expect, test } from 'bun:test';
import { EventEmitter } from 'node:events';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { callWorkerAsync } from '../src/client.service.ts';
import { repeat } from '../src/index.ts';

const previousWorker = process.env.YAMPDF_WORKER;
let temporaryDirectory: string;

afterEach(() => {
	if (previousWorker === undefined) delete process.env.YAMPDF_WORKER;
	else process.env.YAMPDF_WORKER = previousWorker;
	if (temporaryDirectory) rmSync(temporaryDirectory, { recursive: true, force: true });
});

async function waitForMarker(path: string, deadline: number): Promise<void> {
	while (!existsSync(path)) {
		if (Date.now() >= deadline) throw new Error(`Worker marker did not appear: ${path}`);
		await new Promise((resolve) => setTimeout(resolve, 5));
	}
}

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
	const styles: [{ type: 'css'; content: string }] = [{ type: 'css', content: '' }];
	const document = { html: '', styles };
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
			document.html = `<p>${item}</p>`;
			document.styles[0].content = `/* row ${item} */`;
			return document;
		} } });
	} finally { clearInterval(heartbeat); }
	expect(order).toEqual(['start-1', 'end-1', 'start-2', 'end-2']);
	const request = JSON.parse(readFileSync(requestPath, 'utf8'));
	expect(request.documents.map((row: typeof document) => [row.html, row.styles[0].content])).toEqual([
		['<p>1</p>', '/* row 1 */'],
		['<p>2</p>', '/* row 2 */'],
	]);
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

test('async worker cancellation avoids pre-aborted spawn and waits for active child exit', async () => {
	temporaryDirectory = mkdtempSync(join(tmpdir(), 'yampdf-async-cancel-'));
	const worker = join(temporaryDirectory, 'owned-worker.cjs');
	const pidPath = join(temporaryDirectory, 'worker.pid');
	const stagedPidPath = join(temporaryDirectory, 'worker.pid.pending');
	const publishPath = join(temporaryDirectory, 'publish-pid');
	writeFileSync(worker, `#!/usr/bin/env node
const { existsSync, renameSync, writeFileSync } = require('node:fs');
process.stdin.resume();
process.stdin.on('end', () => {
  const stagedPidPath = ${JSON.stringify(stagedPidPath)};
  writeFileSync(stagedPidPath, '');
  const publish = setInterval(() => {
    if (!existsSync(${JSON.stringify(publishPath)})) return;
    clearInterval(publish);
    writeFileSync(stagedPidPath, String(process.pid));
    renameSync(stagedPidPath, ${JSON.stringify(pidPath)});
  }, 5);
  setInterval(() => {}, 1000);
});
`);
	chmodSync(worker, 0o755);
	process.env.YAMPDF_WORKER = worker;
	const preAborted = new AbortController();
	preAborted.abort();
	const unexpectedSpawn = () => { throw new Error('Pre-aborted work must not spawn a worker'); };
	await expect(callWorkerAsync([{ operation: 'merge' }], { signal: preAborted.signal }, 1, undefined, unexpectedSpawn))
		.rejects.toHaveProperty('name', 'AbortError');

	const active = new AbortController();
	const pending = callWorkerAsync([{ operation: 'merge' }], { signal: active.signal });
	const settled = pending.then(() => undefined, () => undefined);
	try {
		const deadline = Date.now() + 2000;
		await waitForMarker(stagedPidPath, deadline);
		expect(readFileSync(stagedPidPath, 'utf8')).toBe('');
		expect(existsSync(pidPath)).toBe(false);
		writeFileSync(publishPath, '');
		await waitForMarker(pidPath, deadline);
		const pid = Number(readFileSync(pidPath, 'utf8'));
		expect(Number.isSafeInteger(pid) && pid > 0 && pid !== process.pid).toBe(true);
		active.abort();
		await expect(pending).rejects.toHaveProperty('name', 'AbortError');
		expect(() => process.kill(pid, 0)).toThrow();
	} finally {
		active.abort();
		await settled;
	}
}, 10000);

test('a timed-out worker retains ownership after kill errors until close', async () => {
	process.env.YAMPDF_WORKER = process.execPath;
	let killAttempts = 0;
	const child = Object.assign(new EventEmitter(), {
		stdin: new PassThrough(),
		stdout: new PassThrough(),
		stderr: new PassThrough(),
		kill: (_signal: string) => {
			const attempt = ++killAttempts;
			queueMicrotask(() => {
				child.emit('error', Object.assign(new Error('simulated kill failure'), { code: 'EPERM' }));
				if (attempt === 1) resolveFirstKillError();
				else resolveSecondKillError();
			});
			return false;
		},
	});
	let resolveFirstKillError: () => void = () => {};
	const firstKillError = new Promise<void>((resolve) => { resolveFirstKillError = resolve; });
	let resolveSecondKillError: () => void = () => {};
	const secondKillError = new Promise<void>((resolve) => { resolveSecondKillError = resolve; });
	let resolveSpawn: () => void = () => {};
	const spawned = new Promise<void>((resolve) => { resolveSpawn = resolve; });
	const spawnWorker = (() => {
		queueMicrotask(() => { child.emit('spawn'); resolveSpawn(); });
		return child;
	}) as unknown as typeof import('node:child_process').spawn;
	const pending = callWorkerAsync([{ operation: 'merge' }], { timeoutMs: 20 }, 1, undefined, spawnWorker);
	let settled = false;
	void pending.then(() => { settled = true; }, () => { settled = true; });
	await spawned;
	await firstKillError;
	await Promise.resolve();
	expect(settled).toBe(false);
	await secondKillError;
	expect(killAttempts).toBe(2);
	expect(settled).toBe(false);
	child.emit('close', null, 'SIGKILL');
	await expect(pending).rejects.toMatchObject({ diagnostic: { code: 'RENDER_TIMEOUT', operation: 'worker' } });
	expect(settled).toBe(true);
}, 10000);
