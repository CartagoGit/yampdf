#!/usr/bin/env bun
// Release Engine — analyzer contract. Every language adapter implements
// Analyzer: it extracts the PUBLIC API SURFACE of a component as a sorted,
// normalized list of signatures. Two surfaces are compared to decide
// whether a change is compatible. The engine never guesses from prose or
// commit messages: it compares surfaces, deterministically.
// Tools convention §3.1 (TS+Bun).

/** One published symbol with its normalized signature. */
export interface ApiSymbol {
	/** Stable identifier: `kind:name` (e.g. `function:render`, `class:Client`). */
	name: string;
	/** Normalized signature: parameter types, return type, modifiers. */
	signature: string;
	/** Whether the symbol is deprecated (still published, still working). */
	deprecated: boolean;
	/** True when the symbol was found as a re-export, not a declaration. */
	reExport?: boolean;
}

/** The public surface of a component at a given revision. */
export interface ApiSurface {
	component: string;
	/** Sorted by name for a canonical comparison. */
	symbols: ApiSymbol[];
}

/** How a component's public API changed between two surfaces. */
export type ApiChangeKind =
	| 'unchanged'
	| 'added'
	| 'deprecated'
	| 'changed'
	| 'removed';

export interface ApiChange {
	kind: ApiChangeKind;
	/** Symbols whose signature changed (incompatible). */
	changed: string[];
	added: string[];
	deprecated: string[];
	removed: string[];
}

/** Result of analyzing one component. */
export interface ComponentAnalysis {
	component: string;
	/** SHA-256 of the distributed implementation (excludes docs/tests). */
	implementationHash: string;
	/** SHA-256 of the normalized public API surface. */
	publicApiHash: string;
	/** SHA-256 of the neutral contract (job schema + worker protocol version). */
	contractHash: string;
	/** SHA-256 of the production dependency set (manifest + lockfile). */
	dependenciesHash: string;
	/** SHA-256 of the packaged artifact content (what actually ships). */
	packageHash: string;
	/** The extracted public surface. */
	api: ApiSurface;
	/** True when the component's own sources changed in this revision range. */
	changed: boolean;
}

/** A language adapter for the engine. */
export interface Analyzer {
	/** Component kind this analyzer handles (rust | typescript | python | php). */
	kind: string;
	/** Extract the public API surface of a component at the given revision. */
	surface(revision: string, component: string): Promise<ApiSurface>;
	/** Hash of the implementation files that ship (excludes tests/docs). */
	implementationHash(revision: string, component: string): Promise<string>;
	/** Hash of the packaged artifact content. */
	packageHash(revision: string, component: string): Promise<string>;
}

/** Compare two API surfaces — the core of compatibility classification. */
export function diffApi(before: ApiSurface, after: ApiSurface): ApiChange {
	const b = new Map(before.symbols.map((s) => [s.name, s]));
	const a = new Map(after.symbols.map((s) => [s.name, s]));
	const changed: string[] = [];
	const added: string[] = [];
	const deprecated: string[] = [];
	const removed: string[] = [];
	for (const [name, sym] of a) {
		const prev = b.get(name);
		if (!prev) { added.push(name); continue; }
		if (prev.signature !== sym.signature) changed.push(name);
		if (!prev.deprecated && sym.deprecated) deprecated.push(name);
	}
	for (const name of b.keys()) if (!a.has(name)) removed.push(name);
	return {
		kind: changed.length ? 'changed' : removed.length ? 'removed' : deprecated.length ? 'deprecated' : added.length ? 'added' : 'unchanged',
		changed: changed.sort(), added: added.sort(), deprecated: deprecated.sort(), removed: removed.sort(),
	};
}
