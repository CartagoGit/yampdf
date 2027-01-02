#!/usr/bin/env bun
// GitHub Release metadata writer for tags already placed by the Release Engine.
import { spawnSync } from 'node:child_process';
import type { CommandRunner } from '../release.script.ts';
import { ROOT } from './git.helper.ts';
import { buildReleaseNotes } from './release-notes.service.ts';
import { githubRepository, publishReleaseNotices, readRemoteMainRevision, readRemoteReleaseTagObjects, type ReleaseNotice } from './release-publication.service.ts';
import { projectTagDefersRegistryAliases } from './release-registry-scope.service.ts';
import { parseReleaseTag } from './registry.helper.ts';
import { compareVersions, parseVersion, tryParseVersion } from './version.helper.ts';

const COMPONENT_PREFIX = /^[a-z][a-z0-9-]*\/v$/u;

const systemRunner: CommandRunner = (command, args, cwd = ROOT) => {
	const result = spawnSync(command, [...args], { cwd, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
	return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? String(result.error ?? '') };
};

function isPrerelease(version: string): boolean {
	const parsed = parseVersion(version);
	return parsed.major === 0 || parsed.prerelease !== undefined;
}

export async function publishExistingTags(args: readonly string[], root = ROOT, runner = systemRunner): Promise<void> {
	const optionNames = args.map((arg) => arg.split('=', 1)[0]);
	const version = args.find((arg) => arg.startsWith('--version='))?.slice('--version='.length);
	const revision = args.find((arg) => arg.startsWith('--revision='))?.slice('--revision='.length);
	const all = args.includes('--all');
	const apply = args.includes('--apply');
	if (new Set(optionNames).size !== optionNames.length || args.some((arg) => arg !== '--all' && arg !== '--apply' && arg !== '--json'
		&& !arg.startsWith('--version=') && !arg.startsWith('--revision='))
		|| (all ? version !== undefined || revision !== undefined : !version || !revision || !tryParseVersion(version))) {
		throw new Error('usage: publish.script.ts (--all | --version=<project-version> --revision=<validated-main-sha>) [--apply] [--json]');
	}

	const origin = runner('git', ['remote', 'get-url', 'origin'], root);
	if (origin.status !== 0) throw new Error('Could not resolve the GitHub origin');
	const repository = githubRepository(origin.stdout);
	const repositoryUrl = `https://github.com/${repository}`;
	const remoteObjects = readRemoteReleaseTagObjects(runner, root);
	const remoteTags = new Map([...remoteObjects].map(([tag, entry]) => [tag, entry.commit]));
	const mainRevision = readRemoteMainRevision(runner, root);
	const releaseTags = [...remoteTags].flatMap(([tag, sha]) => {
		const identity = parseReleaseTag(tag);
		return identity ? [{ tag, sha, ...identity }] : [];
	});
	const projectTags = releaseTags.filter(({ prefix }) => prefix === 'v')
		.sort((left, right) => compareVersions(left.version, right.version));
	const selected = all ? projectTags.map(({ tag }) => tag) : [`v${version}`];
	const notices: ReleaseNotice[] = [];
	for (const projectTag of selected) {
		const target = remoteTags.get(projectTag);
		if (!target || (!all && target !== revision)) throw new Error(`Origin ${projectTag} does not match the requested release revision`);
		if (runner('git', ['merge-base', '--is-ancestor', target, mainRevision], root).status !== 0) {
			throw new Error(`Release ${projectTag} at ${target} is not verifiably in origin/main`);
		}
		const { project, components, moduleTags } = buildReleaseNotes({
			root, revision: target, repositoryUrl, projectTag,
			deferRegistryAliases: projectTagDefersRegistryAliases(projectTag, target, root, remoteObjects.get(projectTag)!.objectId),
			publishedRegistryAlias: (tag) => remoteTags.has(tag),
		});
		if (project.tag !== projectTag) throw new Error(`Changelog generator returned ${project.tag} for ${projectTag}`);
		const prerelease = isPrerelease(project.version);
		// Components on earlier commits are linked in the project notes but
		// are published with the project release that first carried their tag.
		for (const note of moduleTags) {
			for (const tag of [note.tag, note.componentTag]) {
				if (remoteTags.get(tag) !== target) throw new Error(`Origin tag ${tag} does not resolve to ${target}`);
			}
		}
		for (const note of [...components, ...moduleTags, project]) {
			if (remoteTags.get(note.tag) === target) {
				notices.push({
					...note, title: `${note.title} v${note.version}`, revision: target, tagObject: remoteObjects.get(note.tag)!.objectId,
					prerelease: prerelease || parseVersion(note.version).prerelease !== undefined,
				});
			}
		}
	}
	const selectedRevisions = new Set(selected.map((tag) => remoteTags.get(tag)));
	const planned = new Set(notices.map((notice) => notice.tag));
	const unaccounted = releaseTags.filter(({ tag, prefix }) => COMPONENT_PREFIX.test(prefix) && !planned.has(tag));
	const atSelectedRelease = unaccounted.filter(({ sha }) => selectedRevisions.has(sha));
	if (atSelectedRelease.length > 0) throw new Error(`No mechanical release notes for ${atSelectedRelease.map(({ tag }) => tag).join(', ')}`);
	if (all && unaccounted.length > 0) {
		throw new Error('One or more origin release tags lack an exact project tag association');
	}
	const latestStable = projectTags.filter(({ version }) => !isPrerelease(version)).at(-1)?.tag;
	const report = await publishReleaseNotices(runner, root, repository, notices, apply, latestStable, () => Bun.sleep(1250));
	if (args.includes('--json')) console.log(JSON.stringify(report, null, 2));
	else for (const { tag, action, url } of report) console.log(`${action} ${tag}${url ? ` ${url}` : ''}`);
}

if (import.meta.main) {
	try { await publishExistingTags(process.argv.slice(2)); }
	catch (error) {
		console.error(`RELEASE NOTES REFUSED: ${error instanceof Error ? error.message : String(error)}`);
		process.exitCode = 1;
	}
}
