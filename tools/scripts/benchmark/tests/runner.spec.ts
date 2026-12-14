import { expect, test } from 'bun:test';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pdfPageFixture, parseQpdfPageEvidence, selectWorkload, smokeWorkload, verifyOutputEvidence, writeInputs } from '../benchmark.service.ts';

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


test('file and memory profiles share exact source PDFs while declaring distinct transfer modes', async () => {
	const directory = await mkdtemp(join(tmpdir(), 'yampdf-benchmark-contract-'));
	try {
		const fileDirectory = join(directory, 'files');
		const memoryDirectory = join(directory, 'memory');
		await Promise.all([mkdir(fileDirectory), mkdir(memoryDirectory)]);
		const fileInput = await writeInputs(fileDirectory, smokeWorkload);
		const memoryWorkload = selectWorkload('merge-10-ordered-memory');
		const memoryInput = await writeInputs(memoryDirectory, memoryWorkload);
		expect(fileInput.manifest.inputMode).toBe('file');
		expect(memoryInput.manifest.inputMode).toBe('memory');
		expect(fileInput.manifest.sourceDigests).toEqual(memoryInput.manifest.sourceDigests);
		expect(memoryInput.manifest.sourcesBase64).toHaveLength(10);
		expect(Buffer.from(memoryInput.manifest.sourcesBase64![0]!, 'base64')).toEqual(await readFile(fileInput.paths[0]!));
		expect(fileInput.digest).not.toBe(memoryInput.digest);
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
});

test('independent qpdf oracle resolves page objects and validates geometry, text, and order', () => {
	const valid = qpdfFixtureJson();
	expect(parseQpdfPageEvidence(valid).markers).toHaveLength(10);
	expect(verifyOutputEvidence(valid).passed).toBe(true);
	expect(verifyOutputEvidence(qpdfFixtureJson([1, 0, 2, 3, 4, 5, 6, 7, 8, 9])).passed).toBe(false);
	expect(() => parseQpdfPageEvidence('{"pages":[],"qpdf":[]}')).toThrow();
});
