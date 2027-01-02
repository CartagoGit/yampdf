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
import { listFiles, readFile, type Root } from './git.helper.ts';
import type { ApiSymbol, ApiSurface } from './analyzer.model.ts';
import { canonicalRepositoryPath } from './registry.helper.ts';
import * as ts from 'typescript';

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
	const sourceFile = ts.createSourceFile('public-api.ts', src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
	const functions = new Map<string, { signatures: string[]; deprecated: boolean; overloads: string[] }>();
	const collectFunction = (node: ts.Node): void => {
		if (ts.isFunctionDeclaration(node) && node.name
			&& node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)) {
			const name = node.name.text;
			const bodyStart = node.body?.getStart(sourceFile) ?? node.getEnd();
			const signature = normalizeSource(src.slice(node.getStart(sourceFile), bodyStart).replace(/;\s*$/, ''));
			const entry = functions.get(name) ?? { signatures: [], deprecated: false, overloads: [] };
			if (!node.body) entry.overloads.push(signature);
			else entry.signatures.push(signature);
			entry.deprecated ||= ts.getJSDocTags(node).some((tag) => tag.tagName.text === 'deprecated');
			functions.set(name, entry);
		}
		ts.forEachChild(node, collectFunction);
	};
	collectFunction(sourceFile);
	for (const [name, entry] of functions) {
		// If overloads exist, their declarations are the public signature set;
		// the implementation signature and body are not visible to callers.
		const signatures = entry.overloads.length ? entry.overloads : entry.signatures;
		out.push({
			name: `function:${name}`,
			signature: signatures.join(' | '),
			deprecated: entry.deprecated,
		});
	}

	// Other exported declaration kinds retain their established extraction
	// behavior; only functions need AST-bounded signature extraction.
	const re = /export\s+(?:declare\s+)?(?:async\s+)?(function|const|class|interface|type|enum)\s+([A-Za-z0-9_$]+)/g;
	let m: RegExpExecArray | null;
	while ((m = re.exec(src)) !== null) {
		const kind = m[1]!;
		if (kind === 'function') continue;
		const name = m[2]!;
		// Capture the following signature-ish text up to the next export or end.
		const tail = src.slice(m.index, m.index + 400);
		const sig = normalizeSource(tail.split(/\nexport\s/)[0]!.slice(0, 220));
		out.push({ name: `${kind}:${name}`, signature: sig, deprecated: /@deprecated/.test(tail.slice(0, 220)) });
	}
	// Compare each named export independently of its siblings.
	for (const node of sourceFile.statements) {
		if (!ts.isExportDeclaration(node) || !node.exportClause || !ts.isNamedExports(node.exportClause)) continue;
		const source = node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)
			? ` from ${JSON.stringify(node.moduleSpecifier.text)}`
			: '';
		for (const specifier of node.exportClause.elements) {
			const name = specifier.name.text;
			const binding = specifier.propertyName?.text ?? name;
			const typeOnly = node.isTypeOnly || specifier.isTypeOnly;
			const kind = typeOnly || /^[A-Z]/.test(name) ? 'type' : 'value';
			const signature = `${typeOnly ? 'type' : 'value'} ${binding} as ${name}${source}`;
			out.push({ name: `${kind}:${name}`, signature, deprecated: false, reExport: true });
		}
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
	// Class methods (public API of the client class).
	const re = /public\s+(?:static\s+)?function\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)/g;
	let m: RegExpExecArray | null;
	while ((m = re.exec(src)) !== null) {
		const name = m[1]!;
		if (name.startsWith('_')) continue;
		out.push({ name: `function:${name}`, signature: normalizeSource(`${name}(${m[2]})`), deprecated: false });
	}
	// Namespace-level functions: the PHP binding's FUNCTIONAL API (render,
	// renderBatch, repeat, merge, split, inspect, compose, save, version).
	// They are the package's published surface, not class internals.
	const fn = /^\s*function\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)/gm;
	while ((m = fn.exec(src)) !== null) {
		const name = m[1]!;
		if (name.startsWith('_')) continue;
		if (out.some((s) => s.name === `function:${name}`)) continue;
		out.push({ name: `function:${name}`, signature: normalizeSource(`${name}(${m[2]})`), deprecated: false });
	}
	return out;
}

