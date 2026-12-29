#!/usr/bin/env bun
// Release Engine — deterministic, offline Git release notes. The exact
// changelog section at the candidate revision is authoritative; Git history
// is used only when that section does not exist.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { dirname, posix } from 'node:path';
import { composerAliasQualificationAt, qualifiedComposerTagAt } from './composer-alias-qualification.service.ts';
import { canonicalRepositoryPath, goModuleTagAt, loadRegistryAt, loadTargetRegistry, parseReleaseTag } from './registry.helper.ts';
import { projectTagDefersRegistryAliases } from './release-registry-scope.service.ts';
import { componentVersionAt } from './planner.service.ts';
import { readReleaseSectionBody, readReleaseSections } from './changelog-section.service.ts';
import { componentReleasePaths, releaseHistoryPaths, scopedReleaseCommits, scopedReleaseDiffPaths, type ReleaseHistoryScope } from './project-changelog.service.ts';
import { git, readFile, resolveRevision, tagRevision, type Root } from './git.helper.ts';
import { lifecycleStageFromPolicy, versionStage } from './lifecycle.helper.ts';
import { compareVersions, tryParseVersion } from './version.helper.ts';

export interface BuildReleaseNotesOptions {
	readonly root: Root;
	readonly revision: string;
	readonly repositoryUrl: string;
	/** Explicit for historical project tags whose manifest is unavailable. */
	readonly projectTag?: string;
	readonly deferRegistryAliases?: boolean;
	readonly publishedRegistryAlias?: (tag: string) => boolean;
}

export interface ReleaseNote {
	readonly tag: string;
	readonly title: string;
	readonly version: string;
	readonly component: string | null;
	readonly body: string;
}

export interface BuiltReleaseNotes {
	readonly revision: string;
	readonly repositoryUrl: string;
	readonly project: ReleaseNote;
	/** Full component/version/tag matrix carried by the exact packaged ledger. */
	readonly components: readonly ReleaseNote[];
	/** Additional Go module resolver releases first shipped at this revision. */
	readonly moduleTags: readonly (ReleaseNote & { componentTag: string })[];
	/** Bodies keyed by tag for annotation and publisher consumers. */
	readonly byTag: Readonly<Record<string, string>>;
}

interface Ledger {
	versions?: Record<string, string>;
	lastRelease?: { tag?: string; revision?: string; versions?: Record<string, string> };
}

function parseRepositoryUrl(value: string): string {
	let url: URL;
	try { url = new URL(value); }
	catch { throw new Error('repositoryUrl must be an HTTPS GitHub repository URL'); }
	if (url.protocol !== 'https:' || url.hostname !== 'github.com' || url.username || url.password || url.search || url.hash) {
		throw new Error('repositoryUrl must be an HTTPS GitHub repository URL');
	}
	const path = url.pathname.replace(/\/+$/u, '').replace(/\.git$/u, '');
	if (!/^\/[^/]+\/[^/]+$/u.test(path)) throw new Error('repositoryUrl must identify one GitHub owner/repository');
	return `https://github.com${path}`;
}

