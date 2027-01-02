import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { CommandRunner } from '../release.script.ts';
import { parseReleaseTag } from './registry.helper.ts';

const SHA = /^[a-f0-9]{40}$/u;

export interface ReleaseNotice {
	readonly tag: string;
	readonly revision: string;
	readonly tagObject?: string;
	readonly title: string;
	readonly body: string;
	readonly prerelease: boolean;
}

interface ExistingRelease {
	readonly tag: string;
	readonly url: string;
	readonly title: string | null;
	readonly body: string;
	readonly draft: boolean;
	readonly prerelease: boolean;
	readonly assets: number;
}

export interface PublicationResult {
	readonly tag: string;
	readonly action: 'would-create' | 'would-fill' | 'existing' | 'created' | 'filled';
	readonly url?: string;
}

function run(runner: CommandRunner, command: string, args: readonly string[], root: string): string {
	const result = runner(command, args, root);
	if (result.status !== 0) throw new Error(`${command} ${args.slice(0, 3).join(' ')} failed: ${result.stderr.trim()}`);
	return result.stdout.trim();
}

export function githubRepository(origin: string): string {
	const match = origin.trim().match(/^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?\/?$/u);
	if (!match || match[1]!.split('/').some((part) => part === '.' || part === '..')) {
		throw new Error('Release announcements require an unambiguous github.com origin');
	}
	return match[1]!;
}

export function readRemoteMainRevision(runner: CommandRunner, root: string): string {
	const main = run(runner, 'git', ['ls-remote', '--heads', 'origin', 'refs/heads/main'], root);
	const revision = main.match(/^([a-f0-9]{40})\s+refs\/heads\/main$/u)?.[1];
	if (!revision) throw new Error('Could not verify origin/main');
	return revision;
}

interface RemoteReleaseTag {
	readonly objectId: string;
	readonly commit: string;
}

/** Preserve the advertised object identity as well as the peeled commit. */
export function readRemoteReleaseTagObjects(runner: CommandRunner, root: string, selectedTag?: string | readonly string[]): Map<string, RemoteReleaseTag> {
	const objects = new Map<string, string>();
	const peeled = new Map<string, string>();
	const selection = typeof selectedTag === 'string' ? [selectedTag] : selectedTag;
	if (selection?.length === 0) return new Map();
	const refs = selection?.flatMap(tag => [`refs/tags/${tag}`, `refs/tags/${tag}^{}`]) ?? [];
	for (const line of run(runner, 'git', ['ls-remote', '--tags', 'origin', ...refs], root).split('\n')) {
		if (!line) continue;
		const [sha, ref] = line.split('\t');
		if (!sha || !SHA.test(sha) || !ref?.startsWith('refs/tags/')) throw new Error('Invalid origin tag advertisement');
		const name = ref.slice('refs/tags/'.length);
		const isPeeled = name.endsWith('^{}');
		const tag = isPeeled ? name.slice(0, -3) : name;
		const entries = isPeeled ? peeled : objects;
		if (entries.has(tag)) throw new Error(`Duplicate origin tag advertisement for ${name}`);
		entries.set(tag, sha);
	}
	for (const tag of peeled.keys()) if (!objects.has(tag)) throw new Error(`Missing origin tag object for ${tag}`);
	return new Map([...objects].map(([tag, objectId]) => [tag, { objectId, commit: peeled.get(tag) ?? objectId }]));
}

function existingReleases(runner: CommandRunner, root: string, repository: string): Map<string, ExistingRelease> {
	const pages: unknown = JSON.parse(run(runner, 'gh', ['api', '--paginate', '--slurp', `repos/${repository}/releases?per_page=100`], root));
	if (!Array.isArray(pages) || !pages.every(Array.isArray)) throw new Error('Invalid GitHub release list');
	const existing = new Map<string, ExistingRelease>();
	for (const row of pages.flat()) {
		if (typeof row?.tag_name !== 'string' || typeof row.html_url !== 'string' || (row.name !== null && typeof row.name !== 'string')
			|| (row.body !== null && typeof row.body !== 'string') || typeof row.draft !== 'boolean'
			|| typeof row.prerelease !== 'boolean' || !Array.isArray(row.assets)) {
			throw new Error('Invalid GitHub release record');
		}
		if (existing.has(row.tag_name)) throw new Error(`Multiple GitHub releases for ${row.tag_name}`);
		existing.set(row.tag_name, {
			tag: row.tag_name, url: row.html_url, title: row.name, body: row.body ?? '', draft: row.draft,
			prerelease: row.prerelease, assets: row.assets.length,
		});
	}
	return existing;
}

