import { CANONICAL_RELEASE_REPOSITORY } from '../../../libs/package-downloads/downloads.model.ts';
import catalog from '../../../releases/components.json';
import { githubReleaseRevisionPattern } from './release-asset-plan.service.ts';

export const npmReadmePath = catalog.components.ts.packageReadme;
const repository = `https://github.com/${CANONICAL_RELEASE_REPOSITORY}`;
const sdkPath = catalog.components.ts.path;
const mainSource = `${repository}/tree/main/${sdkPath}`;
const sourceLink = `(${mainSource})`;

/** Pin the SDK source link while leaving authored documentation and project links intact. */
export function projectNpmReadme(source: string, commit: string): string {
	if (!githubReleaseRevisionPattern.test(commit) || source.split(sourceLink).length !== 2) {
		throw new Error('npm README must link once to the canonical TypeScript SDK and use a full source revision');
	}
	return source.replace(sourceLink, `(${repository}/tree/${commit}/${sdkPath})`);
}

/** Older tagged sources lack the projection marker and retain their original admission rules. */
export function verifyNpmReadme(source: string | null, commit: string, readPackaged: () => string): void {
	if (source?.includes(sourceLink) && readPackaged() !== projectNpmReadme(source, commit)) {
		throw new Error('The npm archive README does not match the exact certified SDK source');
	}
}
