import { expect, test } from 'bun:test';
import { updateNativeSdkLedger } from '../record-native-sdk.script.ts';

const commit = 'a'.repeat(40);
const receipt = {
	schemaVersion: 1,
	kind: 'verified-native-sdk-publication',
	version: '0.17.3',
	commit,
	componentTag: 'core/v0.17.3',
	projectTag: 'v0.49.0',
	promotion: 92,
	target: 'linux-x64-glibc',
	archive: { name: 'yampdf-native-sdk-linux-x64-glibc-0.17.3.tar.gz', bytes: 42, sha256: 'b'.repeat(64) },
	sbomSha256: 'c'.repeat(64),
	publicEvidenceSha256: 'd'.repeat(64),
	attestationBundleSha256: {},
	consumers: ['c99', 'c++11'],
} as const;
const crate = { kind: 'verified-crates-publication', version: receipt.version };
const ledger = {
	components: { core: { releasedVersion: receipt.version, releasedCommit: commit } },
	publicationReceipts: { core: crate },
};

test('records the shared archive without replacing the crate receipt and preserves bytes on replay', () => {
	const updated = updateNativeSdkLedger(JSON.stringify(ledger), receipt);
	expect(JSON.parse(updated)).toEqual({ ...ledger, nativeSdkPublications: { [receipt.version]: receipt } });
	expect(updateNativeSdkLedger(updated, receipt)).toBe(updated);
});

test('rejects a different component source and immutable archive conflicts', () => {
	const raw = JSON.stringify(ledger);
	expect(() => updateNativeSdkLedger(raw, { ...receipt, commit: 'e'.repeat(40) })).toThrow('independently released core');
	const updated = updateNativeSdkLedger(raw, receipt);
	expect(() => updateNativeSdkLedger(updated, {
		...receipt,
		archive: { ...receipt.archive, sha256: 'f'.repeat(64) },
	})).toThrow('Immutable native SDK receipt conflict');
});
