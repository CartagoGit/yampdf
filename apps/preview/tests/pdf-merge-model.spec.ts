import { describe, expect, test } from 'bun:test';
import jobSchema from '../../../product/yampdf/core/contract/job.schema.json';
import { FILE_MERGE_MAX_INPUT_BYTES, FILE_MERGE_REQUEST_BYTES, fileMergeManifest, parseFileMergeManifest, nextFileMergeUploadGroup, verifyFileMergeUploadProgress } from '../src/domain/file-merge-upload.model.ts';
import { PdfMergeInputError, PdfMergeModel, LocalPdfMergeModel, planOutputPageRanges, type PdfMergeErrorCode } from '../src/client/pdf-merge.model.ts';

function file(name: string, values: number[], declaredSize?: number): File {
	const result = new File([Uint8Array.from(values)], name, { type: 'application/pdf' });
	if (declaredSize !== undefined) Object.defineProperty(result, 'size', { value: declaredSize });
	return result;
}

function expectCode(action: () => unknown, code: PdfMergeErrorCode): void {
	try { action(); }
	catch (error) {
		expect(error).toBeInstanceOf(PdfMergeInputError);
		expect((error as PdfMergeInputError).code).toBe(code);
		return;
	}
	throw new Error(`expected ${code}`);
}

describe('ordered PDF merge intake model', () => {
	test('sorts names with locale-aware numeric order and stable ties, and plans ranges in visible order', async () => {
		const model = new PdfMergeModel();
		await model.addFiles([
			file('zeta.pdf', [1]), file('Alpha.pdf', [2]), file('alpha.pdf', [3]),
			file('item10.pdf', [4]), file('item2.pdf', [5]),
		], (bytes) => bytes[0]!);
		const original = model.read().entries;
		model.sortByName('ascending', 'en');
		expect(model.read().entries.map((entry) => entry.name))
			.toEqual(['Alpha.pdf', 'alpha.pdf', 'item2.pdf', 'item10.pdf', 'zeta.pdf']);
		model.sortByName('descending', 'en');
		expect(model.read().entries.map((entry) => entry.name))
			.toEqual(['zeta.pdf', 'item10.pdf', 'item2.pdf', 'Alpha.pdf', 'alpha.pdf']);
		const duplicateId = model.duplicate(original[1]!.id);
		model.sortByName('ascending', 'en');
		const sorted = model.read().entries;
		const ranges = planOutputPageRanges(sorted);
		expect(ranges.map(({ firstPage, lastPage }) => [firstPage, lastPage]))
			.toEqual([[1, 2], [3, 5], [6, 7], [8, 12], [13, 16], [17, 17]]);
		expect(sorted.filter((entry) => entry.name === 'Alpha.pdf').map((entry) => entry.id))
			.toEqual([original[1]!.id, duplicateId]);
		expect(model.copyInputs().map((bytes) => bytes[0]))
			.toEqual(sorted.map((entry) => entry.bytes.copy()[0]));
	});

	test('owns selected bytes and preserves source order, page counts, and stable entry ids', async () => {
		const model = new PdfMergeModel();
		const source = [file('first.pdf', [1, 2]), file('second.pdf', [3, 4, 5])];
		const ids = await model.addFiles(source, (bytes) => bytes[0]!);
		expect(ids).toEqual(['pdf-1', 'pdf-2']);
		expect(model.read()).toMatchObject({ inputByteLength: 5, retainedByteLength: 5, totalPages: 4 });
		const before = model.read().entries;
		model.move(ids[1]!, 0);
		expect(model.read().entries.map((entry) => entry.id)).toEqual(['pdf-2', 'pdf-1']);
		expect(model.read().entries[0]).toBe(before[1]);
		const copies = model.copyInputs();
		expect(copies.map((bytes) => [...bytes])).toEqual([[3, 4, 5], [1, 2]]);
		copies[0]![0] = 99;
		expect(model.copyInputs()[0]![0]).toBe(3);
	});

	test('a rejected batch is atomic and failed page validation has a stable PDF error', async () => {
		const model = new PdfMergeModel();
		await model.addFiles([file('existing.pdf', [1])], () => 1);
		const before = model.read();
		await expect(model.addFiles([file('valid.pdf', [2]), file('broken.pdf', [3])], (bytes) => {
			if (bytes[0] === 3) throw new Error('not a PDF');
			return 2;
		})).rejects.toMatchObject({ code: 'PDF_INVALID', operation: 'merge' });
		expect(model.read()).toEqual(before);
	});

	test('duplicates share owned bytes while accounting every ordered input and page', async () => {
		const model = new PdfMergeModel();
		const [id] = await model.addFiles([file('one.pdf', [7, 8])], () => 3);
		const duplicateId = model.duplicate(id!);
		const duplicated = model.read();
		expect(duplicated.entries[0]!.bytes).toBe(duplicated.entries[1]!.bytes);
		expect(duplicated).toMatchObject({ inputByteLength: 4, retainedByteLength: 2, totalPages: 6 });
		model.move(duplicateId, 0);
		expect(model.copyInputs().map((bytes) => [...bytes])).toEqual([[7, 8], [7, 8]]);
		model.remove(id!);
		expect(model.read()).toMatchObject({ entries: [{ id: duplicateId }], inputByteLength: 2, retainedByteLength: 2, totalPages: 3 });
	});

	test('count, per-file, aggregate-byte, and cumulative-page limits preflight without mutation', async () => {
		const model = new PdfMergeModel();
		let reads = 0;
		const counter = () => { reads++; return 1; };
		const tooMany = Array.from({ length: jobSchema.properties.inputsBase64.maxItems + 1 }, (_, index) => file(`${index}.pdf`, [1]));
		await expect(model.addFiles(tooMany, counter)).rejects.toMatchObject({ code: 'INVALID_INPUT' });
		const oversized = file('large.pdf', [1], jobSchema['x-yampdf-inline-pdf-limits'].decodedPdfBytes + 1);
		await expect(model.addFiles([oversized], counter)).rejects.toMatchObject({ code: 'INVALID_INPUT' });
		const max = jobSchema['x-yampdf-inline-pdf-limits'].decodedPdfBytes;
		const aggregate = [0, 1, 2, 3].map((index) => file(`${index}.pdf`, [1], max));
		aggregate.push(file('over.pdf', [1], 1));
		await expect(model.addFiles(aggregate, counter)).rejects.toMatchObject({ code: 'INVALID_INPUT' });
		expect(reads).toBe(0);
		expect(model.read()).toMatchObject({ entries: [], inputByteLength: 0, retainedByteLength: 0, totalPages: 0 });

		const [id] = await model.addFiles([file('pages.pdf', [1])], () => jobSchema['x-yampdf-inline-pdf-limits'].pages);
		expectCode(() => model.duplicate(id!), 'INVALID_INPUT');
		expect(model.read()).toMatchObject({ entries: [{ id }], totalPages: jobSchema['x-yampdf-inline-pdf-limits'].pages });
	});
});

