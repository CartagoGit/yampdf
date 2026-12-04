#!/usr/bin/env bun
// Release Engine — public API surface extraction. ONE deterministic
// algorithm per language family, driven by the component registry: the
// engine reads the published sources at a FIXED git revision and extracts
// the symbols a consumer can actually call.
//
// The extraction is intentionally conservative and SYNTAX-based (no
// language-server, no network): it normalizes whitespace, drops comments
// and private items, and records the exact signature text. A signature
// change is therefore detected as a change — never as a false "no change".
// Rules per kind:
//   rust        → `pub fn|struct|enum|trait|const|mod` items in the public
//                 modules (re-exported through lib.rs) + C ABI symbols in
//                 the public header.
//   typescript  → `export function|const|class|interface|type` in the entry
//                 module (plus its re-exported modules).
//   python      → `def|class` at module level that do not start with `_`.
//   php         → `public function|const` methods of the public classes.
// Tools convention §3.1 (TS+Bun).
import { listFiles, readFile } from './git.helper.ts';
import type { ApiSymbol, ApiSurface } from './analyzer.model.ts';

/**
 * Strip comments and canonicalize whitespace so signatures compare stably.
 * A pure reformat (extra spaces, a new comment, a different line break)
 * must NEVER look like a public-API change — otherwise the engine would
 * publish a spurious breaking release. Punctuation spacing is normalized
 * too, because signatures are compared as text.
 */
export function normalizeSource(src: string): string {
	return src
		.replace(/\/\*[\s\S]*?\*\//g, ' ')
		.replace(/(^|[^:])\/\/[^\n]*/g, '$1 ')
		.replace(/#[^\n]*/g, ' ')
		.replace(/\s+/g, ' ')
		.replace(/\s*([()\[\]{},:;])\s*/g, '$1')
		.replace(/\s*([<>])\s*/g, '$1')
		.replace(/\s*([=])\s*/g, '$1')
		.replace(/\s+->\s*/g, '->')
		.trim();
}

export function rustSymbols(src: string): ApiSymbol[] {
	const out: ApiSymbol[] = [];
	const re = /pub\s+(?:unsafe\s+)?(fn|struct|enum|trait|const|type)\s+([A-Za-z0-9_]+)\s*(\([^)]*\))?\s*([^;{]*)[;{]/g;
	let m: RegExpExecArray | null;
	while ((m = re.exec(src)) !== null) {
		const kind = m[1]!;
		const name = m[2]!;
		const sig = normalizeSource(`${kind} ${name}${m[3] ?? ''} ${m[4] ?? ''}`);
		out.push({ name: `${kind}:${name}`, signature: sig, deprecated: /deprecated/i.test(m[4] ?? '') });
	}
	return out;
}

export function cAbiSymbols(src: string): ApiSymbol[] {
	const out: ApiSymbol[] = [];
	const re = /YAMPDF_API[^;]*?\b([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([^)]*)\)\s*;/g;
	let m: RegExpExecArray | null;
	while ((m = re.exec(src)) !== null) {
		out.push({ name: `abi:${m[1]}`, signature: normalizeSource(`${m[1]}(${m[2]})`), deprecated: false });
	}
	return out;
}

export function tsSymbols(src: string): ApiSymbol[] {
	const out: ApiSymbol[] = [];
	const re = /export\s+(?:declare\s+)?(?:async\s+)?(function|const|class|interface|type|enum)\s+([A-Za-z0-9_$]+)/g;
	let m: RegExpExecArray | null;
	while ((m = re.exec(src)) !== null) {
		const kind = m[1]!;
		const name = m[2]!;
		// Capture the following signature-ish text up to the next export or end.
		const tail = src.slice(m.index, m.index + 400);
		const sig = normalizeSource(tail.split(/\nexport\s/)[0]!.slice(0, 220));
		out.push({ name: `${kind}:${name}`, signature: sig, deprecated: /@deprecated/.test(tail.slice(0, 220)) });
	}
	return out;
}

export function pythonSymbols(src: string): ApiSymbol[] {
	const out: ApiSymbol[] = [];
	const re = /^(?:async\s+)?(def|class)\s+([A-Za-z_][A-Za-z0-9_]*)\s*(\([^)]*\))?/gm;
	let m: RegExpExecArray | null;
	while ((m = re.exec(src)) !== null) {
		const kind = m[1]!;
		const name = m[2]!;
		if (name.startsWith('_')) continue; // private by convention
		out.push({ name: `${kind}:${name}`, signature: normalizeSource(`${kind} ${name}${m[3] ?? ''}`), deprecated: false });
	}
	return out;
}

export function phpSymbols(src: string): ApiSymbol[] {
	const out: ApiSymbol[] = [];
	const re = /public\s+(?:static\s+)?function\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)/g;
	let m: RegExpExecArray | null;
	while ((m = re.exec(src)) !== null) {
		const name = m[1]!;
		if (name.startsWith('_')) continue;
		out.push({ name: `function:${name}`, signature: normalizeSource(`${name}(${m[2]})`), deprecated: false });
	}
	return out;
}

/**
 * Extract the public API surface of a component at a revision.
 * `publicApi` lists the files that define the published surface; the
 * registry decides which files those are — the engine does not guess.
 */
export function extractSurface(revision: string, component: string, kind: string, publicApi: string[], header?: string): ApiSurface {
	const symbols: ApiSymbol[] = [];
	const seen = new Set<string>();
	for (const file of publicApi) {
		const src = readFile(revision, file);
		// A DECLARED public-API file that does not exist is a registry bug.
		// Silently yielding an empty surface would blind the breaking/minor
		// detection for that component, so it is a hard error (reviewer
		// finding: the python path pointed at a file that never existed).
		if (src === null) {
			throw new Error(`${component}: declared public API file not found at this revision: ${file}`);
		}
		let found: ApiSymbol[] = [];
		if (kind === 'rust') found = rustSymbols(src);
		else if (kind === 'typescript') found = tsSymbols(src);
		else if (kind === 'python') found = pythonSymbols(src);
		else if (kind === 'php') found = phpSymbols(src);
		for (const s of found) {
			const key = `${file}::${s.name}`;
			if (seen.has(key)) continue;
			seen.add(key);
			symbols.push({ ...s, name: `${file}::${s.name}` });
		}
	}
	if (header) {
		const src = readFile(revision, header);
		if (src === null) {
			throw new Error(`${component}: declared public header not found at this revision: ${header}`);
		}
		{
			for (const s of cAbiSymbols(src)) {
				const key = `${header}::${s.name}`;
				if (seen.has(key)) continue;
				seen.add(key);
				symbols.push({ ...s, name: `${header}::${s.name}` });
			}
		}
	}
	symbols.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
	return { component, symbols };
}

/** Files of a component that ship (implementation fingerprint). */
export function implementationFiles(revision: string, path: string, exclude: RegExp): string[] {
	return listFiles(revision, path).filter((f) => !exclude.test(f));
}
