#!/usr/bin/env bun
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { composerAliasQualificationAt, qualifiedComposerTagAt } from '../release/engine/composer-alias-qualification.service.ts';
import { adoptedCoreVersionAtRelease } from '../release/engine/php-worker-adoption.service.ts';
import { git, readFile, tagRevision } from '../release/engine/git.helper.ts';
import { componentVersionAt, loadPublishedState, loadReleasePolicy, planRelease, resolveBaseline } from '../release/engine/planner.service.ts';
import { previewVersionSource, versionFilePathFor } from '../release/engine/version_files.service.ts';
import { changelogPath } from '../release/engine/changelog_files.service.ts';
import { preparedProjectChangelog, preparedProjectManifest } from '../release/engine/project-changelog.service.ts';
import { compareParsedVersions, compareVersions, tryParseVersion } from '../release/engine/version.helper.ts';
import { decodeCertificationAuditJson, encodeCertificationAudit, evaluateCumulativeCertification } from './certification.service';
import { loadRegistry, loadRegistryAt, productionInputPaths } from '../release/engine/registry.helper.ts';
import type {
	CertificationJobResult,
	ICertificationAudit,
	ICertificationCommit,
	ICertificationJobResult,
	ICertificationRecord,
	ICertificationSurface,
} from './certification.service';

