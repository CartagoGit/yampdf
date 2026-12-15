import { expect, test } from 'bun:test';
import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { repeat, YamPdfBindingError } from '../src/index.ts';

if (false) {
	// @ts-expect-error count mode and data mode are mutually exclusive.
	repeat({ repeat: { count: 2, data: [], template: () => ({ html: '<p>x</p>' }) } });
}

const diagnostic = async (run: () => unknown): Promise<YamPdfBindingError['diagnostic']> => {
	try {
		await run();
	} catch (error) {
		return (error as YamPdfBindingError).diagnostic;
	}
	throw new Error('expected a binding refusal');
};

test('repeat rejects ambiguous and malformed modes before starting transport', async () => {
	const source = { html: '<p>x</p>' };
	const fixtureDir = mkdtempSync(join(tmpdir(), 'yampdf-repeat-validation-'));
	const marker = join(fixtureDir, 'launched');
	const worker = join(fixtureDir, 'worker');
	writeFileSync(worker, `#!/bin/sh\nprintf launched > ${JSON.stringify(marker)}\n`);
	chmodSync(worker, 0o755);
	const previousWorker = process.env.YAMPDF_WORKER;
	process.env.YAMPDF_WORKER = worker;
	const cases = [
		null,
		undefined,
		[],
		{},
		{ repeat: null },
		{ repeat: [] },
		{ repeat: 'not-an-object' },
		{ repeat: { count: 2, data: [1], template: () => source } },
		{ repeat: { html: source.html } },
		{ repeat: { data: [1] } },
		{ repeat: { data: 'not-an-array', template: () => source } },
		{ repeat: { data: [1], template: 'not-a-function' } },
	] as unknown as Parameters<typeof repeat>[0][];
	try {
		for (const job of cases) {
			const result = await diagnostic(() => repeat(job));
			expect(result).toMatchObject({ code: 'INVALID_INPUT', operation: 'repeat' });
		}
		expect(existsSync(marker)).toBe(false);
	} finally {
		if (previousWorker === undefined) delete process.env.YAMPDF_WORKER;
		else process.env.YAMPDF_WORKER = previousWorker;
		rmSync(fixtureDir, { recursive: true, force: true });
	}
});

test('repeat rejects invalid count before starting transport', async () => {
	for (const count of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, '2']) {
		const result = await diagnostic(() => repeat({ repeat: { count } } as never));
		expect(result).toMatchObject({ code: 'INVALID_INPUT', operation: 'repeat' });
	}
});

test('repeat turns null, undefined and throwing conversions into CANCELLED', async () => {
	const fixtureDir = mkdtempSync(join(tmpdir(), 'yampdf-repeat-validation-'));
	const marker = join(fixtureDir, 'launched');
	const worker = join(fixtureDir, 'worker');
	writeFileSync(worker, `#!/bin/sh\nprintf launched > ${JSON.stringify(marker)}\n`);
	chmodSync(worker, 0o755);
	const previousWorker = process.env.YAMPDF_WORKER;
	process.env.YAMPDF_WORKER = worker;
	const values: unknown[] = [null, undefined, {
		get message(): string { throw new Error('message getter failed'); },
		toString(): string { throw new Error('string conversion failed'); },
	}];
	try {
		for (const value of values) {
			await expect(repeat({ repeat: { data: [1, 2], template: (item, index) => {
				if (index === 1) throw value;
				return { html: `<p>${item}</p>` };
			} } })).rejects.toMatchObject({
				diagnostic: { code: 'CANCELLED', operation: 'repeat', message: expect.stringContaining('item 1') },
			});
		}
		expect(existsSync(marker)).toBe(false);
	} finally {
		if (previousWorker === undefined) delete process.env.YAMPDF_WORKER;
		else process.env.YAMPDF_WORKER = previousWorker;
		rmSync(fixtureDir, { recursive: true, force: true });
	}
});
