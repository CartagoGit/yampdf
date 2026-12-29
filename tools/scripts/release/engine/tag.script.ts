#!/usr/bin/env bun
// Release Engine tag writer. It accepts only the exact main merge commit of
// the certified develop-to-main PR and atomically pushes all release tags.
// Registry and binary publication are deliberately absent.
import { assertLiveReleaseStage, lifecycleStageFromPolicy } from './lifecycle.helper.ts';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { qualifiedComposerTagAt } from './composer-alias-qualification.service.ts';
import { goModuleTagAt, loadTargetRegistry, ROOT, topoOrder } from './registry.helper.ts';
import { githubRepository, readRemoteMainRevision, readRemoteReleaseTagObjects } from './release-publication.service.ts';
import { assertPreAlphaQualificationReplacement, componentVersionAt, type AlphaQualificationLedger } from './planner.service.ts';
import { assertNpmOnlyProjectTag, NPM_ONLY_TAG_MARKER, projectTagDefersRegistryAliases } from './release-registry-scope.service.ts';
import { buildReleaseNotes } from './release-notes.service.ts';
import { publishExistingTags } from './publish.script.ts';
import { tryParseVersion } from './version.helper.ts';
import { assertMergedPromotion, assertSameTree, verifyHostedCertification, verifyPrChecks } from '../release.script.ts';
import type { CommandResult, CommandRunner, Promotion } from '../release.script.ts';

const SHA = /^[a-f0-9]{40}$/u;
const TAG_ARGUMENT = /^--(?:(revision|candidate|pr|version)=(.+)|(dry-run|npm-only))$/u;

