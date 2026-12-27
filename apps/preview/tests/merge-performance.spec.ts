import { openRepositoryFixture } from '../../../libs/repository-cache/repository-cache.service.ts';
import { expect, test } from 'bun:test';
import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createWriteStream, existsSync, readFileSync, readdirSync, statfsSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { arch, platform, release, totalmem } from 'node:os';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { join, resolve } from 'node:path';
import jobSchema from '../../../product/yampdf/core/contract/job.schema.json';
import { createPreviewServer } from '../src/server/preview.script.ts';
import type { LocalMergeMetrics } from '../src/server/local-file-merge.service.ts';
import { hashLocalFile } from '../src/server/local-pdf-publication.service.ts';
import { FILE_MERGE_REQUEST_BYTES, FILE_MERGE_UPLOAD_PATH, FILE_MERGE_UPLOAD_COMMIT_PATH, fileMergeManifest, type FileMergeUploadProgress } from '../src/domain/file-merge-upload.model.ts';
import { MAX_PDF_RENDER_PAGES } from '../src/client/pdfview.ui.ts';
import { verifyPinnedPreviewTestBrowser } from '../../../libs/native/native.helper.ts';
import { fileStressOracleArguments, fileStressPdfFixture, materializeFileStressCorpus, selectFileMergeStressWorkload } from '../../../libs/benchmark-contract/pdf-corpus.service.ts';
import { cleanupWasVerified, FILE_STRESS_RESOURCE_POLICY, fileStressContainerArgs, parseToolboxPins } from '../../../libs/benchmark-contract/toolbox-evidence.service.ts';
import type { BenchmarkWorkload } from '../../../libs/benchmark-contract/workload.registry.ts';
import { provisionPackagedWorker, type MergeWork } from '../../../product/yampdf/bindings/ts/src/client.service.ts';
import { openOwnedPreviewBrowser, PreviewCdpClient, type OwnedPreviewBrowser } from './devtools-browser.helper.ts';

const ROOT = join(import.meta.dir, '../../..');
const ENGINE = join(ROOT, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');
const CORPUS = join(ROOT, '.cache/yampdf/image-corpus/v1');
const SOURCE_PDF = join(CORPUS, 'pdf-v1.4-flate-masks-colors.pdf');
const LIMITS = jobSchema['x-yampdf-inline-pdf-limits'];
const SAMPLE_COUNT = 3;
const BENCHMARK_CASES = [
	{ uniqueSourceCount: 1, inputCount: 2, label: '1 shared source / 2 minimum merge inputs' },
	{ uniqueSourceCount: 1, inputCount: 8, label: '1 shared source / 8 merge inputs' },
	{ uniqueSourceCount: 1, inputCount: 32, label: '1 shared source / 32 merge inputs' },
] as const;

const TIMINGS = [
	'intakeMs', 'duplicateMs', 'clientPrepareMs', 'requestToHeadersMs',
	'workerMergeInspectMs', 'viewerPublishMs', 'endToEndMs',
] as const;
type BrowserSample = Record<(typeof TIMINGS)[number], number> & {
	clientPayloadBytes: number;
	outputPdfBytes: number;
	uniqueIntakeBytes: number;
	inputBytes: number;
	mergeInputCount: number;
	pageCount: number;
	publicationMatchesViewer: boolean;
	firstCanvasNonBlank: boolean;
	maxHeartbeatGapMs: number;
	status: number;
};

type MergeCdpClient = PreviewCdpClient;
type MergeBrowser = OwnedPreviewBrowser;

async function waitFor<T>(read: () => Promise<T | null>, timeout = 30_000): Promise<T> {
	const deadline = Date.now() + timeout;
	let lastError: unknown;
	while (Date.now() < deadline) {
		try {
			const value = await read();
			if (value !== null) return value;
		} catch (error) { lastError = error; }
		await new Promise((resolve) => setTimeout(resolve, 25));
	}
	throw new Error(`Preview browser wait timed out: ${String(lastError ?? '')}`);
}

async function openMergeBrowser(url: string): Promise<MergeBrowser> {
	return await openOwnedPreviewBrowser({
		root: ROOT,
		enginePath: ENGINE,
		url,
		profilePrefix: 'merge-performance-browser-',
		width: 1440,
		height: 900,
		defaultEvaluateTimeoutMs: 300_000,
		evaluateTimeoutMessage: (expression) => `CDP evaluation timed out: ${expression.slice(0, 100)}`,
		startupStderr: 'ignore',
		startupError: (error) => String(error),
	});
}

async function evaluateEventually<T>(client: MergeCdpClient, expression: string, timeout = 30_000): Promise<T> {
	return waitFor(async () => {
		const value = await client.evaluate(expression);
		return value === null || value === false ? null : value as T;
	}, timeout);
}

function percentile50(values: number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)]!;
}

