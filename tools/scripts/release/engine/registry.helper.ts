#!/usr/bin/env bun
// Release Engine — component registry access. The registry
// (releases/components.json) is the ONLY place where components, their
// manifests, their dependencies and their tag prefixes are declared.
// Adding a language = adding one entry + one analyzer adapter; the engine
// logic does not change.
// Tools convention §3.1 (TS+Bun).
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../../..');

export interface ComponentDef {
	title: string;
	path: string;
	kind: string;
	registry: string | null;
	manifest: string | null;
	versionField: string | null;
	tagPrefix: string | null;
	dependsOn: string[];
	publishable: boolean;
	publicApi: string[];
	/** One path or a list, files or directories; may lie outside `path`. */
	contract?: string | string[];
	validations: string[];
}

export interface Registry {
	schemaVersion: number;
	components: Record<string, ComponentDef>;
}

export function loadRegistry(root = ROOT): Registry {
	const raw = readFileSync(join(root, 'releases/components.json'), 'utf8');
	const parsed = JSON.parse(raw) as Registry;
	for (const [id, c] of Object.entries(parsed.components)) {
		if (!c.path || !c.kind) throw new Error(`component ${id}: missing path/kind`);
		for (const dep of c.dependsOn) {
			if (!parsed.components[dep]) throw new Error(`component ${id}: unknown dependency ${dep}`);
		}
	}
	return parsed;
}

/** Components in dependency order (dependencies first). */
export function topoOrder(registry: Registry): string[] {
	const out: string[] = [];
	const seen = new Set<string>();
	const visit = (id: string): void => {
		if (seen.has(id)) return;
		seen.add(id);
		for (const dep of registry.components[id]?.dependsOn ?? []) visit(dep);
		out.push(id);
	};
	for (const id of Object.keys(registry.components)) visit(id);
	return out;
}

/** Components that depend on `id` (transitively). */
export function dependentsOf(registry: Registry, id: string): string[] {
	const out = new Set<string>();
	const walk = (cur: string): void => {
		for (const [other, def] of Object.entries(registry.components)) {
			if (def.dependsOn.includes(cur) && !out.has(other)) { out.add(other); walk(other); }
		}
	};
	walk(id);
	return [...out].sort();
}
