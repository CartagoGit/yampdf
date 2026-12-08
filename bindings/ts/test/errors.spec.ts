// The codes a caller may rely on — TS binding.
//
// The binding is where the core's classification used to be LOST: every
// spawnSync error became IO_ERROR, so a worker that ran out of time was
// reported as a broken transport. The core has always said otherwise
// (core/src/transport/errors_constant.rs): a socket that had nothing to
// read until its timeout is a TIMEOUT, not a broken pipe.
//
// The proofs here are against the REAL worker path: a real process that
// really sleeps, really times out, and really fails to start. Nothing is
// mocked, because a mocked spawn proves nothing about what a caller sees.
//
// Usage: bun test bindings/ts/test/errors.spec.ts
import { describe, expect, test } from 'bun:test';
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { classifyFailure, callSplit, callWorker, YamPdfBindingError } from '../src/client.service.ts';

/**
 * The worker binary is resolved from YAMPDF_WORKER (the binding never
 * searches PATH). The proof points it at a REAL script, so the timeout is
 * a real timeout and the spawn failure is a real spawn failure.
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

/** A worker that fails the moment it starts: the spawn fails for real. */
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

describe('TS binding: a timeout is a timeout', () => {
        test('a worker that runs out of time carries RENDER_TIMEOUT, not IO_ERROR', () => {
                const dir = mkdtempSync(join(tmpdir(), 'yampdf-timeout-'));
                const worker = sleepingWorker(dir);
                const opts = { timeoutMs: 300 };
                expect(
                        codeOf(() => withWorker(worker, () => callWorker([{ operation: 'render' }], opts))),
                        'a worker that ran out of time is RENDER_TIMEOUT',
                ).toBe('RENDER_TIMEOUT');
        }, 30000);

        test('the split path classifies the SAME failure the SAME way', () => {
                // The two paths used to disagree: callWorker checked the
                // spawn error and callSplit did not, so the same failure was
                // reported two ways. ONE classifier, so they cannot drift.
                const dir = mkdtempSync(join(tmpdir(), 'yampdf-timeout-'));
                const worker = sleepingWorker(dir);
                const opts = { timeoutMs: 300 };
                expect(
                        codeOf(() => withWorker(worker, () => callSplit({ operation: 'split' }, 1, opts))),
                        'the split path must classify a timeout the same way',
                ).toBe('RENDER_TIMEOUT');
        }, 30000);
});

describe('TS binding: a missing engine is not a timeout', () => {
        test('a worker whose binary cannot be found carries ENGINE_UNAVAILABLE', () => {
                // The script EXISTS, so the binding does use it — but the
                // binary it names does not, so the spawn itself fails with
                // ENOENT. That is an engine that is unavailable, and the
                // code must say so instead of the generic IO_ERROR.
                const dir = mkdtempSync(join(tmpdir(), 'yampdf-missing-'));
                const p = join(dir, 'worker-without-an-interpreter');
                writeFileSync(p, '#!/nonexistent/interpreter\nexit 0\n');
                chmodSync(p, 0o755);
                expect(
                        codeOf(() => withWorker(p, () => callWorker([{ operation: 'render' }], { timeoutMs: 5000 }))),
                        'a worker whose binary is missing is ENGINE_UNAVAILABLE',
                ).toBe('ENGINE_UNAVAILABLE');
        }, 30000);

        test('a spawn that fails for another reason is still IO_ERROR', () => {
                // The binary is PRESENT but cannot be executed: the spawn
                // fails with a permission error. That is a transport
                // failure, NOT a missing engine and NOT a timeout — so the
                // classifier must not stretch ENGINE_UNAVAILABLE to cover
                // everything that goes wrong at the spawn.
                const dir = mkdtempSync(join(tmpdir(), 'yampdf-missing-'));
                const p = join(dir, 'not-executable');
                writeFileSync(p, '#!/bin/sh\nexit 0\n');
                chmodSync(p, 0o644);
                expect(
                        codeOf(() => withWorker(p, () => callWorker([{ operation: 'render' }], { timeoutMs: 5000 }))),
                        'a permission error is a transport failure',
                ).toBe('IO_ERROR');
        }, 30000);
});

describe('TS binding: the classifier mirrors the core', () => {
        test('the core\'s own cases carry the core\'s own codes', () => {
                // The same table core/tests/errors_classification_spec.rs
                // proves, so the two layers cannot drift apart.
                const cases: Array<[string, string]> = [
                        ['cdp read: IO error: Resource temporarily unavailable (os error 11)', 'RENDER_TIMEOUT'],
                        ['cdp read: operation would block (os error 11)', 'RENDER_TIMEOUT'],
                        ['cdp read: Resource temporarily unavailable', 'RENDER_TIMEOUT'],
                        ['cdp read: WouldBlock', 'RENDER_TIMEOUT'],
                        ['cdp read: IO error: os error 11', 'RENDER_TIMEOUT'],
                        ['RENDER_TIMEOUT: the engine did not answer', 'RENDER_TIMEOUT'],
                        ['the connection timed out', 'RENDER_TIMEOUT'],
                        ['ENGINE_UNAVAILABLE: no engine', 'ENGINE_UNAVAILABLE'],
                        ['spawn: No such file or directory', 'ENGINE_UNAVAILABLE'],
                        ['engine version mismatch: 1.2 vs 1.3', 'ENGINE_VERSION_MISMATCH'],
                        ['cdp read: connection reset by peer', 'IO_ERROR'],
                        ['cdp send: broken pipe', 'IO_ERROR'],
                ];
                for (const [message, expected] of cases) {
                        expect(classifyFailure(message, 'render').diagnostic.code, message).toBe(expected);
                }
        });

        test('the message is kept, never swallowed', () => {
                const err = classifyFailure('cdp read: WouldBlock', 'render');
                expect(err.diagnostic.message).toContain('WouldBlock');
                expect(err.diagnostic.operation).toBe('render');
        });
});