test('large local selection retains File references, ordered duplicates and unknown geometry', () => {
	const model = new LocalPdfMergeModel();
	const files = Array.from({ length: 67 }, (_, index) => file(`item${index}.pdf`, [index + 1]));
	for (const source of files) Object.defineProperty(source, 'arrayBuffer', { value: () => { throw new Error('unexpected eager read'); } });
	const ids = model.addFiles(files);
	expect(model.read()).toMatchObject({ mode: 'local', inputByteLength: 67, totalPages: null });
	model.move(ids[50]!, 49);
	const duplicate = model.duplicate(ids[50]!);
	expect(model.read().entries[49]?.file).toBe(files[50]!);
	expect(model.read().entries.at(-1)).toMatchObject({ id: duplicate, file: files[50] });
	expect(model.read().totalPages).toBeNull();
	const before = model.read();
	const tooLarge = file('too-large.pdf', [1], jobSchema['x-yampdf-file-merge-limits'].inputFileBytes + 1);
	expectCode(() => model.addFiles([tooLarge]), 'INVALID_INPUT');
	expect(model.read()).toEqual(before);
	const large = new LocalPdfMergeModel();
	const max = jobSchema['x-yampdf-file-merge-limits'].inputFileBytes;
	const one = file('large.pdf', [1], max);
	large.addFiles([one, one]);
	expect(large.read()).toMatchObject({ requiresLargeBatch: false, largeBatchConsent: false });
	large.addFiles([one]); // framing alone crosses the normal 192 MiB request cap
	expect(large.read()).toMatchObject({ inputByteLength: FILE_MERGE_REQUEST_BYTES, framedByteLength: FILE_MERGE_REQUEST_BYTES + 16,
		requiresLargeBatch: true, largeBatchConsent: false });
	large.setLargeBatchConsent(true);
	expect(large.read().largeBatchConsent).toBe(true);
	const native = new LocalPdfMergeModel();
	const idsAtLimit = native.addFiles(Array.from({ length: FILE_MERGE_MAX_INPUT_BYTES / max }, () => one));
	expect(native.read().inputByteLength).toBe(FILE_MERGE_MAX_INPUT_BYTES);
	expectCode(() => native.duplicate(idsAtLimit[0]!), 'INVALID_INPUT');
	expect(native.read().entries).toHaveLength(idsAtLimit.length);
	expect(new LocalPdfMergeModel().read().largeBatchConsent).toBe(false);
});


