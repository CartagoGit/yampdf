#!/usr/bin/env bun
// Release Engine — per-component changelogs. Each component keeps its own
// changelog, written from the PLAN's own classification: the entries say
// what a consumer of THAT component sees (the core version it now adopts,
// the public symbols added, changed or removed) — never a hand-written
// summary. The root CHANGELOG.md stays the project-level index.
//
// Tools convention §3.1 (TS+Bun).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadRegistryAt, type Registry } from './registry.helper.ts';
import { componentReleasePaths, projectChangeNotes } from './project-changelog.service.ts';
import { readFile, tagRevision } from './git.helper.ts';
import { formatReleaseSection, removeReleaseSection, replaceReleaseSection } from './changelog-section.service.ts';
import { parseCoreRange, readCoreRequirement } from './compatibility.service.ts';

/** The changelog of a component lives next to it. */
export function changelogPath(componentPath: string): string {
	return `${componentPath}/CHANGELOG.md`;
}

/** The header every component changelog starts with. */
function header(title: string, registry: string | null): string {
	const where = registry ? ` (distribution registry: ${registry})` : '';
	return `# ${title} — changelog

Format: Keep a Changelog; versioning: SemVer.
Every entry is written by the YamPdf Release Engine from the release plan${where};
nothing here is typed by hand.
`;
}

/** Consumer-facing body for one component release. */
function changelogBody(plan: ChangelogFacts, adoptedCore: string | null, previousAdoptedCore?: string | null): string {
	const lines: string[] = [];
	const changed: string[] = [];
	if (adoptedCore && (previousAdoptedCore === undefined
		|| (previousAdoptedCore !== null && previousAdoptedCore !== adoptedCore))) {
		changed.push(`Updated YamPdf Core to ${adoptedCore}.`);
	}
	if (plan.dependenciesChanged) changed.push('Changed production dependency requirements or locked versions.');
	if (plan.apiChange.added.length) changed.push(`Added: ${plan.apiChange.added.join(', ')}.`);
	if (plan.apiChange.changed.length) changed.push(`Changed: ${plan.apiChange.changed.join(', ')}.`);
	if (plan.apiChange.deprecated.length) changed.push(`Deprecated: ${plan.apiChange.deprecated.join(', ')}.`);
	if (plan.apiChange.removed.length) changed.push(`Removed: ${plan.apiChange.removed.join(', ')}.`);
	if (!changed.length && !plan.notes) changed.push(plan.reason);
	if (changed.length) {
		lines.push(plan.notes ? '### Compatibility' : '### Changed');
		for (const c of changed) lines.push(`- ${c}`);
		lines.push('');
	}
	if (plan.notes) lines.push(plan.notes, '');
	return lines.join('\n');
}

/**
 * The full changelog text for a component: its existing entries (kept) with
 * the new one on top.
 */
/** The plan facts a changelog entry needs (narrower than ComponentPlan). */
export interface ChangelogFacts {
	nextVersion: string;
	reason: string;
	dependenciesChanged?: boolean;
	notes?: string;
	apiChange: { added: string[]; changed: string[]; deprecated: string[]; removed: string[] };
}

export function renderChangelog(
	existing: string | null,
	plan: ChangelogFacts,
	title: string,
	registry: string | null,
	adoptedCore: string | null,
	previousAdoptedCore?: string | null,
): string {
	const head = header(title, registry);
	// Keep the PREVIOUS ENTRIES only: everything up to the first version
	// heading is the old header block (title + preamble) and must be
	// dropped, or it would be duplicated on every release.
	const previous = existing ?? '';
	const firstVersion = previous.indexOf('\n## ');
	const body = firstVersion >= 0 ? previous.slice(firstVersion + 1) : '';
	const heading = `## ${plan.nextVersion} - ${new Date().toISOString().slice(0, 10)}`;
	return `${head}\n${formatReleaseSection(heading, changelogBody(plan, adoptedCore, previousAdoptedCore))}${body ? `\n${body}` : ''}`;
}

/**
 * Write the per-component changelog entry for the version each component
 * carries NOW (the ledger's version). The description comes from the plan's
 * own classification: the public symbols added, changed or removed since
 * the last release, and the core version a binding now adopts.
 *
 * The entries are appended under the newest version, so a component's
 * changelog reads as its own release line.
 */