/** Read the deterministic public surface produced by SDK toolchains. */
export function sdkSnapshotSymbols(source: string, file: string): ApiSymbol[] {
	let value: unknown;
	try {
		value = JSON.parse(source);
	} catch {
		throw new Error(`${file}: invalid SDK API snapshot JSON`);
	}
	if (!Array.isArray(value) || value.length === 0) {
		throw new Error(`${file}: SDK API snapshot has no public symbols`);
	}
	const names = new Set<string>();
	return value.map((item, index) => {
		const entry = item as Partial<ApiSymbol> | null;
		if (!entry || typeof entry.name !== 'string' || entry.name.trim().length === 0
			|| typeof entry.signature !== 'string' || entry.signature.trim().length === 0
			|| typeof entry.deprecated !== 'boolean') {
			throw new Error(`${file}: invalid SDK API symbol at index ${index}`);
		}
		const name = entry.name.includes(':') ? entry.name : `symbol:${entry.name}`;
		const exportedName = name.slice(name.indexOf(':') + 1);
		if (names.has(exportedName)) throw new Error(`${file}: duplicate SDK API symbol ${exportedName}`);
		names.add(exportedName);
		return { name, signature: entry.signature, deprecated: entry.deprecated };
	});
}

/**
 * Extract the public API surface of a component at a revision.
 * `publicApi` lists the files that define the published surface; the
 * registry decides which files those are — the engine does not guess.
 */
export function extractSurface(
	revision: string,
	component: string,
	kind: string,
	publicApi: string[],
	header?: string,
	// A DECLARED file that does not exist is a registry bug — UNLESS this
	// is the BASELINE revision, where a file added later simply does not
	// exist yet (its symbols are new, not missing).
	options: { strict?: boolean } = {},
	root?: Root,
): ApiSurface {
	const strict = options.strict ?? true;
	// One symbol per NAME across the component's public files: a re-export
	// and its declaration are the same published symbol.
	const byName = new Map<string, ApiSymbol>();
	for (const file of publicApi) {
		const src = readFile(revision, file, root);
		// A DECLARED public-API file that does not exist is a registry bug.
		// Silently yielding an empty surface would blind the breaking/minor
		// detection for that component, so it is a hard error (reviewer
		// finding: the python path pointed at a file that never existed).
		if (src === null) {
			if (strict) {
				throw new Error(`${component}: declared public API file not found at this revision: ${file}`);
			}
			continue;
		}
		let found: ApiSymbol[] = [];
		if (kind === 'rust') found = rustSymbols(src);
		else if (kind === 'typescript') found = tsSymbols(src);
		else if (kind === 'python') found = pythonSymbols(src);
		else if (kind === 'php') found = phpSymbols(src);
		else if (kind === 'go' || kind === 'dotnet' || kind === 'java' || kind === 'ruby') found = sdkSnapshotSymbols(src, file);
		for (const s of found) {
			// The key is the EXPORTED NAME, not the kind: a re-export
			// (\`value:version\`) and its declaration (\`function:version\`)
			// are the same published symbol.
			const key = s.name.slice(s.name.indexOf(':') + 1);
			const previous = byName.get(key);
			// A declaration beats a re-export; otherwise the first wins.
			if (previous && !(previous.reExport && !s.reExport)) continue;
			byName.set(key, { ...s, name: `${canonicalRepositoryPath(file)}::${s.name}` });
		}
	}
	if (header) {
		const src = readFile(revision, header, root);
		if (src === null) {
			if (strict) {
				throw new Error(`${component}: declared public header not found at this revision: ${header}`);
			}
		} else {
			for (const s of cAbiSymbols(src)) {
				const key = s.name.slice(s.name.indexOf(':') + 1);
				const previous = byName.get(key);
				if (previous && !(previous.reExport && !s.reExport)) continue;
				byName.set(key, { ...s, name: `${canonicalRepositoryPath(header)}::${s.name}` });
			}
		}
	}
	const symbols = [...byName.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
	return { component, symbols };
}

/** Files of a component that ship (implementation fingerprint). */
export function implementationFiles(revision: string, path: string, exclude: RegExp, root?: Root): string[] {
	return listFiles(revision, path, root).filter((f) => !exclude.test(f));
}
