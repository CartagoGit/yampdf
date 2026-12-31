import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

interface ComponentPath {
	path?: unknown;
}

interface ComponentsManifest {
	components?: Record<string, ComponentPath>;
}

export interface ProductPaths {
	core: string;
	bindings: {
		ts: string;
		python: string;
		php: string;
		go?: string;
		dotnet?: string;
		java?: string;
	};
}

/** Resolve the core source for a checkout or an extracted package layout. */
export function productCorePath(repoRoot: string): string {
	const root = resolve(repoRoot);
	if (existsSync(join(root, 'releases/components.json'))) {
		try {
			const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { name?: unknown };
			if (manifest.name === 'yampdf') return productPaths(root).core;
		} catch {
			// Package layouts without the repository manifest use their local core path below.
		}
	}
	for (const candidate of [join(root, 'core'), join(root, 'product/yampdf/core')]) {
		if (existsSync(join(candidate, 'Cargo.toml'))) return candidate;
	}
	return join(root, 'core');
}

/** Resolve the product source roots from the release registry. */
export function productPaths(repoRoot: string): ProductPaths {
	const registryPath = resolve(repoRoot, 'releases/components.json');
	const manifest = JSON.parse(readFileSync(registryPath, 'utf8')) as ComponentsManifest;
	const components = manifest.components;
	if (!components) throw new Error(`${registryPath}: missing components object`);

	const pathFor = (id: string): string => {
		const value = components[id]?.path;
		if (typeof value !== 'string' || value.length === 0 || isAbsolute(value)) {
			throw new Error(`${registryPath}: component ${id} has no valid relative path`);
		}
		const resolved = resolve(repoRoot, value);
		const rel = relative(resolve(repoRoot), resolved);
		if (rel === '..' || rel.startsWith(`..${sep}`)) {
			throw new Error(`${registryPath}: component ${id} path escapes the repository`);
		}
		return resolved;
	};

	return {
		core: pathFor('core'),
		bindings: {
			ts: pathFor('ts'),
			python: pathFor('python'),
			php: pathFor('php'),
			go: components.go ? pathFor('go') : undefined,
			dotnet: components.dotnet ? pathFor('dotnet') : undefined,
			java: components.java ? pathFor('java') : undefined,
		},
	};
}
