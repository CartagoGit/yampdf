// YamPdf minimal planner (PROVISIONAL contract v0 — roadmap S1+S2).
// Executes render/renderBatch jobs over the proven RenderSession (pinned
// headless-shell, lifecycle waits, target reuse). Guarantees:
//  - input validation with stable INVALID_INPUT diagnostics before any engine
//  - S2: all stylesheets compiled through the real compiler (Dart Sass via
//    toolbox), ordered, imports against baseDir — never hand-parsed CSS
//  - one engine session per job, recycled every `recycleEvery` renders to
//    bound RSS (measured trade-off: docs/planning/S1-RESULTS.md)
//  - cleanup on success, error and timeout (session.close in finally)
//  - no silent fallbacks: engine failures map to stable error codes
// NOT production packaging: workspace module consumed via relative import.
import { existsSync, mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, isAbsolute, resolve } from 'node:path';
import { RenderSession } from '../../tools/scripts/spike/render-session.script.ts';
import { validateJob, lengthToMm, formatToMm, YamPdfError, classifyEngineFailure, type RenderJob, type RepeatJob, type Job } from '../contract/index.ts';
import { compileStyles } from '../styles/compiler.service.ts';
import { merge as pdfMerge } from '../pdf/backend.service.ts';
import { compose as pdfCompose } from '../pdf/compose.service.ts';
import { ensureEngine } from '../engine/manager.service.ts';

export interface PlannerOptions {
	/** Override engine binary (tests / pinned alternatives). */
	chrome?: string;
	/** Default renders per session before recycling (RSS bound). */
	recycleEvery?: number;
}

export interface RenderResult {
	pdf: Buffer;
	pages?: number;
}

const DEFAULT_RECYCLE = 250;

export class Planner {
	private opts: PlannerOptions;
	constructor(opts: PlannerOptions = {}) { this.opts = opts; }

	/** Execute a validated job. renderBatch/repeat concatenate via the PDF
	 * backend (qpdf toolbox, no browser for the concat itself). */
	async execute(input: unknown): Promise<Buffer> {
		const job: Job = validateJob(input);
		const recycle = ('recycleEvery' in job ? job.recycleEvery : undefined) ?? this.opts.recycleEvery ?? DEFAULT_RECYCLE;
		if (job.operation === 'compose') {
			// Pure PDF imposition — never starts the HTML engine.
			return pdfCompose(job.inputs, { sheet: job.sheet, ...(job.margin !== undefined ? { margin: job.margin } : {}), ...(job.gap !== undefined ? { gap: job.gap } : {}) }).pdf;
		}
		if (job.operation === 'render') {
			const [result] = await this.runDocuments([job], recycle);
			return result!;
		}
		if (job.operation === 'repeat') {
			const rep = job.repeat;
			if ('count' in rep) {
				// Identical source: render ONCE, duplicate pages with qpdf —
				// no per-item engine work (roadmap: repeat idéntico sin browser).
				const { repeat: _r, recycleEvery: _e, ...source } = job as unknown as Record<string, unknown>;
				const base = { ...source, contractVersion: 0, operation: 'render' } as RenderJob;
				const [single] = await this.runDocuments([base], recycle);
				return pdfMerge(Array.from({ length: rep.count }, () => single!));
			}
			const docs = await this.expandRepeat(job);
			const parts = await this.runDocuments(docs, recycle);
			return this.concatPdfs(parts);
		}
		const docs = job.documents.map((d) => ({ ...d, contractVersion: 0 as const, operation: 'render' as const }));
		const parts = await this.runDocuments(docs, recycle);
		return this.concatPdfs(parts);
	}

	/** repeat data+template: the HOST callback runs per item (never shipped to
	 * the engine); a callback error cancels the batch (CANCELLED) and resources
	 * are cleaned up by runDocuments' finally. */
	private async expandRepeat(job: RepeatJob): Promise<RenderJob[]> {
		const rep = job.repeat as { data: unknown[]; template: (item: unknown, index: number) => Omit<RenderJob, 'contractVersion' | 'operation'> | Promise<Omit<RenderJob, 'contractVersion' | 'operation'>> };
		const out: RenderJob[] = [];
		for (let i = 0; i < rep.data.length; i++) {
			let doc: Omit<RenderJob, 'contractVersion' | 'operation'>;
			try {
				doc = await rep.template(rep.data[i], i);
			} catch (e) {
				throw new YamPdfError('CANCELLED', 'repeat', `host callback failed at item ${i}: ${String((e as Error).message ?? e).slice(0, 200)}`);
			}
			out.push({ ...doc, contractVersion: 0, operation: 'render' });
		}
		return out;
	}