test('Preview merge benchmark reuses the shared corpus through the UI and publishes exact worker bytes', async () => {
	if (!existsSync(SOURCE_PDF)) {
		const corpus = spawnSync(process.execPath, ['tools/scripts/fixtures/image-corpus.script.ts', '--verify'], {
			cwd: ROOT, encoding: 'utf8', timeout: 120_000,
		});
		if (corpus.status !== 0) throw new Error(`shared fixture verification failed: ${corpus.error ?? corpus.stderr}`);
	}
	expect(existsSync(SOURCE_PDF)).toBe(true);
	const manifest = JSON.parse(readFileSync(join(ROOT, 'fixtures/image-corpus/manifest.json'), 'utf8')) as {
		files: { file: string; sha256: string }[];
	};
	const source = readFileSync(SOURCE_PDF);
	const sourceRecord = manifest.files.find((entry) => entry.file === 'pdf-v1.4-flate-masks-colors.pdf');
	expect(sourceRecord).toBeDefined();
	expect(createHash('sha256').update(source).digest('hex')).toBe(sourceRecord!.sha256);
	const sourceBase64 = source.toString('base64');
	const records: MergeWork[] = [];
	const server = await createPreviewServer({ port: 0, onMergeMetrics: (metrics) => records.push(metrics) });
	let browser: MergeBrowser | undefined;
	try {
		browser = await openMergeBrowser(server.url);
		await evaluateEventually(browser.client, 'Boolean(document.querySelector("#pdfMergeMount button"))');
		const samples: Record<string, (BrowserSample & MergeWork)[]> = Object.fromEntries(BENCHMARK_CASES.map((item) => [item.label, []]));
		for (const { inputCount, uniqueSourceCount, label } of BENCHMARK_CASES) {
			for (let sample = 0; sample < SAMPLE_COUNT; sample++) {
				const previousCount = records.length;
				const result = await browser.client.evaluate(`(async () => {
					const wait = async (predicate, timeout = 30000) => {
						const deadline = performance.now() + timeout;
						while (performance.now() < deadline) {
							const value = predicate();
						if (value) return value;
						await new Promise(requestAnimationFrame);
					}
					throw new Error('Merge benchmark browser wait timed out: ' + JSON.stringify({rows: document.querySelectorAll('.pdf-merge__row').length, open: document.querySelector('.pdf-merge')?.open, status: document.querySelector('.pdf-merge__status')?.textContent, error: document.querySelector('.pdf-merge__error')?.textContent, render: document.getElementById('render')?.disabled, health: document.getElementById('healthText')?.textContent, step: window.__mergeStep, condition: window.__mergeCondition}));
				};
					const byId = (id) => document.getElementById(id);
					const rowCount = () => document.querySelectorAll('.pdf-merge__row').length;
					const trigger = document.querySelector('#pdfMergeMount button');
					trigger.click();
					const dialog = document.querySelector('.pdf-merge');
					const picker = dialog.querySelector('input[type=file]');
					const mergeButton = dialog.querySelector('.pdf-merge__footer button.btn.primary');
					const file = new File([Uint8Array.from(atob(${JSON.stringify(sourceBase64)}), (value) => value.charCodeAt(0))],
						'shared-corpus.pdf', {type: 'application/pdf'});
					const files = new DataTransfer();
					files.items.add(file);
					const intakeStarted = performance.now();
					picker.files = files.files;
					picker.dispatchEvent(new Event('change', {bubbles: true}));
					await wait(() => rowCount() === 1 && !picker.disabled && mergeButton.disabled);
					const intakeMs = performance.now() - intakeStarted;
					const duplicateStarted = performance.now();
					for (let index = 1; index < ${inputCount}; index++) {
						await wait(() => rowCount() === index);
						dialog.querySelector('.pdf-merge__row button:nth-child(3)').click();
					}
					await wait(() => rowCount() === ${inputCount} && !mergeButton.disabled);
					const duplicateMs = performance.now() - duplicateStarted;
					window.__mergeBenchmark = { startedAt: 0, requestAt: 0, responseAt: 0, payloadBytes: 0, status: 0, heartbeatAt: 0, maxHeartbeatGap: 0 };
					const state = window.__mergeBenchmark;
					const heartbeat = setInterval(() => {
						const now = performance.now();
						state.maxHeartbeatGap = Math.max(state.maxHeartbeatGap, now - state.heartbeatAt);
						state.heartbeatAt = now;
					}, 10);
					const originalFetch = window.fetch;
					window.fetch = function(input, init) {
						const url = new URL(typeof input === 'string' ? input : input.url, location.href);
						if (url.pathname !== '/api/merge') return originalFetch.call(this, input, init);
						state.requestAt = performance.now();
						state.payloadBytes = typeof init?.body === 'string' ? new TextEncoder().encode(init.body).byteLength : -1;
						return originalFetch.call(this, input, init).then((response) => {
							state.responseAt = performance.now();
							state.status = response.status;
							return response;
						});
					};
					const previousRenderedPublicationId = byId('pages').dataset.renderedPublicationId || '';
					state.heartbeatAt = performance.now();
					state.startedAt = performance.now();
					mergeButton.click();
					let publishedAt = 0;
					window.__mergeStep = 'waiting for publication';
					await wait(() => {
						const canvas = document.querySelector('#pages canvas');
						if (dialog.open || !canvas || !byId('openPdf').href.startsWith('blob:')) return false;
						const sample = document.createElement('canvas'); sample.width = 48; sample.height = 48;
						const context = sample.getContext('2d'); if (!context || canvas.width === 0 || canvas.height === 0) return false;
						context.drawImage(canvas, 0, 0, 48, 48);
						const pixels = context.getImageData(0, 0, 48, 48).data;
						let nonBlank = false;
						for (let index = 0; index < pixels.length; index += 4) {
							if (pixels[index] < 248 || pixels[index + 1] < 248 || pixels[index + 2] < 248) { nonBlank = true; break; }
						}
						window.__mergeCondition = {nonBlank, dialog: dialog.open, hasBlob: byId('openPdf').href.startsWith('blob:'), committed: document.documentElement.dataset.committedPublicationId, rendered: byId('pages').dataset.renderedPublicationId, canvas: [canvas.width, canvas.height], pixels: [...pixels.slice(0, 4)]};
						const renderedPublicationId = byId('pages').dataset.renderedPublicationId || '';
						if (!nonBlank || !renderedPublicationId || renderedPublicationId === previousRenderedPublicationId) return false;
						publishedAt = performance.now(); return true;
					}, 120000);
					clearInterval(heartbeat);
					window.fetch = originalFetch;
					const session = await originalFetch('/api/session', {cache: 'no-store'}).then((response) => response.json());
					const pdfResponse = await originalFetch('/api/pdf', {cache: 'no-store'});
					const pdf = await pdfResponse.arrayBuffer();
					const visible = await originalFetch(byId('openPdf').href).then((response) => response.arrayBuffer());
					const digest = async (bytes) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
					const pdfBytes = new Uint8Array(pdf);
					const visibleBytes = new Uint8Array(visible);
					const exact = pdfBytes.byteLength === visibleBytes.byteLength
						&& pdfBytes.every((byte, index) => byte === visibleBytes[index]);
					return {
						intakeMs, duplicateMs,
						clientPrepareMs: state.requestAt - state.startedAt,
						requestToHeadersMs: state.responseAt - state.requestAt,
						workerMergeInspectMs: session.generation?.renderDurationMs,
						viewerPublishMs: publishedAt - state.responseAt,
						endToEndMs: publishedAt - state.startedAt,
						clientPayloadBytes: state.payloadBytes,
						outputPdfBytes: pdf.byteLength,
						uniqueIntakeBytes: ${source.byteLength},
						inputBytes: session.generation?.sourceByteLength,
						mergeInputCount: session.generation?.mergeInputCount,
						pageCount: session.info?.pages,
						publicationMatchesViewer: exact
							&& byId('pages').dataset.renderedPublicationId === session.generation?.publicationId
							&& await digest(pdf) === pdfResponse.headers.get('x-yampdf-pdf-sha256')
							&& await digest(pdf) === session.generation?.pdfSha256,
						firstCanvasNonBlank: true,
						maxHeartbeatGapMs: state.maxHeartbeatGap,
						status: state.status,
						generation: session.generation,
					};
				})()`);
				const metrics = result as BrowserSample;
				expect(metrics.status).toBe(200);
				expect(metrics.mergeInputCount).toBe(inputCount);
				expect(metrics.pageCount).toBe(inputCount);
				expect(metrics.publicationMatchesViewer).toBe(true);
				expect(metrics.firstCanvasNonBlank).toBe(true);
				expect(metrics.clientPayloadBytes).toBeLessThanOrEqual(LIMITS.requestBytes);
				expect(metrics.clientPayloadBytes).toBeGreaterThan(0);
				expect(metrics.maxHeartbeatGapMs).toBeLessThan(1_000);
				expect(metrics.inputBytes).toBe(source.byteLength * inputCount);
				expect(metrics.uniqueIntakeBytes).toBe(source.byteLength * uniqueSourceCount);
				expect(records).toHaveLength(previousCount + 1);
				const work = records[previousCount]!;
				expect(work.decodedDocuments).toBe(inputCount);
				expect(work.decodedBytes).toBe(metrics.inputBytes);
				expect(work.sourcePages).toBe(metrics.pageCount);
				expect(work.outputBytes).toBe(metrics.outputPdfBytes);
				expect(work.requestBytes).toBeLessThanOrEqual(LIMITS.requestBytes);
				expect(work.estimatedPeakRetainedGraphBytes).toBeLessThanOrEqual(LIMITS.estimatedGraphBytes);
				expect(work.estimatedPeakRetainedGraphBytes).toBeGreaterThanOrEqual(work.estimatedOutputGraphBytes);
				samples[label]!.push({ ...metrics, ...work });
			}
		}
		const result = Object.fromEntries(Object.entries(samples).map(([count, records]) => {
			return [count, {
				samples: records.length,
				p50Ms: Object.fromEntries(TIMINGS.map((field) => [field, percentile50(records.map((record) => record[field]))])),
				peakClientPayloadBytes: Math.max(...records.map((record) => record.clientPayloadBytes)),
				peakOutputPdfBytes: Math.max(...records.map((record) => record.outputPdfBytes)),
				peakEstimatedRetainedGraphBytes: Math.max(...records.map((record) => record.estimatedPeakRetainedGraphBytes)),
				peakEstimatedOutputGraphBytes: Math.max(...records.map((record) => record.estimatedOutputGraphBytes)),
				peakEstimatedParsedGraphBytes: Math.max(...records.map((record) => record.cumulativeEstimatedParsedGraphBytes)),
				uniqueIntakeBytes: source.byteLength,
				maxHeartbeatGapMs: Math.max(...records.map((record) => record.maxHeartbeatGapMs)),
			}];
		}));
		for (const [count, metrics] of Object.entries(result)) {
			const group = metrics as { peakClientPayloadBytes: number; maxHeartbeatGapMs: number };
			expect(group.peakClientPayloadBytes).toBeLessThanOrEqual(LIMITS.requestBytes);
			expect(group.maxHeartbeatGapMs).toBeLessThan(1_000);
		}
		console.info(`merge-performance-preview ${JSON.stringify({
			corpusPdf: 'pdf-v1.4-flate-masks-colors.pdf',
			cases: BENCHMARK_CASES,
			samplesPerCount: SAMPLE_COUNT,
			requestLimitBytes: LIMITS.requestBytes,
			processRss: 'not sampled; graph budget is an estimate, not OS RSS',
			measurements: result,
		})}`);
		const tempRoot = join(ROOT, '.cache/yampdf');
		expect(readdirSync(tempRoot).filter((name) => name.startsWith('preview-inspect-'))).toEqual([]);
	} finally {
		await browser?.close();
		server.stop();
	}
}, 600_000);

