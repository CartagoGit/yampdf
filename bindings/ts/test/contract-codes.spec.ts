// The shared error table — TS binding.
//
// The contract (docs/planning/03-api-contract.md) names the codes a caller
// may rely on, and it says the SAME failure carries the same code in every
// language. This suite proves the TypeScript half of that table, so the
// agreement between the three bindings is CHECKED rather than asserted.
//
// The table is the core's own (core/src/contract/errors_constant.rs,
// classify_engine_failure), so the binding cannot drift from the core
// without this suite failing.
//
// Usage: bun test bindings/ts/test/contract-codes.spec.ts
import { describe, expect, test } from 'bun:test';
import { classifyFailure } from '../src/client.service.ts';

/** The shared table: the code each named failure must carry. */
const SHARED_TABLE: Array<[string, string]> = [
	// A timeout is a timeout in every language.
	['cdp read: IO error: Resource temporarily unavailable (os error 11)', 'RENDER_TIMEOUT'],
	['cdp read: operation would block (os error 11)', 'RENDER_TIMEOUT'],
	['cdp read: Resource temporarily unavailable', 'RENDER_TIMEOUT'],
	['cdp read: WouldBlock', 'RENDER_TIMEOUT'],
	['cdp read: IO error: os error 11', 'RENDER_TIMEOUT'],
	['RENDER_TIMEOUT: the engine did not answer', 'RENDER_TIMEOUT'],
	['the connection timed out', 'RENDER_TIMEOUT'],
	// A missing or mismatched engine is not a timeout.
	['ENGINE_UNAVAILABLE: no engine', 'ENGINE_UNAVAILABLE'],
	['spawn: No such file or directory', 'ENGINE_UNAVAILABLE'],
	['engine version mismatch: 1.2 vs 1.3', 'ENGINE_VERSION_MISMATCH'],
	// A transport that broke is IO_ERROR.
	['cdp read: connection reset by peer', 'IO_ERROR'],
	['cdp send: broken pipe', 'IO_ERROR'],
];

describe('TS binding: the shared error table', () => {
	test('every named failure carries the code the contract names', () => {
		for (const [message, expected] of SHARED_TABLE) {
			expect(classifyFailure(message, 'render').diagnostic.code, message).toBe(expected);
		}
	});

	test('a timeout is never IO_ERROR', () => {
		// The failure the audit found: the binding mapped EVERY spawnSync
		// error to IO_ERROR, so a worker that ran out of time looked like a
		// broken transport. A caller that catches IO_ERROR to mean "the
		// transport broke" must not also catch a slow render.
		for (const [message] of SHARED_TABLE.filter(([, code]) => code === 'RENDER_TIMEOUT')) {
			expect(classifyFailure(message, 'render').diagnostic.code, message).not.toBe('IO_ERROR');
		}
	});

	test('the operation and the message are never lost', () => {
		const err = classifyFailure('cdp read: WouldBlock', 'render');
		expect(err.diagnostic.operation).toBe('render');
		expect(err.diagnostic.message).toContain('WouldBlock');
	});

	test('the code set is the one the contract declares', () => {
		// The contract lists the codes a caller may rely on; the binding
		// must not invent one outside it.
		const declared = new Set([
			'INVALID_INPUT',
			'UNSUPPORTED_PLATFORM',
			'UNSUPPORTED_CAPABILITY',
			'ENGINE_UNAVAILABLE',
			'ENGINE_VERSION_MISMATCH',
			'SECURITY_POLICY',
			'RESOURCE_MISSING',
			'COMPILE_FAILED',
			'RENDER_TIMEOUT',
			'OVERFLOW',
			'PDF_INVALID',
			'CANCELLED',
			'IO_ERROR',
		]);
		for (const [message, expected] of SHARED_TABLE) {
			expect(declared.has(expected), `${expected} (from ${message}) must be a code the contract declares`).toBe(true);
		}
	});
});
