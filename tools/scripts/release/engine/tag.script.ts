#!/usr/bin/env bun
// Release Engine tag writer. It accepts only the exact main merge commit of
// the certified develop-to-main PR and atomically pushes all release tags.
// Registry and binary publication are deliberately absent.
import { spawnSync } from 'node:child_process';
import { loadRegistry, ROOT, topoOrder } from './registry.helper.ts';
import { componentVersionAt } from './planner.service.ts';
import { assertMergedPromotion, assertSameTree, verifyHostedCertification, verifyPrChecks } from '../release.script.ts';
import type { CommandResult, CommandRunner, Promotion } from '../release.script.ts';

const SHA = /^[a-f0-9]{40}$/u;
const args = process.argv.slice(2);
const flag = (name: string): string | undefined => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);

const runner: CommandRunner = (command, argv, cwd = ROOT): CommandResult => {
	const result = spawnSync(command, [...argv], { cwd, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
	return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? String(result.error ?? '') };
};

function execute(command: string, argv: readonly string[]): string {
	const result = runner(command, argv);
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

function verifyReleasePr(prNumber: number, candidateSha: string, targetSha: string): Promotion {
	const pr = readJson<Promotion>(execute('gh', ['pr', 'view', String(prNumber), '--json',
		'number,state,baseRefName,headRefName,headRefOid,mergeCommit']), `PR #${prNumber}`);
	assertMergedPromotion(pr, candidateSha, targetSha);
	verifyPrChecks(runner, pr);
	return pr;
}

function validateTarget(target: string, candidate: string, prNumber: number): void {
	if (!SHA.test(target) || !SHA.test(candidate) || !Number.isSafeInteger(prNumber)) throw new Error('Invalid release certification inputs');
	const main = execute('git', ['rev-parse', 'origin/main']);
	if (main !== target) throw new Error(`Release target ${target} is not exact origin/main ${main}`);
	verifyReleasePr(prNumber, candidate, target);
	const candidateTree = execute('git', ['rev-parse', `${candidate}^{tree}`]);
	const targetTree = execute('git', ['rev-parse', `${target}^{tree}`]);
	assertSameTree(candidateTree, targetTree);
	verifyHostedCertification(runner, candidate);
}

function remoteTag(tag: string): string | null {
	const raw = execute('git', ['ls-remote', '--tags', 'origin', `refs/tags/${tag}`, `refs/tags/${tag}^{}`]);
	const refs = raw.split('\n').filter(Boolean).map((line) => {
		const [sha, ref] = line.split('\t');
		return { sha, ref };
	});
	const peeled = refs.find((ref) => ref.ref === `refs/tags/${tag}^{}`)?.sha;
	return peeled ?? refs.find((ref) => ref.ref === `refs/tags/${tag}`)?.sha ?? null;
}

function localTag(tag: string): string | null {
	const exists = runner('git', ['show-ref', '--verify', '--quiet', `refs/tags/${tag}`]);
	if (exists.status === 1) return null;
	if (exists.status !== 0) throw new Error(`Could not inspect local tag ${tag}: ${exists.stderr}`);
	return execute('git', ['rev-parse', '--verify', `${tag}^{commit}`]);
}

export interface PlannedTag { readonly tag: string; readonly message: string }

export function planTags(
	projectVersion: string,
	componentVersions: Readonly<Record<string, string>>,
	previousVersions: Readonly<Record<string, string>>,
	registry: ReturnType<typeof loadRegistry>,
): PlannedTag[] {
	if (!/^\d+\.\d+\.\d+$/u.test(projectVersion)) throw new Error(`Invalid project version ${projectVersion}`);
	const components = topoOrder(registry).flatMap((id) => {
		const definition = registry.components[id]!;
		const version = componentVersions[id];
		if (!definition.tagPrefix || !version || version === previousVersions[id]) return [];
		if (!/^\d+\.\d+\.\d+$/u.test(version)) throw new Error(`Invalid ${id} version ${version}`);
		return [{ tag: `${definition.tagPrefix}${version}`, message: `YamPdf ${id} ${version} (BSD-3-Clause)` }];
	});
	return [{ tag: `v${projectVersion}`, message: `YamPdf v${projectVersion} (BSD-3-Clause)` }, ...components];
}

function run(): void {
	const revision = flag('revision');
	const candidate = flag('candidate');
	const prNumber = Number(flag('pr'));
	const expectedVersion = flag('version');
	if (!revision || !candidate || !Number.isSafeInteger(prNumber) || prNumber < 1 || !expectedVersion || !/^\d+\.\d+\.\d+$/u.test(expectedVersion)) {
		throw new Error('usage: tag.script.ts --revision=<main-merge-sha> --candidate=<certified-develop-sha> --pr=<merged-pr-number> --version=<engine-version> [--dry-run]');
	}
	execute('git', ['fetch', 'origin', '--tags']);
	validateTarget(revision, candidate, prNumber);

	const registry = loadRegistry(ROOT);
	const ledger = readJson<{
		versions: Record<string, string>;
		lastRelease?: { versions?: Record<string, string> };
	}>(execute('git', ['show', `${revision}:releases/state.json`]), 'Release ledger at main merge');
	const projectManifest = readJson<{ version?: string }>(execute('git', ['show', `${revision}:package.json`]), 'Project manifest at main merge');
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
	const tags = planTags(projectManifest.version, componentVersions, ledger.lastRelease?.versions ?? {}, registry);
	const actions = tags.map(({ tag, message }) => {
		const local = localTag(tag);
		const remote = remoteTag(tag);
		return { tag, message, action: resolveTag(local, remote, revision) };
	});

	if (args.includes('--dry-run')) {
		for (const { tag, action } of actions) console.log(`would ${action} ${tag} at ${revision}`);
		return;
	}

	// Validate every existing local and remote ref before creating or pushing
	// anything. A conflicting component tag cannot leave the project tag half-cut.
	for (const item of actions) {
		if (item.action === 'create') execute('git', ['tag', '-a', item.tag, revision, '-m', item.message]);
		console.log(`${item.action} ${item.tag} at ${revision}`);
	}
	const refs = actions.filter((item) => item.action !== 'skip').map((item) => `refs/tags/${item.tag}`);
	if (refs.length > 0) execute('git', ['push', '--atomic', 'origin', ...refs]);
	console.log(refs.length === 0 ? 'All release tags already point at the validated main merge.' : `Atomically pushed ${refs.length} release tag(s).`);
}

if (import.meta.main) {
	try { run(); }
	catch (error) {
		console.error(`TAG REFUSED: ${error instanceof Error ? error.message : String(error)}`);
		process.exitCode = 1;
	}
}
