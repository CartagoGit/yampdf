import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { createNeutralPublicationIdentity } from '../src/client/publication-identity.model.ts';
import { createPreviewServer, publishImageEvidence, type PreviewServer } from '../src/server/preview.script.ts';
import { nativeImageEvidenceMetadataLimit } from '../../../tools/scripts/rust/native.helper.ts';

const OPAQUE_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGMQMgkDAAD4AJ3MaiF4AAAAAElFTkSuQmCC';

let server: PreviewServer;
beforeAll(async () => { server = await createPreviewServer({ port: 0 }); }, 120_000);
afterAll(() => server?.stop());

function renderJob(html: string): Record<string, unknown> {
	return {
		contractVersion: 0,
		operation: 'render',
		html,
		size: ['720pt', '480pt'],
		network: false,
		js: false,
	};
}

function duplicateImageHtml(): string {
	const image = `<img src="data:image/png;base64,${OPAQUE_PNG}">`;
	return `<!doctype html><style>@page{size:720pt 480pt;margin:0}body{margin:0}img{width:120px;height:80px}</style>${image}${image}`;
}

async function getSession(): Promise<Record<string, any>> {
	return await fetch(`${server.url}/api/session`, { cache: 'no-store' }).then((response) => response.json());
}

async function getPdf(): Promise<Buffer> {
	const response = await fetch(`${server.url}/api/pdf`, { cache: 'no-store' });
	if (!response.ok) throw new Error(`expected committed PDF, got ${response.status}`);
	return Buffer.from(await response.arrayBuffer());
}

