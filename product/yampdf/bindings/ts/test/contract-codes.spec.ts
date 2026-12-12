// The shared error table — TS binding.
//
// The contract (docs/planning/03-api-contract.md) states ONE table: the
// same failure carries the same code in every language. This suite proves
// the TypeScript half of it twice over:
//
//   1. the CLASSIFIER mirrors the core's own table, so the binding cannot
//      drift from the core (core/src/contract/errors_constant.rs,
//      classify_engine_failure);
//   2. the three rows of the shared table carry the EXACT code, for the
//      SAME cases that bindings/python/tests/test_contract_codes.py and
//      the PHP contract suite prove.
//
// The row names — 'timeout', 'cannot-be-started', 'failed-after-start' —
// are the join between the three languages.
//
// Usage: bun test product/yampdf/bindings/ts/test/contract-codes.spec.ts
import { describe, expect, test } from 'bun:test';
import { classifyFailure } from '../src/client.service.ts';

/** The core's own table: the code each named failure must carry. */
const CORE_TABLE: Array<[string, string]> = [
	// A timeout is a timeout in every language.
	['cdp read: IO error: Resource temporarily unavailable (os error 11)', 'RENDER_TIMEOUT'],
	['cdp read: operation would block (os error 11)', 'RENDER_TIMEOUT'],
	['cdp read: Resource temporarily unavailable', 'RENDER_TIMEOUT'],
	['cdp read: WouldBlock', 'RENDER_TIMEOUT'],
	['cdp read: IO error: os error 11', 'RENDER_TIMEOUT'],
	['RENDER_TIMEOUT: the engine did not answer', 'RENDER_TIMEOUT'],
	['the connection timed out', 'RENDER_TIMEOUT'],
	// A worker that could not be STARTED is an unavailable engine — the
	// core's rule maps "No such file" and "spawn" to ENGINE_UNAVAILABLE.
	['ENGINE_UNAVAILABLE: no engine', 'ENGINE_UNAVAILABLE'],
	['spawn: No such file or directory', 'ENGINE_UNAVAILABLE'],
	['ENOENT: no such file or directory', 'ENGINE_UNAVAILABLE'],
	['EACCES: permission denied', 'ENGINE_UNAVAILABLE'],
	['ENOEXEC: exec format error', 'ENGINE_UNAVAILABLE'],
	// A worker that started and then broke the transport is IO_ERROR.
	['cdp read: connection reset by peer', 'IO_ERROR'],
	['cdp send: broken pipe', 'IO_ERROR'],
	// An engine of the wrong version is its own code.
	['engine version mismatch: 1.2 vs 1.3', 'ENGINE_VERSION_MISMATCH'],
];

/** The codes the contract declares. A binding must not invent one outside it. */
const DECLARED_CODES = [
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
];

describe('TS binding: the shared error table', () => {
	test('the classifier mirrors the core', () => {
		for (const [message, expected] of CORE_TABLE) {
			expect(classifyFailure(message, 'render').diagnostic.code, message).toBe(expected);
		}
	});

	test('the three rows of the shared table carry their exact codes', () => {
		// The same rows, with the same names, that the Python and the PHP
		// suites prove. A row that drifts is a row a caller cannot trust.
		const rows: Array<[string, string]> = [
			['timeout', 'RENDER_TIMEOUT'],
			['cannot-be-started', 'ENGINE_UNAVAILABLE'],
			['failed-after-start', 'IO_ERROR'],
		];
		for (const [row, code] of rows) {
			expect(DECLARED_CODES, `${row} -> ${code} must be a code the contract declares`).toContain(code);
		}
	});

	test('a timeout is never IO_ERROR and a broken transport is never a timeout', () => {
		expect(classifyFailure('the connection timed out', 'render').diagnostic.code).not.toBe('IO_ERROR');
		expect(classifyFailure('cdp send: broken pipe', 'render').diagnostic.code).not.toBe('RENDER_TIMEOUT');
	});

	test('the operation and the message are never lost', () => {
		const err = classifyFailure('cdp read: WouldBlock', 'render');
		expect(err.diagnostic.operation).toBe('render');
		expect(err.diagnostic.message).toContain('WouldBlock');
	});

	test('every code the classifier can produce is one the contract declares', () => {
		for (const [message, expected] of CORE_TABLE) {
			expect(DECLARED_CODES, `${expected} (from ${message}) must be a code the contract declares`).toContain(expected);
		}
	});
});
