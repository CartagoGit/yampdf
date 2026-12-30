#!/usr/bin/env bun
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

export interface ReleaseState {
	readonly versions?: Readonly<Record<string, string>>;
	readonly lastRelease?: { readonly tag?: string; readonly revision?: string; readonly versions?: Readonly<Record<string, string>> };
	readonly nativeSdkPublications?: Readonly<Record<string, unknown>>;
	readonly publicationReceipts?: Readonly<Record<string, unknown>>;
}

const appComponents = ['preview', 'runner', 'downloads', 'benchmarks', 'docs', 'external-mcp'] as const;
const publicReceiptComponents = ['core', 'ts', 'python', 'php', 'go', 'dotnet', 'java', 'ruby'] as const;

export function planPagesRelease(before: ReleaseState, after: ReleaseState): {
	readonly dispatch: boolean;
	readonly reason: string;
	readonly tag?: string;
	readonly revision?: string;
} {
	const release = after.lastRelease;
	if (!release || !/^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(release.tag ?? '')
		|| !/^[a-f0-9]{40}$/.test(release.revision ?? '')) return { dispatch: false, reason: 'invalid or missing lastRelease' };
	const previous = before.lastRelease;
	const releaseChanged = previous?.tag !== release.tag || previous?.revision !== release.revision;
	const appChanges = appComponents.filter((name) => before.lastRelease?.versions?.[name] !== release.versions?.[name]
		&& release.versions?.[name] !== undefined);
	const receiptChanges: string[] = publicReceiptComponents.filter((name) =>
		!isDeepStrictEqual(before.publicationReceipts?.[name] ?? null, after.publicationReceipts?.[name] ?? null));
	if (!isDeepStrictEqual(before.nativeSdkPublications ?? {}, after.nativeSdkPublications ?? {})) {
		receiptChanges.push('native-sdk');
	}
	const reasons = [];
	if (releaseChanged && appChanges.length) reasons.push(`app versions changed: ${appChanges.join(', ')}`);
	if (receiptChanges.length) reasons.push(`public receipts changed: ${receiptChanges.join(', ')}`);
	if (!reasons.length) return {
		dispatch: false,
		reason: releaseChanged ? 'release identity changed without an app version change' : 'unchanged release and public receipts',
	};
	return { dispatch: true, reason: reasons.join(' / '), tag: release.tag, revision: release.revision };
}

// Preparing the next version changes only the top-level versions map. Never
// skip a receipt, release transition or other ledger edit to rescue a build.
export function releasedLedgerRevision(tip: string, previous: string | undefined, read: (sha: string) => ReleaseState): string {
	const live = read(tip);
	const released = live.lastRelease?.versions;
	if (!released || !live.versions || !Object.keys(released).length) throw new Error('Missing released component versions');
	if (isDeepStrictEqual(live.versions, released)) return tip;
	if (previous && isDeepStrictEqual(read(previous), { ...live, versions: released })) return previous;
	throw new Error('Pending versions differ from the last released ledger beyond preparation');
}

function currentLedger(): string {
	const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trim();
	const [tip, previous] = git('log', '-2', '--format=%H', 'refs/remotes/origin/develop', '--', 'releases/state.json').split('\n');
	if (!tip) throw new Error('Missing distribution ledger history');
	return releasedLedgerRevision(tip, previous, sha => JSON.parse(git('show', sha + ':releases/state.json')));
}

if (import.meta.main && process.argv[2] === '--released-ledger') {
	console.log(currentLedger());
} else if (import.meta.main) {
	const [beforePath, afterPath] = process.argv.slice(2);
	if (!beforePath || !afterPath) throw new Error('Usage: pages-release.script.ts <before-state.json> <after-state.json>');
	const before = JSON.parse(readFileSync(beforePath, 'utf8')) as ReleaseState;
	const after = JSON.parse(readFileSync(afterPath, 'utf8')) as ReleaseState;
	const plan = planPagesRelease(before, after);
	console.log(`${plan.dispatch ? 'Dispatch' : 'Skip'} Pages release handoff: ${plan.reason}`);
	if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT,
		[`dispatch=${plan.dispatch}`, `release_tag=${plan.tag ?? ''}`, `release_revision=${plan.revision ?? ''}`, ''].join('\n'));
}