describe('immutable image evidence publication', () => {
	test('caps the fully expanded publication envelope at the schema metadata bound', () => {
		const placements = Array.from({ length: 256 }, (_, index) => ({
			placementId: `img-${String(index + 1).padStart(6, '0')}`,
			pageIndex: null,
			source: {
				kind: 'inline-data', mime: 'image/png', sha256: 'a'.repeat(64),
				pixelSha256: index.toString(16).padStart(64, '0'), byteLength: 70,
			},
			natural: { widthPx: 1, heightPx: 1 },
			printed: { cssWidthPx: 120, cssHeightPx: 80, widthPt: 90, heightPt: 60 },
			embedded: { status: 'unmatched', widthPx: null, heightPx: null, colorComponents: null, retainedPixelRatio: null, psnrDb: null },
		}));
		const nativeEvidence = {
			schemaVersion: 1 as const,
			documents: [{ sourceOrdinal: 0, evidence: { schemaVersion: 1 as const, complete: true, truncated: false, omittedPlacementCount: 0, placements } }],
		};
		const metadataLimit = nativeImageEvidenceMetadataLimit();
		expect(Buffer.byteLength(JSON.stringify(nativeEvidence))).toBeLessThanOrEqual(metadataLimit);
		const published = publishImageEvidence(nativeEvidence, 'session-1-test');
		expect(published).toMatchObject({ schemaVersion: 1, publicationId: 'session-1-test', available: false, reason: 'metadataLimit', documents: [], sourceDescriptors: [] });
		expect(Buffer.byteLength(JSON.stringify(published))).toBeLessThan(metadataLimit);
	});
	test('stages and commits evidence with the exact PDF while failures and drafts preserve the prior publication', async () => {
		const baselineResponse = await fetch(`${server.url}/api/render`, {
			method: 'POST', headers: { 'content-type': 'application/json', origin: server.url }, body: JSON.stringify(renderJob('<p>baseline</p>')),
		});
		expect(baselineResponse.ok).toBe(true);
		const baselinePdf = Buffer.from(await baselineResponse.arrayBuffer());
		const baselineSession = await getSession();
		expect(baselineSession.hasPdf).toBe(true);

		const stagedResponse = await fetch(`${server.url}/api/render?staged=1&imageEvidence=1`, {
			method: 'POST', headers: { 'content-type': 'application/json', origin: server.url }, body: JSON.stringify(renderJob(duplicateImageHtml())),
		});
		expect(stagedResponse.ok).toBe(true);
		const stagedPdf = Buffer.from(await stagedResponse.arrayBuffer());
		const token = stagedResponse.headers.get('x-yampdf-staged-token');
		const stagedPublicationId = stagedResponse.headers.get('x-yampdf-publication-id');
		expect(token).toBeTruthy();
		expect(stagedResponse.headers.get('x-yampdf-byte-length')).toBe(String(stagedPdf.byteLength));
		const stagedState = await fetch(`${server.url}/api/session/stage?token=${encodeURIComponent(token!)}`).then((response) => response.json()) as Record<string, any>;
		expect(stagedState.byteLength).toBe(stagedPdf.byteLength);
		expect(stagedState.publicationId).toBe(stagedPublicationId);
		expect(stagedState.renderDurationMs).toEqual(expect.any(Number));
		const stagedEvidence = stagedState.imageEvidence;
		expect(stagedEvidence.publicationId).toBe(stagedPublicationId);
		const placements = stagedEvidence.documents[0].evidence.placements;
		expect(placements).toHaveLength(2);
		expect(placements.map((item: any) => item.sourceId)).toEqual(['0:img-000001', '0:img-000002']);
		expect(new Set(placements.map((item: any) => item.publicationId))).toEqual(new Set([stagedPublicationId]));
		expect(placements[0].source.sha256).toBe(placements[1].source.sha256);
		expect(stagedEvidence.sourceDescriptors).toHaveLength(1);
		expect(placements[0].sourceDescriptorId).toBe(placements[1].sourceDescriptorId);
		expect(placements[0].embedded.status).toBe('unmatched');
		expect(placements[0].pageIndex).toBeNull();
		expect(JSON.stringify(stagedEvidence)).not.toContain('data:image');
		expect((await getSession()).generation.publicationId).toBe(baselineSession.generation.publicationId);
		expect(await getPdf()).toEqual(baselinePdf);

		const identity = createNeutralPublicationIdentity('s3-image-evidence-test');
		const commitResponse = await fetch(`${server.url}/api/session/commit`, {
			method: 'POST', headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify({ token, publicationIdentity: identity }),
		});
		expect(commitResponse.ok).toBe(true);
		const commit = await commitResponse.json() as Record<string, any>;
		const publishedSession = await getSession();
		const publishedPdf = await getPdf();
		expect(publishedPdf).toEqual(stagedPdf);
		expect(commit.imageEvidence).toEqual(stagedEvidence);
		expect(publishedSession.imageEvidence).toEqual(stagedEvidence);
		expect(publishedSession.generation.publicationId).toBe(stagedPublicationId);
		expect(publishedSession.generation.byteLength).toBe(stagedPdf.byteLength);
		expect(publishedSession.generation.renderDurationMs).toBe(stagedState.renderDurationMs);
		expect(publishedSession.generation.pdfSha256).toBe(createHash('sha256').update(stagedPdf).digest('hex'));
		expect(publishedSession.job).toEqual(renderJob(duplicateImageHtml()));

		const beforeFailures = await getSession();
		const beforeFailurePdf = await getPdf();
		const malformedMerge = await fetch(`${server.url}/api/merge`, {
			method: 'POST', headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify({ inputsBase64: [Buffer.from('not a PDF').toString('base64')] }),
		});
		expect(malformedMerge.ok).toBe(false);
		const compilerFailure = await fetch(`${server.url}/api/render`, {
			method: 'POST', headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify({ ...renderJob('<p>bad style</p>'), styles: [{ type: 'scss', content: 'body { color: $broken;' }] }),
		});
		expect(compilerFailure.ok).toBe(false);
		const draft = await fetch(`${server.url}/api/preview`, {
			method: 'POST', headers: { 'content-type': 'application/json', origin: server.url }, body: JSON.stringify(renderJob('<p>draft only</p>')),
		});
		expect(draft.ok).toBe(true);
		expect((await getSession())).toEqual(beforeFailures);
		expect(await getPdf()).toEqual(beforeFailurePdf);

		const olderStageResponse = await fetch(`${server.url}/api/render?staged=1&imageEvidence=1`, {
			method: 'POST', headers: { 'content-type': 'application/json', origin: server.url }, body: JSON.stringify(renderJob(duplicateImageHtml())),
		});
		const olderToken = olderStageResponse.headers.get('x-yampdf-staged-token');
		const newerStageResponse = await fetch(`${server.url}/api/render?staged=1`, {
			method: 'POST', headers: { 'content-type': 'application/json', origin: server.url }, body: JSON.stringify(renderJob('<p>newer staged only</p>')),
		});
		const newerToken = newerStageResponse.headers.get('x-yampdf-staged-token');
		const staleCommit = await fetch(`${server.url}/api/session/commit`, {
			method: 'POST', headers: { 'content-type': 'application/json', origin: server.url }, body: JSON.stringify({ token: olderToken, publicationIdentity: identity }),
		});
		expect(staleCommit.status).toBe(409);
		const failedCommit = await fetch(`${server.url}/api/session/commit`, {
			method: 'POST', headers: { 'content-type': 'application/json', origin: server.url }, body: JSON.stringify({ token: newerToken, publicationIdentity: { templateId: 7 } }),
		});
		expect(failedCommit.ok).toBe(false);
		expect(await getSession()).toEqual(beforeFailures);
		expect(await getPdf()).toEqual(beforeFailurePdf);
	}, 180_000);
});