const LARGE_LOCAL_STRESS = process.env.YAMPDF_PREVIEW_FILE_MERGE_STRESS === '1';
const MULTIREQUEST_STRESS = process.env.YAMPDF_PREVIEW_MULTIREQUEST_STRESS === '1';
const LOCAL_SELECTION_BATCH = 5_000;
const SAMPLE_INTERVAL_MS = 250;

/** Sample only the owned processes, using status and children instead of process arguments. */
function processTreeRss(pid: number, excluded = new Set<number>(), seen = new Set<number>()): number {
	if (excluded.has(pid) || seen.has(pid)) return 0;
	seen.add(pid);
	try {
		const rss = Number(/^VmRSS:\s+(\d+)/mu.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))?.[1] ?? 0) * 1024;
		const children = new Set<number>();
		for (const thread of readdirSync(`/proc/${pid}/task`)) {
			try {
				for (const value of readFileSync(`/proc/${pid}/task/${thread}/children`, 'utf8').trim().split(/\s+/u)) {
					if (value) children.add(Number(value));
				}
			} catch { /* A thread can exit during sampling. */ }
		}
		return rss + [...children].reduce((sum, child) => sum + processTreeRss(child, excluded, seen), 0);
	} catch { return 0; } // A process can exit between samples.
}

function sampleLocalResources(browserPid: number, directory: string, phase: () => string) {
	const availableBytes = () => { const disk = statfsSync(directory); return disk.bavail * disk.bsize; };
	const initialDiskBytes = availableBytes();
	const peaks = { browserTreeRssBytes: 0, previewAndWorkerTreeRssBytes: 0, sharedFilesystemUsedDeltaBytes: 0, samples: 0 };
	const phasePeaks: Record<string, { browserTreeRssBytes: number; previewAndWorkerTreeRssBytes: number; samples: number }> = {};
	const sample = () => {
		const browserRss = processTreeRss(browserPid);
		const serverRss = processTreeRss(process.pid, new Set([browserPid]));
		const current = phasePeaks[phase()] ??= { browserTreeRssBytes: 0, previewAndWorkerTreeRssBytes: 0, samples: 0 };
		current.browserTreeRssBytes = Math.max(current.browserTreeRssBytes, browserRss);
		current.previewAndWorkerTreeRssBytes = Math.max(current.previewAndWorkerTreeRssBytes, serverRss);
		current.samples++;
		peaks.browserTreeRssBytes = Math.max(peaks.browserTreeRssBytes, browserRss);
		peaks.previewAndWorkerTreeRssBytes = Math.max(peaks.previewAndWorkerTreeRssBytes, serverRss);
		peaks.sharedFilesystemUsedDeltaBytes = Math.max(peaks.sharedFilesystemUsedDeltaBytes, initialDiskBytes - availableBytes());
		peaks.samples++;
	};
	sample();
	const timer = setInterval(sample, SAMPLE_INTERVAL_MS);
	return () => { clearInterval(timer); sample(); return { ...peaks, sampleIntervalMs: SAMPLE_INTERVAL_MS, phasePeaks }; };
}

