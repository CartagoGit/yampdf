import { resolvePackageDistributions } from '../../../../libs/package-downloads/downloads.registry.ts';
import { compileCapabilityCatalog, type CapabilityCompilerOptions } from '../../../../libs/capabilities/capability-compiler.service.ts';
import type { CompiledCapabilityCatalog } from '../../../../libs/capabilities/capability.model.ts';

const catalogs = new Map<string, Promise<CompiledCapabilityCatalog>>();

export function previewCapabilityCatalog(
	root: string,
	options: CapabilityCompilerOptions = {},
): Promise<CompiledCapabilityCatalog> {
	if (options.installations) return compileCapabilityCatalog(root, options);
	const key = `${root}\0${options.bindingsDirectory ?? ''}`;
	const existing = catalogs.get(key);
	if (existing) return existing;
	const installations = Object.fromEntries(
		resolvePackageDistributions(root).map(({ identity, installation }) => [identity.componentId, installation]),
	);
	const catalog = compileCapabilityCatalog(root, { ...options, installations });
	catalogs.set(key, catalog);
	void catalog.catch(() => catalogs.delete(key));
	return catalog;
}
