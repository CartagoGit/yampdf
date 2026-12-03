import { describe, expect, test } from 'bun:test';
import { validateJob, lengthToMm, formatToMm, JOB_SCHEMA, CONTRACT_VERSION, ERROR_CODES, YamPdfError, isErrorCode, classifyEngineFailure } from './index.ts';

const base = { contractVersion: CONTRACT_VERSION, operation: 'render', html: '<h1>x</h1>' };

describe('contract v0 schema', () => {
	test('schema is versioned and provisional', () => {
		expect(JOB_SCHEMA.$id).toContain('/v0.json');
		expect(JOB_SCHEMA.title).toContain('provisional');
	});
});

describe('validateJob accept', () => {
	test('minimal render html', () => {
		expect(validateJob(base).operation).toBe('render');
	});
	test('render htmlFile + styles + size + margin', () => {
		const j = validateJob({ ...base, html: undefined, htmlFile: '/tmp/x.html', styles: [{ type: 'scss', file: 'a.scss' }, { type: 'css', content: 'body{}' }], size: ['100mm', '50mm'], margin: '0mm' });
		expect(j.operation).toBe('render');
	});
	test('named formats and css size', () => {
		for (const size of ['A4', 'A3', 'A5', 'Letter', 'Legal', 'css']) {
			expect(validateJob({ ...base, size }).operation).toBe('render');
		}
	});
	test('renderBatch validates each document', () => {
		const j = validateJob({ contractVersion: 0, operation: 'renderBatch', documents: [base, { ...base, htmlFile: '/tmp/y.html', html: undefined }] });
		expect(j.operation).toBe('renderBatch');
	});
});

describe('validateJob reject (stable INVALID_INPUT)', () => {
	const bad: [string, unknown][] = [
		['not an object', 42],
		['wrong contract version', { ...base, contractVersion: 1 }],
		['unsupported operation', { ...base, operation: 'compose' }],
		['html and htmlFile both', { ...base, htmlFile: '/x' }],
		['neither html nor htmlFile', { contractVersion: 0, operation: 'render' }],
		['style with content and file', { ...base, styles: [{ type: 'css', content: 'a', file: 'b' }] }],
		['style bad type', { ...base, styles: [{ type: 'less', content: 'a' }] }],
		['size bad unit', { ...base, size: ['100px', '50mm'] }],
		['size one element', { ...base, size: ['100mm'] }],
		['margin bad', { ...base, margin: '3' }],
		['js not boolean', { ...base, js: 'yes' }],
		['recycleEvery zero', { ...base, recycleEvery: 0 }],
		['batch empty', { contractVersion: 0, operation: 'renderBatch', documents: [] }],
		['batch bad document', { contractVersion: 0, operation: 'renderBatch', documents: [{ contractVersion: 0, operation: 'render' }] }],
	];
	for (const [name, input] of bad) {
		test(name, () => {
			try {
				validateJob(input);
				throw new Error('should have thrown');
			} catch (e) {
				expect(e).toBeInstanceOf(YamPdfError);
				expect((e as YamPdfError).diagnostic.code).toBe('INVALID_INPUT');
				expect((e as YamPdfError).diagnostic.contractVersion).toBe(0);
			}
		});
	}
});

describe('units and formats', () => {
	test('lengthToMm conversions', () => {
		expect(lengthToMm('100mm')).toBe(100);
		expect(lengthToMm('10cm')).toBe(100);
		expect(lengthToMm('1in')).toBe(25.4);
		expect(lengthToMm('72pt')).toBeCloseTo(25.4, 6);
	});
	test('formatToMm', () => {
		expect(formatToMm('A4')).toEqual([210, 297]);
		expect(formatToMm('css')).toBeNull();
	});
});

describe('stable errors', () => {
	test('all 13 codes from the contract doc exist', () => {
		expect(ERROR_CODES.length).toBe(13);
		for (const c of ['INVALID_INPUT', 'UNSUPPORTED_PLATFORM', 'UNSUPPORTED_CAPABILITY', 'ENGINE_UNAVAILABLE', 'ENGINE_VERSION_MISMATCH', 'SECURITY_POLICY', 'RESOURCE_MISSING', 'COMPILE_FAILED', 'RENDER_TIMEOUT', 'OVERFLOW', 'PDF_INVALID', 'CANCELLED', 'IO_ERROR']) {
			expect(isErrorCode(c)).toBe(true);
		}
		expect(isErrorCode('MADE_UP')).toBe(false);
	});
	test('classifyEngineFailure maps without silent fallback', () => {
		expect(classifyEngineFailure('RENDER_TIMEOUT: load', 'render').diagnostic.code).toBe('RENDER_TIMEOUT');
		expect(classifyEngineFailure('RESOURCE_MISSING: htmlPath', 'render').diagnostic.code).toBe('RESOURCE_MISSING');
		expect(classifyEngineFailure('boom', 'render').diagnostic.code).toBe('ENGINE_UNAVAILABLE');
	});
});