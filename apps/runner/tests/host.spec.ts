import { afterAll, beforeAll, expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { inspect } from '../../../product/yampdf/bindings/ts/src/index.ts';
import { runYamPdfScript, YamPdfHostError } from '../src/host.service.ts';

let directory: string;

beforeAll(() => { directory = mkdtempSync(join(tmpdir(), 'yampdf-host-test-')); });
afterAll(() => { rmSync(directory, { recursive: true, force: true }); });

test('the source runner reports its own ledger version outside the repository', () => {
	const entry = resolve(import.meta.dir, '../src/yampdf.script.ts');
	const ledger = JSON.parse(readFileSync(resolve(import.meta.dir, '../../../releases/state.json'), 'utf8'));
	const result = spawnSync(process.execPath, [entry, '--version'], { cwd: directory, encoding: 'utf8', timeout: 10_000 });
	expect(result.status, result.stderr).toBe(0);
	expect(JSON.parse(result.stdout)).toEqual({ applications: { runner: ledger.versions.runner } });
});

test('trusted script renders through the public binding and publishes an inspected PDF', async () => {
	const script = join(directory, 'render.ts');
	const output = join(directory, 'rendered.pdf');
	writeFileSync(script, `export default ({ render }) => render({ html: '<main><h1>YamPdf local host</h1></main>', size: 'A5' });\n`);

	const root = resolve(import.meta.dir, '../../..');
	const result = spawnSync(process.execPath, ['run', 'yampdf', '--', 'render', relative(root, script), relative(root, output)], {
		cwd: root, encoding: 'utf8', timeout: 60_000,
	});
	expect(result.status, result.stderr).toBe(0);
	const pdf = readFileSync(output);
	const measured = inspect(output);
	expect(result.stdout).toContain('(1 page)');
	expect(pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
	expect(measured.pages).toBe(1);
	expect(measured.boxesMm[0]?.w).toBeCloseTo(148, 0);
	expect(measured.boxesMm[0]?.h).toBeCloseTo(210, 0);

	const retry = join(directory, 'retry.ts');
	writeFileSync(retry, `import { readFileSync } from 'node:fs';\nexport default () => readFileSync(${JSON.stringify(output)});\n`);
	await expect(runYamPdfScript(retry, output)).rejects.toMatchObject({ code: 'OUTPUT_WRITE_FAILED' });
	expect(readFileSync(output)).toEqual(pdf);
});

test('a PDF-looking byte array that fails core inspection is never published', async () => {
	const script = join(directory, 'invalid.ts');
	const output = join(directory, 'invalid.pdf');
	writeFileSync(script, "export default () => new TextEncoder().encode('%PDF-1.7\\ninvalid');\n");
	await expect(runYamPdfScript(script, output)).rejects.toMatchObject({ code: 'PDF_INSPECTION_FAILED' });
	expect(existsSync(output)).toBe(false);
});

test('script failure leaves an existing output byte-for-byte unchanged and creates no failed output', async () => {
	const script = join(directory, 'fail.ts');
	const existingOutput = join(directory, 'before.pdf');
	const missingOutput = join(directory, 'failed.pdf');
	const before = Buffer.from('existing output must stay byte-for-byte unchanged');
	writeFileSync(existingOutput, before);
	writeFileSync(script, `export default () => { throw new Error('fixture failure'); };\n`);

	await expect(runYamPdfScript(script, existingOutput)).rejects.toMatchObject({
		name: 'YamPdfHostError', code: 'SCRIPT_EXECUTION_FAILED', message: 'local script failed',
	});
	await expect(runYamPdfScript(script, missingOutput)).rejects.toBeInstanceOf(YamPdfHostError);
	expect(readFileSync(existingOutput)).toEqual(before);
	expect(existsSync(missingOutput)).toBe(false);
});
