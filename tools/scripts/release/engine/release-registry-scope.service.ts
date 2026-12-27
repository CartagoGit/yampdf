import { git, readFile, type Root } from './git.helper.ts';
import { readRemoteReleaseTagObjects } from './release-publication.service.ts';
import { compareVersions, tryParseVersion } from './version.helper.ts';

export const NPM_ONLY_TAG_MARKER = 'YamPdf registry publication scope: npm only';

export function projectTagDefersRegistryAliases(tag: string, revision: string, root: Root, expectedTagObject?: string): boolean {
	const ref = `refs/tags/${tag}`;
	const raw = git(['for-each-ref', '--count=1', '--format=%(objectname)%0a%(objecttype)%0a%(contents)', ref], root);
	const [objectId, objectType, title, blank, marker] = raw.split('\n');
	if (expectedTagObject && objectId !== expectedTagObject) {
		throw new Error(`Local project tag object for ${tag} does not match origin`);
	}
	return objectType === 'tag' && title === `YamPdf ${tag} (BSD-3-Clause)` && blank === ''
		&& marker === NPM_ONLY_TAG_MARKER && git(['rev-parse', '--verify', `${objectId}^{commit}`], root).trim() === revision;
}

/** A local annotation can explain a missing resolver tag only when origin has the same object. */
export function originProjectTagDefersRegistryAliases(tag: string, revision: string, root: Root): boolean {
	const remote = readRemoteReleaseTagObjects((_command, args) => ({
		status: 0, stdout: git([...args], root), stderr: '',
	}), root, tag).get(tag);
	if (remote?.commit !== revision) throw new Error(`Origin project tag ${tag} does not resolve to ${revision}`);
	return projectTagDefersRegistryAliases(tag, revision, root, remote.objectId);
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
