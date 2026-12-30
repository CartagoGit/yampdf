import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { BENCHMARK_WORKLOADS, orderedMergeWorkloads, type BenchmarkWorkload } from '../../../libs/benchmark-contract/workload.registry.ts';
import { createDocument, createDocumentExpectedText, evidenceDigest, workloadIdentity } from '../../../libs/benchmark-contract/corpus.service.ts';
import { syntheticPdf } from '../../../libs/benchmark-contract/pdf-corpus.service.ts';

export { syntheticPdf } from '../../../libs/benchmark-contract/pdf-corpus.service.ts';
export { cleanupWasVerified, parseToolboxPins, type ToolboxPinEvidence } from '../../../libs/benchmark-contract/toolbox-evidence.service.ts';

export function participantElapsedMs(sampler: Record<string, unknown> | null): number | null {
	if (!sampler) return null;
	const value = sampler.apiWallMs ?? sampler.wallMs;
	return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

export function sampleWallRange(values: number[]) {
	return {
		minWallMs: values.length ? Math.min(...values) : null,
		maxWallMs: values.length ? Math.max(...values) : null,
		spread: 'sample min/max only; three smoke pairs are not a confidence interval',
	};
}

export const pairedRenderWorkloads = BENCHMARK_WORKLOADS.filter(({ operation, semantics }) =>
	operation === 'render' && semantics.outputPageCount === 1 && semantics.rasterTolerance !== undefined);
export const smokeWorkloads = [
	...orderedMergeWorkloads,
	...BENCHMARK_WORKLOADS.filter(({ id }) => id === 'merge-10-ordered-memory-warm'),
	...pairedRenderWorkloads,
];
export const smokeWorkload = smokeWorkloads.find(({ id }) => id === 'merge-10-ordered-file')!;
export const renderSmokeWorkload = smokeWorkloads.find(({ id }) => id === 'render-invoice')!;
export function selectWorkload(id: string): BenchmarkWorkload {
	const workload = smokeWorkloads.find((entry) => entry.id === id);
	if (!workload) throw new Error(`Unknown smoke workload: ${id}`);
	return workload;
}

export function pdfPageFixture(pageIndex: number, workload = smokeWorkload): Uint8Array {
	if (!Number.isSafeInteger(pageIndex) || pageIndex < 0 || pageIndex >= workload.corpus.sourceCount) {
		throw new RangeError('PDF fixture page index is outside the declared workload');
	}
	const pageNumber = String(pageIndex + 1).padStart(2, '0');
	const width = 100 + pageIndex * 7;
	const height = 150 + pageIndex * 11;
	const marker = `YAMPDF_BENCH_PAGE_${pageNumber}`;
	// Keep the full label inside the narrowest 100 pt page, including its left offset.
	const stream = `BT /F1 5 Tf 12 100 Td (${marker}) Tj ET\n`;
	const objects = [
		'<< /Type /Catalog /Pages 2 0 R >>',
		'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
		`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>`,
		'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
		`<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`,
	];
	return syntheticPdf(objects);
}

export function expectedPageBoxes(workload: BenchmarkWorkload = smokeWorkload): number[][] {
	return Array.from({ length: workload.corpus.sourceCount }, (_, index) => [0, 0, 100 + index * 7, 150 + index * 11]);
}

export function parseQpdfPageEvidence(jsonText: string): { boxes: number[][]; markers: string[] } {
	const parsed: unknown = JSON.parse(jsonText);
	if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('qpdf JSON root is invalid');
	const root = parsed as { pages?: unknown; qpdf?: unknown };
	if (!Array.isArray(root.pages) || !Array.isArray(root.qpdf) || !root.qpdf[1] || typeof root.qpdf[1] !== 'object') {
		throw new Error('qpdf JSON does not contain page and object evidence');
	}
	const objectTable = root.qpdf[1] as Record<string, unknown>;
	const record = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
	const resolveObject = (value: unknown): Record<string, unknown> | null => {
		if (typeof value !== 'string' || !/^\d+\s+\d+\s+R$/u.test(value)) return record(value);
		const entry = record(objectTable[`obj:${value}`]);
		return entry ? record(entry.value) : null;
	};
	const readStream = (reference: string, inheritedResources: unknown, visited: Set<string>): string => {
		if (visited.has(reference)) return '';
		visited.add(reference);
		const object = record(objectTable[`obj:${reference}`]);
		const stream = record(object?.stream);
		const data = stream?.data;
		if (!stream || typeof data !== 'string') throw new Error(`qpdf content stream ${reference} is missing or not inline-decoded`);
		const content = Buffer.from(data, 'base64').toString('ascii');
		const streamDict = record(stream.dict);
		const resources = resolveObject(streamDict?.['/Resources'] ?? inheritedResources);
		const xObjects = resolveObject(resources?.['/XObject']);
		if (!xObjects) return content;
		const nested: string[] = [];
		for (const match of content.matchAll(/\/([A-Za-z0-9._-]+)\s+Do\b/gu)) {
			const referenceValue = xObjects[`/${match[1]}`];
			if (typeof referenceValue !== 'string' || !/^\d+\s+\d+\s+R$/u.test(referenceValue)) continue;
			const xObject = record(objectTable[`obj:${referenceValue}`]);
			const xObjectStream = record(xObject?.stream);
			const xObjectDict = record(xObjectStream?.dict);
			if (xObjectDict?.['/Subtype'] === '/Image') continue;
			nested.push(readStream(referenceValue, xObjectDict?.['/Resources'] ?? resources, visited));
		}
		return [content, ...nested].join('\n');
	};
	const boxes: number[][] = [];
	const markers: string[] = [];
	for (const [index, rawPage] of root.pages.entries()) {
		if (!rawPage || typeof rawPage !== 'object' || Array.isArray(rawPage)) throw new Error(`qpdf page ${index + 1} is invalid`);
		const page = rawPage as { object?: unknown };
		if (typeof page.object !== 'string') throw new Error(`qpdf page ${index + 1} lacks an object reference`);
		const pageObject = record(objectTable[`obj:${page.object}`]);
		const value = record(pageObject?.value);
		const box = value?.['/MediaBox'];
		if (!Array.isArray(box) || box.length !== 4 || box.some((part) => typeof part !== 'number' || !Number.isFinite(part))) {
			throw new Error(`qpdf page ${index + 1} has no concrete media box`);
		}
		boxes.push(box as number[]);
		const rawContents = value?.['/Contents'];
		const references = typeof rawContents === 'string' ? [rawContents]
			: Array.isArray(rawContents) && rawContents.every((part) => typeof part === 'string') ? rawContents as string[] : [];
		const resources = value?.['/Resources'];
		const decoded = references.map((reference) => readStream(reference, resources, new Set<string>())).join('\n');
		const marker = decoded.match(/YAMPDF_BENCH_PAGE_[0-9]{2,}\b/u)?.[0];
		if (!marker) throw new Error(`qpdf page ${index + 1} has no expected text marker`);
		markers.push(marker);
	}
	return { boxes, markers };
}

export const textSeparator = '\n__YAMPDF_BENCH_TEXT__\n';
export const pdfEvidenceCommand = `qpdf --json --json-stream-data=inline "$1" && printf '%s' '${textSeparator}' && pdftotext -enc UTF-8 -layout "$1" -`;

export function verifyOutputEvidence(jsonText: string, extractedText: string, workload: BenchmarkWorkload = smokeWorkload) {
	const actual = parseQpdfPageEvidence(jsonText);
	const expected = {
		boxes: expectedPageBoxes(workload),
		markers: Array.from({ length: workload.corpus.sourceCount }, (_, index) => `YAMPDF_BENCH_PAGE_${String(index + 1).padStart(2, '0')}`),
	};
	// Poppler separates pages with a form feed. Keep blank pages and reject duplicate labels.
	const pages = extractedText.replace(/\f$/u, '').split('\f').map((page) => page.trim());
	const readable = pages.length === expected.markers.length && pages.every((text, index) => text === expected.markers[index]);
	const passed = readable && JSON.stringify(actual) === JSON.stringify(expected);
	return { passed, actual, expected, pages, ...(passed ? {} : { reason: readable
		? 'Independent qpdf page geometry, order, or text evidence differs from the declared fixture.'
		: 'Poppler did not extract exactly one complete, ordered marker per page.' }) };
}

export interface BenchmarkRenderInput {
	html: string;
	css: string;
	widthMm: number;
	heightMm: number;
	expectedText: string[];
}

export const MEDIA_BOX_TOLERANCE_PT = 0.5;

export interface RenderOutputEvidence {
	expectedBox: number[];
	pageCount: number;
	boxes: number[][];
	textFound: string[];
	missingText: string[];
	passed: boolean;
}

export function verifyRenderOutputEvidence(qpdfJson: string, extractedText: string, input: BenchmarkRenderInput, workload: BenchmarkWorkload = renderSmokeWorkload): RenderOutputEvidence {
	const parsed: unknown = JSON.parse(qpdfJson);
	if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('qpdf render JSON root is invalid');
	const root = parsed as { pages?: unknown; qpdf?: unknown };
	if (!Array.isArray(root.pages) || !Array.isArray(root.qpdf) || !root.qpdf[1] || typeof root.qpdf[1] !== 'object') {
		throw new Error('qpdf render JSON does not contain page and object evidence');
	}
	const objectTable = root.qpdf[1] as Record<string, unknown>;
	const boxes = root.pages.map((rawPage, index) => {
		if (!rawPage || typeof rawPage !== 'object' || Array.isArray(rawPage) || typeof (rawPage as { object?: unknown }).object !== 'string') {
			throw new Error(`qpdf render page ${index + 1} lacks an object reference`);
		}
		const entry = objectTable[`obj:${(rawPage as { object: string }).object}`];
		const box = entry && typeof entry === 'object' && 'value' in entry
			? (entry as { value?: Record<string, unknown> }).value?.['/MediaBox'] : undefined;
		if (!Array.isArray(box) || box.length !== 4 || box.some((part) => typeof part !== 'number' || !Number.isFinite(part))) {
			throw new Error(`qpdf render page ${index + 1} has no concrete media box`);
		}
		return box as number[];
	});
	const expectedBox = [0, 0, input.widthMm * 72 / 25.4, input.heightMm * 72 / 25.4];
	const boxesMatch = boxes.length === workload.semantics.outputPageCount
		&& boxes.every((box) => box.every((dimension, index) => Math.abs(dimension - expectedBox[index]!) <= MEDIA_BOX_TOLERANCE_PT));
	const normalizedText = extractedText.normalize('NFKC').replace(/\s+/gu, ' ').toLocaleLowerCase('en');
	const missingText = input.expectedText.filter((text) => !normalizedText.includes(text.normalize('NFKC').toLocaleLowerCase('en')));
	const textFound = input.expectedText.filter((text) => !missingText.includes(text));
	return { expectedBox, pageCount: boxes.length, boxes, textFound, missingText, passed: boxesMatch && missingText.length === 0 };
}

export interface RenderSemanticOracleReceiptInput {
	participant: 'yampdf' | 'weasyprint';
	pair: number;
	status: 'validated' | 'invalid-output' | 'failed' | 'timed-out';
	output: { path: string; bytes: number; sha256: string };
	qpdfVersion: string;
	exitCode: number | null;
	cleanupOk: boolean;
	evidence: RenderOutputEvidence | null;
	rawEvidence: { qpdfJson: string; extractedText: string; stdout: string; stderr: string };
	error?: string;
}

export function createRenderSemanticOracleReceipt(input: RenderSemanticOracleReceiptInput) {
	const receipt = { schemaVersion: 1, oracle: ['qpdf', 'pdftotext'], version: input.qpdfVersion, participant: input.participant, pair: input.pair, status: input.status,
		output: input.output, exitCode: input.exitCode, cleanupOk: input.cleanupOk, evidence: input.evidence, rawEvidence: input.rawEvidence,
		...(input.error ? { error: input.error } : {}) };
	return { receipt, receiptDigest: evidenceDigest(receipt) };
}

export function wheelLockPackageDigest(wheels: readonly { filename: string; sha256: string }[]): string {
	return evidenceDigest(wheels.map(({ filename, sha256 }) => ({ filename, sha256 })));
}

export function rasterOracleIdentityMatches(input: {
	expectedToolboxId: string;
	expectedPillowVersion: string;
	expectedPillowWheelSha256: string;
	expectedPopplerVersion: string;
	observed: Record<string, unknown>;
}): boolean {
	const pillow = input.observed.pillow;
	const poppler = input.observed.poppler;
	if (!pillow || typeof pillow !== 'object' || Array.isArray(pillow) || !poppler || typeof poppler !== 'object' || Array.isArray(poppler)) return false;
	const pillowEvidence = pillow as Record<string, unknown>;
	const popplerEvidence = poppler as Record<string, unknown>;
	return input.observed.toolboxId === input.expectedToolboxId
		&& pillowEvidence.expectedVersion === input.expectedPillowVersion
		&& pillowEvidence.expectedWheelSha256 === input.expectedPillowWheelSha256
		&& pillowEvidence.observedVersion === input.expectedPillowVersion
		&& popplerEvidence.expectedVersion === input.expectedPopplerVersion
		&& popplerEvidence.observedVersion === input.expectedPopplerVersion;
}

export function renderOracleHasExpectedPageCount(oracle: Record<string, unknown>, expectedPageCount: number): boolean {
	const evidence = oracle.evidence;
	if (!evidence || typeof evidence !== 'object' || Array.isArray(evidence)) return false;
	const semantic = evidence as Record<string, unknown>;
	return semantic.passed === true && semantic.pageCount === expectedPageCount;
}

export function classifyRasterOutcome(input: {
	width: number;
	height: number;
	otherWidth: number;
	otherHeight: number;
	meanLumaDifference: number;
	pixelsOver16Ratio: number;
}, tolerance: NonNullable<BenchmarkWorkload['semantics']['rasterTolerance']>): 'validated' | 'invalid-output' {
	return input.width === input.otherWidth && input.height === input.otherHeight
		&& Number.isFinite(input.meanLumaDifference) && input.meanLumaDifference <= tolerance.maxMeanLumaDifference
		&& Number.isFinite(input.pixelsOver16Ratio) && input.pixelsOver16Ratio <= tolerance.maxPixelsOver16Ratio
		? 'validated' : 'invalid-output';
}

export interface BenchmarkInputManifest {
	workloadId: string;
	workloadVersion: number;
	seed: number;
	inputMode: 'file' | 'memory';
	sourcePaths?: string[];
	sourcesBase64?: string[];
	sourceDigests: string[];
	renderInput?: BenchmarkRenderInput;
}

export async function writeInputs(directory: string, workload: BenchmarkWorkload = smokeWorkload): Promise<{ paths: string[]; digest: string; manifest: BenchmarkInputManifest }> {
	if (workload.operation === 'render') {
		const document = createDocument(workload, 0);
		const renderInput: BenchmarkRenderInput = { ...document, expectedText: createDocumentExpectedText(workload, 0) };
		const sourceDigest = createHash('sha256').update(JSON.stringify(renderInput)).digest('hex');
		const identity = workloadIdentity(workload);
		const manifest: BenchmarkInputManifest = {
			workloadId: workload.id, workloadVersion: workload.version, seed: workload.corpus.seed,
			inputMode: 'memory', sourceDigests: [sourceDigest], renderInput,
		};
		return { paths: [], digest: evidenceDigest({ identity, profile: workload.profile, semantics: workload.semantics, sourceDigests: [sourceDigest] }), manifest };
	}
	const paths: string[] = [];
	const sourceDigests: string[] = [];
	const sourcesBase64: string[] = [];
	for (let index = 0; index < workload.corpus.sourceCount; index += 1) {
		const bytes = pdfPageFixture(index, workload);
		if (workload.profile.input === 'file') {
			const path = `${directory}/source-${String(index + 1).padStart(2, '0')}.pdf`;
			await writeFile(path, bytes, { flag: 'wx' });
			paths.push(path);
		} else {
			sourcesBase64.push(Buffer.from(bytes).toString('base64'));
		}
		sourceDigests.push(createHash('sha256').update(bytes).digest('hex'));
	}
	const identity = workloadIdentity(workload);
	const manifest: BenchmarkInputManifest = {
		workloadId: workload.id, workloadVersion: workload.version, seed: workload.corpus.seed,
		inputMode: workload.profile.input,
		...(workload.profile.input === 'file' && { sourcePaths: paths.map((_, index) => `/input/source-${String(index + 1).padStart(2, '0')}.pdf`) }),
		...(workload.profile.input === 'memory' && { sourcesBase64 }),
		sourceDigests,
	};
	return { paths, digest: evidenceDigest({ identity, profile: workload.profile, semantics: workload.semantics, sourceDigests }), manifest };
}

export function sha256(bytes: Uint8Array): string {
	return createHash('sha256').update(bytes).digest('hex');
}

export function npmPackageIntegrityMatches(bytes: Uint8Array, integrity: string): boolean {
	if (!/^sha512-[A-Za-z0-9+/]+={0,2}$/u.test(integrity)) return false;
	return `sha512-${createHash('sha512').update(bytes).digest('base64')}` === integrity;
}

export interface ToolboxImageIdentity {
	id: string;
	created: string;
	os: string;
	architecture: string;
	repoTags: readonly string[];
	repoDigests: readonly string[];
}

export function parseToolboxImageInspection(json: string): ToolboxImageIdentity {
	const parsed: unknown = JSON.parse(json);
	const first = Array.isArray(parsed) ? parsed[0] : parsed;
	if (!first || typeof first !== 'object') throw new Error('docker image inspect returned no image object');
	const image = first as Record<string, unknown>;
	const id = image.Id;
	const created = image.Created;
	const os = image.Os;
	const architecture = image.Architecture;
	const repoTags = image.RepoTags;
	const repoDigests = image.RepoDigests;
	if (typeof id !== 'string' || !/^sha256:[a-f0-9]{64}$/u.test(id)
		|| typeof created !== 'string' || typeof os !== 'string' || typeof architecture !== 'string'
		|| !(repoTags === null || Array.isArray(repoTags) && repoTags.every((tag) => typeof tag === 'string'))
		|| !(repoDigests === null || Array.isArray(repoDigests) && repoDigests.every((digest) => typeof digest === 'string'))) {
		throw new Error('docker image inspect returned an incomplete image identity');
	}
	return {
		id, created, os, architecture,
		repoTags: repoTags === null ? [] : repoTags as string[],
		repoDigests: repoDigests === null ? [] : repoDigests as string[],
	};
}

export type QpdfOutcome = 'validated' | 'invalid-output' | 'failed' | 'timed-out';

export function qpdfExecutionFailureReceipt(input: {
	version: string;
	workloadId: string;
	pair: number;
	participant: 'yampdf' | 'pypdf' | 'pdf-lib' | 'fpdi';
	outputPath: string;
	outputBytes: number;
	outputDigest: string;
	error: string;
}) {
	const receipt = {
		oracle: 'qpdf', version: input.version, status: 'failed', workloadId: input.workloadId,
		pair: input.pair, participant: input.participant,
		output: { path: input.outputPath, bytes: input.outputBytes, sha256: input.outputDigest },
		failure: { phase: 'oracle-execution', message: input.error },
		check: null, json: null, cleanup: 'unavailable; oracle execution did not return a result',
	};
	return { ...receipt, receiptDigest: evidenceDigest(receipt) };
}

export function classifyQpdfOutcome(input: {
	checkExitCode: number | null;
	jsonExitCode: number | null;
	checkTimedOut: boolean;
	jsonTimedOut: boolean;
	cleanupOk: boolean;
	semanticsPassed: boolean | null;
}): QpdfOutcome {
	if (input.checkTimedOut || input.jsonTimedOut) return 'timed-out';
	if (!input.cleanupOk) return 'failed';
	if ([input.checkExitCode, input.jsonExitCode].some((code) => code === 2 || code === 3)) return 'invalid-output';
	if (input.checkExitCode !== 0 || input.jsonExitCode !== 0) return 'failed';
	if (input.semanticsPassed === null) return 'invalid-output';
	return input.semanticsPassed ? 'validated' : 'invalid-output';
}
