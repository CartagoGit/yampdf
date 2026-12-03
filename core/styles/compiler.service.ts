// YamPdf styles compiler (roadmap S2) — REAL preprocessors, never hand-parsed CSS.
// scss/sass compile through Dart Sass inside the ONE toolbox image
// (tools/scripts/toolbox/sass-docker.script.ts). css passes through verbatim.
// Contract rules enforced here: content xor file per sheet, ordered sheets,
// explicit baseDir; imports resolve relative to the source file (Sass does
// this natively with --load-path). Failures map to stable COMPILE_FAILED /
// RESOURCE_MISSING diagnostics — no silent approximation.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, mkdtempSync, writeFileSync, rmSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { YamPdfError, type StyleSpec } from '../contract/index.ts';
import { packageHome } from '../paths.helper.ts';

const ROOT = packageHome();
const SASS_WRAPPER = join(ROOT, 'tools/scripts/toolbox/sass-docker.script.ts');

export interface CompileOptions {
	/** Explicit resource root; relative style files resolve against it. */
	baseDir?: string;
	/** Override the sass binary/wrapper (tests). */
	sassCommand?: string;
}

/** Compile one stylesheet to CSS text. */
export function compileStyle(style: StyleSpec, opts: CompileOptions = {}): string {
	const op = 'styles';
	if (style.type === 'css') {
		if (style.content !== undefined) return style.content;
		const p = resolveStylePath(style.file!, opts.baseDir);
		if (!existsSync(p)) throw new YamPdfError('RESOURCE_MISSING', op, `stylesheet not found: ${style.file}`);
		return readFileSync(p, 'utf8');
	}
	if (style.type !== 'scss' && style.type !== 'sass') {
		throw new YamPdfError('UNSUPPORTED_CAPABILITY', op, `style type ${style.type} needs a registered plugin (S2+ contract)`);
	}
	const sass = opts.sassCommand ?? SASS_WRAPPER;
	const args: string[] = [];
	let staging: string | null = null;
	let stagingCleanup: string | null = null;
	try {
		if (style.content !== undefined) {
			// Inline scss: stage INSIDE the repo cache so the toolbox container
			// (repo mounted at /work) can read it; /tmp is not mounted.
			const cacheBase = join(ROOT, '.cache/yampdf/styles');
			mkdirSync(cacheBase, { recursive: true });
			staging = mkdtempSync(join(cacheBase, 'inline-'));
			const ext = style.type === 'sass' ? '.sass' : '.scss';
			const p = join(staging, `inline${ext}`);
			writeFileSync(p, style.content);
			args.push(p);
		} else {
			const p = resolveStylePath(style.file!, opts.baseDir);
			if (!existsSync(p)) throw new YamPdfError('RESOURCE_MISSING', op, `stylesheet not found: ${style.file}`);
			// External file dirs must be reachable inside the container: stage
			// a copy under the repo cache when outside ROOT (security: explicit
			// file selection by the consumer, no automatic crawling).
			if (!p.startsWith(ROOT)) {
				const cacheBase = join(ROOT, '.cache/yampdf/styles');
				mkdirSync(cacheBase, { recursive: true });
				stagingCleanup = mkdtempSync(join(cacheBase, 'file-'));
				const staged = join(stagingCleanup, p.split('/').pop()!);
				writeFileSync(staged, readFileSync(p));
				// Copy sibling partials for imports (one level, explicit dir).
				const srcDir = dirname(p);
				for (const name of readdirSync(srcDir)) {
					if (name.startsWith('_') && /\.(scss|sass|css)$/u.test(name)) {
						writeFileSync(join(stagingCleanup, name), readFileSync(join(srcDir, name)));
					}
				}
				args.push(staged);
				staging = stagingCleanup;
			} else {
				args.push(p);
			}
		}
		// Imports relative to the source file: Sass default + explicit load path.
		// The wrapper translates ROOT paths to /work; external load paths are
		// staged too, so always pass a path inside ROOT when using the wrapper.
		const loadBase = staging ?? (opts.baseDir ? resolve(opts.baseDir) : dirname(resolveStylePath(style.file!, opts.baseDir)));
		args.push('--no-source-map', `--load-path=${loadBase}`);
		if (style.type === 'sass') args.push('--indented');
		const isWrapper = sass.endsWith('.ts');
		const r = spawnSync(isWrapper ? 'bun' : sass, [...(isWrapper ? [sass] : []), ...args], { encoding: 'utf8', timeout: 60000 });
		if (r.status !== 0) {
			const detail = (r.stderr || r.stdout || 'sass failed').split('\n').slice(0, 4).join(' ').slice(0, 300);
			throw new YamPdfError('COMPILE_FAILED', op, detail);
		}
		return r.stdout;
	} finally {
		if (staging) rmSync(staging, { recursive: true, force: true });
	}
}

/** Compile ordered sheets and concatenate (order preserved per contract). */
export function compileStyles(styles: StyleSpec[], opts: CompileOptions = {}): string {
	return styles.map((s) => compileStyle(s, opts)).join('\n');
}

function resolveStylePath(file: string, baseDir?: string): string {
	return isAbsolute(file) ? file : resolve(baseDir ?? process.cwd(), file);
}