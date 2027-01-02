#!/usr/bin/env bun
import { spawnSync } from 'node:child_process';
import { stripVersion } from '../release/engine/fingerprint.service.ts';
import { loadRegistryAt } from '../release/engine/registry.helper.ts';
import { buildGovernanceEvidence } from './evidence.model.ts';

const PROPOSALS = 'docs/delendai/proposals';
const STAGES = new Set(['ready', 'in-progress', 'review', 'done']);
const SHA = /^[a-f0-9]{40}$/u;
const stampPattern = /^[a-f0-9]{12,40}$/u;
const proposalPath = /^docs\/delendai\/proposals\/(ready|in-progress|review|done)\/(?:[a-z-]+\/)?([a-z]-[a-f0-9]{8})-[a-zA-Z0-9_-]+\.md$/u;

interface Slice {
	readonly id: string;
	readonly status: string;
	readonly files: readonly string[];
	readonly stamps: readonly string[];
	readonly implementation: readonly string[];
}

interface Proposal {
	readonly id: string;
	readonly path: string;
	readonly folder: string;
	readonly status: string;
	readonly slices: readonly Slice[];
}

interface Merge {
	readonly sha: string;
	readonly before: string;
	readonly paths: readonly string[];
}

interface AdvisoryInput {
	readonly proposal: Proposal;
	readonly slice: Slice;
	readonly merge: Merge;
	readonly matchingWorkRef: boolean | null;
}

function readGit(cwd: string, args: string[]): string | null {
	const result = spawnSync('git', args, { cwd, encoding: 'utf8', timeout: 15_000, maxBuffer: 8 * 1024 * 1024 });
	return result.status === 0 ? result.stdout : null;
}

function acceptedImplementation(line: string, proposal: string, slice: string): boolean {
	try {
		const entry: unknown = JSON.parse(line);
		if (!entry || typeof entry !== 'object') return false;
		const { phase, outcome, unit } = entry as Record<string, unknown>;
		if (phase !== 'implement' || outcome !== 'accepted' || typeof unit !== 'string') return false;
		const [namespace, kind, owner, scope, ...topic] = unit.split('/');
		return namespace === 'wip' && kind === 'implement' && Boolean(owner) && topic.length > 0
			&& (scope === `${proposal}-${slice}` || new RegExp(`^${proposal}-${slice}-G[1-9]\\d*$`, 'u').test(scope ?? ''));
	} catch {
		return false;
	}
}

