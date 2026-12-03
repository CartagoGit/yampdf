#!/usr/bin/env bun
// YamPdf contract worker (roadmap S5) — private transport, NOT a CLI product.
// Reads contract v0 jobs (one JSON per line) from stdin until EOF; writes one
// response frame per job (protocol.ts). Pure PDF ops never start the engine;
// render jobs reuse ONE planner (session recycling) across the batch.
// Host callbacks cannot cross the transport: repeat data+template is rejected
// with UNSUPPORTED_CAPABILITY — bindings expand it host-side to renderBatch.
import { Planner } from '../planner/planner.service.ts';
import { validateJob, YamPdfError } from '../contract/index.ts';
import { inspect, merge, split } from '../pdf/backend.service.ts';
import { compose } from '../pdf/compose.service.ts';
import { okPdf, okJson, errFrame } from './protocol.contract.ts';
import { writeSync } from 'node:fs';

const planner = new Planner();

async function handle(line: string): Promise<Buffer> {
	let job: unknown;
	try { job = JSON.parse(line); } catch { return errFrame('INVALID_INPUT', 'worker', 'request is not valid JSON'); }
	try {
		const j = job as Record<string, unknown>;
		const op = String(j.operation ?? 'unknown');
		if (op === 'repeat') {
			const rep = j.repeat as Record<string, unknown> | undefined;
			if (rep && 'data' in rep) return errFrame('UNSUPPORTED_CAPABILITY', op, 'host callbacks cannot cross the worker transport; expand to renderBatch in the binding');
		}
		if (op === 'inspect') {
			const inputs = j.inputs as string[] | undefined;
			if (!Array.isArray(inputs) || inputs.length !== 1) return errFrame('INVALID_INPUT', op, 'inspect requires exactly one input path');
			return okJson(inspect(inputs[0]!, op));
		}
		if (op === 'merge') {
			const inputs = j.inputs as string[] | undefined;
			if (!Array.isArray(inputs) || inputs.length === 0) return errFrame('INVALID_INPUT', op, 'merge requires inputs');
			return okPdf(merge(inputs, op));
		}
		if (op === 'split') {
			const inputs = j.inputs as string[] | undefined;
			const ranges = j.ranges as string[] | undefined;
			if (!Array.isArray(inputs) || inputs.length !== 1 || !Array.isArray(ranges)) return errFrame('INVALID_INPUT', op, 'split requires one input and ranges');
			// Multiple output PDFs: JSON array of base64 is forbidden for large
			// files by the contract — emit one pdf frame per range instead.
			const parts = split(inputs[0]!, ranges, op);
			return Buffer.concat(parts.map((p) => okPdf(p)));
		}
		if (op === 'compose') {
			validateJob(job);
			const cj = job as { inputs: string[]; sheet: string | [string, string]; margin?: string; gap?: string };
			return okPdf(compose(cj.inputs, { sheet: cj.sheet, ...(cj.margin !== undefined ? { margin: cj.margin } : {}), ...(cj.gap !== undefined ? { gap: cj.gap } : {}) }, op).pdf);
		}
		// render / renderBatch / repeat-count go through the planner.
		return okPdf(await planner.execute(job));
	} catch (e) {
		if (e instanceof YamPdfError) return errFrame(e.diagnostic.code, e.diagnostic.operation, e.diagnostic.message);
		return errFrame('IO_ERROR', 'worker', String((e as Error).message ?? e));
	}
}

const chunks: Buffer[] = [];
for await (const c of process.stdin) chunks.push(c as Buffer);
const lines = Buffer.concat(chunks).toString('utf8').split('\n').filter((l) => l.trim().length > 0);
for (const line of lines) {
	const frame = await handle(line);
	// Synchronous write: Bun's async stdout.write can truncate large payloads
	// when the process exits right after (measured: damaged 30-page PDF).
	let off = 0;
	while (off < frame.length) off += writeSync(1, frame.subarray(off));
}
// Explicit clean exit: Bun keeps the loop alive while the killed engine's
// stdio pipes drain (~30s measured); all frames are already flushed above.
process.exit(0);
