import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ProjectionDocument } from '../../../../../apps/preview/src/client/projection-adapter.ui.ts';
import type { NeutralJob } from '../../../../../apps/preview/src/client/sdk-source.registry.ts';
import { packageRoot, slimRoot } from '../src/client.service.ts';
import { renderNative } from '../src/native.client.ts';
import renderJobOperations from '../../../core/contract/fixtures/render-job-operations.json';
import jobSchema from '../../../core/contract/job.schema.json';

const root = join(import.meta.dir, '../../..');
let directory: string;
let worker: string;
let capture: string;

beforeAll(() => {
	directory = mkdtempSync(join(tmpdir(), 'yampdf-ts-network-contract-'));
	worker = join(directory, 'capture-worker');
	capture = join(directory, 'captured.jsonl');
	writeFileSync(worker, `#!/usr/bin/env bun
import { readFileSync, writeFileSync } from 'node:fs';
const input = readFileSync(0, 'utf8');
writeFileSync(${JSON.stringify(capture)}, input);
for (const line of input.split(/\\n/u).filter(Boolean)) {
  const payload = Buffer.from('%PDF-');
  const header = Buffer.from(JSON.stringify({ ok: true, kind: 'pdf', payloadLength: payload.length }));
  const length = Buffer.alloc(4);
  length.writeUInt32BE(header.length);
  process.stdout.write(Buffer.concat([length, header, payload]));
}
`);
	chmodSync(worker, 0o755);
});

afterAll(() => rmSync(directory, { recursive: true, force: true }));

function probeBinding(expression: string): void {
	const entry = join(import.meta.dir, '../src/index.ts');
	const run = spawnSync(process.execPath, ['-e', `import * as yampdf from ${JSON.stringify(entry)}; ${expression};`], {
		cwd: root,
		encoding: 'utf8',
		env: { ...process.env, YAMPDF_WORKER: worker },
	});
	if (run.status !== 0) throw new Error(run.stderr || `binding probe exited ${run.status}`);
}

function runBinding(expression: string): Record<string, unknown> {
	probeBinding(expression);
	return JSON.parse(readFileSync(capture, 'utf8').trim()) as Record<string, unknown>;
}

describe('TypeScript network contract', () => {
	test('the source checkout resolves worker assets from the moved product directory', () => {
		expect(packageRoot).toBe(join(root, 'bindings/ts'));
		expect(slimRoot).toBe(root);
	});

	test('render, renderBatch and repeat preserve explicit network authorization', () => {
		const renderJob = runBinding("yampdf.render({ html: '<p>x</p>', network: true })");
		expect(renderJob.network).toBe(true);
		const batchJob = runBinding("yampdf.renderBatch([{ html: '<p>x</p>', network: false }])");
		expect((batchJob.documents as Array<Record<string, unknown>>)[0]!.network).toBe(false);
		const repeatJob = runBinding("yampdf.repeat({ repeat: { count: 2, html: '<p>x</p>', network: true } })");
		expect(repeatJob.network).toBe(true);
	});

	test('renderJob preserves every supported neutral request through worker transport', () => {
		expect(new Set(renderJobOperations.valid.map(({ operation }) => operation)))
			.toEqual(new Set(jobSchema.definitions.renderOperation.enum));
		for (const job of renderJobOperations.valid) {
			const captured = runBinding(`
				const pdf = yampdf.renderJob(${JSON.stringify(job)});
				if (pdf.toString() !== '%PDF-') throw new Error('renderJob did not return PDF bytes');
			`);
			expect(captured).toEqual(job);
		}
	});

	test('renderJob rejects missing and invalid operations without calling the worker', () => {
		rmSync(capture, { force: true });
		probeBinding(`
			for (const job of ${JSON.stringify(renderJobOperations.invalid)}) {
				try {
					yampdf.renderJob(job);
					throw new Error('invalid renderJob operation reached worker transport');
				} catch (error) {
					if (!(error instanceof yampdf.YamPdfBindingError) || error.diagnostic.code !== 'INVALID_INPUT') throw error;
				}
			}
		`);
		expect(existsSync(capture)).toBe(false);
	});

	test('the binding does not synthesize a network default', () => {
		const job = runBinding("yampdf.render({ html: '<p>x</p>' })");
		expect(Object.hasOwn(job, 'network')).toBe(false);
	});

	test('native, preview projection and Summary neutral-job shapes carry network', () => {
		const nativeJob: Parameters<typeof renderNative>[0] = { html: '<p>x</p>', network: true };
		const projection: ProjectionDocument = { html: '<p>x</p>', network: false };
		const neutral: NeutralJob = { contractVersion: 0, operation: 'render', html: '<p>x</p>', network: true };
		expect(nativeJob.network).toBe(true);
		expect(projection.network).toBe(false);
		expect(neutral.network).toBe(true);
	});
});
