import { git, readFile, tagRevision, type Root } from './git.helper.ts';
import { compareVersions, tryParseVersion } from './version.helper.ts';

export const NPM_ONLY_TAG_MARKER = 'YamPdf registry publication scope: npm only';

export function projectTagDefersRegistryAliases(tag: string, revision: string, root: Root): boolean {
	const ref = `refs/tags/${tag}`;
	if (tagRevision(ref, root) !== revision) return false;
	const annotation = git(['for-each-ref', '--count=1', '--format=%(objecttype)%0a%(contents)', ref], root);
	return annotation.startsWith(`tag\nYamPdf ${tag} (BSD-3-Clause)\n\n${NPM_ONLY_TAG_MARKER}\n`);
}

/** Guard the project tag itself against implicit registry version discovery. */
export function assertNpmOnlyProjectTag(version: string, revision: string, root: Root): void {
	const composer = readFile(revision, 'composer.json', root);
	if (composer !== null) {
		const manifest: { version?: unknown } | null = JSON.parse(composer);
		const composerVersion = manifest?.version;
		if (typeof composerVersion !== 'string' || !tryParseVersion(composerVersion) || compareVersions(composerVersion, version) === 0) {
			throw new Error('npm-only release requires the root Composer version to differ from the project tag');
		}
	}
	if (readFile(revision, 'go.mod', root) !== null) {
		throw new Error('npm-only release cannot place a project tag over a root Go module');
	}
}