function framedCorpusIdentity(workload: BenchmarkWorkload, multiRequest: boolean) {
	const sizes = Array.from({ length: workload.corpus.sourceCount }, (_, index) => ({ size: fileStressPdfFixture(workload, index).byteLength }));
	const manifest = fileMergeManifest(sizes, multiRequest);
	const hash = createHash('sha256').update(manifest);
	let total = manifest.byteLength;
	for (let index = 0; index < sizes.length; index++) {
		const bytes = fileStressPdfFixture(workload, index);
		total += bytes.byteLength;
		hash.update(bytes);
	}
	return { bytes: total, sha256: hash.digest('hex') };
}

/** Use Chromium's file chooser backend with real disk paths and bounded CDP payloads. */
async function selectLocalFiles(client: MergeCdpClient, paths: readonly string[]): Promise<{ totalMs: number; chooserMs: number; applicationQueueMs: number }> {
	await client.evaluate(`(() => {
		document.querySelector('#pdfMergeMount .pdf-merge__trigger').click();
		document.querySelector('.pdf-merge input[value="local"]').click();
		window.mergeFileReads = 0;
		window.mergeQueueMs = 0;
		window.mergeQueueStart = null;
		document.addEventListener('change', event => {
			if (!event.target.matches('.pdf-merge input[type=file]')) return;
			window.mergeQueueExpected = Number(document.querySelector('.pdf-merge__row')?.getAttribute('aria-setsize') ?? 0) + event.target.files.length;
			window.mergeQueueStart = performance.now();
		}, true);
		new MutationObserver(() => {
			if (window.mergeQueueStart === null || document.querySelector('.pdf-merge input[type=file]').disabled
				|| Number(document.querySelector('.pdf-merge__row')?.getAttribute('aria-setsize')) !== window.mergeQueueExpected) return;
			window.mergeQueueMs += performance.now() - window.mergeQueueStart;
			window.mergeQueueStart = null;
		}).observe(document.querySelector('.pdf-merge'), { subtree: true, childList: true, attributes: true });
		const original = File.prototype.arrayBuffer;
		File.prototype.arrayBuffer = function () { window.mergeFileReads++; return original.call(this); };
	})()`);
	const started = performance.now();
	let chooserMs = 0;
	for (let offset = 0; offset < paths.length; offset += LOCAL_SELECTION_BATCH) {
		const batch = paths.slice(offset, offset + LOCAL_SELECTION_BATCH);
		const document = await client.send('DOM.getDocument', { depth: 0 }) as unknown as { root: { nodeId: number } };
		const { nodeId } = await client.send('DOM.querySelector', { nodeId: document.root.nodeId, selector: '.pdf-merge input[type=file]' }) as unknown as { nodeId: number };
		const chooserStarted = performance.now();
		await client.send('DOM.setFileInputFiles', { nodeId, files: batch });
		chooserMs += performance.now() - chooserStarted;
		await evaluateEventually(client, `document.querySelector('.pdf-merge__row')?.getAttribute('aria-setsize') === '${offset + batch.length}'
			&& document.querySelectorAll('.pdf-merge__row').length <= 50 && !document.querySelector('.pdf-merge input[type=file]').disabled`, 120_000);
	}
	expect(await client.evaluate('window.mergeFileReads')).toBe(0);
	return { totalMs: performance.now() - started, chooserMs, applicationQueueMs: Number(await client.evaluate('window.mergeQueueMs')) };
}

interface RasterObservation {
	readonly page: number;
	readonly width: number;
	readonly height: number;
	readonly rgbaSha256: string;
}

interface RangeRequestObservation {
	readonly range: string;
	readonly contentRange: string;
	readonly startedAt: number;
	readonly headersAt: number;
}

interface LocalBrowserMetrics {
	readonly submitAt: number;
	readonly requestAt: number;
	readonly responseAt: number;
	readonly firstCanvasAt: number;
	readonly payloadBytes: number;
	readonly status: number;
	readonly maxHeartbeatGapMs: number;
	readonly publicationId: string;
	readonly openUrl: string;
	readonly downloadUrl: string;
	readonly ranges: number;
	readonly rangeResponseBytes: number;
	readonly rangeTransferBytes: number;
	readonly documentStartedAt: number;
	readonly documentOpenedAt: number;
	readonly openRangeResponseBytes: number;
	readonly openRanges: number;
	readonly firstRaster: RasterObservation;
	readonly rangeRequests: readonly RangeRequestObservation[];
	readonly fileReads: number;
	readonly uploadRequests: readonly { method: string; path: string; bytes: number; startedAt: number; responseAt: number; status: number }[];
	readonly acknowledgements: readonly FileMergeUploadProgress[];
	readonly displayedProgress: readonly { value: number; max: number }[];
}

