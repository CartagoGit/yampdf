import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { nativeWorkerOptionalDependencies } from '../../../../libs/native/platform-package.service.ts';

export const TS_PACKAGE_FILE = 'product/yampdf/bindings/ts/package.json';

export function nativeDependencyDrift(root: string, coreVersion: string): string | null {
	const expected = nativeWorkerOptionalDependencies(coreVersion);
	const packagePath = join(root, TS_PACKAGE_FILE);
	const packageJson = JSON.parse(readFileSync(packagePath, 'utf8')) as { optionalDependencies?: Record<string, string> };
	const actual = Object.fromEntries(Object.entries(packageJson.optionalDependencies ?? {}).sort());
	const wanted = Object.fromEntries(Object.entries(expected).sort());
	return JSON.stringify(actual) === JSON.stringify(wanted)
		? null
		: `${TS_PACKAGE_FILE} optionalDependencies do not exactly match core ${coreVersion}`;
}

export function writeNativeDependencies(root: string, coreVersion: string): void {
	const path = join(root, TS_PACKAGE_FILE);
	const packageJson = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
	packageJson.optionalDependencies = nativeWorkerOptionalDependencies(coreVersion);
	writeFileSync(path, `${JSON.stringify(packageJson, null, '\t')}\n`);
}
