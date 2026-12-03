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
import { validateJob, lengthToMm, formatToMm, YamPdfError, classifyEngineFailure, type RenderJob, type Job } from '../contract/index.ts';
import { compileStyles } from '../styles/compiler.ts';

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

	/** Execute a validated job. renderBatch concatenates via the PDF backend
	 * (qpdf toolbox) — S1 lands sequential render + ordered byte concatenation
	 * through the same merge path the spike proved. */
	async execute(input: unknown): Promise<Buffer> {
		const job: Job = validateJob(input);
		if (job.operation === 'render') {
			const [result] = await this.runDocuments([job], job.recycleEvery ?? this.opts.recycleEvery ?? DEFAULT_RECYCLE);
			return result!;
		}
		const docs = job.documents.map((d) => ({ ...d, contractVersion: 0 as const, operation: 'render' as const }));
		const parts = await this.runDocuments(docs, job.recycleEvery ?? this.opts.recycleEvery ?? DEFAULT_RECYCLE);
		return this.concatPdfs(parts);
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
						session = await new RenderSession({ ...(this.opts.chrome ? { chrome: this.opts.chrome } : {}) }).start();
					} catch (e) {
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

	/** Ordered concatenation through qpdf (toolbox) — no browser, boxes preserved. */
	private concatPdfs(parts: Buffer[]): Buffer {
		if (parts.length === 1) return parts[0]!;
		const dir = mkdtempSync(join(tmpdir(), 'yampdf-merge-'));
		try {
			const paths = parts.map((b, i) => {
				const p = join(dir, `part-${i}.pdf`);
				writeFileSync(p, b);
				return p;
			});
			const out = join(dir, 'merged.pdf');
			const { spawnSync } = require('node:child_process') as typeof import('node:child_process');
			const root = join(import.meta.dir, '../..');
			const user = `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`;
			const r = spawnSync('/usr/bin/docker', ['run', '--rm', '--user', user, '-v', `${root}:/work`, '-v', `${dir}:/merge`, '-w', '/work', 'yampdf-toolbox',
				'qpdf', '--empty', '--pages', ...paths.map((p) => p.replace(dir, '/merge')), '--', '/merge/merged.pdf'], { encoding: 'utf8' });
			if (r.status !== 0) throw new YamPdfError('PDF_INVALID', 'renderBatch', `qpdf merge failed: ${(r.stderr ?? '').slice(0, 200)}`);
			const { readFileSync } = require('node:fs') as typeof import('node:fs');
			return readFileSync(out);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	}
}