test('bounded Blob assembly preserves framing and ordered bytes, and yields for cancellation', async () => {
	const files = Array.from({ length: 5000 }, (_, index) => file(`${index}.pdf`, [index % 256]));
	const { assembleFileMergeBlob } = await import('../src/domain/file-merge-upload.model.ts');
	const expected = new Blob([fileMergeManifest(files), ...files]);
	const body = await assembleFileMergeBlob(files, new AbortController().signal);
	expect(await body.arrayBuffer()).toEqual(await expected.arrayBuffer());
	const controller = new AbortController();
	setTimeout(() => controller.abort(), 0);
	await expect(assembleFileMergeBlob(files, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
});


test('aggregate manifest and bounded groups preserve the exact whole-file framing', async () => {
	const max = jobSchema['x-yampdf-file-merge-limits'].inputFileBytes;
	const files = [file('one.pdf', [1], max), file('two.pdf', [2], max), file('three.pdf', [3], max)];
	expect(() => fileMergeManifest(files)).toThrow('request limit');
	const manifest = fileMergeManifest(files, true);
	expect(parseFileMergeManifest(manifest, true)).toMatchObject({ lengths: [max, max, max], inputBytes: FILE_MERGE_REQUEST_BYTES });
	expect(nextFileMergeUploadGroup(files, 0, FILE_MERGE_REQUEST_BYTES)).toEqual({ end: 3, bytes: FILE_MERGE_REQUEST_BYTES });
	expect(nextFileMergeUploadGroup(files, 0, max * 2)).toEqual({ end: 2, bytes: max * 2 });
	expect(() => nextFileMergeUploadGroup(files, 0, max - 1)).toThrow('request limit');
	const { assembleFileMergeBlob } = await import('../src/domain/file-merge-upload.model.ts');
	const realFiles = [file('a', [1, 2]), file('b', [3, 4])];
	expect([...new Uint8Array(await (await assembleFileMergeBlob(realFiles, new AbortController().signal, false)).arrayBuffer())]).toEqual([1, 2, 3, 4]);
});

test('upload acknowledgements must match exact count, ordered offset, token, bytes and negotiated request limit', () => {
	const starting = { uploadId: '4c4a4b0d-2903-4ccc-a132-bafcb7749706', inputCount: 3, inputBytes: 9, nextIndex: 0, receivedBytes: 0, requestBytes: 6 };
	expect(verifyFileMergeUploadProgress(starting, { inputCount: 3, inputBytes: 9, nextIndex: 0, receivedBytes: 0 })).toEqual(starting);
	const next = { ...starting, nextIndex: 2, receivedBytes: 6 };
	expect(verifyFileMergeUploadProgress(next, next)).toEqual(next);
	for (const malformed of [null, { ...next, uploadId: 'wrong' }, { ...next, inputCount: 4 }, { ...next, inputBytes: 10 },
		{ ...next, nextIndex: 1 }, { ...next, receivedBytes: 5 }, { ...next, requestBytes: 7 }, { ...next, requestBytes: 0 }]) {
		expect(() => verifyFileMergeUploadProgress(malformed, next)).toThrow('acknowledgement mismatch');
	}
});