function parseProposal(path: string, text: string | null): Proposal | null {
	const location = proposalPath.exec(path);
	const header = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/u.exec(text ?? '');
	if (!location || !header || text === null) return null;
	const [, folder, id] = location;
	const status = /^status:\s*([a-z-]+)\s*$/mu.exec(header[1]!)?.[1];
	if (!id || !folder || !status || !STAGES.has(status) || /^id:\s*(\S+)\s*$/mu.exec(header[1]!)?.[1] !== id) return null;
	const section = /^## slices\s*\r?\n([\s\S]*?)(?=^## |(?![\s\S]))/imu.exec(text)?.[1];
	const slices: Slice[] = [];
	for (const match of (section ?? '').matchAll(/^### (S[1-9]\d*)\b[^\n]*\n([\s\S]*?)(?=^### |(?![\s\S]))/gmu)) {
		const [, sliceId, body] = match;
		const sliceStatus = /^- \*\*Status\*\*:\s*([a-z-]+)\s*$/mu.exec(body!)?.[1];
		if (!sliceId || !sliceStatus || slices.some(({ id: previous }) => previous === sliceId)) return null;
		const files = [...(/^- \*\*Files\*\*:\s*([^\n]+)/mu.exec(body!)?.[1] ?? '').matchAll(/`([^`]+)`/gu)]
			.map(([, file]) => file!.replace(/^(?:new|del|removed):/u, ''))
			.filter((file) => !file.startsWith('/') && !file.split('/').includes('..'));
		const stamps = [...body!.matchAll(/^- shipped-in:[ \t]*(.*)$/gmu)]
			.map(([, value]) => /^`([a-f0-9]{12,40})`$/u.exec(value!.trim())?.[1] ?? '');
		const implementation = [...body!.matchAll(/^- ledger: (.+)$/gmu)].map(([, entry]) => entry!)
			.filter((entry) => acceptedImplementation(entry, id, sliceId));
		slices.push({ id: sliceId, status: sliceStatus, files, stamps, implementation });
	}
	return { id, path, folder, status, slices };
}

function codeEvidencePath(path: string): boolean {
	// Release records are facts about preparation or publication, never proof of code ancestry.
	return !path.startsWith(`${PROPOSALS}/`) && !path.startsWith('docs/delendai/proposal-ledger/')
		&& !path.endsWith('CHANGELOG.md') && path !== 'releases/state.json' && path !== 'releases/compatibility.json';
}

function withoutVersionOnlyManifests(cwd: string, before: string, sha: string, paths: string[]): string[] {
	const registry = loadRegistryAt(sha, cwd);
	const manifests = new Map(Object.values(registry?.components ?? {}).flatMap((component) =>
		component.manifest ? [[component.manifest, component] as const] : []));
	return paths.filter((path) => {
		const component = manifests.get(path);
		if (!component?.versionField && path !== 'package.json') return true;
		const prior = readGit(cwd, ['show', `${before}:${path}`]);
		const current = readGit(cwd, ['show', `${sha}:${path}`]);
		if (prior === null || current === null) return true;
		if (component) return stripVersion(prior, component) !== stripVersion(current, component);

		const { version: beforeVersion, ...beforeProject } = JSON.parse(prior) as Record<string, unknown>;
		const { version: afterVersion, ...afterProject } = JSON.parse(current) as Record<string, unknown>;
		return typeof beforeVersion !== 'string' || typeof afterVersion !== 'string'
			|| JSON.stringify(beforeProject) !== JSON.stringify(afterProject);
	});
}

function needsInspection(proposal: Proposal, slice: Slice): boolean {
	return proposal.folder !== proposal.status || ['pending', 'in-progress'].includes(slice.status);
}

function advisory({ proposal, slice, merge, matchingWorkRef }: AdvisoryInput) {
	const folderMismatch = proposal.folder !== proposal.status;
	const diagnose = ['delendai', '--json', 'proposals', 'diagnose', proposal.id];
	const nextAction = folderMismatch
		? ['delendai', '--json', 'proposals', 'reconcile-folder', proposal.id, '--dry-run']
		: !slice.stamps.length && matchingWorkRef === false && ['ready', 'in-progress'].includes(proposal.status)
			? ['delendai', 'work', 'revalidate', `--proposals=${proposal.id}`, `--slice=${slice.id}`, `--shipped-in=${merge.sha}`]
			: diagnose;
	return {
		proposalId: proposal.id, sliceId: slice.id,
		currentStatus: { proposal: proposal.status, folder: proposal.folder, slice: slice.status },
		outcome: folderMismatch ? 'LANDED_FOLDER_MISMATCH' : 'LANDED_SLICE_PENDING',
		evidence: { sha: merge.sha, firstParent: merge.before, paths: merge.paths, confidence: 'exact' },
		matchingWorkRef,
		nextAction: { argv: nextAction, manual: true },
	};
}

function report(integrationSha: string | null, advisories: ReturnType<typeof advisory>[], issues: string[]) {
	return { schemaVersion: 1, integrationSha, advisories, issues };
}

function proposalAt(cwd: string, revision: string, path: string): Proposal | null {
	return parseProposal(path, readGit(cwd, ['show', `${revision}:${path}`]));
}

function readExactMerge(cwd: string, sha: string, before: string, proposal: Proposal, slice: Slice): Merge | null {
	const changed = readGit(cwd, ['diff', '--name-only', '-z', '--no-renames', before, sha, '--'])?.split('\0').filter(Boolean) ?? [];
	const documents = new Map<string, string[]>();
	for (const path of changed) {
		const id = proposalPath.exec(path)?.[2];
		if (!id) continue;
		const paths = documents.get(id) ?? [];
		paths.push(path);
		documents.set(id, paths);
	}
	const accepted = [...documents].flatMap(([proposalId, documentPaths]) => {
		const after = documentPaths.flatMap((path) => proposalAt(cwd, sha, path) ?? []);
		const earlier = documentPaths.flatMap((path) => proposalAt(cwd, before, path) ?? []);
		if (after.length !== 1 || earlier.length > 1) return [];
		return after[0]!.slices.flatMap((current) => {
			const previous = earlier[0]?.slices.find((item) => item.id === current.id);
			const newImplementation = current.implementation.filter((line) => !previous?.implementation.includes(line));
			return newImplementation.length ? [{ proposalId, slice: current, newImplementation }] : [];
		});
	});
	const delivered = accepted.find((record) => record.proposalId === proposal.id && record.slice.id === slice.id);
	if (!delivered?.newImplementation.some((line) => slice.implementation.includes(line))) return null;

	const paths = changed.filter((path) => codeEvidencePath(path) && delivered.slice.files.includes(path)
		&& !accepted.some((other) => other !== delivered && other.slice.files.includes(path))).sort();
	if (!paths.length) return null;
	try {
		const codePaths = withoutVersionOnlyManifests(cwd, before, sha, paths);
		return codePaths.length ? { sha, before, paths: codePaths } : null;
	} catch {
		return null;
	}
}

function stampedIntegration(
	cwd: string, stamp: string, integrationSha: string, firstParent: ReadonlyMap<string, string>,
): { source: string; sha: string } | null {
	const source = readGit(cwd, ['rev-parse', '--verify', `${stamp}^{commit}`])?.trim();
	if (!source || !SHA.test(source)) return null;
	if (firstParent.has(source)) return { source, sha: source };

	// Walking only first parents would miss descendants of a side commit.
	// Intersect its ordered merge descendants with the integration history.
	const descendants = readGit(cwd, ['rev-list', '--ancestry-path', '--merges', '--topo-order', '--reverse', `${source}..${integrationSha}`]);
	const sha = descendants?.trim().split('\n').find((commit) => firstParent.has(commit));
	return sha ? { source, sha } : null;
}

function preservedStampPaths(cwd: string, source: string, merge: Merge): Merge | null {
	if (source === merge.sha) return merge;
	const changed = readGit(cwd, ['--literal-pathspecs', 'diff', '--name-only', '-z', '--no-renames', `${source}^1`, source, '--', ...merge.paths]);
	const replaced = readGit(cwd, ['--literal-pathspecs', 'diff', '--name-only', '-z', '--no-renames', source, merge.sha, '--', ...merge.paths]);
	if (changed === null || replaced === null) return null;
	const changedPaths = new Set(changed.split('\0'));
	const replacedPaths = new Set(replaced.split('\0'));
	const paths = merge.paths.filter((path) => changedPaths.has(path) && !replacedPaths.has(path));
	return paths.length ? { ...merge, paths } : null;
}

export function reconcileProposals(cwd: string, only?: string) {
	const integrationSha = readGit(cwd, ['rev-parse', '--verify', 'origin/develop^{commit}'])?.trim();
	if (!integrationSha || !SHA.test(integrationSha)) return report(null, [], ['INTEGRATION_SHA_UNAVAILABLE']);
	const history = readGit(cwd, ['rev-list', '--first-parent', '--parents', integrationSha]);
	const listing = readGit(cwd, ['ls-tree', '-r', '-z', '--name-only', integrationSha, '--', PROPOSALS]);
	if (history === null || listing === null) return report(integrationSha, [], ['PROPOSAL_HISTORY_UNAVAILABLE']);
	const firstParent = new Map<string, string>(history.trim().split('\n').flatMap((line): [string, string][] => {
		const [sha, before, side, extra] = line.split(' ');
		return sha && before && !extra && [sha, before, ...(side ? [side] : [])].every((id) => SHA.test(id)) ? [[sha, before]] : [];
	}));
	const refs = buildGovernanceEvidence({
		integrationSha, workStatusJson: null, certificationJson: undefined,
		workRefRows: readGit(cwd, ['for-each-ref', '--format=%(objectname)%09%(refname)', 'refs/heads/wip/', 'refs/remotes/origin/wip/']),
	});
	const advisories: ReturnType<typeof advisory>[] = [];
	const issues = refs.issues.filter((issue) => issue.startsWith('WORK_REFS_'));
	const paths = listing.split('\0').filter((path) => {
		const match = proposalPath.exec(path);
		return match && (!only || match[2] === only);
	});
	const counts = new Map<string, number>();
	for (const path of paths) {
		const id = proposalPath.exec(path)![2]!;
		counts.set(id, (counts.get(id) ?? 0) + 1);
	}
	for (const path of paths.sort()) {
		const proposal = proposalAt(cwd, integrationSha, path);
		if (!proposal || counts.get(proposal.id) !== 1) continue;
		for (const slice of proposal.slices) {
			if (!needsInspection(proposal, slice)) continue;
			const stampIssue = `PROPOSAL_STAMP_UNVERIFIED:${proposal.id}:${slice.id}`;
			if (!slice.implementation.length || slice.stamps.length > 1 || slice.stamps.some((stamp) => !stampPattern.test(stamp))) {
				if (slice.stamps.length) issues.push(stampIssue);
				continue;
			}
			const declared = slice.stamps[0];
			const stamp = declared ? stampedIntegration(cwd, declared, integrationSha, firstParent) : null;
			const candidates = declared
				? (stamp ? [stamp.sha] : [])
				: slice.implementation.flatMap((entry) => (readGit(cwd, [
					'log', '--first-parent', '--merges', '--diff-merges=first-parent', '--no-patch', '--format=%H', `-S${entry}`, integrationSha, '--', path,
				]) ?? '').split('\n').filter(Boolean));
			const merges = [...new Set(candidates)].flatMap((sha) => {
				const before = firstParent.get(sha);
				const merge = before ? readExactMerge(cwd, sha, before, proposal, slice) : null;
				if (!merge) return [];
				return (stamp ? preservedStampPaths(cwd, stamp.source, merge) : merge) ?? [];
			});
			if (merges.length !== 1) {
				if (declared) issues.push(stampIssue);
				continue;
			}
			const matchingWorkRef = refs.workRefs?.some((ref) =>
				ref.proposalId === proposal.id && (ref.sliceId === slice.id || ref.sliceId === 'all')) ?? null;
			advisories.push(advisory({ proposal, slice, merge: merges[0]!, matchingWorkRef }));
		}
	}
	advisories.sort((left, right) => left.proposalId.localeCompare(right.proposalId) || left.sliceId.localeCompare(right.sliceId));
	return report(integrationSha, advisories, issues);
}

function fixture() {
	const id = 'c-01234567';
	const sha = 'a'.repeat(40);
	const before = 'b'.repeat(40);
	const slice: Slice = { id: 'S1', status: 'pending', files: ['tools/sample.ts'], stamps: [], implementation: [] };
	const proposal: Proposal = { id, status: 'in-progress', folder: 'in-progress', path: `${PROPOSALS}/in-progress/${id}-fixture.md`, slices: [slice] };
	return report(sha, [advisory({ proposal, slice, merge: { sha, before, paths: slice.files }, matchingWorkRef: false })], []);
}

if (import.meta.main) {
	const [arg, extra] = process.argv.slice(2);
	const only = /^--proposal=([a-z]-[a-f0-9]{8})$/u.exec(arg ?? '')?.[1];
	if (extra !== undefined || (arg !== undefined && arg !== '--fixture' && !only)) {
		console.error('Usage: proposal-reconcile.script.ts [--fixture | --proposal=ID]');
		process.exit(64);
	}
	console.log(JSON.stringify(arg === '--fixture' ? fixture() : reconcileProposals(process.cwd(), only), null, 2));
}
