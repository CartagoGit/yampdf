import { expect, test } from 'bun:test';
import { validateMavenConsumerReceipt, type MavenConsumerExpectation } from './public-consumer-receipt.service.ts';

const sha = 'a'.repeat(64);
const expected: MavenConsumerExpectation = {
	origin: 'candidate', package: 'io.yampdf:yampdf-java', version: '0.99.0',
	commit: 'b'.repeat(40), promotion: 42, certifiedCandidate: 'c'.repeat(40),
	jarSha256: sha, pomSha256: 'd'.repeat(64), workerManifestSha256: 'e'.repeat(64),
	workerSha256: 'f'.repeat(64), engineVersion: '1.2.3', engineArchiveSha256: sha,
};
function fixture(origin: 'candidate' | 'public') {
	const oracle = { sha256: sha, bytes: 42, pages: 1, size: 'A5', mergedPages: 2, noRuntimeProcessRemained: true };
	return { ...expected, origin, schemaVersion: 1, kind: 'java', protocol: `maven-${origin}-installed-default-render-v1`,
		result: 'passed', platform: 'linux-x64-glibc', archiveSource: origin === 'candidate' ? 'proof-candidate' : 'central',
		importInert: true, scratchRemoved: true, runtime: '21.0.13+2', engineSha256: sha,
		network: { cold: 'bridge', warm: 'none' }, cold: { ...oracle, pdfOnlyBeforeBrowser: true }, warm: oracle };
}
test('candidate and public receipt protocols bind identical artifact identities but distinct sources', () => {
	for (const origin of ['candidate', 'public'] as const) {
		const proof = fixture(origin);
		expect(validateMavenConsumerReceipt(proof, { ...expected, origin }).protocol).toBe(proof.protocol);
		expect(() => validateMavenConsumerReceipt(proof, { ...expected, origin: origin === 'candidate' ? 'public' : 'candidate' })).toThrow();
	}
});
test('reject wrong public source, fingerprints, PDF-only state, warm network and absent process/cache cleanup', () => {
	const proof = fixture('public');
	for (const altered of [
		{ ...proof, archiveSource: 'proof-candidate' },
		{ ...proof, jarSha256: 'f'.repeat(64) },
		{ ...proof, workerSha256: sha },
		{ ...proof, runtime: '' },
		{ ...proof, cold: { ...proof.cold, pdfOnlyBeforeBrowser: false } },
		{ ...proof, warm: { ...proof.warm, noRuntimeProcessRemained: false } },
		{ ...proof, scratchRemoved: false },
		{ ...proof, network: { cold: 'bridge', warm: 'bridge' } },
	]) expect(() => validateMavenConsumerReceipt(altered, { ...expected, origin: 'public' })).toThrow();
});