const runner: CommandRunner = (command, argv, cwd = ROOT): CommandResult => {
	const result = spawnSync(command, [...argv], { cwd, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
	return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? String(result.error ?? '') };
};

function execute(command: string, argv: readonly string[], runCommand = runner): string {
	const result = runCommand(command, argv, ROOT);
	if (result.status !== 0) throw new Error(`${command} ${argv.join(' ')} failed: ${result.stderr.trim()}`);
	return result.stdout.trim();
}

function readJson<T>(raw: string, label: string): T {
	try { return JSON.parse(raw) as T; }
	catch { throw new Error(`${label} is invalid JSON`); }
}

export function resolveTag(existingSha: string | null, remoteSha: string | null, targetSha: string): 'create' | 'push' | 'skip' {
	if (existingSha !== null && existingSha !== targetSha) throw new Error(`Local tag points at ${existingSha}; expected ${targetSha}`);
	if (remoteSha !== null && remoteSha !== targetSha) throw new Error(`Remote tag points at ${remoteSha}; expected ${targetSha}`);
	if (remoteSha === targetSha) return 'skip';
	return existingSha === targetSha ? 'push' : 'create';
}

function verifyReleasePr(prNumber: number, candidateSha: string, targetSha: string, runCommand: CommandRunner): Promotion {
	const pr = readJson<Promotion>(execute('gh', ['pr', 'view', String(prNumber), '--json',
		'number,state,baseRefName,headRefName,headRefOid,mergeCommit'], runCommand), `PR #${prNumber}`);
	assertMergedPromotion(pr, candidateSha, targetSha);
	verifyPrChecks(runCommand, pr);
	return pr;
}

function validateTarget(target: string, candidate: string, prNumber: number, runCommand: CommandRunner): void {
	if (!SHA.test(target) || !SHA.test(candidate) || !Number.isSafeInteger(prNumber)) throw new Error('Invalid release certification inputs');
	const main = execute('git', ['rev-parse', 'origin/main'], runCommand);
	if (main !== target) throw new Error(`Release target ${target} is not exact origin/main ${main}`);
	verifyReleasePr(prNumber, candidate, target, runCommand);
	const candidateTree = execute('git', ['rev-parse', `${candidate}^{tree}`], runCommand);
	const targetTree = execute('git', ['rev-parse', `${target}^{tree}`], runCommand);
	assertSameTree(candidateTree, targetTree);
	verifyHostedCertification(runCommand, candidate);
}

function remoteTag(tag: string, runCommand: CommandRunner): string | null {
	const raw = execute('git', ['ls-remote', '--tags', 'origin', `refs/tags/${tag}`, `refs/tags/${tag}^{}`], runCommand);
	const refs = raw.split('\n').filter(Boolean).map((line) => {
		const [sha, ref] = line.split('\t');
		return { sha, ref };
	});
	const peeled = refs.find((ref) => ref.ref === `refs/tags/${tag}^{}`)?.sha;
	return peeled ?? refs.find((ref) => ref.ref === `refs/tags/${tag}`)?.sha ?? null;
}

function localTag(tag: string, runCommand: CommandRunner): string | null {
	const ref = `refs/tags/${tag}`;
	const exists = runCommand('git', ['show-ref', '--verify', '--quiet', ref], ROOT);
	if (exists.status === 1) return null;
	if (exists.status !== 0) throw new Error(`Could not inspect local tag ${tag}: ${exists.stderr}`);
	return execute('git', ['rev-parse', '--verify', `${ref}^{commit}`], runCommand);
}

export interface PlannedTag { readonly tag: string; readonly message: string }
type TagAction = PlannedTag & { readonly action: ReturnType<typeof resolveTag> };

export function planTags(
	projectVersion: string,
	componentVersions: Readonly<Record<string, string>>,
	previousVersions: Readonly<Record<string, string>>,
	registry: ReturnType<typeof loadTargetRegistry>,
	target?: { revision: string; root: string; deferRegistryAliases?: boolean },
): PlannedTag[] {
	if (!tryParseVersion(projectVersion)) throw new Error(`Invalid project version ${projectVersion}`);
	const components = topoOrder(registry).flatMap((id) => {
		const definition = registry.components[id]!;
		const version = componentVersions[id];
		if (!definition.tagPrefix || !version || version === previousVersions[id]) return [];
		if (!tryParseVersion(version)) throw new Error(`Invalid ${id} version ${version}`);
		const primary = { tag: `${definition.tagPrefix}${version}`, message: `YamPdf ${id} ${version} (BSD-3-Clause)` };
		if (target?.deferRegistryAliases) return [primary];
		if (definition.composerVersionAlias) {
			if (!target) throw new Error('Composer alias tags require the certified release revision');
			const alias = qualifiedComposerTagAt(definition, version, target.revision, target.root);
			return alias ? [primary, { tag: alias, message: `YamPdf Composer PHP ${version} (BSD-3-Clause)` }] : [primary];
		}
		if (!definition.goModuleRepository) return [primary];
		if (!target) throw new Error('Go release tags require the certified release revision');
		const tag = goModuleTagAt(definition, version, target.revision, target.root);
		return tag ? [primary, { tag, message: `YamPdf Go module ${version} (BSD-3-Clause)` }] : [primary];
	});
	return [{ tag: `v${projectVersion}`, message: `YamPdf v${projectVersion} (BSD-3-Clause)` }, ...components];
}

export function verifyPlannedTags(tags: readonly PlannedTag[], revision: string, runCommand: CommandRunner): TagAction[] {
	return tags.map(({ tag, message }) => {
		const local = localTag(tag, runCommand);
		const remote = remoteTag(tag, runCommand);
		try {
			return { tag, message, action: resolveTag(local, remote, revision) };
		} catch (error) {
			throw new Error(`${tag}: ${error instanceof Error ? error.message : String(error)}`);
		}
	});
}

export function parseTagArguments(args: readonly string[]) {
	const values = new Map<string, string>();
	for (const arg of args) {
		const match = TAG_ARGUMENT.exec(arg);
		const name = match?.[1] ?? match?.[3];
		if (!name || values.has(name)) throw new Error(`Unknown or duplicate tag option: ${arg}`);
		values.set(name, match?.[2] ?? 'true');
	}
	const revision = values.get('revision');
	const candidate = values.get('candidate');
	const pr = values.get('pr');
	const prNumber = Number(pr);
	const expectedVersion = values.get('version');
	if (!revision || !SHA.test(revision) || !candidate || !SHA.test(candidate) || !pr || !/^\d+$/u.test(pr)
		|| !Number.isSafeInteger(prNumber) || prNumber < 1 || !expectedVersion || !tryParseVersion(expectedVersion)) {
		throw new Error('usage: tag.script.ts --revision=<main-merge-sha> --candidate=<certified-develop-sha> --pr=<merged-pr-number> --version=<engine-version> [--dry-run] [--npm-only]');
	}
	return { revision, candidate, prNumber, expectedVersion, dryRun: values.has('dry-run'), npmOnly: values.has('npm-only') };
}

export function writeVerifiedTags(actions: readonly TagAction[], revision: string, runCommand: CommandRunner): void {
	const verifyLiveMain = (): void => {
		const liveMain = readRemoteMainRevision(runCommand, ROOT);
		if (liveMain !== revision) throw new Error(`Release target ${revision} is not exact live origin/main ${liveMain}`);
	};
	verifyLiveMain();

	// Call only after every local and remote tag has passed the target check.
	const pending = actions.filter(({ action }) => action !== 'skip');
	if (pending.length > 0) {
		const notesDirectory = mkdtempSync(join(tmpdir(), 'yampdf-release-notes-'));
		try {
			for (const [index, item] of pending.entries()) {
				if (item.action !== 'create') continue;
				const path = join(notesDirectory, `${index}.md`);
				writeFileSync(path, `${item.message.trim()}\n`, { encoding: 'utf8', flag: 'wx' });
				execute('git', ['tag', '--cleanup=verbatim', '-a', item.tag, revision, '-F', path], runCommand);
			}
			verifyLiveMain();
			const refs = pending.map(({ tag }) => `refs/tags/${tag}`);
			execute('git', ['push', '--atomic', 'origin', ...refs], runCommand);
		} finally {
			rmSync(notesDirectory, { recursive: true, force: true });
		}
	}
	for (const { tag, action } of actions) console.log(`${action} ${tag} at ${revision}`);
	console.log(pending.length === 0 ? 'All release tags already point at the validated main merge.' : `Atomically pushed ${pending.length} release tag(s).`);
}

export async function runTag(args: readonly string[], runCommand = runner): Promise<void> {
	const { revision, candidate, prNumber, expectedVersion, dryRun, npmOnly } = parseTagArguments(args);
	execute('git', ['fetch', 'origin', '--tags'], runCommand);
	const stage = lifecycleStageFromPolicy(execute('git', ['show', `${revision}:releases/policy.json`], runCommand));
	assertLiveReleaseStage(expectedVersion, stage);
	if (stage === 'alpha' || stage === 'production') {
		execute('bun', ['tools/scripts/release/engine/alpha-distribution-check.script.ts', revision], runCommand);
	}
	validateTarget(revision, candidate, prNumber, runCommand);

	const registry = loadTargetRegistry(revision, ROOT);
	const ledger = readJson<{
		versions: Record<string, string>;
	} & AlphaQualificationLedger>(execute('git', ['show', `${revision}:releases/state.json`], runCommand), 'Release ledger at main merge');
	const projectManifest = readJson<{ version?: string }>(execute('git', ['show', `${revision}:package.json`], runCommand), 'Project manifest at main merge');
	const componentVersions: Record<string, string> = {};
	for (const [id, definition] of Object.entries(registry.components)) {
		if (!definition.tagPrefix) continue;
		const version = componentVersionAt(revision, id, definition, ROOT);
		if (version === '0.0.0' && !definition.publishable) continue;
		if (ledger.versions[id] !== version) throw new Error(`${id} version ${version} disagrees with tagged ledger (${ledger.versions[id]})`);
		componentVersions[id] = version;
	}
	if (!projectManifest.version) throw new Error('Project manifest at main merge has no version');
	if (projectManifest.version !== expectedVersion) throw new Error(`Main merge carries v${projectManifest.version}, expected validated v${expectedVersion}`);
	const projectTag = `v${expectedVersion}`;
	if (stage === 'pre-alpha' && ledger.alphaQualificationTarget !== undefined) {
		const php = registry.components.php;
		const phpVersion = componentVersions.php;
		const qualifiedAlias = php?.composerAliasQualification && phpVersion ? qualifiedComposerTagAt(php, phpVersion, revision, ROOT) : null;
		assertPreAlphaQualificationReplacement(ledger, { tag: projectTag, revision }, phpVersion, qualifiedAlias, npmOnly);
	}
	if (localTag(projectTag, runCommand) === revision) {
		const remote = readRemoteReleaseTagObjects(runCommand, ROOT, projectTag).get(projectTag);
		const taggedNpmOnly = projectTagDefersRegistryAliases(projectTag, revision, ROOT, remote?.objectId);
		if ((npmOnly || !remote) && taggedNpmOnly !== npmOnly) {
			throw new Error('The existing project tag has a different registry publication scope');
		}
	}
	if (npmOnly) assertNpmOnlyProjectTag(expectedVersion, revision, ROOT);
	const notes = buildReleaseNotes({
		root: ROOT,
		revision,
		repositoryUrl: `https://github.com/${githubRepository(execute('git', ['remote', 'get-url', 'origin'], runCommand))}`,
		projectTag, deferRegistryAliases: npmOnly,
	});
	const tags = planTags(projectManifest.version, componentVersions, ledger.lastRelease?.versions ?? {}, registry, { revision, root: ROOT, deferRegistryAliases: npmOnly })
		.map(({ tag, message }) => {
			const body = notes.byTag[tag];
			if (body === undefined) throw new Error(`No deterministic release notes were generated for ${tag}`);
			const scope = npmOnly && tag === projectTag ? `${NPM_ONLY_TAG_MARKER}\n\n` : '';
			return { tag, message: `${message}\n\n${scope}${body}` };
		});
	const actions = verifyPlannedTags(tags, revision, runCommand);

	if (dryRun) {
		for (const { tag, action } of actions) console.log(`would ${action} ${tag} at ${revision}`);
		return;
	}

	writeVerifiedTags(actions, revision, runCommand);
	await publishExistingTags([`--revision=${revision}`, `--version=${expectedVersion}`, '--apply'], ROOT, runCommand);
}

if (import.meta.main) {
	try { await runTag(process.argv.slice(2)); }
	catch (error) {
		console.error(`TAG REFUSED: ${error instanceof Error ? error.message : String(error)}`);
		process.exitCode = 1;
	}
}
