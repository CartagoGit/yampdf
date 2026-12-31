import { expect, spyOn, test } from 'bun:test';
import { PreviewCommandService, type PreviewCommandDependencies } from '../src/application/preview-command.service.ts';
import { DocumentStateStore } from '../src/client/document-state.model.ts';
import { createNeutralPublicationIdentity } from '../src/client/publication-identity.model.ts';
import type { SessionGeneration } from '../src/domain/document-publication.model.ts';

const scenarios = [
	{ label: 'staged bytes', large: false, repaint: false, lang: 'en', expected: ' (4 B · generation 56 ms · viewer 23 ms)' },
	{ label: 'staged bytes with a repaint', large: false, repaint: true, lang: 'es', expected: ' (4 B · generación 56 ms · visor 66 ms)' },
	{ label: 'file-backed ranges', large: true, repaint: false, lang: 'es', expected: ' (4 B · generación 56 ms · visor 26 ms)' },
] as const;

for (const { label, large, repaint, lang, expected } of scenarios) {
	test(`final render reports localized generation and viewer timing for ${label}`, async () => {
		const noop = () => {};
		const documentState = new DocumentStateStore({ html: '<main>Timing</main>', repeatEnabled: large, allowLargeOutput: large });
		const identity = createNeutralPublicationIdentity('fixture');
		const info = { pages: 1, boxesMm: [{ w: 210, h: 297 }], encrypted: false };
		const generation: SessionGeneration & { editorSourceSha256: string } = {
			...identity,
			byteLength: 4, sourceByteLength: 4, renderDurationMs: 56, sourceRenderCount: 1, finalPageCount: 1,
			publicationId: 'published', generationRevision: 1,
			pdfSha256: 'a'.repeat(64), sourceSha256: 'b'.repeat(64), editorSourceSha256: '',
			selectedStyleSource: { language: 'css', content: '' }, repeat: null,
		};
		let job: Record<string, unknown> | undefined;
		let clock = 0;
		let startupSignal: AbortSignal | undefined;
		let resumeStartup: (() => void) | undefined;
		let draftRequests = 0;
		let preparations = 0;
		let publications = 0;
		const setRangeSource = () => { clock += 5; };
		const placements: unknown[] = [];
		const render = async (_anchor: unknown, placement: unknown) => { placements.push(placement); clock += 21; return true; };
		const viewer = {
			hasPdf: false, cancelPending: noop, setEnabled: noop, setFinalPdf: noop, setRangeSource, render,
			prepare: async (_candidate: unknown, placement: unknown) => { placements.push(placement); clock += preparations++ === 0 ? 20 : 40; return {}; },
			publish: () => { clock += 3; return ++publications > 1 || !repaint; },
		};
		const statuses: unknown[][] = [];
		const finalRenderActivity: boolean[] = [];
		const controls = { disabled: false, addEventListener: noop, setAttribute: noop, classList: { toggle: noop }, dataset: {} };
		const elements: Record<string, any> = {
			runProjection: controls,
			render: controls,
			renderLabel: { textContent: '', dataset: {} },
			dataVariantRow: {
				...controls, value: '', options: [{ value: '', textContent: 'All rows' }], closest: () => elements.dataVariantRowLabel,
				replaceChildren: noop, add: noop,
			},
			dataVariantRowLabel: { hidden: false },
			dataVariantRowJump: { hidden: true },
			dataVariantRowNumber: { value: '', addEventListener: noop },
			clearDataVariantRow: { ...controls, hidden: true },
			dataVariantProjectedHtml: { childNodes: [], replaceChildren: noop, innerHTML: '' },
			dataVariantRowStatus: { textContent: '', dataset: {}, removeAttribute: noop },
			copyDataVariantHtml: { ...controls, id: 'copyDataVariantHtml' },
			copyDataVariantHtmlStatus: { textContent: '' },
		};
		const oldDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
		Object.defineProperty(globalThis, 'document', {
			configurable: true,
			value: { getElementById: (id: string) => elements[id] ?? controls, documentElement: { dataset: {} } },
		});
		const now = spyOn(performance, 'now').mockImplementation(() => clock);
		const fixtureFetch = async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
			const path = String(input);
			if (path.startsWith('/api/render?')) {
				clock += 456;
				job = (JSON.parse(String(init?.body)) as { job: Record<string, unknown> }).job;
				expect(path.includes('largeRepeat=1')).toBe(large);
				return large
					? Response.json({ generation, info })
					: new Response('%PDF', { headers: { 'x-yampdf-staged-token': 'staged' } });
			}
			if (path.startsWith('/api/session/stage?')) {
				clock += 350;
				return Response.json({ ok: true, info, selectedStyleSource: generation.selectedStyleSource });
			}
			if (path === '/api/session/commit') {
				clock += 600;
				generation.editorSourceSha256 = (JSON.parse(String(init?.body)) as { editorSourceSha256: string }).editorSourceSha256;
				return Response.json({ ok: true, revision: 1, info, job, generation });
			}
			if (path === '/api/session') {
				if (!job) {
					startupSignal = init?.signal ?? undefined;
					if (large) await new Promise<void>(resolve => { resumeStartup = resolve; });
					return Response.json({ hasPdf: false });
				}
				clock += 1200;
				return Response.json({ revision: 1, info, generation });
			}
			if (path === '/api/pdf') return new Response('%PDF');
			throw new Error(`Unexpected fixture request: ${path}`);
		};
		const fetchMock = spyOn(globalThis, 'fetch').mockImplementation(Object.assign(fixtureFetch, { preconnect: noop }));
		try {
			const command = new PreviewCommandService({
				documentState, dataFeature: { mediaAssets: [] } as unknown as PreviewCommandDependencies['dataFeature'], staticStudio: false,
				language: () => lang, syncDocumentState: noop, setStatus: (...status) => statuses.push(status),
				setCodeState: noop, renderViewerProgress: () => finalRenderActivity.push(command.isFinalRendering), setStyleDiagnostic: noop,
				cancelAutoPreview: noop, cancelProjectionValidation: noop,
				scheduleLivePreview: () => { draftRequests++; }, currentRepeatMode: () => large ? 'count' : 'off', useProjectionConsent: () => false,
				markPreviewDirty: noop,
				expectedPublicationIdentity: () => identity, pdfViewer: viewer as unknown as PreviewCommandDependencies['pdfViewer'],
				renderSummary: noop, markMeasurementsPrevious: noop, publishMeasurements: noop,
				friendlyError: String, health: async () => {},
			});
			expect(controls.disabled).toBe(true);
			command.setExecutionSelectionBlock('sdkExecutionChecking');
			command.setExecutionSelectionBlock(null);
			expect(controls.disabled).toBe(true);
			const bootstrap = command.bootstrapFinalSession();
			expect(controls.disabled).toBe(false);
			expect(startupSignal).toBeInstanceOf(AbortSignal);
			if (!large) await bootstrap;
			await command.renderFinalDocument('fit-first-page');
			resumeStartup?.();
			await bootstrap;
			expect(draftRequests).toBe(large ? 0 : 1);
			expect(placements).toEqual(repaint ? ['fit-first-page', 'fit-first-page'] : ['fit-first-page']);
			expect(finalRenderActivity).toEqual([true, false]);
			expect(statuses).toEqual([['rendering', 'busy'], ['rendered', 'ok', expected]]);
			expect(preparations).toBe(large ? 0 : repaint ? 2 : 1);
			expect(documentState.readFinal()?.generation).toMatchObject({ renderDurationMs: 56, publicationId: 'published' });
		} finally {
			fetchMock.mockRestore();
			now.mockRestore();
			if (oldDocument) Object.defineProperty(globalThis, 'document', oldDocument);
			else Reflect.deleteProperty(globalThis, 'document');
		}
	});
}
