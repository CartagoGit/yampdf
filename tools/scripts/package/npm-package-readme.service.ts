import catalog from '../../../releases/components.json';
import { hasPackageSourceLink, projectPackageReadme } from './package-source-link.service.ts';

export const npmReadmePath = catalog.components.ts.packageReadme;
const sdkPath = catalog.components.ts.path;

export function projectNpmReadme(source: string, commit: string): string {
	return projectPackageReadme(source, sdkPath, commit);
}

/** Older tagged sources lack the projection marker and retain their original admission rules. */
export function verifyNpmReadme(source: string | null, commit: string, readPackaged: () => string): void {
	if (hasPackageSourceLink(source, sdkPath) && readPackaged() !== projectNpmReadme(source, commit)) {
		throw new Error('The npm archive README does not match the exact certified SDK source');
	}
}
