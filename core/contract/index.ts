// YamPdf neutral contract v0 (PROVISIONAL — roadmap S1).
// Runtime validation without external deps: the schema is the source of truth
// for shape; this module enforces the same rules executable-side and produces
// stable YamPdfError diagnostics. A full JSON-schema validator arrives with
// the packaging sprint; until then the checks here mirror job.schema.json.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { YamPdfError } from './errors.constant.ts';
import { packageHome } from '../paths.helper.ts';

export * from './errors.constant.ts';

const here = dirname(fileURLToPath(import.meta.url));
// Compiled binaries (bun --compile) report a virtual /$bunfs module dir; the
// schema then ships beside the package home (core/job.schema.json on disk).
const schemaPath = existsSync(join(here, 'job.schema.json'))
	? join(here, 'job.schema.json')
	: join(packageHome(), 'core/contract/job.schema.json');
export const JOB_SCHEMA = JSON.parse(readFileSync(schemaPath, 'utf8')) as Record<string, unknown>;
export const CONTRACT_VERSION = 0 as const;

export interface StyleSpec { type: 'css' | 'scss' | 'sass'; content?: string; file?: string }
export interface RenderJob {
	contractVersion: 0;
	operation: 'render';
	html?: string;
	htmlFile?: string;
	baseDir?: string;
	styles?: StyleSpec[];
	size?: [string, string] | 'A4' | 'A3' | 'A5' | 'Letter' | 'Legal' | 'css';
	margin?: string;
	js?: boolean;
	waitForNetwork?: boolean;
	enginePolicy?: 'pinned' | 'offline';
	recycleEvery?: number;
}
export interface BatchJob {
	contractVersion: 0;
	operation: 'renderBatch';
	documents: RenderJob[];
	recycleEvery?: number;
}
/** repeat: count + identical source OR data + host callback (mutually exclusive).
 * The callback runs in the host SDK and is NEVER shipped to the engine. */
export interface RepeatJob {
	contractVersion: 0;
	operation: 'repeat';
	repeat: { count: number } | { data: unknown[]; template: (item: unknown, index: number) => Omit<RenderJob, 'contractVersion' | 'operation'> | Promise<Omit<RenderJob, 'contractVersion' | 'operation'>> };
	recycleEvery?: number;
}
/** compose (S4): imposition of PDF pages onto physical sheets. Pure PDF op:
 * no HTML engine, no implicit scaling; OVERFLOW when a page cannot fit. */
export interface ComposeJob {
	contractVersion: 0;
	operation: 'compose';
	/** Explicit PDF paths (buffers go through the functional compose() API). */
	inputs: string[];
	sheet: string | [string, string];
	margin?: string;
	gap?: string;
}
export type Job = RenderJob | BatchJob | RepeatJob | ComposeJob;

const UNIT_RE = /^[0-9]+(\.[0-9]+)?(mm|cm|in|pt)$/u;
const FORMATS = new Set(['A4', 'A3', 'A5', 'Letter', 'Legal', 'css']);