async function measureLocalPublication(client: MergeCdpClient, updatePhase: (phase: string) => void): Promise<LocalBrowserMetrics> {
	await client.evaluate(`(() => {
		const state = window.localMergeBenchmark = { submitAt: 0, requestAt: 0, responseAt: 0, payloadBytes: 0, status: 0, maxHeartbeatGapMs: 0, rangeRequests: [], uploadRequests: [], acknowledgements: [], displayedProgress: [] };
		const originalFetch = window.fetch;
		window.localMergeRaster = async (canvas, page) => {
			const sample = document.createElement('canvas'); sample.width = 48; sample.height = 48;
			const context = sample.getContext('2d'); context.drawImage(canvas, 0, 0, 48, 48);
			const pixels = context.getImageData(0, 0, 48, 48).data;
			let nonBlank = false;
			for (let index = 0; index < pixels.length; index += 4) {
				if (pixels[index] < 248 || pixels[index + 1] < 248 || pixels[index + 2] < 248) { nonBlank = true; break; }
			}
			if (!nonBlank) return null;
			const rgba = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
			const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', rgba));
			return { page, width: canvas.width, height: canvas.height, rgbaSha256: Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('') };
		};
		let heartbeatAt = performance.now();
		window.localMergeHeartbeat = setInterval(() => {
			const now = performance.now();
			state.maxHeartbeatGapMs = Math.max(state.maxHeartbeatGapMs, now - heartbeatAt);
			heartbeatAt = now;
		}, 25);
		window.fetch = async (input, init) => {
			const path = new URL(String(input), location.href).pathname;
			if (path === '/api/pdf' && new Headers(init?.headers).has('range')) {
				const startedAt = performance.now();
				const response = await originalFetch(input, init);
				state.rangeRequests.push({ range: new Headers(init.headers).get('range'), contentRange: response.headers.get('content-range'),
					startedAt, headersAt: performance.now() });
				return response;
			}
			if (path !== '/api/merge' && path !== ${JSON.stringify(FILE_MERGE_UPLOAD_PATH)} && path !== ${JSON.stringify(FILE_MERGE_UPLOAD_COMMIT_PATH)}) return originalFetch(input, init);
			const startedAt = performance.now();
			if (!state.requestAt) state.requestAt = startedAt;
			const bytes = init.body instanceof Blob ? init.body.size : init.body == null ? 0 : -1;
			state.payloadBytes += bytes;
			const response = await originalFetch(input, init);
			const responseAt = performance.now();
			state.uploadRequests.push({ method: init.method, path, bytes, startedAt, responseAt, status: response.status });
			if (path === '/api/merge' || path === ${JSON.stringify(FILE_MERGE_UPLOAD_COMMIT_PATH)}) {
				state.responseAt = responseAt; state.status = response.status;
			} else if (response.ok && init.method !== 'DELETE') {
				const receipt = await response.clone().json();
				state.acknowledgements.push(receipt.upload);
			}
			return response;
		};
		new MutationObserver(() => {
			const progress = document.getElementById('pdfMergeUploadProgress');
			if (progress && state.displayedProgress.at(-1)?.value !== progress.value) state.displayedProgress.push({ value: progress.value, max: progress.max });
		}).observe(document.querySelector('.pdf-merge'), { subtree: true, childList: true, attributes: true });
		performance.setResourceTimingBufferSize(10000);
		performance.clearResourceTimings();
		state.submitAt = performance.now();
		document.querySelector('.pdf-merge__footer button:last-child').click();
	})()`);
	try {
		const result = await waitFor(async () => {
			const observed = await client.evaluate(`(async () => {
			const state = window.localMergeBenchmark;
			const pages = document.getElementById('pages');
			const canvas = pages.querySelector('.pdf-sheet[data-page="1"] canvas');
			const dialog = document.querySelector('.pdf-merge');
			const error = dialog.querySelector('.pdf-merge__error');
			if (error) return { error: 'Merge failed: ' + error.textContent + ' HTTP ' + state.status };
			if (!canvas || !pages.dataset.renderedPublicationId || dialog.open || !state.responseAt) return { phase: !state.requestAt ? 'client-prepare' : !state.responseAt ? 'upload-and-merge' : 'range-viewer' };
			const url = document.getElementById('openPdf').href;
			const entries = performance.getEntriesByType('resource').filter(entry => entry.name === url && entry.responseStatus === 206);
			if (!entries.length) return { phase: 'range-viewer' };
			const documentStartedAt = performance.getEntriesByName('preview-range-document-start').at(-1)?.startTime;
			const documentOpenedAt = performance.getEntriesByName('preview-range-document-open').at(-1)?.startTime;
			const firstCanvasAt = performance.now();
			const rangeRequests = [...state.rangeRequests];
			const firstRaster = await window.localMergeRaster(canvas, 1);
			if (!firstRaster) return { phase: 'range-viewer' };
			return { ...state, firstCanvasAt, rangeRequests, firstRaster, publicationId: pages.dataset.renderedPublicationId,
				openUrl: url, downloadUrl: document.getElementById('downloadPdf').href, ranges: entries.length,
				rangeResponseBytes: entries.reduce((sum, entry) => sum + entry.decodedBodySize, 0),
				rangeTransferBytes: entries.reduce((sum, entry) => sum + entry.transferSize, 0),
				documentStartedAt, documentOpenedAt,
				openRangeResponseBytes: entries.filter(entry => entry.responseEnd <= documentOpenedAt).reduce((sum, entry) => sum + entry.decodedBodySize, 0),
				openRanges: entries.filter(entry => entry.responseEnd <= documentOpenedAt).length,
				fileReads: window.mergeFileReads };
		})()`) as LocalBrowserMetrics | { error: string } | { phase: string };
			if ('phase' in observed) { updatePhase(observed.phase); return null; }
			return observed;
		}, 900_000);
		if ('error' in result) throw new Error(result.error);
		return result;
	} finally { await client.evaluate('clearInterval(window.localMergeHeartbeat)').catch(() => undefined); }
}

interface DeepJumpObservation {
	readonly page: number;
	readonly durationMs: number;
	readonly beforeRanges: number;
	readonly beforeResponseBytes: number;
	readonly afterRanges: number;
	readonly afterResponseBytes: number;
	readonly addedRanges: number;
	readonly addedResponseBytes: number;
	readonly addedTransferBytes: number;
	readonly raster: RasterObservation;
	readonly rangeRequests: readonly RangeRequestObservation[];
	readonly mountedSheets: number;
	readonly mountedCanvases: number;
}

