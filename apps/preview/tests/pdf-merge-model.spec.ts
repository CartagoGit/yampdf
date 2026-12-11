import { describe, expect, test } from 'bun:test';
import jobSchema from '../../../product/yampdf/core/contract/job.schema.json';
import { PdfMergeInputError, PdfMergeModel, type PdfMergeErrorCode } from '../src/client/pdf-merge.model.ts';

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
