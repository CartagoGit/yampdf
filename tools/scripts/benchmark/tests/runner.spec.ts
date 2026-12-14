import { expect, test } from 'bun:test';
import { pdfPageFixture, parseQpdfPageEvidence, smokeWorkload, verifyOutputEvidence } from '../benchmark.service.ts';

function qpdfFixtureJson(order = Array.from({ length: 10 }, (_, index) => index)) {
	const objectTable: Record<string, unknown> = {};
	const pages = order.map((index) => {
		const pageRef = `${index * 2 + 3} 0 R`;
		const streamRef = `${index * 2 + 4} 0 R`;
		objectTable[`obj:${pageRef}`] = { value: {
			'/Type': '/Page', '/MediaBox': [0, 0, 100 + index * 7, 150 + index * 11], '/Contents': streamRef,
		} };
		const marker = `YAMPDF_BENCH_PAGE_${String(index + 1).padStart(2, '0')}`;
		objectTable[`obj:${streamRef}`] = { stream: { data: Buffer.from(`BT (${marker}) Tj ET`).toString('base64'), dict: {} } };
		return { object: pageRef, pageposfrom1: order.indexOf(index) + 1 };
	});
	return JSON.stringify({ pages, qpdf: [{}, objectTable] });
}

test('benchmark contract declares the exact bounded merge workload', () => {
	expect(smokeWorkload).toMatchObject({
		id: 'merge-10-ordered-file', operation: 'mergeFiles',
		profile: { input: 'file', boundary: 'cold-process', concurrency: 1 },
		corpus: { sourceCount: 10, uniqueSources: true },
		semantics: { oracles: ['page-geometry', 'page-order', 'text'], outputPageCount: 10 },
	});
});

test('synthetic PDF inputs are deterministic, bounded, and distinguish page order by geometry and text', () => {
	const pages = Array.from({ length: 10 }, (_, index) => pdfPageFixture(index));
	expect(Buffer.compare(Buffer.from(pages[0]!), Buffer.from(pdfPageFixture(0)))).toBe(0);
	expect(new Set(pages.map((page) => page.byteLength)).size).toBe(1);
	expect(pages.every((page) => Buffer.from(page).subarray(0, 8).toString('ascii') === '%PDF-1.4')).toBe(true);
	expect(pages[0]).not.toEqual(pages[1]);
	expect(() => pdfPageFixture(10)).toThrow(RangeError);
});

test('independent qpdf oracle resolves page objects and validates geometry, text, and order', () => {
	const valid = qpdfFixtureJson();
	expect(parseQpdfPageEvidence(valid).markers).toHaveLength(10);
	expect(verifyOutputEvidence(valid).passed).toBe(true);
	expect(verifyOutputEvidence(qpdfFixtureJson([1, 0, 2, 3, 4, 5, 6, 7, 8, 9])).passed).toBe(false);
	expect(() => parseQpdfPageEvidence('{"pages":[],"qpdf":[]}')).toThrow();
});
