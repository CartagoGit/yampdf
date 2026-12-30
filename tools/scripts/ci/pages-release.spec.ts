import { describe, expect, test } from 'bun:test';
import { planPagesRelease, type ReleaseState } from './pages-release.script';

const base: ReleaseState = { lastRelease: { tag: 'v0.60.0', revision: 'a'.repeat(40), versions: { docs: '0.1.0', preview: '0.11.1' } }, publicationReceipts: { ts: { version: '0.19.0' } } };
const next: ReleaseState = { lastRelease: { tag: 'v0.61.0', revision: 'b'.repeat(40), versions: { docs: '0.1.0', preview: '0.12.0' } }, publicationReceipts: { ts: { version: '0.19.0' } } };

describe('Pages release handoff planner', () => {
	test('dispatches when a tracked app version changes in a new release', () => {
		expect(planPagesRelease(base, next)).toMatchObject({ dispatch: true, tag: 'v0.61.0', revision: 'b'.repeat(40) });
	});
	test('dispatches the first certified app release', () => {
		expect(planPagesRelease({}, next).dispatch).toBe(true);
	});
	test('dispatches relevant public receipt updates without a new tag', () => {
		expect(planPagesRelease(base, { ...base, publicationReceipts: { ts: { version: '0.20.0' } } }).dispatch).toBe(true);
	});
	test('dispatches native SDK availability and withdrawal without an accompanying registry update', () => {
		const native = { ...base, nativeSdkPublications: { '0.19.3': { target: 'linux-x64-glibc', version: '0.19.3' } } };
		expect(planPagesRelease(base, native)).toMatchObject({ dispatch: true, reason: 'public receipts changed: native-sdk' });
		expect(planPagesRelease(native, base).dispatch).toBe(true);
		expect(planPagesRelease(native, { ...base, nativeSdkPublications: {
			'0.19.3': { version: '0.19.3', target: 'linux-x64-glibc' },
		} }).dispatch).toBe(false);
		expect(planPagesRelease(base, { ...base, nativeSdkPublications: {} }).dispatch).toBe(false);
	});
	test('keeps receipt changes when an SDK-only release advances in the same commit', () => {
		const combined = { ...base, lastRelease: { ...base.lastRelease!, tag: 'v0.61.0', revision: 'b'.repeat(40) },
			publicationReceipts: { ts: { version: '0.19.1' } } };
		expect(planPagesRelease(base, combined)).toMatchObject({
			dispatch: true, tag: 'v0.61.0', revision: 'b'.repeat(40), reason: 'public receipts changed: ts',
		});
	});
	test('ignores unchanged records and non app release metadata changes', () => {
		expect(planPagesRelease(base, structuredClone(base)).dispatch).toBe(false);
		expect(planPagesRelease(next, structuredClone(next)).dispatch).toBe(false);
		expect(planPagesRelease(base, { ...base, lastRelease: { ...base.lastRelease!, tag: 'v0.61.0', revision: 'b'.repeat(40) } }).dispatch).toBe(false);
	});
	test('rejects missing or malformed release identity', () => {
		expect(planPagesRelease(base, { lastRelease: { tag: 'bad', revision: 'abc', versions: { docs: '0.2.0' } } }).dispatch).toBe(false);
	});
	test('does not dispatch on irrelevant private receipt changes', () => {
		expect(planPagesRelease(base, { ...base, publicationReceipts: { ...base.publicationReceipts, preview: { digest: 'new' } } }).dispatch).toBe(false);
	});
});
