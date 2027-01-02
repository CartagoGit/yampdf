import { expect, test } from 'bun:test';
import { updateCratesLedger, validateCratesConsumerProof } from '../record-crates.script.ts';
const expected = { version: '0.15.0', commit: 'a'.repeat(40), promotion: 75, certifiedCandidate: 'b'.repeat(40), workflowCommit: 'c'.repeat(40), run: 1, attempt: 2, archiveSha256: 'd'.repeat(64) };
const proof = { schemaVersion: 1, kind: 'crates-public-default-consumer', registry: 'crates.io', package: 'yampdf', ...expected,
	defaultRender: true, inspectPages: 1, mergedPages: 2, save: true, mergedPdfSha256: 'f'.repeat(64), warmNetwork: 'none', oracle: 'qpdf+pdftotext', geometry: 'A5', cleanup: true,
	coldPdfSha256: 'a'.repeat(64), warmPdfSha256: 'b'.repeat(64), cargoLockSha256: 'c'.repeat(64), engineRecordSha256: 'd'.repeat(64), toolboxImage: 'sha256:' + 'e'.repeat(64) };
test('public crate proof requires exact public version, run, archive, actual render and warm isolation', () => {
	expect(validateCratesConsumerProof(proof, expected)).toEqual(proof);
	for (const key of ['archiveSha256', 'run', 'defaultRender', 'mergedPages', 'save', 'warmNetwork', 'cleanup', 'geometry'] as const) {
		expect(() => validateCratesConsumerProof({ ...proof, [key]: 'wrong' }, expected)).toThrow('differs');
	}
});
test('recording independent core publication preserves npm and PHP; immutable retry is inert', () => {
	const raw = JSON.stringify({ components: { core: { releasedVersion: expected.version, releasedCommit: expected.commit }, php: { publishedVersion: '1' } }, published: { ts: '2' }, publicationReceipts: { ts: { version: '2' } }, publicationHistory: { php: { '1': { version: '1' } } } });
	const receipt = { version: expected.version, commit: expected.commit, archiveSha256: expected.archiveSha256, publicConsumer: proof };
	const updated = updateCratesLedger(raw, receipt);
	expect(JSON.parse(updated)).toMatchObject({ published: { ts: '2', core: expected.version }, publicationHistory: { php: { '1': { version: '1' } } }, publicationReceipts: { core: receipt, ts: { version: '2' } } });
	expect(updateCratesLedger(updated, receipt)).toBe(updated);
	expect(() => updateCratesLedger(updated, { ...receipt, archiveSha256: 'f'.repeat(64) })).toThrow('conflict');
});

test('CLI-enabled crates require a standalone offline receipt and reject inconsistent evidence', () => {
	const nativeCli = { version: expected.version, network: 'none', inspectPages: 1, geometry: 'A5',
		oracle: 'qpdf+pdftotext', binarySha256: 'a'.repeat(64), pdfSha256: 'b'.repeat(64), installMilliseconds: 10, renderMilliseconds: 2 };
	expect(validateCratesConsumerProof({ ...proof, nativeCli }, expected, true).nativeCli).toEqual(nativeCli);
	expect(() => validateCratesConsumerProof(proof, expected, true)).toThrow('standalone CLI proof differs');
	for (const change of [{ network: 'bridge' }, { version: '0.14.0' }, { pdfSha256: 'bad' }, { inspectPages: 2 }, { renderMilliseconds: -1 }]) {
		expect(() => validateCratesConsumerProof({ ...proof, nativeCli: { ...nativeCli, ...change } }, expected, true)).toThrow('standalone CLI proof differs');
	}
});
