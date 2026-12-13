import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { nativeWorkerOptionalDependencies } from '../../../../libs/native/platform-package.service.ts';

function nativeWorkerNames(coreVersion: string): Set<string> {
	return new Set(Object.keys(nativeWorkerOptionalDependencies(coreVersion)));
}

export function nativeDependencyDrift(root: string, manifest: string, coreVersion: string): string | null {
	const workerNames = nativeWorkerNames(coreVersion);
	const packagePath = join(root, manifest);
	const packageJson = JSON.parse(readFileSync(packagePath, 'utf8')) as { optionalDependencies?: Record<string, string> };
	const actual = Object.keys(packageJson.optionalDependencies ?? {}).filter((name) => workerNames.has(name));
	return actual.length === 0
		? null
		: `${manifest} must not declare bundled native worker optionalDependencies (core ${coreVersion}): ${actual.sort().join(', ')}`;
}

export function writeNativeDependencies(root: string, manifest: string, coreVersion: string): void {
	const path = join(root, manifest);
	const packageJson = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
	const workerNames = nativeWorkerNames(coreVersion);
	const optionalDependencies = packageJson.optionalDependencies as Record<string, unknown> | undefined;
	if (optionalDependencies && typeof optionalDependencies === 'object' && !Array.isArray(optionalDependencies)) {
		for (const name of workerNames) delete optionalDependencies[name];
		if (Object.keys(optionalDependencies).length === 0) delete packageJson.optionalDependencies;
	}
	writeFileSync(path, `${JSON.stringify(packageJson, null, '\t')}\n`);
}
