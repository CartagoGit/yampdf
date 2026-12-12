import { expect, test } from 'bun:test';
import { decodeNativeImageEvidenceResult } from '../../../tools/scripts/rust/native.helper.ts';
import { imageEvidenceForPublication } from '../src/domain/image-evidence.model.ts';

const source = { kind: 'inline-data', mime: 'image/png', sha256: 'a'.repeat(64), pixelSha256: null, byteLength: 70 };
const natural = { widthPx: 1, heightPx: 1 };
const placement = {
	placementId: 'img-000001', pageIndex: null, source, natural,
	printed: { cssWidthPx: 20, cssHeightPx: 10, widthPt: 15, heightPt: 7.5 },
	embedded: { status: 'unmatched', widthPx: null, heightPx: null, colorComponents: null, retainedPixelRatio: null, psnrDb: null },
};
const observation = { schemaVersion: 1, complete: true, truncated: false, omittedPlacementCount: 0, placements: [placement] };

function frame(kind: 'pdf' | 'json', payload: Buffer): Buffer {
	const header = Buffer.from(JSON.stringify({ ok: true, kind, payloadLength: payload.byteLength }));
	const size = Buffer.alloc(4);
	size.writeUInt32BE(header.byteLength);
	return Buffer.concat([size, header, payload]);
}

function nativeEvidence(value: unknown) {
	return decodeNativeImageEvidenceResult(Buffer.concat([
		frame('pdf', Buffer.from('%PDF-1.7')),
		frame('json', Buffer.from(JSON.stringify(value))),
	])).imageEvidence;
}

function documents(placements: unknown[], sourceOrdinal = 0) {
	return [{ sourceOrdinal, evidence: { ...observation, placements } }];
}

test('native evidence validates complete and unavailable envelopes and rejects invalid nested values', () => {
	const evidence = { schemaVersion: 1, documents: documents([placement]) };
	expect<unknown>(nativeEvidence(evidence)).toEqual(evidence);
	const unavailable = { schemaVersion: 1, available: false, reason: 'metadataLimit' };
	expect<unknown>(nativeEvidence(unavailable)).toEqual(unavailable);
	for (const invalid of [
		{ schemaVersion: 1 },
		{ ...evidence, documents: [null] },
		{ ...evidence, documents: documents([{ ...placement, natural: { ...natural, widthPx: '1' } }]) },
		{ ...evidence, documents: documents([{ ...placement, source: { ...source, sha256: 'short' } }]) },
		{ ...evidence, documents: documents([{ ...placement, embedded: { ...placement.embedded, colorComponents: -1 } }]) },
		{ ...evidence, documents: documents([placement, placement]) },
	]) {
		expect(() => nativeEvidence(invalid)).toThrow('invalid metadata shape');
	}
});

test('published evidence keeps only internally consistent publication and descriptor references', () => {
	const publicationId = 'published-fixture';
	const id = 'b'.repeat(64);
	const publishedPlacement = { ...placement, publicationId, sourceId: '0:img-000001', sourceDescriptorId: id };
	const descriptor = { ...source, ...natural, id };
	const value = { schemaVersion: 1, publicationId, documents: documents([publishedPlacement]), sourceDescriptors: [descriptor] };
	const published = imageEvidenceForPublication(value, publicationId);
	expect<unknown>(published).toEqual(value);
	expect(Object.isFrozen(published?.documents)).toBe(true);
	for (const invalid of [
		{ ...value, documents: documents([{ ...publishedPlacement, publicationId: 'other' }]) },
		{ ...value, documents: documents([{ ...publishedPlacement, sourceId: '1:img-000001' }]) },
		{ ...value, documents: documents([{ ...publishedPlacement, sourceDescriptorId: 'c'.repeat(64) }]) },
		{ ...value, sourceDescriptors: [{ ...descriptor, widthPx: 12 }] },
		{ ...value, sourceDescriptors: [descriptor, descriptor] },
	]) {
		expect(imageEvidenceForPublication(invalid, publicationId)).toBeNull();
	}
});
