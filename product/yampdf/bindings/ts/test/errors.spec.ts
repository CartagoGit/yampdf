// The codes a caller may rely on — TS binding.
//
// The contract (docs/planning/03-api-contract.md) states ONE table: the
// same failure carries the same code in every language. This suite proves
// the TypeScript half of it against the REAL worker path — a real process
// that really sleeps, really cannot be started, really fails. Nothing is
// mocked, because a mocked spawn proves nothing about what a caller sees.
//
// The three rows below are the SAME rows, with the SAME names, that
// bindings/python/tests/test_contract_codes.py and the PHP contract suite
// prove. The names are the join: 'timeout', 'cannot-be-started' and
// 'failed-after-start' mean the same failure in all three languages.
//
// Usage: bun test product/yampdf/bindings/ts/test/errors.spec.ts
import { describe, expect, test } from 'bun:test';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { callSplit, callWorker, YamPdfBindingError } from '../src/client.service.ts';
import { arrangePages, compose, inspect, merge, mergeBytes, render, signPdf, signPdfBytes, split } from '../src/index.ts';

/**
 * The worker binary is resolved from YAMPDF_WORKER (the binding never
 * searches PATH). The proof points it at a REAL script, so the failure is
 * a real failure.
 *
 * The override is SCOPED: the rest of the suite must find the REAL worker
 * it built, so the previous value is restored after every proof.
 */
function withWorker<T>(worker: string, fn: () => T): T {
	const before = process.env.YAMPDF_WORKER;
	process.env.YAMPDF_WORKER = worker;
	try {
		return fn();
	} finally {
		if (before === undefined) delete process.env.YAMPDF_WORKER;
		else process.env.YAMPDF_WORKER = before;
	}
}

/** A worker that sleeps forever: the timeout is REAL, not simulated. */
function sleepingWorker(dir: string): string {
	const p = join(dir, 'sleeping-worker');
	writeFileSync(p, '#!/bin/sh\nsleep 30\n');
	chmodSync(p, 0o755);
	return p;
}

/** A worker that cannot be executed: the file is there, the bit is not. */
function unstartableWorker(dir: string): string {
	const p = join(dir, 'unstartable-worker');
	writeFileSync(p, '#!/bin/sh\nexit 0\n');
	chmodSync(p, 0o644);
	return p;
}

/** A worker that starts and then fails: the transport worked. */
function failingWorker(dir: string): string {
	const p = join(dir, 'failing-worker');
	writeFileSync(p, '#!/bin/sh\nexit 3\n');
	chmodSync(p, 0o755);
	return p;
}

/** The code of the diagnostic of the error the call raised. */
function codeOf(fn: () => unknown): string {
	try {
		fn();
	} catch (e) {
		return (e as YamPdfBindingError).diagnostic.code;
	}
	throw new Error('the call did not fail');
}