export function writeComponentChangelogs(
	plan: { baseline: string; target: string; componentBaselines?: Record<string, string>; components: Array<{
		component: string;
		adoptedCoreVersion?: string | null;
		previousAdoptedCoreVersion?: string | null;
	} & Omit<ChangelogFacts, 'nextVersion'>> },
	registry: Registry,
	versions: Record<string, string>,
	coreVersion: string | null,
	root: string,
	previousDraftVersions: Readonly<Record<string, string>> = {},
): string[] {
	const written: string[] = [];
	const historicalRegistries = new Map<string, Registry | null>();
	for (const entry of plan.components) {
		const def = registry.components[entry.component];
		if (!def?.tagPrefix) continue;
		const version = versions[entry.component];
		if (!version) continue;
		// A Git release tag freezes the published notes byte-for-byte.
		if (tagRevision(`${def.tagPrefix}${version}`, root)) continue;
		const path = changelogPath(def.path);
		const abs = join(root, path);
		const existing = existsSync(abs) ? readFileSync(abs, 'utf8') : null;
		const previousVersion = previousDraftVersions[entry.component];
		const withoutSupersededDraft = existing && previousVersion && previousVersion !== version
			&& !tagRevision(`${def.tagPrefix}${previousVersion}`, root)
			? removeReleaseSection(existing, (heading) => heading.startsWith(`## ${previousVersion} - `))
			: existing;
		const componentBaseline = plan.componentBaselines?.[entry.component];
		const baseline = (componentBaseline && tagRevision(componentBaseline, root)) || plan.baseline;
		const adoptedCore = def.dependsOn.includes('core')
			? (entry.adoptedCoreVersion !== undefined ? entry.adoptedCoreVersion : coreVersion)
			: null;
		const previousAdoptedCore = entry.previousAdoptedCoreVersion;
		let dependenciesChanged = entry.dependenciesChanged;
		let notes: string | undefined;
		if (baseline !== plan.target) {
			if (!historicalRegistries.has(baseline)) historicalRegistries.set(baseline, loadRegistryAt(baseline, root));
			const historical = historicalRegistries.get(baseline)?.components[entry.component];
			const scope = { productionPaths: componentReleasePaths(def, historical) };
			notes = projectChangeNotes(baseline, plan.target, scope, root) || undefined;
			// Prepare builds its plan from Git before writing the adopted core range.
			if (adoptedCore && !dependenciesChanged) {
				const previousPath = historical?.manifest ?? def.manifest;
				const previousManifest = previousPath ? readFile(baseline, previousPath, root) : null;
				const previousRange = def.workerManifest ? (previousAdoptedCore ? `=${previousAdoptedCore}` : null)
					: previousManifest === null ? null : parseCoreRange(previousManifest, historical?.kind ?? def.kind);
				const preparedRange = readCoreRequirement(root, entry.component, def.kind, def.manifest, def).range;
				dependenciesChanged = previousRange !== null && preparedRange !== null && previousRange !== preparedRange;
			}
		}
		const facts = { ...entry, nextVersion: version, notes, dependenciesChanged };
		if (withoutSupersededDraft) {
			const refreshed = replaceReleaseSection(
				withoutSupersededDraft, (heading) => heading.startsWith(`## ${version} - `), changelogBody(facts, adoptedCore, previousAdoptedCore),
			);
			if (refreshed !== null) {
				if (refreshed !== existing) {
					writeFileSync(abs, refreshed);
					written.push(path);
				}
				continue;
			}
		}
		const text = renderChangelog(withoutSupersededDraft, facts, def.title, def.registry, adoptedCore, previousAdoptedCore);
		writeFileSync(abs, text);
		written.push(path);
	}
	return written;
}

/** A problem found while checking the per-component changelogs. */
export interface ChangelogProblem {
	component: string;
	problem: string;
}

/**
 * Every publishable component must have a changelog that mentions its
 * current version. A component whose changelog is missing or stale is a
 * release defect: the consumer would not know what changed.
 */
export function checkChangelogs(
	registry: Registry,
	versions: Record<string, string>,
	root: string,
): ChangelogProblem[] {
	const problems: ChangelogProblem[] = [];
	for (const [id, def] of Object.entries(registry.components)) {
		if (!def.tagPrefix || (!def.publishable && !versions[id])) continue;
		const path = changelogPath(def.path);
		const abs = join(root, path);
		if (!existsSync(abs)) {
			problems.push({ component: id, problem: `${path} is missing — every released component keeps its own changelog` });
			continue;
		}
		const text = readFileSync(abs, 'utf8');
		const version = versions[id];
		if (!version) continue;
		if (!text.includes(`## ${version}`)) {
			problems.push({ component: id, problem: `${path} does not mention the current version ${version}` });
		}
	}
	return problems;
}