/** Exercise a real page-jump control well beyond the initially visible window. */
async function measureDeepJump(client: MergeCdpClient, page: number, publication: LocalBrowserMetrics): Promise<DeepJumpObservation> {
	const url = JSON.stringify(publication.openUrl);
	const identity = JSON.stringify(publication.publicationId);
	await client.evaluate(`(() => {
		const jump = document.getElementById('pageJump');
		const ranges = performance.getEntriesByType('resource').filter(entry => entry.name === ${url} && entry.responseStatus === 206);
		window.localMergeDeepJump = { startedAt: performance.now(), beforeRanges: ranges.length,
			beforeResponseBytes: ranges.reduce((sum, entry) => sum + entry.decodedBodySize, 0),
			beforeTransferBytes: ranges.reduce((sum, entry) => sum + entry.transferSize, 0),
			requestOffset: window.localMergeBenchmark.rangeRequests.length };
		jump.value = '${page}';
		jump.dispatchEvent(new Event('input', { bubbles: true }));
		jump.dispatchEvent(new Event('change', { bubbles: true }));
	})()`);
	return evaluateEventually<DeepJumpObservation>(client, `(async () => {
		const pages = document.getElementById('pages');
		const sheet = pages.querySelector('.pdf-sheet[data-page="${page}"]');
		const canvas = sheet?.querySelector('canvas');
		const viewer = document.getElementById('viewer');
		if (!canvas || document.getElementById('pageJump').value !== '${page}' || pages.dataset.renderedPublicationId !== ${identity}
			|| document.getElementById('openPdf').href !== ${url}) return false;
		const viewerRect = viewer.getBoundingClientRect();
		const sheetRect = sheet.getBoundingClientRect();
		const center = viewerRect.top + viewerRect.height / 2;
		if (viewer.scrollTop <= 0 || center < sheetRect.top || center > sheetRect.bottom) return false;
		const observation = window.localMergeDeepJump;
		const canvasAt = performance.now();
		const entries = performance.getEntriesByType('resource').filter(entry => entry.name === ${url} && entry.responseStatus === 206);
		const afterResponseBytes = entries.reduce((sum, entry) => sum + entry.decodedBodySize, 0);
		const afterTransferBytes = entries.reduce((sum, entry) => sum + entry.transferSize, 0);
		const rangeRequests = window.localMergeBenchmark.rangeRequests.slice(observation.requestOffset);
		const raster = await window.localMergeRaster(canvas, ${page});
		if (!raster) return false;
		return { page: ${page}, durationMs: canvasAt - observation.startedAt, beforeRanges: observation.beforeRanges,
			beforeResponseBytes: observation.beforeResponseBytes, afterRanges: entries.length, afterResponseBytes,
			addedRanges: entries.length - observation.beforeRanges, addedResponseBytes: afterResponseBytes - observation.beforeResponseBytes,
			addedTransferBytes: afterTransferBytes - observation.beforeTransferBytes, raster, rangeRequests,
			mountedSheets: pages.querySelectorAll('.pdf-sheet').length, mountedCanvases: pages.querySelectorAll('canvas').length };
	})()`, 120_000);
}

async function downloadPublication(url: string, output: string) {
	const response = await fetch(url);
	expect(response.status).toBe(200);
	expect(response.headers.get('content-disposition')).toContain('attachment');
	const digest = createHash('sha256');
	let bytes = 0;
	const reader = response.body!.getReader();
	async function* chunks() {
		try {
			while (true) {
				const chunk = await reader.read();
				if (chunk.done) return;
				yield chunk.value;
			}
		} finally { await reader.cancel().catch(() => undefined); reader.releaseLock(); }
	}
	await pipeline(Readable.from(chunks()), new Transform({ transform(chunk: Buffer, _encoding, callback) {
		digest.update(chunk); bytes += chunk.length; callback(null, chunk);
	} }), createWriteStream(output, { flags: 'wx' }));
	return { bytes, sha256: digest.digest('hex') };
}

/** Run the same independent structural oracle as the native stress benchmark, in the one existing toolbox. */
function verifyLocalPublication(workload: BenchmarkWorkload, directory: string, output: string, expectations: string) {
	const inspected = spawnSync('docker', ['image', 'inspect', process.env.YAMPDF_TOOLBOX_IMAGE ?? 'yampdf-toolbox', '--format', '{{.Id}}'], { encoding: 'utf8', timeout: 10_000 });
	const image = inspected.stdout.trim();
	if (inspected.status !== 0 || !/^sha256:[a-f0-9]{64}$/u.test(image)) throw new Error('The existing YamPdf toolbox is required for the independent PDF oracle');
	const name = `yampdf-preview-merge-oracle-${randomUUID()}`;
	const helper = join(ROOT, 'tools/scripts/benchmark/stress_pdf_oracle_helper.py');
	let result: ReturnType<typeof spawnSync> | undefined;
	let cleanup: ReturnType<typeof spawnSync> | undefined;
	try {
		result = spawnSync('docker', [
			...fileStressContainerArgs(name, image, [`${helper}:/stress.py:ro`, `${output}:/output.pdf:ro`, `${expectations}:/expectations.jsonl:ro`], FILE_STRESS_RESOURCE_POLICY.oracleMemory),
			...fileStressOracleArguments(workload, '/output.pdf', '/expectations.jsonl'),
		], { cwd: directory, encoding: 'utf8', timeout: FILE_STRESS_RESOURCE_POLICY.oracleTimeoutMs, maxBuffer: 128 * 1024 });
	} finally { cleanup = spawnSync('docker', ['rm', '--force', name], { encoding: 'utf8', timeout: 10_000 }); }
	if (!cleanupWasVerified(cleanup.status, String(cleanup.stdout ?? ''), String(cleanup.stderr ?? ''))) throw new Error('Oracle container cleanup was not verified');
	if (!result || result.status !== 0) throw new Error(`Independent PDF oracle failed: ${String(result?.error ?? result?.stderr).slice(0, 4096)}`);
	const oracle = JSON.parse(String(result.stdout));
	const pins = parseToolboxPins(readFileSync(join(ROOT, 'docker/toolbox/Dockerfile'), 'utf8'));
	expect(oracle.pypdf).toBe(pins.pypdfVersion);
	expect(oracle.pagesVerified).toBe(workload.semantics.outputPageCount);
	return { image, oracle };
}

