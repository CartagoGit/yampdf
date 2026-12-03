#!/usr/bin/env bun
// YamPdf contract worker — PACKAGED entry (roadmap S6). Same protocol as
// core/worker/worker.service.ts but compiled by `bun build --compile`: import.meta
// paths are virtual (/$bunfs), so layout comes from core/paths.helper.ts
// (YAMPDF_HOME / execPath). The planner receives the resolved engine
// explicitly; ENGINE_UNAVAILABLE is the honest failure when none exists.
import { Planner } from '../planner/planner.service.ts';
import { validateJob, YamPdfError } from '../contract/index.ts';
import { inspect, merge, split } from '../pdf/backend.service.ts';
import { compose } from '../pdf/compose.service.ts';
import { okPdf, okJson, errFrame } from '../worker/protocol.contract.ts';
import { resolveEngine } from '../paths.helper.ts';
import { writeSync } from 'node:fs';

const engine = resolveEngine();
const planner = new Planner(engine ? { chrome: engine } : {});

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
			const parts = split(inputs[0]!, ranges, op);
			return Buffer.concat(parts.map((p) => okPdf(p)));
		}
		if (op === 'compose') {
			validateJob(job);
			const cj = job as { inputs: string[]; sheet: string | [string, string]; margin?: string; gap?: string };
			return okPdf(compose(cj.inputs, { sheet: cj.sheet, ...(cj.margin !== undefined ? { margin: cj.margin } : {}), ...(cj.gap !== undefined ? { gap: cj.gap } : {}) }, op).pdf);
		}
		if ((op === 'render' || op === 'renderBatch' || op === 'repeat') && !engine) {
			return errFrame('ENGINE_UNAVAILABLE', op, 'no provisioned engine: set YAMPDF_ENGINE to an approved chrome-headless-shell binary (slim packages ship without the HTML runtime)');
		}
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
	let off = 0;
	while (off < frame.length) off += writeSync(1, frame.subarray(off));
}
process.exit(0);