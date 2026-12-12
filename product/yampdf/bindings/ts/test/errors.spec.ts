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
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { callSplit, callWorker, YamPdfBindingError } from '../src/client.service.ts';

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
