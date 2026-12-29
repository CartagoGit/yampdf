#!/usr/bin/env bun
import { appendFileSync, readFileSync } from 'node:fs';

export interface ReleaseState {
	readonly lastRelease?: { readonly tag?: string; readonly revision?: string; readonly versions?: Readonly<Record<string, string>> };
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
	const receiptChanges = publicReceiptComponents.filter((name) =>
		JSON.stringify(before.publicationReceipts?.[name] ?? null) !== JSON.stringify(after.publicationReceipts?.[name] ?? null));
	if (!releaseChanged && receiptChanges.length === 0) return { dispatch: false, reason: 'unchanged release and public receipts' };
	if (releaseChanged && appChanges.length === 0) return { dispatch: false, reason: 'release identity changed without an app version change' };
	return { dispatch: true, reason: releaseChanged ? `app versions changed: ${appChanges.join(', ')}` : `public receipts changed: ${receiptChanges.join(', ')}`, tag: release.tag, revision: release.revision };
}

if (import.meta.main) {
	const [beforePath, afterPath] = process.argv.slice(2);
	if (!beforePath || !afterPath) throw new Error('Usage: pages-release.script.ts <before-state.json> <after-state.json>');
	const before = JSON.parse(readFileSync(beforePath, 'utf8')) as ReleaseState;
	const after = JSON.parse(readFileSync(afterPath, 'utf8')) as ReleaseState;
	const plan = planPagesRelease(before, after);
	console.log(`${plan.dispatch ? 'Dispatch' : 'Skip'} Pages release handoff: ${plan.reason}`);
	if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT,
		[`dispatch=${plan.dispatch}`, `release_tag=${plan.tag ?? ''}`, `release_revision=${plan.revision ?? ''}`, ''].join('\n'));
}