/**
 * Publish only missing release metadata, after checking every notice against
 * origin. A retry preserves existing notes and resumes missing or empty releases.
 */
export async function publishReleaseNotices(
	runner: CommandRunner,
	root: string,
	repository: string,
	notices: readonly ReleaseNotice[],
	apply: boolean,
	latestProjectTag?: string,
	pace: () => Promise<void> = async () => {},
): Promise<PublicationResult[]> {
	if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u.test(repository)) throw new Error('Invalid GitHub repository');
	const tags = readRemoteReleaseTagObjects(runner, root);
	const existing = existingReleases(runner, root, repository);
	const seen = new Set<string>();
	for (const notice of notices) {
		if (!parseReleaseTag(notice.tag) || !SHA.test(notice.revision) || !notice.title.trim() || !notice.body.trim()) {
			throw new Error(`Invalid release notice for ${notice.tag}`);
		}
		if (seen.has(notice.tag)) throw new Error(`Duplicate planned release notice for ${notice.tag}`);
		seen.add(notice.tag);
		const ref = tags.get(notice.tag);
		if (ref?.commit !== notice.revision) throw new Error(`Origin tag ${notice.tag} does not resolve to ${notice.revision}`);
		if (notice.tagObject && ref.objectId !== notice.tagObject) throw new Error(`Origin tag object for ${notice.tag} changed since planning`);
		if (existing.get(notice.tag)?.draft) throw new Error(`GitHub release ${notice.tag} is an existing draft`);
	}
	const written: Array<{ notice: ReleaseNotice; previous?: ExistingRelease }> = [];
	const results: PublicationResult[] = [];
	for (const notice of notices) {
		const found = existing.get(notice.tag);
		if (found?.body.trim()) {
			results.push({ tag: notice.tag, action: 'existing', url: found.url });
			continue;
		}
		if (!apply) {
			results.push({ tag: notice.tag, action: found ? 'would-fill' : 'would-create' });
			continue;
		}
		if (written.length > 0) await pace();
		const directory = mkdtempSync(join(tmpdir(), 'yampdf-release-notes-'));
		try {
			const notes = join(directory, 'release.md');
			writeFileSync(notes, `${notice.body.trimEnd()}\n`, { flag: 'wx' });
			const latest = notice.tag === latestProjectTag && /^v/.test(notice.tag) && !notice.prerelease ? '--latest' : '--latest=false';
			const parameters = ['release', found ? 'edit' : 'create', notice.tag, '--repo', repository, '--notes-file', notes];
			if (!found) parameters.push('--verify-tag', '--title', notice.title, latest, ...(notice.prerelease ? ['--prerelease'] : []));
			const url = run(runner, 'gh', parameters, root);
			written.push({ notice, previous: found });
			results.push({ tag: notice.tag, action: found ? 'filled' : 'created', url });
		} finally {
			rmSync(directory, { recursive: true, force: true });
		}
	}
	if (written.length > 0) {
		const updatedTags = readRemoteReleaseTagObjects(runner, root);
		const published = existingReleases(runner, root, repository);
		for (const { notice, previous } of written) {
			const release = published.get(notice.tag);
			const ref = updatedTags.get(notice.tag);
			if (ref?.commit !== notice.revision || (notice.tagObject && ref.objectId !== notice.tagObject) || !release || release.draft
				|| release.title !== (previous ? previous.title : notice.title) || release.body.trimEnd() !== notice.body.trimEnd()
				|| release.prerelease !== (previous?.prerelease ?? notice.prerelease) || release.assets !== (previous?.assets ?? 0)) {
				throw new Error(`Could not verify published release ${notice.tag} at ${notice.revision}`);
			}
		}
	}
	return results;
}
