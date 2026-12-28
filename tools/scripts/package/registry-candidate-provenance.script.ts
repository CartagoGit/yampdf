import { spawnSync } from 'node:child_process';
import { componentVersionAt } from '../release/engine/planner.service.ts';
import { goModuleTagAt, loadTargetRegistry, ROOT } from '../release/engine/registry.helper.ts';
import { tryParseVersion } from '../release/engine/version.helper.ts';
import { assertMergedPromotion, assertSameTree, verifyTaggedCandidateCertification, verifyPrChecks } from '../release/release.script.ts';
import type { CommandRunner, Promotion } from '../release/release.script.ts';
import distribution from '../../../releases/distribution.json';

const GIT_SHA = /^[a-f0-9]{40}$/u;

interface RegistryCandidateRequest {
	readonly component: string;
	readonly tag: string;
	readonly pullRequest: number;
}

interface RegistryCandidateProvenance extends RegistryCandidateRequest {
	readonly schemaVersion: 1;
	readonly commit: string;
	readonly version: string;
	readonly certifiedCandidate: string;
}

const commandRunner: CommandRunner = (command, args, cwd = ROOT) => {
	const result = spawnSync(command, [...args], { cwd, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
	return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? String(result.error ?? '') };
};

export function verifyRegistryCandidateProvenance(
	{ component, tag, pullRequest }: RegistryCandidateRequest,
	root = ROOT,
	run = commandRunner,
): RegistryCandidateProvenance {
	if (!Object.hasOwn(distribution.candidateFormats, component) && !Object.hasOwn(distribution.stagedPublishers, component)) throw new Error(`Unknown registry component: ${component}`);
	if (!Number.isSafeInteger(pullRequest) || pullRequest < 1) throw new Error('Supply the merged promotion PR number');
	const runner: CommandRunner = (command, args) => run(command, args, root);
	const execute = (command: string, args: readonly string[]): string => {
		const result = runner(command, args);
		if (result.status !== 0) throw new Error(`${command} ${args[0]} failed: ${result.stderr.trim()}`);
		return result.stdout.trim();
	};
	const ref = `refs/tags/${tag}`;
	execute('git', ['check-ref-format', ref]);
	if (execute('git', ['cat-file', '-t', ref]) !== 'tag') throw new Error('Registry candidates require an annotated component tag');
	const commit = execute('git', ['rev-parse', '--verify', `${ref}^{commit}`]);
	if (!GIT_SHA.test(commit)) throw new Error('Component tag did not resolve to a commit');
	const registry = loadTargetRegistry(commit, root);
	const definition = registry.components[component];
	if (!definition?.tagPrefix) throw new Error(`No tag prefix exists for ${component} at the selected revision`);
	const version = componentVersionAt(commit, component, definition, root);
	if (!tryParseVersion(version) || version === '0.0.0') throw new Error(`Invalid component version for ${component}: ${version}`);
	const canonical = `${definition.tagPrefix}${version}`;
	const alternate = goModuleTagAt(definition, version, commit, root);
	if (tag !== canonical && tag !== alternate) throw new Error(`Expected component tag ${canonical}`);
	const ledger = JSON.parse(execute('git', ['show', `${commit}:releases/state.json`])) as { versions: Record<string, string> };
	if (ledger.versions[component] !== version) throw new Error('Tagged component version disagrees with the release ledger');
	execute('git', ['merge-base', '--is-ancestor', commit, 'refs/remotes/origin/main']);

	const promotion = JSON.parse(execute('gh', ['pr', 'view', String(pullRequest), '--json',
		'number,state,baseRefName,headRefName,headRefOid,mergeCommit'])) as Promotion;
	if (promotion.number !== pullRequest || !GIT_SHA.test(promotion.headRefOid)) throw new Error('Invalid promotion PR identity');
	assertMergedPromotion(promotion, promotion.headRefOid, commit);
	assertSameTree(execute('git', ['rev-parse', `${promotion.headRefOid}^{tree}`]), execute('git', ['rev-parse', `${commit}^{tree}`]));
	verifyPrChecks(runner, promotion);
	verifyTaggedCandidateCertification(runner, promotion.headRefOid);
	return { schemaVersion: 1, component, tag, pullRequest, commit, version, certifiedCandidate: promotion.headRefOid };
}

if (import.meta.main) {
	try {
		const [component, tag, pullRequest] = process.argv.slice(2);
		if (process.argv.length !== 5 || !component || !tag || !pullRequest || !/^[1-9]\d*$/u.test(pullRequest)) {
			throw new Error('Usage: registry-candidate-provenance.script.ts COMPONENT TAG MERGED_PR');
		}
		console.log(JSON.stringify(verifyRegistryCandidateProvenance({ component, tag, pullRequest: Number(pullRequest) }), null, 2));
	} catch (error) {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	}
}