describe('TS binding: the shared table', () => {
	test('timeout -> RENDER_TIMEOUT', () => {
		const dir = mkdtempSync(join(tmpdir(), 'yampdf-timeout-'));
		const worker = sleepingWorker(dir);
		expect(
			codeOf(() => withWorker(worker, () => callWorker([{ operation: 'render' }], { timeoutMs: 300 }))),
			'timeout -> RENDER_TIMEOUT',
		).toBe('RENDER_TIMEOUT');
	}, 30000);

	test('cannot-be-started -> ENGINE_UNAVAILABLE', () => {
		// The worker is there but cannot be started. The core's own rule
		// maps a spawn failure to ENGINE_UNAVAILABLE, and TypeScript and
		// PHP already answered that way for this failure.
		const dir = mkdtempSync(join(tmpdir(), 'yampdf-unstartable-'));
		const worker = unstartableWorker(dir);
		expect(
			codeOf(() => withWorker(worker, () => callWorker([{ operation: 'render' }], { timeoutMs: 5000 }))),
			'cannot-be-started -> ENGINE_UNAVAILABLE',
		).toBe('ENGINE_UNAVAILABLE');
	}, 30000);

	test('failed-after-start -> IO_ERROR', () => {
		// The worker started and then refused: the transport worked and
		// the job failed. That is a broken transport, not an unavailable
		// engine and not a timeout.
		const dir = mkdtempSync(join(tmpdir(), 'yampdf-failing-'));
		const worker = failingWorker(dir);
		expect(
			codeOf(() => withWorker(worker, () => callWorker([{ operation: 'render' }], { timeoutMs: 5000 }))),
			'failed-after-start -> IO_ERROR',
		).toBe('IO_ERROR');
	}, 30000);

	test('the split path classifies the SAME failure the SAME way', () => {
		// The two paths used to disagree: callWorker checked the spawn
		// error and callSplit did not, so the same failure was reported
		// two ways. ONE classifier, so they cannot drift.
		const dir = mkdtempSync(join(tmpdir(), 'yampdf-timeout-'));
		const worker = sleepingWorker(dir);
		expect(
			codeOf(() => withWorker(worker, () => callSplit({ operation: 'split' }, 1, { timeoutMs: 300 }))),
			'the split path must classify a timeout the same way',
		).toBe('RENDER_TIMEOUT');
	}, 30000);
});

describe('TS binding: the diagnostic is never lost', () => {
	test('the operation and the message survive the classification', () => {
		const dir = mkdtempSync(join(tmpdir(), 'yampdf-timeout-'));
		const worker = sleepingWorker(dir);
		try {
			withWorker(worker, () => callWorker([{ operation: 'render' }], { timeoutMs: 300 }));
		} catch (e) {
			const err = e as YamPdfBindingError;
			expect(err.diagnostic.code).toBe('RENDER_TIMEOUT');
			expect(err.diagnostic.operation).toBe('worker');
			expect(err.diagnostic.message.length).toBeGreaterThan(0);
			return;
		}
		throw new Error('the call did not fail');
	}, 30000);
});

function workerFrame(header: object, payload: Buffer = Buffer.alloc(0)): Buffer {
	const encoded = Buffer.from(JSON.stringify({ ...header, payloadLength: payload.length }));
	const length = Buffer.alloc(4);
	length.writeUInt32BE(encoded.length);
	return Buffer.concat([length, encoded, payload]);
}