const TOOL_PATHS = [
	'tools/**', 'package.json', 'bun.lock', 'tsconfig.json', '.github/workflows/**', 'releases/**',
	'libs/native/java-toolchain.helper.ts', 'libs/native/java-toolchain.helper.spec.ts',
	'libs/native/chrome-toolchain.helper.ts', 'libs/native/native.helper.ts',
	'libs/native/qpdf.helper.ts', 'libs/native/worker.helper.ts',
];
const BENCHMARK_ONLY_PATHS = [
	'.github/workflows/benchmarks.yml',
	'fixtures/benchmarks/**',
	'tools/scripts/benchmark/**',
	'tools/scripts/benchmark-artifacts/**',
];
// These files qualify the PHP binding independently; no Core or Preview suite consumes them.
const PHP_RUNTIME_MATRIX_PATHS = [
	'.github/workflows/php-runtime-matrix.yml',
	'tools/scripts/package/php-runtime-matrix.script.ts',
	'tools/scripts/package/php-runtime-matrix.spec.ts',
];
// The always-on gate runs these Release Engine specs through release-engine-checks.
const RELEASE_ENGINE_SPEC_PATHS = ['tools/scripts/release/engine/tests/**/*.spec.ts'];
const { components } = loadRegistry();
// The core changelog remains a Docs input. The always-on gate checks release notes.
const CORE_NOTES = changelogPath(components.core!.path);
// Only the generated notes at these four app roots are outside the functional suites.
const SITE_APPLICATIONS = ['preview', 'docs', 'benchmarks', 'downloads'] as const;
const APPLICATION_NOTES = SITE_APPLICATIONS.flatMap((name) => {
	const component = components[name];
	return component?.path === `apps/${name}` && component.tagPrefix ? [changelogPath(component.path)] : [];
});
const CORE_PREVIEW_EXCLUDED_PATHS = [CORE_NOTES, ...BENCHMARK_ONLY_PATHS, ...PHP_RUNTIME_MATRIX_PATHS, ...RELEASE_ENGINE_SPEC_PATHS];
const IMAGE_CORPUS_ACTION = '.github/actions/prepare-image-corpus/**';
const TOOLBOX_ACTION = '.github/actions/build-toolbox/**';
const CORE_PATHS = ['core/**', 'product/yampdf/core/**', 'fixtures/**', 'rust-toolchain*', 'docker/**', TOOLBOX_ACTION, ...TOOL_PATHS];
const BINDING_PATHS = [...CORE_PATHS, 'composer.json', 'bindings/**', 'product/yampdf/bindings/**'];
const runner = components.runner;
const SDK_PRODUCTION_INPUTS = [...new Set(Object.values(components)
	.filter(({ path }) => /^(?:product\/yampdf\/)?bindings\//.test(path))
	.flatMap(productionInputPaths))];
const preview = components.preview;
const mcp = components['external-mcp'];
export const SURFACES = [
	{ name: 'core', pathPatterns: CORE_PATHS, excludedPathPatterns: CORE_PREVIEW_EXCLUDED_PATHS, requiredJobNames: ['core-suite'] },
	{
		name: 'offlinePlatform',
		excludedPathPatterns: [CORE_NOTES],
		pathPatterns: ['product/yampdf/core/**', 'rust-toolchain*', '.github/workflows/pr.yml', '.github/actions/verify-native-windows-cache/action.yml', 'tools/scripts/ci/**'],
		requiredJobNames: ['offline-platform-suite'],
		inheritFromSurface: 'core',
		workflowJobNames: [
			'Offline PDF-only worker (linux-arm64)',
			'Offline PDF-only worker (macos-arm64)',
			'Offline PDF-only worker (windows-x64)',
		],
	},
	{
		name: 'bindings',
		pathPatterns: [...BINDING_PATHS, ...(runner ? [`${runner.path}/tests/**`] : [])],
		excludedPathPatterns: [CORE_NOTES, ...BENCHMARK_ONLY_PATHS, ...RELEASE_ENGINE_SPEC_PATHS],
		productionInputs: [...SDK_PRODUCTION_INPUTS, ...(runner ? productionInputPaths(runner) : [])],
		requiredJobNames: ['bindings-tier1'],
	},
	{
		name: 'preview',
		pathPatterns: [...CORE_PATHS, IMAGE_CORPUS_ACTION, 'bindings/**', 'product/yampdf/bindings/**', 'apps/preview/**', 'assets/preview/**', 'assets/branding/**'],
		excludedPathPatterns: [...CORE_PREVIEW_EXCLUDED_PATHS, ...APPLICATION_NOTES],
		productionInputs: preview ? productionInputPaths(preview) : [],
		requiredJobNames: ['preview-suite'],
	},
	{
		name: 'docs',
		pathPatterns: [
			...BENCHMARK_ONLY_PATHS,
			'apps/docs/**', 'apps/benchmarks/**', 'apps/downloads/**', 'apps/preview/src/**', 'apps/preview/tests/devtools-*.helper.ts',
			'assets/branding/**', 'assets/preview/**', 'fixtures/**',
			'libs/app-shell/tests/**', 'libs/native/chrome-toolchain.helper.ts',
			'product/yampdf/core/**', 'product/yampdf/bindings/**',
			'tools/scripts/docs/**', 'tools/scripts/engine/**', 'tools/scripts/fixtures/**', IMAGE_CORPUS_ACTION,
			'docker/**', 'docs/planning/support-matrix.json', 'releases/**',
			'package.json', 'bun.lock', 'tsconfig.json', 'rust-toolchain*', 'LICENSE',
			'.github/workflows/pr.yml', '.github/workflows/docs.yml', '.github/actions/build-docs/**', TOOLBOX_ACTION,
		],
		excludedPathPatterns: APPLICATION_NOTES,
		productionInputs: components.docs?.productionInputs ?? [],
		requiredJobNames: ['docs-suite'],
	},
	{
		name: 'mcp',
		pathPatterns: [
			'apps/external-mcp/tests/**', 'releases/compatibility.json',
			'product/yampdf/bindings/*/capability.json',
			'package.json', 'bun.lock', 'tsconfig.json', 'rust-toolchain*',
			'.github/workflows/pr.yml', 'tools/scripts/ci/**',
		],
		productionInputs: [
			...productionInputPaths(mcp!),
			'product/yampdf/core',
		],
		requiredJobNames: ['mcp-suite'],
	},
] as const;

const ARTIFACT_PREFIXES = ['yampdf-certification-v3-', 'yampdf-certification-v2-', 'yampdf-certification-v1-'] as const;
const MAX_AUDIT_ARCHIVE_BYTES = 4 * 1024 * 1024;
// The decoded audit repeats ancestry and evidence for each certified surface.
const MAX_AUDIT_JSON_BYTES = 16 * 1024 * 1024;
const SHA = /^[a-f0-9]{40}$/;
const RESULT = new Set(['success', 'failure', 'cancelled', 'skipped']);

export interface ICertificationArtifactDescriptor {
	readonly id: number;
	readonly name: string;
	readonly expired: boolean;
}

/** Prefer the newest unique live supported artifact for this exact attempt. */
export function selectCertificationArtifact(
	artifacts: readonly ICertificationArtifactDescriptor[],
	attempt: number,
): ICertificationArtifactDescriptor | undefined {
	for (const prefix of ARTIFACT_PREFIXES) {
		const name = `${prefix}${attempt}`;
		const matching = artifacts.filter((artifact) => artifact.name === name && !artifact.expired);
		if (matching.length > 1) throw new Error(`Duplicate live certification artifacts named ${name}`);
		if (matching.length === 1) return matching[0];
	}
	return undefined;
}

interface IRetainedBase {
	readonly name: string;
	readonly sha: string;
	readonly sourceRun: string;
}

interface IWorkflowRun {
	readonly id: number;
	readonly run_attempt: number;
	readonly head_sha: string;
	readonly head_branch: string;
	readonly event: string;
	readonly status: string;
	readonly conclusion: string | null;
}

interface IWorkflowJob {
	readonly name: string;
	readonly head_sha: string;
	readonly run_id: number;
	readonly run_attempt: number;
	readonly conclusion: string | null;
}

function env(name: string): string {
	const value = process.env[name];
	if (!value) throw new Error(`Missing ${name}`);
	return value;
}

export function readCertificationHistory(candidate: string, cwd = process.cwd()): ICertificationCommit[] {
	if (!SHA.test(candidate)) throw new Error('Invalid candidate Git SHA');
	// Prefix the parent list so it stays distinct from the record separator for an empty root.
	// Combined diffs retain merge-only resolutions without repeating certified parent changes.
	const log = Bun.spawnSync([
		'git', 'log', '--format=format:%x00%x00%H%x00:%P',
		'--name-only', '-z', '--no-renames', '--diff-merges=combined', '--root', candidate,
	], { cwd });
	if (log.exitCode !== 0) throw new Error('Unable to read complete certification history');
	return log.stdout.toString().split(/\0{2,}(?=[a-f0-9]{40}\0)/).filter(Boolean).map((entry) => {
		const [sha, parentField, ...otherPaths] = entry.split('\0');
		if (!sha || !parentField?.startsWith(':')) throw new Error('Malformed certification history');
		const metadata = parentField.slice(1);
		const delimiter = metadata.indexOf('\n');
		const parents = (delimiter === -1 ? metadata : metadata.slice(0, delimiter)).split(' ').filter(Boolean);
		const firstPath = delimiter === -1 ? [] : [metadata.slice(delimiter + 1)];
		const changedPaths = [...firstPath, ...otherPaths].filter(Boolean);
		return { sha, parents, changedPaths };
	});
}

/** Tree comparison prevents a merge that selects an older parent's file from hiding a rollback. */
export function compareCertificationTrees(candidate: string, cwd = process.cwd()): (base: string) => readonly string[] {
	if (!SHA.test(candidate)) throw new Error('Invalid candidate Git SHA');
	const cache = new Map<string, readonly string[]>();
	return (base) => {
		if (!SHA.test(base)) throw new Error('Invalid retained Git SHA');
		const existing = cache.get(base);
		if (existing) return existing;
		const result = Bun.spawnSync(['git', 'diff', '--name-only', '-z', '--no-renames', base, candidate, '--'], { cwd });
		if (result.exitCode !== 0) throw new Error('Unable to compare exact retained certification tree');
		const paths = result.stdout.toString().split('\0').filter(Boolean);
		cache.set(base, paths);
		return paths;
	};
}

const RELEASE_LEDGER_PATH = 'releases/state.json';
const PREVIEW_CONSTANT = versionFilePathFor('preview', 'apps/preview')!;
const APPLICATION_METADATA_PATHS = ['package.json', RELEASE_LEDGER_PATH, 'releases/compatibility.json', PREVIEW_CONSTANT] as const;
const RUNTIME_METADATA_SURFACES = new Set(['core', 'bindings', 'preview']);
const VERSIONED_APPLICATIONS = [...SITE_APPLICATIONS, 'external-mcp'] as const;

function jsonObject(value: unknown): Record<string, unknown> {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('Expected release metadata object');
	return value as Record<string, unknown>;
}

function readMetadataJson(revision: string, path: string, root: string): Record<string, unknown> {
	const raw = readFile(revision, path, root);
	if (!raw || raw.length > 4 * 1024 * 1024) throw new Error('Release metadata input is missing or oversized');
	return jsonObject(JSON.parse(raw));
}

function metadataSnapshot(revision: string, root: string) {
	const [projectPath, statePath, compatibilityPath] = APPLICATION_METADATA_PATHS;
	const project = readMetadataJson(revision, projectPath, root);
	const state = readMetadataJson(revision, statePath, root);
	const compatibility = readMetadataJson(revision, compatibilityPath, root);
	const versions = jsonObject(state.versions);
	const carried = jsonObject(compatibility.components);
	const projectVersion = tryParseVersion(typeof project.version === 'string' ? project.version : '');
	if (!projectVersion) throw new Error('Invalid project version in certification metadata');
	delete project.version;
	// The constant is executable source. Only an ordinary file identical to the
	// Release Engine output can inherit coverage, including at intermediate commits.
	const entries = git(['ls-tree', revision, '--', ...APPLICATION_METADATA_PATHS], root).trimEnd().split('\n');
	if (entries.length !== APPLICATION_METADATA_PATHS.length || entries.some(entry => !entry.startsWith('100644 blob '))) {
		throw new Error('Expected regular application metadata files');
	}
	const applications = VERSIONED_APPLICATIONS.map(id => {
		const component = components[id];
		if (!component || component.path !== `apps/${id}` || component.registry !== null
			|| component.publishable || !component.tagPrefix) {
			throw new Error('Expected a Git-only application');
		}
		const row = jsonObject(carried[id]);
		const version = versions[id];
		if (typeof version !== 'string') throw new Error('Expected an application version');
		const parsed = tryParseVersion(version);
		if (!parsed || row.version !== version || row.component !== id || row.path !== component.path || row.registry !== null) {
			throw new Error('Application metadata disagrees with the registry or ledger');
		}
		if (id === 'preview' && readFile(revision, PREVIEW_CONSTANT, root) !== previewVersionSource({ version })) {
			throw new Error('Unexpected Preview version source');
		}
		delete versions[id];
		delete row.version;
		return parsed;
	});
	return { versions: [projectVersion, ...applications], remainder: [project, state, compatibility] };
}

function isForwardApplicationMetadata(before: ReturnType<typeof metadataSnapshot>, after: ReturnType<typeof metadataSnapshot>): boolean {
	return isDeepStrictEqual(before.remainder, after.remainder)
		&& before.versions.every((previous, index) => {
			const next = after.versions[index]!;
			if (previous.major !== next.major || !isDeepStrictEqual(previous.prerelease, next.prerelease)) return false;
			if (previous.minor === next.minor) return previous.patch <= next.patch;
			// Only the numeric pre-1.0 project can take a feature minor here.
			return index === 0 && previous.major === 0 && !previous.prerelease
				&& next.minor === previous.minor + 1 && next.patch === 0;
		});
}

function releaseRecordingSnapshot(revision: string, root: string, annotatedTarget: (tag: string) => string) {
	if (!SHA.test(revision)) throw new Error('Expected an exact release metadata revision');
	const { lastRelease, components, ...ledger } = readMetadataJson(revision, RELEASE_LEDGER_PATH, root);
	const release = jsonObject(lastRelease);
	const { tag, revision: source, versions, registryAliasesDeferred, ...unknown } = release;
	if (Object.keys(unknown).length || typeof tag !== 'string' || !tag.startsWith('v') || !tryParseVersion(tag.slice(1))
		|| typeof source !== 'string' || !SHA.test(source)
		|| (registryAliasesDeferred !== undefined && registryAliasesDeferred !== true)) {
		throw new Error('Invalid Git release recording');
	}
	if (annotatedTarget(tag) !== source || readMetadataJson(source, 'package.json', root).version !== tag.slice(1)) {
		throw new Error('Git release recording has no exact annotated tag');
	}
	git(['merge-base', '--is-ancestor', source, revision], root);

	const carried = jsonObject(ledger.versions);
	const recorded = jsonObject(versions);
	const catalog = loadRegistryAt(source, root);
	const taggedVersions = jsonObject(readMetadataJson(source, RELEASE_LEDGER_PATH, root).versions);
	if (!catalog) throw new Error('Tagged component catalog is unavailable');
	const runtimeComponents = new Map<string, Record<string, unknown>>();
	const released = new Map<string, {
		version: string; commit: string; lastPublishedVersion: unknown;
		adoptedCoreVersion: unknown; composerAlias: unknown; composerTag: unknown;
	}>();
	for (const [id, value] of Object.entries(jsonObject(components))) {
		const { releasedVersion, releasedCommit, lastPublishedVersion, adoptedCoreVersion, composerAlias, composerTag, ...runtime } = jsonObject(value);
		if (typeof releasedVersion !== 'string' || !tryParseVersion(releasedVersion) || recorded[id] !== releasedVersion
			|| typeof releasedCommit !== 'string' || !SHA.test(releasedCommit)
			|| (lastPublishedVersion !== undefined && (typeof lastPublishedVersion !== 'string' || !tryParseVersion(lastPublishedVersion)))) {
			throw new Error('Invalid component Git release recording');
		}
		const component = catalog.components[id];
		if (!component?.tagPrefix || taggedVersions[id] !== releasedVersion
			|| (component.versionSource !== 'ledger' && componentVersionAt(source, id, component, root) !== releasedVersion)
			|| annotatedTarget(component.tagPrefix + releasedVersion) !== releasedCommit) {
			throw new Error('Component release recording differs from its annotated tag');
		}
		runtimeComponents.set(id, runtime);
		released.set(id, { version: releasedVersion, commit: releasedCommit, lastPublishedVersion, adoptedCoreVersion, composerAlias, composerTag });
	}
	if (!isDeepStrictEqual(Object.keys(recorded).sort(), [...released.keys()].sort())) throw new Error('Incomplete Git release recording');
	return { tag, source, release, carried, released, catalog, runtime: { ...ledger, components: runtimeComponents } };
}

type GitRecordingSnapshot = ReturnType<typeof releaseRecordingSnapshot>;

function verifiesRecordingProjection(
	snapshot: GitRecordingSnapshot, id: string, verifyAdoption: boolean, verifyAlias: boolean,
	root: string, annotatedTarget: (tag: string) => string,
): boolean {
	const row = snapshot.released.get(id)!;
	const definition = snapshot.catalog.components[id]!;
	if (verifyAdoption
		&& row.adoptedCoreVersion !== (adoptedCoreVersionAtRelease(id, definition, row.commit, root) ?? undefined)) return false;
	if (!verifyAlias) return true;
	if (!definition.composerVersionAlias) return false;
	const qualification = composerAliasQualificationAt(definition, row.version, snapshot.source, root);
	const expectedQualification = definition.composerAliasQualification ? qualification : undefined;
	if (!isDeepStrictEqual(row.composerAlias, expectedQualification)) return false;
	if (row.composerTag === undefined) {
		return qualification.status === 'deferred' || snapshot.release.registryAliasesDeferred === true;
	}
	return typeof row.composerTag === 'string'
		&& row.composerTag === qualifiedComposerTagAt(definition, row.version, snapshot.source, root)
		&& annotatedTarget(row.composerTag) === row.commit;
}

function isForwardGitRecording(
	before: GitRecordingSnapshot, after: GitRecordingSnapshot, root: string, annotatedTarget: (tag: string) => string,
): boolean {
	if (!isDeepStrictEqual(before.runtime, after.runtime)) return false;
	if (before.tag === after.tag) return isDeepStrictEqual(before.release, after.release) && isDeepStrictEqual(before.released, after.released);
	if (compareVersions(after.tag.slice(1), before.tag.slice(1)) <= 0) return false;
	git(['merge-base', '--is-ancestor', before.source, after.source], root);
	return [...after.released].every(([id, next]) => {
		const previous = before.released.get(id);
		if (!previous || next.version !== after.carried[id]
			|| next.commit !== (next.version === previous.version ? previous.commit : after.source)
			|| (next.lastPublishedVersion !== previous.lastPublishedVersion
				&& (typeof next.lastPublishedVersion !== 'string' || next.lastPublishedVersion !== after.runtime.components.get(id)?.publishedVersion))) return false;
		const newComponentRelease = previous.version !== next.version;
		const definition = after.catalog.components[id]!;
		const verifyAdoption = previous.adoptedCoreVersion !== next.adoptedCoreVersion
			|| (newComponentRelease && definition.dependsOn.includes('core'));
		const verifyAlias = previous.composerTag !== next.composerTag
			|| !isDeepStrictEqual(previous.composerAlias, next.composerAlias)
			|| (newComponentRelease && definition.composerVersionAlias === true);
		return verifiesRecordingProjection(before, id, verifyAdoption, verifyAlias, root, annotatedTarget)
			&& verifiesRecordingProjection(after, id, verifyAdoption, verifyAlias, root, annotatedTarget);
	});
}

function proveGitReleaseRecording(candidate: string, base: string, commits: readonly ICertificationCommit[], root: string): boolean {
	const tags = new Map<string, string>();
	const annotatedTarget = (tag: string) => {
		const previous = tags.get(tag);
		if (previous) return previous;
		const ref = 'refs/tags/' + tag;
		if (git(['cat-file', '-t', ref], root).trim() !== 'tag') throw new Error('Expected an annotated release tag');
		const target = tagRevision(ref, root);
		if (!SHA.test(target)) throw new Error('Release tag does not identify a commit');
		tags.set(tag, target);
		return target;
	};
	const snapshots = new Map<string, ReturnType<typeof releaseRecordingSnapshot>>();
	const snapshot = (revision: string) => {
		const previous = snapshots.get(revision);
		if (previous) return previous;
		const next = releaseRecordingSnapshot(revision, root, annotatedTarget);
		snapshots.set(revision, next);
		return next;
	};
	const before = snapshot(base);
	const after = snapshot(candidate);
	const unprovenCommits = new Set(commits.map(({ sha }) => sha));
	const parentSnapshot = (parent: string) => {
		if (unprovenCommits.has(parent)) return snapshot(parent);
		// A promotion can join an older main parent already covered by the retained base.
		git(['merge-base', '--is-ancestor', parent, base], root);
		return before;
	};
	return before.tag !== after.tag && isForwardGitRecording(before, after, root, annotatedTarget)
		&& commits.every(commit => {
			if (!commit.changedPaths.includes(RELEASE_LEDGER_PATH) && commit.parents.length === 1) return true;
			return commit.parents.length > 0 && commit.parents.length <= 2
				&& commit.parents.every(parent => isForwardGitRecording(parentSnapshot(parent), snapshot(commit.sha), root, annotatedTarget));
		});
}

const PROJECT_PREPARATION_PATHS = ['package.json', 'CHANGELOG.md'] as const;

function isProjectPreparationPath(path: string): boolean {
	return PROJECT_PREPARATION_PATHS.some(file => file === path)
		|| (path.startsWith('docs/delendai/proposals/') && path.endsWith('.md'));
}

function proveProjectReleasePreparation(candidate: string, base: string, commits: readonly ICertificationCommit[], root: string): boolean {
	const producers = commits.filter(commit => commit.parents.length === 1 && commit.changedPaths.includes('package.json'));
	if (producers.length !== 1) return false;
	const producer = producers[0]!;
	const parent = producer.parents[0]!;
	const tree = (revision: string) => git(['ls-tree', revision, '--', ...PROJECT_PREPARATION_PATHS], root);
	const original = tree(parent);
	const prepared = tree(producer.sha);
	if (original === prepared || tree(base) !== original || tree(candidate) !== prepared) return false;
	if (![original, prepared].every(entry => entry.trimEnd().split('\n').length === 2
		&& entry.trimEnd().split('\n').every(line => line.startsWith('100644 blob ')))) return false;
	// Combined merge diffs alone cannot rule out a rollback or a change inherited from a side branch.
	const trees = new Map<string, string>([[parent, original], [producer.sha, prepared], [base, original], [candidate, prepared]]);
	const treeAt = (revision: string) => {
		const known = trees.get(revision);
		if (known !== undefined) return known;
		const value = tree(revision);
		trees.set(revision, value);
		return value;
	};
	if (!commits.every(commit => commit.parents.length > 0 && commit.parents.length <= 2 && commit.parents.every(previous => {
		const paths = git(['diff', '--no-ext-diff', '--name-only', '-z', '--no-renames', previous, commit.sha, '--'], root).split('\0').filter(Boolean);
		if (!paths.every(isProjectPreparationPath)) return false;
		const from = treeAt(previous);
		const to = treeAt(commit.sha);
		return (from === original || from === prepared) && (from === to || (from === original && to === prepared));
	}))) return false;

	const before = readMetadataJson(parent, 'package.json', root);
	const after = readMetadataJson(producer.sha, 'package.json', root);
	const { version: oldVersion, ...oldManifest } = before;
	const { version, ...manifest } = after;
	if (before.private !== true || !isDeepStrictEqual(oldManifest, manifest)
		|| typeof oldVersion !== 'string' || typeof version !== 'string'
		|| !tryParseVersion(oldVersion) || !tryParseVersion(version) || compareVersions(version, oldVersion) <= 0) return false;
	const originalManifest = readFile(parent, 'package.json', root);
	if (!originalManifest || preparedProjectManifest(originalManifest, version) !== readFile(producer.sha, 'package.json', root)) return false;


	const registry = loadRegistryAt(parent, root);
	if (!registry) return false;
	const published = loadPublishedState(root, parent);
	const baseline = resolveBaseline(published, parent, root);
	if (!baseline.source.startsWith('tag ') || baseline.revision !== published.revision
		|| git(['cat-file', '-t', `refs/tags/${baseline.source.slice(4)}`], root).trim() !== 'tag') return false;
	const policy = loadReleasePolicy(root, parent);
	if (policy.lifecycleStage !== loadReleasePolicy(root, baseline.revision).lifecycleStage) return false;
	const plan = planRelease(registry, published, baseline.revision, parent, policy, root);
	if (plan.blockers.length || plan.publishOrder.length || plan.project.currentVersion !== oldVersion
		|| plan.project.nextVersion !== version) return false;

	const oldNotes = readFile(parent, 'CHANGELOG.md', root);
	const notes = readFile(producer.sha, 'CHANGELOG.md', root);
	if (!oldNotes || !notes || oldNotes.length > 4 * 1024 * 1024 || notes.length > 4 * 1024 * 1024) return false;
	const heading = `## [${version}] - `;
	if (oldNotes.split('\n').some(line => line.startsWith(heading))) return false;
	const dates = notes.split('\n').filter(line => line.startsWith(heading)).map(line => line.slice(heading.length));
	const date = dates[0];
	if (dates.length !== 1 || !date || !/^\d{4}-\d{2}-\d{2}$/u.test(date)
		|| new Date(date).toISOString().slice(0, 10) !== date) return false;
	return preparedProjectChangelog(oldNotes, plan, registry, date, root) === notes;
}

/** Prove narrowly defined release metadata changes at the exact endpoints and along every relevant parent edge. */
export function proveReleaseMetadataPaths(candidate: string, root = process.cwd()) {
	const cache = new Map<string, readonly string[]>();
	return (surface: string, base: string, changedPaths: readonly string[], commits: readonly ICertificationCommit[]): readonly string[] => {
		if (!RUNTIME_METADATA_SURFACES.has(surface) || commits.length === 0 || commits.length > 64
			|| !APPLICATION_METADATA_PATHS.some(path => changedPaths.includes(path))) return [];
		const existing = cache.get(base);
		if (existing) return existing;
		const snapshots = new Map<string, ReturnType<typeof metadataSnapshot>>();
		const snapshot = (revision: string) => {
			if (!SHA.test(revision)) throw new Error('Expected an exact release metadata revision');
			const stored = snapshots.get(revision);
			if (stored) return stored;
			const latest = metadataSnapshot(revision, root);
			snapshots.set(revision, latest);
			return latest;
		};
		let paths: readonly string[] = [];
		try {
			if (changedPaths.includes(RELEASE_LEDGER_PATH) && proveGitReleaseRecording(candidate, base, commits, root)) {
				paths = [RELEASE_LEDGER_PATH];
				cache.set(base, paths);
				return paths;
			}
		} catch {
			// A missing tag, malformed ledger or broken ancestry cannot prove a release recording.
		}
		if (changedPaths.includes('package.json') && changedPaths.every(isProjectPreparationPath)) {
			try {
				if (proveProjectReleasePreparation(candidate, base, commits, root)) {
					paths = ['package.json'];
					cache.set(base, paths);
					return paths;
				}
			} catch {
				// Incomplete metadata or history still requires the ordinary runtime jobs.
			}
		}
		try {
			const before = snapshot(base);
			const after = snapshot(candidate);
			if (isForwardApplicationMetadata(before, after)
				&& compareParsedVersions(after.versions[0]!, before.versions[0]!) > 0
				&& after.versions.slice(1).some((version, index) => version.patch > before.versions[index + 1]!.patch)
				&& commits.every(commit => {
					const touchesMetadata = commit.changedPaths.some(path => APPLICATION_METADATA_PATHS.some(file => file === path));
					if (!touchesMetadata && commit.parents.length === 1) return true;
					return commit.parents.length > 0 && commit.parents.length <= 2
						&& commit.parents.every(parent => isForwardApplicationMetadata(snapshot(parent), snapshot(commit.sha)));
				})) paths = APPLICATION_METADATA_PATHS;
		} catch {
			// A historical ledger without the same safe metadata shape must retain the normal jobs.
		}
		cache.set(base, paths);
		return paths;
	};
}

function coverage(commits: ReadonlyMap<string, ICertificationCommit>, sha: string): string[] {
	const pending = [sha];
	const seen = new Set<string>();
	while (pending.length > 0) {
		const next = pending.pop()!;
		const commit = commits.get(next);
		if (!commit) throw new Error(`Incomplete ancestry at ${next}`);
		if (seen.has(next)) continue;
		seen.add(next);
		pending.push(...commit.parents);
	}
	return [...seen].sort();
}

function retainedRecords(bases: readonly IRetainedBase[], commits: readonly ICertificationCommit[]): ICertificationRecord[] {
	const bySha = new Map(commits.map((commit) => [commit.sha, commit]));
	return bases.flatMap(({ name, sha, sourceRun }) => {
		const surface = SURFACES.find((entry) => entry.name === name);
		if (!surface || !bySha.has(sha) || !/^\d+\.\d+$/.test(sourceRun)) return [];
		return [{
			surface: name,
			sha,
			sourceRun,
			coveredCommits: coverage(bySha, sha),
			requiredJobNames: surface.requiredJobNames,
			jobResults: surface.requiredJobNames.map((job) => ({ name: job, sha, sourceRun, result: 'success' })),
		}];
	});
}

async function github<T>(path: string): Promise<T> {
	const response = await fetch(`${env('GITHUB_API_URL')}/repos/${env('GITHUB_REPOSITORY')}/actions/${path}`, {
		headers: { Authorization: `Bearer ${env('GH_TOKEN')}`, Accept: 'application/vnd.github+json' },
		signal: AbortSignal.timeout(5_000),
	});
	if (!response.ok) throw new Error(`GitHub Actions evidence request returned HTTP ${response.status}`);
	return await response.json() as T;
}

async function readBoundedBytes(stream: ReadableStream<Uint8Array>, maximumBytes: number): Promise<Uint8Array> {
	const reader = stream.getReader();
	const chunks: Uint8Array[] = [];
	let totalBytes = 0;
	try {
		while (true) {
			const chunk = await reader.read();
			if (chunk.done) break;
			totalBytes += chunk.value.byteLength;
			if (totalBytes > maximumBytes) throw new Error('Certification audit artifact output exceeds its size limit');
			chunks.push(chunk.value);
		}
	} finally {
		reader.releaseLock();
	}
	const result = new Uint8Array(totalBytes);
	let offset = 0;
	for (const chunk of chunks) {
		result.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return result;
}

export async function boundedCommandOutput(command: readonly string[], maximumBytes: number): Promise<Uint8Array> {
	const child = Bun.spawn([...command], { stdout: 'pipe', stderr: 'ignore' });
	try {
		const output = await readBoundedBytes(child.stdout, maximumBytes);
		if (await child.exited !== 0) throw new Error('Unable to inspect certification audit artifact');
		return output;
	} catch (error) {
		child.kill();
		await child.exited;
		throw error;
	}
}

async function downloadAuditArtifact(artifactId: number): Promise<ICertificationAudit> {
	const response = await fetch(`${env('GITHUB_API_URL')}/repos/${env('GITHUB_REPOSITORY')}/actions/artifacts/${artifactId}/zip`, {
		headers: { Authorization: `Bearer ${env('GH_TOKEN')}`, Accept: 'application/vnd.github+json' },
		signal: AbortSignal.timeout(10_000),
	});
	if (!response.ok) throw new Error(`Certification artifact download returned HTTP ${response.status}`);
	const advertisedSize = Number(response.headers.get('content-length'));
	if (!response.body || (Number.isFinite(advertisedSize) && advertisedSize > MAX_AUDIT_ARCHIVE_BYTES)) {
		await response.body?.cancel().catch(() => undefined);
		throw new Error('Certification audit artifact has an invalid size');
	}
	try {
		return await extractAuditArchive(await readBoundedBytes(response.body, MAX_AUDIT_ARCHIVE_BYTES));
	} catch (error) {
		await response.body.cancel().catch(() => undefined);
		throw error;
	}
}

export async function extractAuditArchive(archive: Uint8Array): Promise<ICertificationAudit> {
	if (archive.length === 0 || archive.length > MAX_AUDIT_ARCHIVE_BYTES) {
		throw new Error('Certification audit artifact has an invalid size');
	}
	const directory = mkdtempSync(join(tmpdir(), 'yampdf-certification-audit-'));
	const path = join(directory, 'audit.zip');
	try {
		writeFileSync(path, archive);
		const listing = await boundedCommandOutput(['unzip', '-Z1', path], 4_096);
		const files = new TextDecoder().decode(listing).trim().split(/\r?\n/u).filter(Boolean);
		if (files.length !== 1 || files[0] !== 'yampdf-certification.json') {
			throw new Error('Certification audit artifact must contain exactly yampdf-certification.json');
		}
		const extracted = await boundedCommandOutput(['unzip', '-p', path, 'yampdf-certification.json'], MAX_AUDIT_JSON_BYTES);
		return decodeCertificationAuditJson(new TextDecoder().decode(extracted));
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
}

/** Select only surface records independently corroborated by this exact completed Actions attempt. */
export function reusableSurfaceBases(
	run: IWorkflowRun,
	jobs: readonly IWorkflowJob[],
	audit: ICertificationAudit,
	candidateSha: string,
	commits: readonly ICertificationCommit[],
	surfaces: readonly ICertificationSurface[],
	integrationBranch: string,
): IRetainedBase[] {
	if (!Number.isSafeInteger(run.id) || !Number.isSafeInteger(run.run_attempt) || run.run_attempt < 1
		|| !SHA.test(run.head_sha) || run.head_sha === candidateSha
		|| !/^(?:success|failure)$/.test(run.conclusion ?? '') || run.status !== 'completed'
		|| run.event !== 'push' || run.head_branch !== integrationBranch) return [];
	const graph = new Map(commits.map((commit) => [commit.sha, commit]));
	if (!graph.has(candidateSha) || !graph.has(run.head_sha)) return [];
	const ancestors = new Set<string>();
	const pending = [candidateSha];
	while (pending.length > 0) {
		const sha = pending.pop();
		if (!sha || ancestors.has(sha)) continue;
		ancestors.add(sha);
		pending.push(...(graph.get(sha)?.parents ?? []));
	}
	if (!ancestors.has(run.head_sha)) return [];
	const sourceRun = `${run.id}.${run.run_attempt}`;
	if (audit.candidateSha !== run.head_sha
		|| (audit.sourceRun !== undefined && audit.sourceRun !== sourceRun)
		|| (run.conclusion === 'failure' && audit.sourceRun !== sourceRun)) return [];
	const exactJobs = (name: string) => jobs.filter((job) => job.name === name
		&& job.head_sha === run.head_sha && job.run_id === run.id && job.run_attempt === run.run_attempt
		&& job.conclusion === 'success').length === 1;
	if (!exactJobs('changes') || !exactJobs('gate')) return [];
	const hasCertifiedRecord = (surface: ICertificationSurface): boolean => {
		const executionJobs = surface.workflowJobNames ?? surface.requiredJobNames;
		if (!executionJobs.every(exactJobs)) return false;
		const matching = audit.advancedRecords.filter((value) => {
			if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
			const record = value as Partial<ICertificationRecord>;
			return record.surface === surface.name && record.sha === run.head_sha && record.sourceRun === sourceRun;
		});
		if (matching.length !== 1) return false;
		const { inheritFromSurface: _inheritFromSurface, ...recordSurface } = surface;
		const verified = evaluateCumulativeCertification({
			candidateSha: run.head_sha,
			sourceRun,
			commits,
			surfaces: [recordSurface],
			jobResults: [],
			retainedRecords: matching,
		});
		const evidence = verified.surfaces[0]?.evidence;
		return verified.covered && evidence?.certifiedSha === run.head_sha && evidence.sourceRun === sourceRun;
	};
	const selectedWithoutReceipt = new Set(surfaces
		.filter((surface) => surface.inheritFromSurface !== undefined)
		.filter((surface) => {
			const wasSelected = audit.surfaces?.some((value) => typeof value === 'object' && value !== null
				&& !Array.isArray(value) && (value as { name?: unknown; selected?: unknown }).name === surface.name
				&& (value as { selected?: unknown }).selected === true) ?? false;
			return wasSelected && !hasCertifiedRecord(surface);
		})
		.map((surface) => surface.inheritFromSurface!));
	const bases: IRetainedBase[] = [];
	for (const surface of surfaces) {
		if (selectedWithoutReceipt.has(surface.name) || !hasCertifiedRecord(surface)) continue;
		bases.push({ name: surface.name, sha: run.head_sha, sourceRun });
	}
	return bases;
}

/** Keep credential-bearing URLs, exception messages and remote bodies out of Actions logs. */
export async function inspectCertificationAttempt(
	run: IWorkflowRun,
	verify: (jobs: readonly IWorkflowJob[], audit: ICertificationAudit) => IRetainedBase[],
	reader = {
		artifacts: async () => (await github<{ artifacts: ICertificationArtifactDescriptor[] }>(
			`runs/${run.id}/artifacts?per_page=100`,
		)).artifacts,
		jobs: async () => (await github<{ jobs: IWorkflowJob[] }>(
			`runs/${run.id}/attempts/${run.run_attempt}/jobs?per_page=100`,
		)).jobs,
		audit: downloadAuditArtifact,
	},
	report: (message: string) => void = console.info,
): Promise<IRetainedBase[]> {
	const source = `Certification ${run.id}.${run.run_attempt}`;
	let stage = 'artifact listing';
	try {
		const artifact = selectCertificationArtifact(await reader.artifacts(), run.run_attempt);
		if (!artifact) {
			report(`${source} has no live supported artifact`);
			return [];
		}
		stage = 'job listing';
		const jobs = await reader.jobs();
		stage = 'audit download or decoding';
		const audit = await reader.audit(artifact.id);
		stage = 'record validation';
		const bases = verify(jobs, audit);
		report(`${source} verified surface count = ${bases.length}`);
		return bases;
	} catch {
		report(`${source} failed during ${stage}`);
		return [];
	}
}

async function loadBases(commits: readonly ICertificationCommit[], candidate: string): Promise<IRetainedBase[]> {
	const ancestors = new Set(commits.map((commit) => commit.sha));
	const integrationBranch = env('YAMPDF_INTEGRATION_BRANCH');
	const query = new URLSearchParams({ branch: integrationBranch, event: 'push', status: 'completed', per_page: '20' });
	const { workflow_runs } = await github<{ workflow_runs: IWorkflowRun[] }>(`workflows/pr.yml/runs?${query}`);
	const candidates = workflow_runs.filter((run) => SHA.test(run.head_sha) && run.head_sha !== candidate
		&& (run.conclusion === 'success' || run.conclusion === 'failure') && run.status === 'completed'
		&& run.head_branch === integrationBranch && run.event === 'push'
		&& ancestors.has(run.head_sha) && Number.isSafeInteger(run.id) && Number.isSafeInteger(run.run_attempt));
	console.info(`Found ${candidates.length} eligible prior certification attempts`);
	const bases = new Map<string, IRetainedBase>();
	for (let index = 0; index < candidates.length && bases.size < SURFACES.length; index += 4) {
		const batch = await Promise.all(candidates.slice(index, index + 4).map((run) =>
			inspectCertificationAttempt(run, (jobs, audit) =>
				reusableSurfaceBases(run, jobs, audit, candidate, commits, SURFACES, integrationBranch)),
		));
		for (const base of batch.flat()) if (!bases.has(base.name)) bases.set(base.name, base);
	}
	return [...bases.values()];
}

export async function runCertification(mode: string | undefined): Promise<void> {
	const candidateSha = env('GITHUB_SHA');
	const sourceRun = `${env('GITHUB_RUN_ID')}.${env('GITHUB_RUN_ATTEMPT')}`;
	const commits = readCertificationHistory(candidateSha);
	const changedPathsSince = compareCertificationTrees(candidateSha);
	const releaseMetadataPaths = proveReleaseMetadataPaths(candidateSha);
	if (mode === 'select') {
		let bases: IRetainedBase[] = [];
		try {
			bases = await loadBases(commits, candidateSha);
		} catch {
			console.warn('Retained Actions evidence unavailable; selecting conservatively');
		}
		const decision = evaluateCumulativeCertification({
			candidateSha, sourceRun, commits, changedPathsSince, releaseMetadataPaths, surfaces: SURFACES, retainedRecords: retainedRecords(bases, commits), jobResults: [],
		});
		if (decision.diagnostics.length > 0) throw new Error(decision.diagnostics.join(', '));
		const outputs = decision.surfaces.map(({ name, selected }) => `${name}=${selected}`);
		appendFileSync(env('GITHUB_OUTPUT'), [...outputs, `bases=${JSON.stringify(bases)}`, ''].join('\n'));
		return;
	}
	if (mode !== 'finish') throw new Error('Expected select or finish');
	const needs = JSON.parse(env('YAMPDF_JOB_RESULTS')) as Record<string, { result: string }>;
	const localGatePassed = needs.changes?.result === 'success' && needs.gate?.result === 'success';
	const outputPath = env('YAMPDF_CERTIFICATION_FILE');
	if (!localGatePassed) {
		writeFileSync(outputPath, JSON.stringify({
			candidateSha, sourceRun, covered: false, surfaces: [], advancedRecords: [],
			diagnostics: [`changes:${needs.changes?.result ?? 'missing'}`, `gate:${needs.gate?.result ?? 'missing'}`],
		}, null, 2));
		throw new Error('Changed-surface selection and the local gate must succeed');
	}
	const jobResults: ICertificationJobResult[] = SURFACES.flatMap(({ requiredJobNames }) => requiredJobNames).flatMap((name) => {
		const result = needs[name]?.result;
		return result && RESULT.has(result) ? [{ name, sha: candidateSha, sourceRun, result: result as CertificationJobResult }] : [];
	});
	const verdict = evaluateCumulativeCertification({
		candidateSha, sourceRun, commits, changedPathsSince, releaseMetadataPaths, surfaces: SURFACES,
		retainedRecords: retainedRecords(JSON.parse(env('YAMPDF_BASES')) as IRetainedBase[], commits), jobResults,
	});
	for (const surface of verdict.surfaces) console.log(`${surface.name}: ${surface.reasons.join(', ')}`);
	writeFileSync(outputPath, encodeCertificationAudit({ ...verdict, sourceRun }));
	appendFileSync(env('GITHUB_OUTPUT'), 'audit_upload=true\n');
	if (!verdict.covered) throw new Error(`Incomplete certification for ${candidateSha}`);
}

if (import.meta.main) await runCertification(Bun.argv[2]);