function escapeExpression(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

function tagUrl(repositoryUrl: string, tag: string): string {
	return `${repositoryUrl}/releases/tag/${tag.split('/').map((part) => encodeURIComponent(part)).join('/')}`;
}

function markdownCell(value: string): string {
	return value.replace(/[|\r\n]/gu, ' ').replace(/[<>]/gu, (char) => char === '<' ? '&lt;' : '&gt;');
}

function markdownText(value: string): string {
	return value.replace(/[\\`*_{}\[\]<>|]/gu, '\\$&').replace(/[\r\n\t]/gu, ' ');
}

function pinnedSourceLinks(body: string, changelogPath: string, revision: string, repositoryUrl: string): string {
	const lines = body.split('\n');
	let fence: string | null = null;
	return lines.map((line) => {
		const fenceMatch = /^\s*(`{3,}|~{3,})/u.exec(line);
		if (fenceMatch) {
			const marker = fenceMatch[1]![0]!;
			if (fence === null) fence = marker;
			else if (fence === marker) fence = null;
			return line;
		}
		if (fence !== null) return line;
		return line.replace(/(!?\[[^\]]*\]\()([^\s)]+)(\s+(?:"[^"]*"|'[^']*'))?(\))/gu,
			(match, prefix: string, href: string, title: string | undefined, close: string) => {
				if (/^(?:[a-z][a-z\d+.-]*:|\/\/|\/|#)/iu.test(href)) return match;
				const split = /([?#].*)$/u.exec(href);
				const pathPart = split ? href.slice(0, -split[1]!.length) : href;
				if (!pathPart) return match;
				const normalized = posix.normalize(posix.join(dirname(changelogPath), pathPart));
				if (normalized === '..' || normalized.startsWith('../')) return match;
				const target = normalized.split('/').map((part) => encodeURIComponent(decodeURIComponentSafe(part))).join('/');
				return `${prefix}${repositoryUrl}/blob/${revision}/${target}${split?.[1] ?? ''}${title ?? ''}${close}`;
			});
	}).join('\n');
}

function decodeURIComponentSafe(value: string): string {
	try { return decodeURIComponent(value); }
	catch { return value; }
}

function validVersion(value: unknown, label: string): string {
	if (typeof value !== 'string' || !tryParseVersion(value)) throw new Error(`${label} has an invalid release version`);
	return value;
}

function latestReachableTag(prefix: string, revision: string, root: Root, includePrereleases: boolean, omitRevision = revision): { tag: string; revision: string } | null {
	const candidates = git(['tag', '--merged', revision, '--list', `${prefix}*`], root)
		.split('\n').filter((tag) => {
			const identity = parseReleaseTag(tag);
			return identity?.prefix === prefix && (includePrereleases || !tryParseVersion(identity.version)?.prerelease);
		})
		.map((tag) => ({ tag, revision: tagRevision(tag, root) }))
		.filter((item) => item.revision && item.revision !== omitRevision);
	candidates.sort((left, right) => compareVersions(right.tag.slice(prefix.length), left.tag.slice(prefix.length)));
	return candidates[0] ?? null;
}

function ledgerBaseline(ledger: Ledger, revision: string, root: Root): { tag: string; revision: string } | null {
	const tag = ledger.lastRelease?.tag;
	const expectedRevision = ledger.lastRelease?.revision;
	if (!tag || !expectedRevision) return null;
	const actualRevision = tagRevision(tag, root);
	if (!actualRevision || actualRevision !== expectedRevision || actualRevision === revision) return null;
	const result = spawnSync('git', ['merge-base', '--is-ancestor', actualRevision, revision], { cwd: root, encoding: 'utf8' });
	return result.status === 0 ? { tag, revision: actualRevision } : null;
}

function historyFallback(
	label: string,
	version: string,
	target: string,
	scope: ReleaseHistoryScope,
	baseline: { tag: string; revision: string } | null,
	root: Root,
): string {
	const paths = releaseHistoryPaths(scope);
	const scopeLabel = paths.length === 1 && paths[0] === '.' ? 'the repository' : paths.map((path) => `\`${path}\``).join(', ');
	const header = `No exact ${label} changelog section for ${version} exists at \`${target}\`. This fallback is derived from verified Git history for ${scopeLabel}${baseline ? ` since \`${baseline.tag}\` (\`${baseline.revision}\`)` : ' from repository history (no earlier reachable release tag was found)'}.`;
	const commits = scopedReleaseCommits(baseline?.revision ?? null, target, scope, root);
	const entries = commits.length ? commits.map(({ sha, subject }) => `- \`${markdownText(sha)}\` ${markdownText(subject)}`)
		: ['- No non-merge commits changed this scope in the verified range.'];
	const objectFormat = git(['rev-parse', '--show-object-format'], root).trim();
	const emptyTree = createHash(objectFormat).update('tree 0\0').digest('hex');
	const from = baseline?.revision ?? emptyTree;
	const changed = scopedReleaseDiffPaths(from, target, scope, root);
	const stat = changed.length ? git(['--literal-pathspecs', 'diff', '--no-ext-diff', '--no-renames', '--stat', from, target, '--', ...changed], root).trim() : '';
	const escapedStat = stat.replace(/```/gu, "'''" ).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/gu, ' ');
	return [header, '', 'Verified non-merge commits:', ...entries, '', 'Verified Git diff summary:', '```text', escapedStat || '(no file changes)', '```'].join('\n');
}

function notesBody(section: string | null, label: string, version: string, revision: string, scope: ReleaseHistoryScope, baseline: { tag: string; revision: string } | null, root: Root, changelogPath: string, repositoryUrl: string): string {
	return section === null
		? historyFallback(label, version, revision, scope, baseline, root)
		: pinnedSourceLinks(section, changelogPath, revision, repositoryUrl);
}

function sectionForProject(source: string | null, version: string): string | null {
	const expected = new RegExp(`^## \\[${escapeExpression(version)}\\](?:\\s+-.*)?$`, 'u');
	return source === null ? null : readReleaseSectionBody(source, (heading) => expected.test(heading));
}

function sectionForComponent(source: string | null, version: string): string | null {
	const expected = new RegExp(`^## ${escapeExpression(version)}(?:\\s+-.*)?$`, 'u');
	return source === null ? null : readReleaseSectionBody(source, (heading) => expected.test(heading));
}

const ROADMAP_PATH = 'docs/planning/ROADMAP.md';
const MILESTONES = {
	alpha: { previousStage: 'pre-alpha', resultsHeading: 'Pre-alpha results', roadmapHeading: 'Alpha to beta' },
	beta: { previousStage: 'alpha', resultsHeading: 'Alpha results', roadmapHeading: 'Beta to production' },
} as const;

function milestoneNotes(
	version: string, revision: string, baseline: { tag: string; revision: string } | null,
	root: Root, repositoryUrl: string,
): { body: string; phaseTitle?: string } | null {
	if (!baseline) return null;
	const policy = readFile(revision, 'releases/policy.json', root);
	if (!policy) return null;
	const channel = lifecycleStageFromPolicy(policy);
	if (channel !== 'alpha' && channel !== 'beta') return null;
	const historicalChannel = tryParseVersion(version)?.prerelease?.channel;
	if (historicalChannel && historicalChannel !== channel) return null;
	const milestone = MILESTONES[channel];
	const priorPolicy = readFile(baseline.revision, 'releases/policy.json', root);
	const priorStage = priorPolicy ? lifecycleStageFromPolicy(priorPolicy) : versionStage(baseline.tag.slice(1));
	if (priorStage !== milestone.previousStage) return null;

	const roadmap = readFile(revision, ROADMAP_PATH, root);
	const results = roadmap && readReleaseSectionBody(roadmap, (heading) => heading === `## ${milestone.resultsHeading}`);
	const nextStage = roadmap && readReleaseSectionBody(roadmap, (heading) => heading === `## ${milestone.roadmapHeading}`);
	if (!nextStage) throw new Error(`The ${channel} milestone requires the ${milestone.roadmapHeading} roadmap section`);

	const changelog = readFile(baseline.revision, 'CHANGELOG.md', root);
	if (!changelog) throw new Error(`The ${channel} milestone requires the changelog at ${baseline.tag}`);
	const releases = readReleaseSections(changelog).flatMap(({ heading, body }) => {
		const entry = /^## \[([^\]]+)\]/u.exec(heading)?.[1];
		if (!entry || !tryParseVersion(entry)) return [];
		const recordedStage = /^Lifecycle stage: ([a-z-]+)\./u.exec(body)?.[1];
		return (recordedStage ?? versionStage(entry)) === priorStage ? [entry] : [];
	});
	const roadmapAnchor = milestone.roadmapHeading.toLowerCase().replaceAll(' ', '-');
	const body = [
		`## First ${channel} release`,
		`This milestone follows [${baseline.tag}](${tagUrl(repositoryUrl, baseline.tag)}), the last ${priorStage} release.`,
		`## What shipped in ${priorStage}`,
		results ? pinnedSourceLinks(results, ROADMAP_PATH, revision, repositoryUrl) : null,
		`[Complete changelog through ${baseline.tag}](${repositoryUrl}/blob/${baseline.revision}/CHANGELOG.md).`,
		releases.length ? `Versions in this phase: ${releases.map((entry) => `\`${entry}\``).join(', ')}.` : null,
		`## ${milestone.roadmapHeading}`,
		pinnedSourceLinks(nextStage, ROADMAP_PATH, revision, repositoryUrl),
		`[Source roadmap](${repositoryUrl}/blob/${revision}/${ROADMAP_PATH}#${roadmapAnchor}).`,
	].filter(Boolean).join('\n\n');
	return historicalChannel ? { body } : { body, phaseTitle: channel };
}

/** Build read-only release notes from exact Git objects and packaged metadata. */
export function buildReleaseNotes(options: BuildReleaseNotesOptions): BuiltReleaseNotes {
	const { root } = options;
	const revision = resolveRevision(options.revision, root);
	const repositoryUrl = parseRepositoryUrl(options.repositoryUrl);
	const projectTag = options.projectTag;
	if (projectTag !== undefined && parseReleaseTag(projectTag)?.prefix !== 'v') throw new Error(`Invalid project release tag ${projectTag}`);
	const registryText = readFile(revision, 'releases/components.json', root);
	const ledgerText = readFile(revision, 'releases/state.json', root);
	const manifestText = readFile(revision, 'package.json', root);
	let projectVersion: string;
	let ledger: Ledger = {};
	if (projectTag !== undefined) {
		projectVersion = validVersion(projectTag.slice(1), 'Historical project tag');
	} else if (manifestText !== null) {
		let manifest: { version?: unknown };
		try { manifest = JSON.parse(manifestText) as { version?: unknown }; }
		catch { throw new Error('Project manifest at target revision is invalid JSON'); }
		projectVersion = validVersion(manifest.version, 'Project manifest');
	} else {
		throw new Error('Release notes require package.json or an explicit historical projectTag at the target revision');
	}
	const targetProjectTag = projectTag ?? `v${projectVersion}`;
	const deferRegistryAliases = options.deferRegistryAliases ?? projectTagDefersRegistryAliases(targetProjectTag, revision, root);
	if (ledgerText !== null) {
		try { ledger = JSON.parse(ledgerText) as Ledger; }
		catch { throw new Error('Release ledger at target revision is invalid JSON'); }
	}
	const registry = registryText === null ? null : loadTargetRegistry(revision, root);
	if (registry && (!ledger.versions || typeof ledger.versions !== 'object')) throw new Error('Release ledger has no component version matrix');
	const projectBaseline = ledgerBaseline(ledger, revision, root)
		?? latestReachableTag('v', revision, root, tryParseVersion(projectVersion)?.prerelease !== undefined);
	const sourceDate = git(['show', '-s', '--format=%cs', revision], root).trim();
	const sourceCommit = `Source commit: [\`${revision.slice(0, 12)}\`](${repositoryUrl}/commit/${revision}) (${sourceDate}).`;
	const projectChangelog = `Source changelog: [YamPdf CHANGELOG.md](${repositoryUrl}/blob/${revision}/CHANGELOG.md).`;
	const projectSection = sectionForProject(readFile(revision, 'CHANGELOG.md', root), projectVersion);
	const projectBody = notesBody(
		projectSection,
		'project', projectVersion, revision, { productionPaths: [], additionalPaths: ['.'] }, projectBaseline, root, 'CHANGELOG.md', repositoryUrl,
	);
	const project: ReleaseNote = { tag: targetProjectTag, title: 'YamPdf', version: projectVersion, component: null, body: '' };
	const components: ReleaseNote[] = [];
	const moduleTags: BuiltReleaseNotes['moduleTags'][number][] = [];
	if (registry) {
		for (const [id, definition] of Object.entries(registry.components)) {
			if (!definition.tagPrefix) continue;
			const entry = ledger.versions?.[id];
			if (entry === undefined) {
				const actual = componentVersionAt(revision, id, definition, root);
				if (actual === '0.0.0' && !definition.publishable) continue;
				throw new Error(`${id} is missing from the packaged release ledger`);
			}
			const version = validVersion(entry, `${id} ledger entry`);
			if (version === '0.0.0') continue;
			const actual = componentVersionAt(revision, id, definition, root);
			if (actual !== version) throw new Error(`${id} manifest version ${actual} disagrees with packaged ledger ${version}`);
			const tag = `${definition.tagPrefix}${version}`;
			const currentChangelogPath = `${definition.path}/CHANGELOG.md`;
			const legacyChangelogPath = `${canonicalRepositoryPath(definition.path)}/CHANGELOG.md`;
			const currentSource = readFile(revision, currentChangelogPath, root);
			const changelogPath = currentSource === null ? legacyChangelogPath : currentChangelogPath;
			const source = currentSource ?? readFile(revision, legacyChangelogPath, root);
			const ownTarget = tagRevision(tag, root);
			const baseline = latestReachableTag(
				definition.tagPrefix, revision, root, tryParseVersion(version)?.prerelease !== undefined, ownTarget || revision,
			);
			const componentSection = sectionForComponent(source, version);
			const text = componentSection !== null
				? pinnedSourceLinks(componentSection, changelogPath, revision, repositoryUrl)
				: projectSection !== null
					? [
						`No exact component ${id} changelog section for ${version} exists at \`${revision}\`. The project changelog below comes from the same commit.`,
						'', '### Matching project changelog section (project-wide)',
						pinnedSourceLinks(projectSection, 'CHANGELOG.md', revision, repositoryUrl),
					].join('\n')
					: historyFallback(`component ${id}`, version, revision, {
						productionPaths: componentReleasePaths(definition, baseline ? loadRegistryAt(baseline.revision, root)?.components[id] : undefined),
					}, baseline, root);
			const backlink = `Project release: [YamPdf ${projectVersion} (${targetProjectTag})](${tagUrl(repositoryUrl, targetProjectTag)}).`;
			const sourceLink = componentSection !== null
				? `Source changelog: [${markdownText(definition.title)} CHANGELOG.md](${repositoryUrl}/blob/${revision}/${changelogPath}).`
				: projectSection !== null ? projectChangelog : null;
			const resolverTag = version === ledger.lastRelease?.versions?.[id] ? null
				: (goModuleTagAt(definition, version, revision, root) ?? qualifiedComposerTagAt(definition, version, revision, root));
			const moduleTag = resolverTag && (!deferRegistryAliases || options.publishedRegistryAlias?.(resolverTag)) ? resolverTag : null;
			const moduleLink = moduleTag ? `${definition.composerVersionAlias ? 'Composer PHP' : 'Go module'} release: [${moduleTag}](${tagUrl(repositoryUrl, moduleTag)}).` : null;
			const qualification = definition.composerVersionAlias ? composerAliasQualificationAt(definition, version, revision, root) : null;
			const deferral = qualification?.status === 'deferred' ? `Composer numeric alias deferred: ${qualification.reason}. Canonical PHP component release remains available from Git.` : null;
			const body = [text, backlink, moduleLink, deferral, sourceCommit, sourceLink].filter(Boolean).join('\n\n');
			components.push({ tag, title: definition.title, version, component: id, body });
			if (moduleTag) {
				const componentLink = `Component release: [${tag}](${tagUrl(repositoryUrl, tag)}).`;
				moduleTags.push({
					tag: moduleTag, title: definition.composerVersionAlias ? 'YamPdf Composer PHP' : 'YamPdf Go module', version, component: id, componentTag: tag,
					body: [text, backlink, componentLink, sourceCommit, sourceLink].filter(Boolean).join('\n\n'),
				});
			}
		}
	}
	const matrix = [
		'## Release matrix', '', '| Component | Version | GitHub release |', '| --- | --- | --- |',
		`| ${markdownCell(project.title)} | ${project.version} | [${project.tag}](${tagUrl(repositoryUrl, project.tag)}) |`,
		...[...components, ...moduleTags].map((item) => `| ${markdownCell(item.title)} | ${item.version} | [${item.tag}](${tagUrl(repositoryUrl, item.tag)}) |`),
	].join('\n');
	const scope = deferRegistryAliases ? 'The initial npm-only release deferred registry resolver tags for Composer and Go.' : null;
	const milestone = milestoneNotes(projectVersion, revision, projectBaseline, root, repositoryUrl);
	const body = [milestone?.body, projectBody, matrix, scope, sourceCommit, projectSection !== null ? projectChangelog : null].filter(Boolean).join('\n\n');
	const title = milestone?.phaseTitle ? `${project.title} ${milestone.phaseTitle}` : project.title;
	const projectNote: ReleaseNote = { ...project, title, body };
	const byTag: Record<string, string> = { [projectNote.tag]: projectNote.body };
	for (const component of [...components, ...moduleTags]) {
		if (byTag[component.tag]) throw new Error(`Duplicate release tag ${component.tag} in release matrix`);
		byTag[component.tag] = component.body;
	}
	return { revision, repositoryUrl, project: projectNote, components, moduleTags, byTag };
}
