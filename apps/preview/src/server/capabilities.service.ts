import { compileCapabilityCatalog, type CapabilityCompilerOptions } from '../../../../libs/capabilities/capability-compiler.service.ts';
import type { CompiledCapabilityCatalog } from '../../../../libs/capabilities/capability.model.ts';

const catalogs = new Map<string, Promise<CompiledCapabilityCatalog>>();

export function previewCapabilityCatalog(
	root: string,
	options: CapabilityCompilerOptions = {},
): Promise<CompiledCapabilityCatalog> {
	const key = `${root}\0${options.bindingsDirectory ?? ''}`;
	const existing = catalogs.get(key);
	if (existing) return existing;
	const catalog = compileCapabilityCatalog(root, options);
	catalogs.set(key, catalog);
	void catalog.catch(() => catalogs.delete(key));
	return catalog;
}