	private async runDocuments(docs: RenderJob[], recycleEvery: number): Promise<Buffer[]> {
		const out: Buffer[] = [];
		let session: RenderSession | null = null;
		let used = 0;
		const staging = mkdtempSync(join(tmpdir(), 'yampdf-planner-'));
		try {
			for (const doc of docs) {
				const htmlPath = this.stageHtml(doc, staging);
				if (!session || used >= recycleEvery) {
					await session?.close();
					try {
						// Engine through the manager (S7): explicit opts.chrome wins;
						// otherwise the job's enginePolicy (pinned default) provisions
						// or fails honestly. offline never downloads.
						const chrome = this.opts.chrome ?? await ensureEngine(doc.enginePolicy ?? 'pinned');
						session = await new RenderSession({ chrome }).start();
					} catch (e) {
						if (e instanceof YamPdfError) throw e;
						throw classifyEngineFailure(String((e as Error).message ?? e), doc.operation);
					}
					used = 0;
				}
				try {
					const sizeMm = Array.isArray(doc.size)
						? [lengthToMm(doc.size[0]), lengthToMm(doc.size[1])] as [number, number]
						: formatToMm(doc.size) ?? undefined;
					const pdf = await session.render({
						htmlPath,
						js: doc.js ?? false,
						waitForNetwork: doc.waitForNetwork ?? false,
						preferCssPageSize: doc.size === 'css' || doc.size === undefined,
						...(sizeMm ? { sizeMm } : {}),
					});
					out.push(pdf);
					used++;
				} catch (e) {
					// Drop the session on failure; next document starts clean.
					await session.close().catch(() => {});
					session = null;
					throw classifyEngineFailure(String((e as Error).message ?? e), doc.operation);
				}
			}
		} finally {
			await session?.close().catch(() => {});
			rmSync(staging, { recursive: true, force: true });
		}
		return out;
	}

	private stageHtml(doc: RenderJob, staging: string): string {
		// S2: compile ALL sheets through the real compiler (css verbatim,
		// scss/sass via Dart Sass in the toolbox), ordered, imports resolved
		// against baseDir/source file. Never hand-interpreted CSS.
		const compiledCss = doc.styles?.length
			? compileStyles(doc.styles, { ...(doc.baseDir ? { baseDir: doc.baseDir } : {}) })
			: '';
		if (doc.htmlFile) {
			const p = isAbsolute(doc.htmlFile) ? doc.htmlFile : resolve(doc.baseDir ?? process.cwd(), doc.htmlFile);
			if (!existsSync(p)) throw new YamPdfError('RESOURCE_MISSING', 'render', `htmlFile not found: ${doc.htmlFile}`);
			if (!compiledCss) return p;
			// Inject compiled sheets into a staged copy (source file untouched).
			const src = readFileSync(p, 'utf8');
			const html = src.includes('<head>')
				? src.replace('<head>', `<head>\n<style>${compiledCss}</style>`)
				: `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${compiledCss}</style></head><body>${src}</body></html>`;
			const out = join(staging, `doc-${Math.random().toString(36).slice(2)}.html`);
			writeFileSync(out, html);
			return out;
		}
		const html = doc.html!.includes('<head>')
			? doc.html!.replace('<head>', `<head>\n<style>${compiledCss}</style>`)
			: `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${compiledCss}</style></head><body>${doc.html}</body></html>`;
		const p = join(staging, `doc-${Math.random().toString(36).slice(2)}.html`);
		writeFileSync(p, html);
		return p;
	}

	/** Ordered concatenation through the PDF backend (qpdf, no browser). */
	private concatPdfs(parts: Buffer[]): Buffer {
		if (parts.length === 1) return parts[0]!;
		return pdfMerge(parts, 'renderBatch');
	}
}