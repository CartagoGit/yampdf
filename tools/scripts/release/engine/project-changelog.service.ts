import { git, type Root } from './git.helper.ts';
import { insertReleaseAfterSection, replaceReleaseSection } from './changelog-section.service.ts';

const SECTIONS = ['Added', 'Changed', 'Fixed', 'Security'] as const;
type Section = typeof SECTIONS[number];
const MAINTENANCE = new Set(['ci', 'test', 'tests', 'delendai', 'ledger', 'release']);

export function projectChangeNotes(baseline: string, target: string, paths: readonly string[], root: Root): string {
	const subjects = git(['log', '--no-merges', '--reverse', '--topo-order', '--format=%s',
		`${baseline}..${target}`, '--', ...new Set(paths)], root);
	const sections = new Map<Section, string[]>(SECTIONS.map((section) => [section, []]));
	const seen = new Set<string>();
	for (const subject of subjects.split('\n')) {
		const match = /^(feat|fix|perf|refactor|security)(?:\(([^)]+)\))?!?: (.+)$/u.exec(subject.trim());
		if (!match) continue;
		const [, type, scope = '', description = ''] = match;
		if (MAINTENANCE.has(scope) || seen.has(description)) continue;
		seen.add(description);
		const section = type === 'security' || scope === 'security' ? 'Security'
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
