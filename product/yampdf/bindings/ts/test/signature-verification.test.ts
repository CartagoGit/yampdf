import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { verifySignatures, verifySignaturesBytes } from '../src/index.ts';

const product = join(import.meta.dir, '../../..');
const fixtures = join(product, 'core/tests/fixtures/signatures');
const pdfPath = join(fixtures, 'certification.pdf');
const root = readFileSync(join(fixtures, 'operator-root.pem'), 'utf8');

test('signature verification is typed and equivalent for path and exact byte views', () => {
	const pathResult = verifySignatures(relative(process.cwd(), pdfPath), { trustedRootsPem: [root] });
	const source = readFileSync(pdfPath);
	const padded = Buffer.concat([Buffer.from([1, 2, 3]), source, Buffer.from([4, 5])]);
	const byteResult = verifySignaturesBytes(padded.subarray(3, 3 + source.length), { trustedRootsPem: [root] });
	expect(byteResult).toEqual(pathResult);
	expect(pathResult.signatures).toHaveLength(1);
	expect(pathResult.signatures[0]).toMatchObject({
		signedRevisionBytes: source.length,
		coversCurrentRevision: true,
		cryptographicallyValid: true,
		trustedChain: true,
	});
	expect(pathResult.signatures[0]?.signerCertificateFingerprintsSha256[0]).toMatch(/^[a-f0-9]{64}$/);
});

test('signature trust anchors are bounded from the shared job schema', () => {
	expect(() => verifySignatures(pdfPath, { trustedRootsPem: ['x'.repeat(65537)] }))
		.toThrow('trustedRootsPem[0] exceeds the 65536-byte limit');
	expect(() => verifySignatures(pdfPath, { trustedRootsPem: Array(17).fill('x') }))
		.toThrow('trustedRootsPem exceeds the 16-anchor limit');
});