test('PDF-only operations enforce their worker result contract', () => {
	const dir = mkdtempSync(join(tmpdir(), 'yampdf-result-kind-'));
	try {
		const worker = join(dir, 'worker');
		writeFileSync(worker, '#!/bin/sh\ncat >/dev/null\ncat "$0.response"\n', { mode: 0o700 });
		const pdf = readFileSync(join(import.meta.dir, '../../../core/tests/fixtures/signatures/certification.pdf'));
		const inspection = { pages: 1, boxesMm: [{ w: 148, h: 210 }], encrypted: false };
		const jsonFrame = workerFrame({ ok: true, kind: 'json' }, Buffer.from(JSON.stringify(inspection)));
		const pdfFrame = workerFrame({ ok: true, kind: 'pdf' }, pdf);
		const emptyPdfFrame = workerFrame({ ok: true, kind: 'pdf' });
		const respond = (...frames: Buffer[]) => writeFileSync(`${worker}.response`, Buffer.concat(frames));
		const calls = [
			['render', () => render({ html: '<p>Example</p>' })],
			['merge', () => merge(['one.pdf'])],
			['merge', () => mergeBytes([pdf])],
			['arrangePages', () => arrangePages(['one.pdf'], [{ sourceIndex: 1, from: 1 }])],
			['compose', () => compose(['one.pdf'], 'A4')],
			['signPdf', () => signPdf('one.pdf', 'test')],
			['signPdf', () => signPdfBytes(pdf, 'test')],
		] as const;
		const expectDiagnostic = (call: () => unknown, code: string, operation: string, message?: string) => {
			try {
				call();
			} catch (error) {
				expect(error).toBeInstanceOf(YamPdfBindingError);
				expect((error as YamPdfBindingError).diagnostic).toMatchObject({
					code, operation, ...(message === undefined ? {} : { message }),
				});
				return;
			}
			throw new Error(`${operation} unexpectedly returned a successful result`);
		};

		withWorker(worker, () => {
			for (const [operation, call] of calls) {
				for (const frame of [jsonFrame, emptyPdfFrame]) {
					respond(frame);
					expectDiagnostic(call, 'IO_ERROR', operation);
				}
				respond(pdfFrame);
				expect(call()).toEqual(pdf);
			}

			const splitTwo = () => split('one.pdf', ['1', '2']);
			for (const frame of [jsonFrame, emptyPdfFrame]) {
				respond(pdfFrame, frame);
				expectDiagnostic(splitTwo, 'IO_ERROR', 'split');
			}
			respond(pdfFrame, pdfFrame);
			expect(splitTwo()).toEqual([pdf, pdf]);
			respond(pdfFrame);
			expectDiagnostic(splitTwo, 'IO_ERROR', 'worker');
			respond(jsonFrame);
			expect(inspect('one.pdf')).toEqual(inspection);
			const diagnostic = { code: 'PDF_INVALID', operation: 'merge', message: 'Fixture diagnostic' };
			respond(workerFrame({ ok: false, ...diagnostic }));
			expectDiagnostic(() => merge(['one.pdf']), diagnostic.code, diagnostic.operation, diagnostic.message);
		});
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

const nativeWorker = join(import.meta.dir, '../../../core/target/release/yampdf-worker');

test.skipIf(process.platform !== 'linux' || !existsSync(nativeWorker))('plain Node synchronous render and split reap only owned Linux workers', async () => {
	const dir = mkdtempSync(join(tmpdir(), 'yampdf-node-owner-'));
	const control = spawn('sleep', ['8'], { stdio: 'ignore' });
	const records: Array<{ pid: number; group: number; start: string; state: string }> = [];
	const identity = (stat: string) => {
		const fields = stat.slice(stat.lastIndexOf(') ') + 2).trim().split(/\s+/u);
		return { pid: Number.parseInt(stat, 10), state: fields[0]!, group: Number(fields[2]), start: fields[19]! };
	};
	const current = (pid: number) => {
		try { return identity(readFileSync(`/proc/${pid}/stat`, 'utf8')); }
		catch (error) {
			if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
			throw error;
		}
	};
	try {
		const dist = join(dir, 'dist');
		mkdirSync(dist);
		copyFileSync(join(import.meta.dir, '../package.json'), join(dir, 'package.json'));
		symlinkSync(nativeWorker, join(dir, 'yampdf-worker'));
		const entry = join(dir, 'probe.ts');
		writeFileSync(entry, `
			import { render, split, YamPdfBindingError } from ${JSON.stringify(join(import.meta.dir, '../src/index.ts'))};
			const started = performance.now();
			const timeoutMs = Number(process.argv[4]);
			try {
				if (process.argv[2] === 'split') split(process.argv[3], ['1'], { timeoutMs });
				else render({ html: '<main>' + 'x'.repeat(256 * 1024) + '</main>', size: 'A5' }, { timeoutMs });
				throw new Error('owned worker unexpectedly succeeded');
			} catch (error) {
				if (!(error instanceof YamPdfBindingError)) throw error;
				console.log(JSON.stringify({ ...error.diagnostic, elapsedMs: performance.now() - started }));
			}
		`);
		const bundle = await Bun.build({ entrypoints: [entry], outdir: dist, target: 'node', external: ['bun:ffi'] });
		if (!bundle.success) throw new Error(bundle.logs.map(String).join('\n'));
		const worker = join(dir, 'owned-worker');
		writeFileSync(worker, '#!/bin/sh\nsleep 8 &\nchild=$!\ncat "/proc/$$/stat" "/proc/$child/stat" > "$0.report"\nwait "$child"\n', { mode: 0o700 });
		const fixture = join(import.meta.dir, '../../../core/tests/fixtures/signatures/certification.pdf');
		const runNode = (operation: string, executable: string, timeout = 750) =>
			spawnSync(process.env.YAMPDF_NODE_RUNTIME ?? 'node', [join(dist, 'probe.js'), operation, fixture, String(timeout)], {
				encoding: 'utf8', timeout: 5_000,
				env: { ...process.env, YAMPDF_WORKER: executable },
			});
		const report = `${worker}.report`;
		for (const operation of ['render', 'split']) {
			rmSync(report, { force: true });
			const result = runNode(operation, worker);
			const started = existsSync(report) ? readFileSync(report, 'utf8').trim().split('\n').map(identity) : [];
			records.push(...started);
			expect(result.status, result.stderr).toBe(0);
			expect(JSON.parse(result.stdout)).toMatchObject({ code: 'RENDER_TIMEOUT', operation: 'worker' });
			expect(started).toHaveLength(2);
			expect(started.map(({ group }) => group)).toEqual([started[0]!.pid, started[0]!.pid]);
			const visible = (record: (typeof records)[number]) => {
				const observed = current(record.pid);
				return observed?.start === record.start && observed.state !== 'Z';
			};
			const deadline = performance.now() + 200;
			while (started.some(visible) && performance.now() < deadline) await Bun.sleep(5);
			expect(started.some(visible)).toBe(false);
			const controlIdentity = control.pid ? current(control.pid) : null;
			expect(controlIdentity).not.toBeNull();
			expect(controlIdentity?.state).not.toBe('Z');
		}
		for (const [executable, code] of [[unstartableWorker(dir), 'ENGINE_UNAVAILABLE'], [failingWorker(dir), 'IO_ERROR']] as const) {
			const result = runNode('render', executable);
			expect(result.status, result.stderr).toBe(0);
			expect(JSON.parse(result.stdout)).toMatchObject({ code, operation: 'worker' });
		}

		const helper = join(dir, 'yampdf-worker');
		rmSync(helper);
		writeFileSync(helper, '#!/bin/sh\ntrap "" TERM\nprintf started > "$0.probe"\nwhile :; do :; done\n', { mode: 0o700 });
		rmSync(report, { force: true });
		const hung = runNode('render', worker, 150);
		expect(hung.status, hung.stderr).toBe(0);
		const hungDiagnostic = JSON.parse(hung.stdout);
		expect(hungDiagnostic).toMatchObject({ code: 'RENDER_TIMEOUT', operation: 'worker' });
		expect(hungDiagnostic.elapsedMs).toBeLessThan(400);
		expect(existsSync(`${helper}.probe`)).toBe(true);
		expect(existsSync(report)).toBe(false);

		writeFileSync(helper, '#!/bin/sh\nsleep 0.25\n', { mode: 0o700 });
		const legacyWorker = join(dir, 'legacy-worker');
		writeFileSync(legacyWorker, '#!/bin/sh\nprintf started > "$0.report"\nexec sleep 3\n', { mode: 0o700 });
		const legacy = runNode('render', legacyWorker, 450);
		expect(legacy.status, legacy.stderr).toBe(0);
		const legacyDiagnostic = JSON.parse(legacy.stdout);
		expect(legacyDiagnostic).toMatchObject({ code: 'RENDER_TIMEOUT', operation: 'worker' });
		expect(legacyDiagnostic.elapsedMs).toBeLessThan(650);
		expect(existsSync(`${legacyWorker}.report`)).toBe(true);
	} finally {
		control.kill('SIGKILL');
		for (const record of records) {
			const observed = current(record.pid);
			if (observed?.start === record.start && observed.state !== 'Z') {
				try { process.kill(record.pid, 'SIGKILL'); }
				catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error; }
			}
		}
		rmSync(dir, { recursive: true, force: true });
	}
}, 15_000);