async function runLocalMergeBenchmark(workloadId: string, multiRequest = false) {
	const workload = selectFileMergeStressWorkload(workloadId);
	const root = resolve(process.env.YAMPDF_PREVIEW_MERGE_EVIDENCE_DIR ?? join(ROOT, '.cache/yampdf/benchmarks'));
	await mkdir(root, { recursive: true });
	const directory = await mkdtemp(join(root, `preview-${workloadId}-`));
	const receipt: Record<string, unknown> = { workloadId, workload, multiRequest, platform: platform(), architecture: arch(), kernel: release(), memoryBytes: totalmem(),
		requestLimitBytes: FILE_MERGE_REQUEST_BYTES };
	let browser: MergeBrowser | undefined;
	let server: Awaited<ReturnType<typeof createPreviewServer>> | undefined;
	let stopSampling: ReturnType<typeof sampleLocalResources> | undefined;
	let workspace: ReturnType<typeof openRepositoryFixture> | undefined;
	let stage = 'admission';
	try {
		const binarySha256 = await hashLocalFile(ENGINE, AbortSignal.timeout(45_000));
		receipt.browser = { ...verifyPinnedPreviewTestBrowser(ENGINE), binarySha256 };
		const worker = await provisionPackagedWorker(45_000);
		const workerSha256 = await hashLocalFile(worker.cmd, AbortSignal.timeout(45_000));
		receipt.worker = { sha256: workerSha256, checkoutCoreVersion: /^version = "([^"]+)"/mu.exec(readFileSync(join(ROOT, 'product/yampdf/core/Cargo.toml'), 'utf8'))?.[1] };
		workspace = openRepositoryFixture(ROOT);
		const disk = statfsSync(workspace.path);
		const count = workload.corpus.sourceCount;
		const requiredBytes = count * Math.max(disk.bsize, 4096) * 3 + 128 * 1024 ** 2;
		expect(disk.bavail * disk.bsize).toBeGreaterThan(requiredBytes);
		if (disk.files > 0) expect(disk.ffree).toBeGreaterThan(count * 2 + 256);
		const framed = framedCorpusIdentity(workload, multiRequest);
		expect(framed.bytes > FILE_MERGE_REQUEST_BYTES).toBe(multiRequest);
		receipt.framed = framed;
		const corpusStarted = performance.now();
		stage = 'corpus';
		const corpus = await materializeFileStressCorpus(workspace.path, workload);
		const expectationPath = join(directory, 'expectations.jsonl');
		await copyFile(corpus.expectationPath, expectationPath);
		receipt.corpus = corpus.manifest;
		receipt.corpusSetupMs = performance.now() - corpusStarted;
		const paths = corpus.filePaths.map((path) => join(corpus.input, path.slice('/input/'.length)));
		const metrics: LocalMergeMetrics[] = [];
		server = await createPreviewServer({ port: 0, onLocalMergeMetrics: (observation) => { metrics.push(observation); receipt.serverTiming = observation; } });
		browser = await openMergeBrowser(server.url);
		await evaluateEventually(browser.client, 'Boolean(document.querySelector("#pdfMergeMount .pdf-merge__trigger"))');
		stage = 'intake';
		stopSampling = sampleLocalResources(browser.process.pid, workspace.path, () => stage);
		const intake = await selectLocalFiles(browser.client, paths);
		receipt.intakeMs = intake.totalMs;
		receipt.intakeTiming = intake;
		if (multiRequest) {
			const consent = await browser.client.evaluate(`({ checked: document.querySelector('.pdf-merge__advanced input').checked,
				disabled: document.querySelector('.pdf-merge__footer button:last-child').disabled })`);
			expect(consent).toEqual({ checked: false, disabled: true });
			await browser.client.evaluate('document.querySelector(".pdf-merge__advanced input").click()');
			await evaluateEventually(browser.client, '!document.querySelector(".pdf-merge__footer button:last-child").disabled');
		}
		stage = 'client-prepare';
		const visible = await measureLocalPublication(browser.client, (phase) => { stage = phase; });
		receipt.browserTiming = { clientPrepareMs: visible.requestAt - visible.submitAt, requestToHeadersMs: visible.responseAt - visible.requestAt,
			firstCanvasAfterHeadersMs: visible.firstCanvasAt - visible.responseAt, submitToFirstCanvasMs: visible.firstCanvasAt - visible.submitAt,
			maxHeartbeatGapMs: visible.maxHeartbeatGapMs, ranges: visible.ranges, rangeResponseBytes: visible.rangeResponseBytes,
			rangeTransferBytes: visible.rangeTransferBytes, documentOpenMs: visible.documentOpenedAt - visible.documentStartedAt,
			openRangeResponseBytes: visible.openRangeResponseBytes, openRanges: visible.openRanges,
			documentOpenToCanvasMs: visible.firstCanvasAt - visible.documentOpenedAt, firstRaster: visible.firstRaster,
			rangeRequests: visible.rangeRequests };
		expect(visible.rangeResponseBytes).toBeGreaterThan(0);
		expect(visible.documentOpenedAt).toBeGreaterThan(visible.documentStartedAt);
		expect(visible.firstRaster.page).toBe(1);
		expect(visible.firstRaster.rgbaSha256).toMatch(/^[a-f0-9]{64}$/u);
		expect(visible.status).toBe(200);
		expect(visible.payloadBytes).toBe(framed.bytes);
		receipt.upload = { requests: visible.uploadRequests, acknowledgements: visible.acknowledgements, displayedProgress: visible.displayedProgress };
		if (multiRequest) {
			const [begin, ...rest] = visible.uploadRequests;
			const commit = rest.pop();
			expect(begin).toMatchObject({ method: 'POST', path: FILE_MERGE_UPLOAD_PATH, bytes: (count + 1) * 4, status: 200 });
			expect(commit).toMatchObject({ method: 'POST', path: FILE_MERGE_UPLOAD_COMMIT_PATH, bytes: 0, status: 200 });
			expect(rest.length).toBeGreaterThan(1);
			expect(visible.acknowledgements).toHaveLength(rest.length + 1);
			let received = 0;
			let priorIndex = 0;
			const owner = visible.acknowledgements[0]!;
			expect(owner).toMatchObject({ nextIndex: 0, receivedBytes: 0, inputCount: count, inputBytes: corpus.manifest.logicalBytes });
			for (const [index, request] of rest.entries()) {
				expect(request).toMatchObject({ method: 'PUT', path: FILE_MERGE_UPLOAD_PATH, status: 200 });
				expect(request.bytes).toBeGreaterThan(0);
				expect(request.bytes).toBeLessThanOrEqual(FILE_MERGE_REQUEST_BYTES);
				received += request.bytes;
				const acknowledgement = visible.acknowledgements[index + 1]!;
				expect(acknowledgement).toMatchObject({ uploadId: owner.uploadId, inputCount: count,
					inputBytes: corpus.manifest.logicalBytes, requestBytes: owner.requestBytes, receivedBytes: received });
				expect(acknowledgement.nextIndex).toBeGreaterThan(priorIndex);
				priorIndex = acknowledgement.nextIndex;
			}
			expect(priorIndex).toBe(count);
			expect(received).toBe(corpus.manifest.logicalBytes);
			expect(visible.displayedProgress.length).toBeGreaterThan(1);
			expect(visible.displayedProgress.at(-1)).toEqual({ value: received, max: received });
			let previous = -1;
			for (const observation of visible.displayedProgress) {
				expect(observation.value).toBeGreaterThan(previous);
				expect(visible.acknowledgements.some(ack => ack.receivedBytes === observation.value && ack.inputBytes === observation.max)).toBe(true);
				previous = observation.value;
			}
		} else {
			expect(visible.uploadRequests).toHaveLength(1);
			expect(visible.uploadRequests[0]).toMatchObject({ method: 'POST', path: '/api/merge', bytes: framed.bytes, status: 200 });
			expect(visible.acknowledgements).toEqual([]);
		}
		expect(visible.fileReads).toBe(0);
		expect(metrics).toHaveLength(1);
		for (const measured of Object.values(metrics[0]!)) { expect(Number.isFinite(measured)).toBe(true); expect(measured).toBeGreaterThanOrEqual(0); }
		receipt.serverTiming = metrics[0];
		const session = await fetch(`${server.url}/api/session`).then((response) => response.json());
		const generation = session.generation;
		expect(session).toMatchObject({ sourceKind: 'merge', pdfTransport: 'range', info: { pages: count, boxesMm: [] } });
		expect(generation).toMatchObject({ publicationId: visible.publicationId, mergeInputCount: count, sourceByteLength: corpus.manifest.logicalBytes,
			sourceSha256: framed.sha256, finalPageCount: count });
		expect(generation.workerSha256).toBe(workerSha256);
		receipt.generation = generation;
		receipt.peakOwnedLogicalInputOutputBytes = corpus.manifest.logicalBytes + generation.byteLength;
		const exportUrl = `${server.url}/api/pdf?publicationId=${encodeURIComponent(generation.publicationId)}`;
		expect(visible.openUrl).toBe(exportUrl);
		expect(visible.downloadUrl).toBe(`${exportUrl}&download=1`);
		stage = 'deep-jump';
		const deepPage = Math.floor(count * 0.9);
		const deepJump = await measureDeepJump(browser.client, deepPage, visible);
		receipt.deepJump = deepJump;
		expect(deepJump.raster.page).toBe(deepPage);
		expect(deepJump.raster.rgbaSha256).toMatch(/^[a-f0-9]{64}$/u);
		expect(deepJump.afterResponseBytes).toBeGreaterThanOrEqual(visible.rangeResponseBytes);
		expect(deepJump.addedRanges).toBeGreaterThanOrEqual(0);
		expect(deepJump.mountedCanvases).toBeGreaterThan(0);
		expect(deepJump.mountedCanvases).toBeLessThanOrEqual(MAX_PDF_RENDER_PAGES);
		expect(deepJump.mountedCanvases).toBeLessThanOrEqual(deepJump.mountedSheets);
		expect(deepJump.mountedSheets).toBeLessThan(count);
		stage = 'export';
		const head = await fetch(exportUrl, { method: 'HEAD' });
		expect(head.status).toBe(200);
		expect(head.headers.get('content-length')).toBe(String(generation.byteLength));
		const range = await fetch(exportUrl, { headers: { range: 'bytes=0-63', 'if-range': `"${generation.pdfSha256}"` } });
		expect(range.status).toBe(206);
		expect(range.headers.get('etag')).toBe(`"${generation.pdfSha256}"`);
		expect(range.headers.get('content-range')).toBe(`bytes 0-63/${generation.byteLength}`);
		const prefix = Buffer.from(await range.arrayBuffer());
		expect(prefix.subarray(0, 5).toString()).toBe('%PDF-');
		expect(prefix.byteLength).toBe(64);
		const output = join(directory, 'merged.pdf');
		const exported = await downloadPublication(visible.downloadUrl, output);
		expect(exported).toEqual({ bytes: generation.byteLength, sha256: generation.pdfSha256 });
		receipt.exported = exported;
		receipt.resources = stopSampling(); stopSampling = undefined;
		await browser.close(); browser = undefined;
		await server.stopAndWaitForClientBuild(); server = undefined;
		stage = 'oracle';
		receipt.independentOracle = verifyLocalPublication(workload, directory, output, expectationPath);
		receipt.status = 'validated';
	} catch (error) {
		receipt.status = 'failed'; receipt.failure = { stage, reason: String(error) };
		throw error;
	} finally {
		if (stopSampling) receipt.resources = stopSampling();
		try {
			try {
				await browser?.close();
			} finally {
				await server?.stopAndWaitForClientBuild();
			}
			workspace?.dispose();
		} catch (error) {
			receipt.status = 'failed';
			receipt.cleanupFailure = String(error);
			throw error;
		} finally {
			await writeFile(join(directory, 'summary.json'), `${JSON.stringify(receipt, null, 2)}\n`);
			console.info(`merge-performance-local ${JSON.stringify({ directory, ...receipt })}`);
		}
	}
}

test('Preview local file merge benchmark certifies 1000 distinct ordered rich PDFs', async () => {
	await runLocalMergeBenchmark('merge-1000-distinct-file');
}, 1_800_000);

test.skipIf(!LARGE_LOCAL_STRESS)('Preview local file merge stress verifies 150000 distinct ordered rich PDFs', async () => {
	await runLocalMergeBenchmark('merge-150000-distinct-file');
}, 1_800_000);


test.skipIf(!MULTIREQUEST_STRESS)('Preview local multi-request merge verifies 200000 distinct ordered rich PDFs above the single request cap', async () => {
	await runLocalMergeBenchmark('merge-200000-distinct-file', true);
}, 1_800_000);
