import { spawnSync } from 'node:child_process';
import {
	assertMergedPromotion,
	assertSameTree,
	verifyTaggedCandidateCertification,
	verifyPrChecks,
	type CommandRunner,
	type Promotion,
} from '../release/release.script.ts';
import { tryParseVersion } from '../release/engine/version.helper.ts';

export const previewSdkComponents = ['ts', 'python', 'php'] as const;
export type PreviewBaseSdkComponent = typeof previewSdkComponents[number];
export type PreviewSdkComponent = PreviewBaseSdkComponent | 'dotnet';
export type PreviewSdkVersions = Record<PreviewBaseSdkComponent, string> & Partial<Record<'dotnet', string>>;

export interface PreviewProjectRelease {
	readonly tag: string;
	readonly pullRequest: number;
}

export interface PreviewProjectRehearsal extends PreviewProjectRelease {
	readonly kind: 'preview-project-rehearsal';
	readonly commit: string;
	readonly certifiedCandidate: string;
	readonly versions: PreviewSdkVersions;
}

const revisionPattern = /^[a-f0-9]{40}$/u;

function commandRunner(root: string): CommandRunner {
	return (command, args) => {
		const result = spawnSync(command, [...args], { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
		return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? String(result.error ?? '') };
	};
}

export function previewSdkComponentsAt(commit: string, root: string, runner = commandRunner(root)): readonly PreviewSdkComponent[] {
	if (!revisionPattern.test(commit)) throw new Error('Expected the certified preview source revision');
	const descriptor = runner('git', ['show', `${commit}:product/yampdf/bindings/dotnet/capability.json`]);
	if (descriptor.status !== 0) return previewSdkComponents;
	const capability = JSON.parse(descriptor.stdout) as { languages?: { sdkExecution?: { runtime?: string } }[] };
	const installedDotnet = capability.languages?.some(({ sdkExecution }) => sdkExecution?.runtime === 'dotnet');
	return installedDotnet ? [...previewSdkComponents, 'dotnet'] : previewSdkComponents;
}

export function verifyPreviewProjectRehearsal(
	{ tag, pullRequest }: PreviewProjectRelease,
	root: string,
	runner = commandRunner(root),
): PreviewProjectRehearsal {
	if (!tag.startsWith('v') || !tryParseVersion(tag.slice(1))) throw new Error('Expected a project release tag');
	if (!Number.isSafeInteger(pullRequest) || pullRequest < 1) throw new Error('Expected the merged project promotion PR number');
	const execute = (command: string, args: readonly string[]): string => {
		const result = runner(command, args);
		if (result.status !== 0) throw new Error(`${command} ${args[0]} failed: ${result.stderr.trim()}`);
		return result.stdout.trim();
	};
	const ref = `refs/tags/${tag}`;
	if (execute('git', ['cat-file', '-t', ref]) !== 'tag') throw new Error('Preview rehearsal requires an annotated project tag');
	const commit = execute('git', ['rev-parse', '--verify', `${ref}^{commit}`]);
	if (!revisionPattern.test(commit)) throw new Error('Project tag did not resolve to a commit');
	execute('git', ['merge-base', '--is-ancestor', commit, 'refs/remotes/origin/main']);

	const manifest = JSON.parse(execute('git', ['show', `${commit}:package.json`])) as { version?: string };
	if (`v${manifest.version}` !== tag) throw new Error('The project release tag disagrees with the tagged project version');
	const ledger = JSON.parse(execute('git', ['show', `${commit}:releases/state.json`])) as { versions?: Record<string, unknown> };
	const entries = previewSdkComponentsAt(commit, root, runner).map((component) => {
		const version = ledger.versions?.[component];
		if (typeof version !== 'string' || version === '0.0.0' || !tryParseVersion(version)) {
			throw new Error(`The project release ledger lacks an issued version for ${component}`);
		}
		return [component, version] as const;
	});

	const promotion = JSON.parse(execute('gh', ['pr', 'view', String(pullRequest), '--json',
		'number,state,baseRefName,headRefName,headRefOid,mergeCommit'])) as Promotion;
	if (promotion.number !== pullRequest || !revisionPattern.test(promotion.headRefOid)) {
		throw new Error('Invalid project promotion PR identity');
	}
	assertMergedPromotion(promotion, promotion.headRefOid, commit);
	assertSameTree(execute('git', ['rev-parse', `${promotion.headRefOid}^{tree}`]), execute('git', ['rev-parse', `${commit}^{tree}`]));
	verifyPrChecks(runner, promotion);
	verifyTaggedCandidateCertification(runner, promotion.headRefOid);
	return {
		kind: 'preview-project-rehearsal', tag, pullRequest, commit, certifiedCandidate: promotion.headRefOid,
		versions: Object.fromEntries(entries) as PreviewProjectRehearsal['versions'],
	};
}
