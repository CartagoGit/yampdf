import { git, type Root } from './git.helper.ts';
import { legacyComponentLayout, productionInputPaths, type ComponentDef } from './registry.helper.ts';
import { matchesProductionInput } from './fingerprint.service.ts';
import { insertReleaseAfterSection, replaceReleaseSection } from './changelog-section.service.ts';

const SECTIONS = ['Added', 'Changed', 'Fixed', 'Security'] as const;
type Section = typeof SECTIONS[number];
const RELEASE_TYPES = new Set(['feat', 'fix', 'perf', 'refactor', 'security']);
const MAINTENANCE = new Set(['ci', 'test', 'tests', 'delendai', 'ledger', 'release']);

export interface ReleaseHistoryScope {
	readonly productionPaths: readonly string[];
	/** Explicit project tooling inputs or the whole repository for historical fallback. */
	readonly additionalPaths?: readonly string[];
}

/** Retain both names during a layout migration and honor recorded shared inputs. */
export function componentReleasePaths(target: ComponentDef, historical?: ComponentDef): string[] {
	const legacy = legacyComponentLayout(target);
	const baseline = historical ?? legacy;
	return [...new Set([
		...productionInputPaths(target),
		...productionInputPaths({
			...baseline,
			productionInputs: baseline.productionInputs ?? legacy.productionInputs,
		}),
	])];
}

export function releaseHistoryPaths(scope: ReleaseHistoryScope): string[] {
	return [...new Set([...scope.productionPaths, ...(scope.additionalPaths ?? [])])];
}

function matchesScope(scope: ReleaseHistoryScope, path: string): boolean {
	return scope.productionPaths.some((input) => matchesProductionInput(input, path))
		|| (scope.additionalPaths?.some((input) => input === '.' || path === input || path.startsWith(`${input}/`)) ?? false);
}

export function scopedReleaseDiffPaths(baseline: string, target: string, scope: ReleaseHistoryScope, root: Root): string[] {
	const paths = releaseHistoryPaths(scope);
	if (paths.length === 0 || baseline === target) return [];
	return git(['--literal-pathspecs', 'diff', '--no-ext-diff', '--no-renames', '--name-only', '-z', baseline, target, '--', ...paths], root)
		.split('\0').filter((path) => path !== '' && matchesScope(scope, path));
}

/** Read subjects with their changed paths so a docs-only fix cannot enter a production changelog. */
export function scopedReleaseCommits(baseline: string | null, target: string, scope: ReleaseHistoryScope, root: Root): { sha: string; subject: string }[] {
	const paths = releaseHistoryPaths(scope);
	if (paths.length === 0 || baseline === target) return [];
	// A commit header starts with a NUL. The previous path list ends in a
	// NUL and Git adds one more separator between commits. A path or
	// subject cannot contain a NUL, so this also handles hexadecimal names.
	const raw = git(['--literal-pathspecs', 'log', '--no-merges', '--no-renames', '--reverse', '--topo-order', '--name-only', '-z',
		'--format=format:%x00%h%x00%s%x00', ...(baseline === null ? ['--root', target] : [`${baseline}..${target}`]),
		'--', ...paths], root);
	if (!raw) return [];
	if (!raw.startsWith('\0')) throw new Error('Malformed release history from Git');
	const commits: { sha: string; subject: string }[] = [];
	for (const entry of raw.slice(1).split('\0\0\0')) {
		const [sha, subject, firstPath = '', ...remainingPaths] = entry.split('\0');
		if (!sha || subject === undefined) throw new Error('Malformed release history from Git');
		const changedPaths = [firstPath.replace(/^\n/u, ''), ...remainingPaths];
		if (changedPaths.some((path) => path !== '' && matchesScope(scope, path))) commits.push({ sha, subject });
	}
	return commits;
}

export function projectChangeNotes(baseline: string, target: string, scope: ReleaseHistoryScope, root: Root): string {
	const commits = scopedReleaseCommits(baseline, target, scope, root);
	const sections = new Map<Section, string[]>(SECTIONS.map((section) => [section, []]));
	const seen = new Set<string>();
	for (const { subject } of commits) {
		const plain = subject.trim();
		if (!plain || /^(?:fixup|squash|amend)! /u.test(plain)) continue;
		const conventional = /^([a-z][a-z-]*)(?:\(([^)]+)\))?!?: (.+)$/u.exec(plain);
		const [, type = '', commitScope = '', description = plain] = conventional ?? [];
		if ((type && !RELEASE_TYPES.has(type)) || MAINTENANCE.has(commitScope) || seen.has(description)) continue;
		seen.add(description);
		const section = type === 'security' || commitScope === 'security' ? 'Security'
			: type === 'feat' ? 'Added' : type === 'fix' ? 'Fixed' : 'Changed';
		const title = description.charAt(0).toUpperCase() + description.slice(1);
		sections.get(section)!.push(title.replace(/[\\`*_\[\]<>]/gu, '\\$&'));
	}
	return SECTIONS.flatMap((section) => {
		const entries = sections.get(section)!;
		return entries.length ? [`### ${section}\n\n${entries.map((entry) => `- ${entry}`).join('\n')}`] : [];
	}).join('\n\n');
}

export function insertProjectRelease(changelog: string, version: string, date: string, summary: readonly string[]): string {
	const releaseHeading = `## [${version}] - `;
	const existing = replaceReleaseSection(changelog, (heading) => heading.startsWith(releaseHeading), summary.filter(Boolean).join('\n\n'));
	if (existing !== null) return existing;
	const inserted = insertReleaseAfterSection(changelog, (heading) => heading === '## [Unreleased]',
		`${releaseHeading}${date}\n\n${summary.filter(Boolean).join('\n\n')}`);
	if (inserted === null) throw new Error('CHANGELOG.md has no Unreleased heading');
	return inserted;
}
