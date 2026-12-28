import { CANONICAL_RELEASE_REPOSITORY } from '../../../libs/package-downloads/downloads.model.ts';
import { githubReleaseRevisionPattern } from './release-asset-plan.service.ts';

const repository = `https://github.com/${CANONICAL_RELEASE_REPOSITORY}`;

export function packageSourceUrl(sdkPath: string, commit = 'main'): string {
	return `${repository}/tree/${commit}/${sdkPath}`;
}

export function hasPackageSourceLink(readme: string | null, sdkPath: string): readme is string {
	return readme?.includes(`(${packageSourceUrl(sdkPath)})`) ?? false;
}

function replacePackageSource(
	text: string, sdkPath: string, commit: string, prefix: string, suffix: string,
): string {
	const marker = `${prefix}${packageSourceUrl(sdkPath)}${suffix}`;
	if (!githubReleaseRevisionPattern.test(commit) || text.split(marker).length !== 2) {
		throw new Error('Package documentation must link once to the canonical SDK and use a full source revision');
	}
	return text.replace(marker, `${prefix}${packageSourceUrl(sdkPath, commit)}${suffix}`);
}

export function projectPackageReadme(readme: string, sdkPath: string, commit: string): string {
	return replacePackageSource(readme, sdkPath, commit, '(', ')');
}

export function projectPythonPackageManifest(manifest: string, sdkPath: string, commit: string): string {
	return replacePackageSource(manifest, sdkPath, commit, '"SDK source" = "', '"');
}

export function verifyPythonPackageMetadata(metadata: string, readme: string, sdkPath: string, commit: string): void {
	const normalized = metadata.replaceAll('\r\n', '\n');
	const boundary = normalized.indexOf('\n\n');
	const headers = normalized.slice(0, boundary).split('\n');
	const sdkLinks = headers.filter(line => /^Project-URL: SDK source,/iu.test(line));
	const description = normalized.slice(boundary + 2);
	const usesFlitMetadata = headers.includes('Metadata-Version: 2.5');
	// Flit writes one framing newline after the unchanged Markdown body.
	const expectedDescription = usesFlitMetadata ? `${readme}\n` : readme;
	if (boundary < 0 || sdkLinks.length !== 1 || sdkLinks[0] !== `Project-URL: SDK source, ${packageSourceUrl(sdkPath, commit)}`
		|| description !== expectedDescription || (usesFlitMetadata
			&& (!headers.includes('License-Expression: BSD-3-Clause') || !headers.includes('License-File: LICENSE')))) {
		throw new Error('Python wheel metadata differs from the exact certified SDK README and source link');
	}
}