/** Validate a job against contract v0; throws YamPdfError(INVALID_INPUT). */
export function validateJob(input: unknown, operation = 'validate'): Job {
	const fail = (msg: string): never => { throw new YamPdfError('INVALID_INPUT', operation, msg); };
	if (typeof input !== 'object' || input === null) return fail('job must be an object');
	const j = input as Record<string, unknown>;
	if (j.contractVersion !== CONTRACT_VERSION) return fail(`contractVersion must be ${CONTRACT_VERSION} (provisional v0)`);
	if (j.operation !== 'render' && j.operation !== 'renderBatch' && j.operation !== 'repeat' && j.operation !== 'compose') return fail(`unsupported operation in v0 planner: ${String(j.operation)}`);
	if (j.operation === 'render') {
		const hasHtml = typeof j.html === 'string';
		const hasFile = typeof j.htmlFile === 'string';
		if (hasHtml === hasFile) return fail('exactly one of html / htmlFile is required');
		if (j.styles !== undefined) {
			if (!Array.isArray(j.styles)) return fail('styles must be an array');
			for (const s of j.styles as Record<string, unknown>[]) {
				if (!s || !['css', 'scss', 'sass'].includes(String(s.type))) return fail('style type must be css/scss/sass');
				const hasContent = typeof s.content === 'string';
				const hasSFile = typeof s.file === 'string';
				if (hasContent === hasSFile) return fail('each style needs exactly one of content / file');
			}
		}
		if (j.size !== undefined) {
			const okArray = Array.isArray(j.size) && j.size.length === 2 && (j.size as unknown[]).every((v) => typeof v === 'string' && UNIT_RE.test(v));
			if (!okArray && !FORMATS.has(String(j.size))) return fail('size must be [width,height] with units or a named format');
		}
		if (j.margin !== undefined && (typeof j.margin !== 'string' || !UNIT_RE.test(j.margin))) return fail('margin must be a length with units');
		if (j.js !== undefined && typeof j.js !== 'boolean') return fail('js must be boolean');
		if (j.recycleEvery !== undefined && (!Number.isInteger(j.recycleEvery) || (j.recycleEvery as number) < 1)) return fail('recycleEvery must be a positive integer');
		return j as unknown as RenderJob;
	}
	// renderBatch
	if (j.operation === 'renderBatch') {
		if (!Array.isArray(j.documents) || j.documents.length === 0) return fail('renderBatch requires a non-empty documents array');
		for (const d of j.documents) validateJob({ ...d as object, contractVersion: CONTRACT_VERSION, operation: 'render' }, 'renderBatch');
		return j as unknown as BatchJob;
	}
	// compose
	if (j.operation === 'compose') {
		if (!Array.isArray(j.inputs) || j.inputs.length === 0 || !(j.inputs as unknown[]).every((p) => typeof p === 'string')) return fail('compose requires a non-empty inputs array of PDF paths');
		const sheet = j.sheet;
		const okSheetArray = Array.isArray(sheet) && sheet.length === 2 && (sheet as unknown[]).every((v) => typeof v === 'string' && UNIT_RE.test(v));
		const okSheetFormat = typeof sheet === 'string' && FORMATS.has(sheet) && sheet !== 'css';
		if (!okSheetArray && !okSheetFormat) return fail('compose sheet must be [width,height] with units or a named format');
		if (j.margin !== undefined && (typeof j.margin !== 'string' || !UNIT_RE.test(j.margin))) return fail('margin must be a length with units');
		if (j.gap !== undefined && (typeof j.gap !== 'string' || !UNIT_RE.test(j.gap))) return fail('gap must be a length with units');
		return j as unknown as ComposeJob;
	}
	// repeat
	const rep = j.repeat as Record<string, unknown> | undefined;
	if (!rep || typeof rep !== 'object') return fail('repeat requires a repeat object');
	const hasCount = Number.isInteger(rep.count) && (rep.count as number) >= 1;
	const hasData = Array.isArray(rep.data) && typeof rep.template === 'function';
	if (hasCount === hasData) return fail('repeat needs exactly one of count / data+template');
	if (hasCount && (j.html === undefined && j.htmlFile === undefined)) return fail('repeat count requires an identical source (html/htmlFile)');
	return j as unknown as RepeatJob;
}

/** Convert a named format to [widthMm, heightMm]; 'css' returns null (honor @page). */
export function formatToMm(size: RenderJob['size']): [number, number] | null {
	switch (size) {
		case 'A4': return [210, 297];
		case 'A3': return [297, 420];
		case 'A5': return [148, 210];
		case 'Letter': return [215.9, 279.4];
		case 'Legal': return [215.9, 355.6];
		case 'css': return null;
		default: return null;
	}
}

/** Parse a length string to millimeters (contract units mm/cm/in/pt). */
export function lengthToMm(value: string): number {
	const m = /^([0-9]+(?:\.[0-9]+)?)(mm|cm|in|pt)$/u.exec(value);
	if (!m) throw new YamPdfError('INVALID_INPUT', 'units', `bad length: ${value}`);
	const n = Number(m[1]);
	switch (m[2]) {
		case 'mm': return n;
		case 'cm': return n * 10;
		case 'in': return n * 25.4;
		case 'pt': return n * 25.4 / 72;
		default: throw new YamPdfError('INVALID_INPUT', 'units', `bad unit: ${value}`);
	}
}