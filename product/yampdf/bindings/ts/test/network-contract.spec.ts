import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ProjectionDocument } from '../../../../../apps/preview/src/client/projection-adapter.ui.ts';
import type { NeutralJob } from '../../../../../apps/preview/src/client/sdk-source.registry.ts';
import { packageRoot, slimRoot } from '../src/client.service.ts';
import { renderNative } from '../src/native.client.ts';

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
writeFileSync(process.env.YAMPDF_CAPTURE, input);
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

function runBinding(expression: string): Record<string, unknown> {
	const entry = join(import.meta.dir, '../src/index.ts');
	const run = spawnSync(process.execPath, ['-e', `import * as yampdf from ${JSON.stringify(entry)}; ${expression};`], {
		cwd: root,
		encoding: 'utf8',
		env: { ...process.env, YAMPDF_WORKER: worker, YAMPDF_CAPTURE: capture },
	});
	if (run.status !== 0) throw new Error(run.stderr || `binding probe exited ${run.status}`);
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

	test('renderJob preserves the exact neutral batch request through worker transport', () => {
		const job = runBinding("yampdf.renderJob({ contractVersion: 0, operation: 'renderBatch', repeatOrder: 'interleaved', documents: [{ contractVersion: 0, operation: 'render', html: '<p>x</p>' }] })");
		expect(job).toEqual({
			contractVersion: 0,
			operation: 'renderBatch',
			repeatOrder: 'interleaved',
			documents: [{ contractVersion: 0, operation: 'render', html: '<p>x</p>' }],
		});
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
