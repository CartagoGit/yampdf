import { expect, test } from 'bun:test';
import { newPublicNpmRelease } from './public-npm-native-admission.service.ts';

const commit = 'a'.repeat(40);
const projectTag = 'v0.58.0';
const version = '0.19.0';
const receipt = {
	version,
	commit,
	projectTag,
	publicDefaultConsumer: { version, commit, sha256: 'b'.repeat(64), protocol: 'public-installed-default-render-v1' },
};
const ready = {
	lastRelease: { tag: projectTag, revision: commit },
	publicationReceipts: { ts: receipt },
};
const beforeVerification = {
	...ready,
	publicationReceipts: { ts: { version, commit, projectTag } },
};

test('admits a newly verified exact release once', () => {
	expect(newPublicNpmRelease(beforeVerification, ready)).toBe(projectTag);
	const unrelatedPublication = { ...ready, publicationReceipts: { ...ready.publicationReceipts, php: { version: '0.17.0' } } };
	expect(newPublicNpmRelease(ready, unrelatedPublication)).toBeUndefined();
});

test('rejects pre-receipt states and proof associated with a different version or revision', () => {
	expect(newPublicNpmRelease({}, beforeVerification)).toBeUndefined();
	expect(newPublicNpmRelease({}, { ...ready, publicationReceipts: { ts: {
		...receipt,
		publicDefaultConsumer: { ...receipt.publicDefaultConsumer, commit: 'c'.repeat(40) },
	} } })).toBeUndefined();
	expect(newPublicNpmRelease({}, { ...ready, publicationReceipts: { ts: {
		...receipt,
		publicDefaultConsumer: { ...receipt.publicDefaultConsumer, version: '0.18.4' },
	} } })).toBeUndefined();
});

test('skips a new repository release that retains the previously published npm version', () => {
	const projectOnly = { ...ready, lastRelease: { tag: 'v0.59.0', revision: 'd'.repeat(40) } };
	expect(newPublicNpmRelease(ready, projectOnly)).toBeUndefined();
	expect(newPublicNpmRelease(beforeVerification, projectOnly)).toBeUndefined();
});
