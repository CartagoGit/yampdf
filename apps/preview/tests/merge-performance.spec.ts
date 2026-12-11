import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import jobSchema from '../../../product/yampdf/core/contract/job.schema.json';
import { createPreviewServer } from '../src/server/preview.script.ts';
import type { MergeWork } from '../../../product/yampdf/bindings/ts/src/client.service.ts';
import { findDevToolsPage } from './devtools-target.helper.ts';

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

type CdpResult = {
	id?: number;
	result?: { result?: { value?: unknown }; exceptionDetails?: { text?: string; exception?: { description?: string } } };
	error?: { message?: string };
};

class MergeCdpClient {
	private nextId = 1;
	private readonly pending = new Map<number, { resolve: (value: CdpResult['result']) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();

	constructor(readonly socket: WebSocket) {
		socket.addEventListener('message', (event) => {
			const message = JSON.parse(String(event.data)) as CdpResult;
			if (!message.id) return;
			const request = this.pending.get(message.id);
			if (!request) return;
			this.pending.delete(message.id);
			clearTimeout(request.timer);
			if (message.error) request.reject(new Error(message.error.message ?? 'CDP request failed'));
			else request.resolve(message.result);
		});
	}

	async ready(): Promise<void> {
		if (this.socket.readyState === WebSocket.OPEN) return;
		await new Promise<void>((resolve, reject) => {
			this.socket.addEventListener('open', () => resolve(), { once: true });
			this.socket.addEventListener('error', () => reject(new Error('CDP WebSocket failed')), { once: true });
		});
	}

	async evaluate(expression: string): Promise<unknown> {
		const id = this.nextId++;
		const response = new Promise<CdpResult['result']>((resolve, reject) => {
			const timer = setTimeout(() => {
				this.pending.delete(id);
				reject(new Error(`CDP evaluation timed out: ${expression.slice(0, 100)}`));
			}, 300_000);
			this.pending.set(id, { resolve, reject, timer });
		});
		this.socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
		const result = await response;
		if (result?.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text ?? 'Browser evaluation failed');
		return result?.result?.value;
	}

	close(): void { this.socket.close(); }
}

interface MergeBrowser {
	readonly client: MergeCdpClient;
	readonly process: ReturnType<typeof Bun.spawn>;
	readonly profile: string;
	close(): Promise<void>;
}

async function waitFor<T>(read: () => Promise<T | null>, timeout = 30_000, browserProcess?: ReturnType<typeof Bun.spawn>): Promise<T> {
	const deadline = Date.now() + timeout;
	let lastError: unknown;
	while (Date.now() < deadline) {
		if (browserProcess && browserProcess.exitCode !== null) throw new Error(`Chrome exited with code ${browserProcess.exitCode}`);
		try {
			const value = await read();
			if (value !== null) return value;
		} catch (error) { lastError = error; }
		await new Promise((resolve) => setTimeout(resolve, 25));
	}
	throw new Error(`Preview browser wait timed out: ${String(lastError ?? '')}`);
}

async function openMergeBrowser(url: string): Promise<MergeBrowser> {
	const profile = mkdtempSync(join(ROOT, '.cache/yampdf/merge-performance-browser-'));
	const browserProcess = Bun.spawn([
		ENGINE, '--headless', '--no-sandbox', '--disable-dev-shm-usage', '--remote-debugging-port=0',
		'--window-size=1440,900', `--user-data-dir=${profile}`, url,
	], { stdout: 'ignore', stderr: 'ignore' });
	let client: MergeCdpClient | undefined;
	try {
		const target = await waitFor(() => findDevToolsPage(profile, (page) => page.url.startsWith(url)), 30_000, browserProcess);
		client = new MergeCdpClient(new WebSocket(target));
		await client.ready();
		return {
			client,
			process: browserProcess,
			profile,
			async close() {
				client?.close();
				browserProcess.kill();
				await browserProcess.exited.catch(() => undefined);
				rmSync(profile, { recursive: true, force: true });
			},
		};
	} catch (error) {
		client?.close();
		browserProcess.kill();
		await browserProcess.exited.catch(() => undefined);
		rmSync(profile, { recursive: true, force: true });
		throw error;
	}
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
					const file = new File([Uint8Array.from(atob(${JSON.stringify(sourceBase64)}), (value) => value.charCodeAt(0))],
						'shared-corpus.pdf', {type: 'application/pdf'});
					const files = new DataTransfer();
					files.items.add(file);
					const intakeStarted = performance.now();
					picker.files = files.files;
					picker.dispatchEvent(new Event('change', {bubbles: true}));
					await wait(() => rowCount() === 1 && dialog.querySelector('.pdf-merge__status')?.textContent.includes('1'));
					const intakeMs = performance.now() - intakeStarted;
					const duplicateStarted = performance.now();
					for (let index = 1; index < ${inputCount}; index++) {
						await wait(() => rowCount() === index);
						dialog.querySelector('.pdf-merge__row button:nth-child(3)').click();
					}
					await wait(() => rowCount() === ${inputCount});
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
				dialog.querySelector('.pdf-merge__footer button.btn.primary').click();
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
