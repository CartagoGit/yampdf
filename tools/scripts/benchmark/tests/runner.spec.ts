import { expect, test } from 'bun:test';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rasterMetric, rasterSize } from '../../../../libs/benchmark-contract/render-geometry.service.ts';
import { classifyQpdfOutcome, classifyRasterOutcome, cleanupWasVerified, createRenderSemanticOracleReceipt, npmPackageIntegrityMatches, parseQpdfPageEvidence, parseToolboxImageInspection, parseToolboxPins, participantElapsedMs, pdfEvidenceCommand, renderEvidenceCommand, pdfPageFixture, sampleWallRange, qpdfExecutionFailureReceipt, rasterOracleIdentityMatches, renderOracleHasExpectedPageCount, renderSmokeWorkload, selectWorkload, smokeWorkload, smokeWorkloads, verifyOutputEvidence, verifyRenderOutputEvidence, wheelLockPackageDigest, writeInputs } from '../benchmark.service.ts';
import { orderedMemoryMerge } from '../../../../libs/benchmark-contract/workload.registry.ts';
import { evidenceDigest, workloadIdentity } from '../../../../libs/benchmark-contract/corpus.service.ts';
import { createHash } from 'node:crypto';
import {
	fileMergeStressWorkloads, fileStressOracleArguments, fileStressPageExpectation, fileStressPdfFixture,
	fileStressSourceCount, materializeFileStressCorpus, parseFileMergeStressArgs, selectFileMergeStressWorkload,
} from '../file-merge-stress.service.ts';
import { verifyFileStressWorkerIdentity } from '../../benchmark-artifacts/provenance.service.ts';
import { nativePlatformTargets } from '../../../../libs/native/platform-package.service.ts';
import { workerAssetFilename } from '../../../../libs/native/worker-assets.service.ts';

function extractedMarkers(count = 10) {
	return Array.from({ length: count }, (_, index) => `YAMPDF_BENCH_PAGE_${String(index + 1).padStart(2, '0')}\n\f`).join('');
}

function qpdfFixtureJson(order = Array.from({ length: 10 }, (_, index) => index)) {
	const objectTable: Record<string, unknown> = {};
	const pages = order.map((index) => {
		const pageRef = `${index * 2 + 3} 0 R`;
		const streamRef = `${index * 2 + 4} 0 R`;
		objectTable[`obj:${pageRef}`] = { value: {
			'/Type': '/Page', '/MediaBox': [0, 0, 100 + index * 7, 150 + index * 11], '/Contents': streamRef,
		} };
		const marker = `YAMPDF_BENCH_PAGE_${String(index + 1).padStart(2, '0')}`;
		objectTable[`obj:${streamRef}`] = { stream: { data: Buffer.from(`BT (${marker}) Tj ET`).toString('base64'), dict: {} } };
		return { object: pageRef, pageposfrom1: order.indexOf(index) + 1 };
	});
	return JSON.stringify({ pages, qpdf: [{}, objectTable] });
}

test('render receipts keep PDF dictionaries and extracted text while merge retains content streams for its ordering oracle', () => {
	expect(renderEvidenceCommand).toContain('--json-key=pages --json-key=qpdf --json-stream-data=none');
	expect(pdfEvidenceCommand).toContain('--json-stream-data=inline');
	for (const command of [renderEvidenceCommand, pdfEvidenceCommand]) expect(command).toContain('pdftotext -enc UTF-8 -layout');
});

test('cold sample timing uses each participant helper clock and retains container wall separately', () => {
	expect(participantElapsedMs({ apiWallMs: 42, wallMs: 43 })).toBe(42);
	expect(participantElapsedMs({ wallMs: 17 })).toBe(17);
	expect(participantElapsedMs({ wallMs: Number.NaN })).toBeNull();
	expect(sampleWallRange([20, 10, 30])).toEqual({ minWallMs: 10, maxWallMs: 30, spread: 'sample min/max only; three smoke pairs are not a confidence interval' });
	expect(sampleWallRange([])).toMatchObject({ minWallMs: null, maxWallMs: null });
});

test('benchmark contract declares the exact bounded merge workload', () => {
	expect(smokeWorkload).toMatchObject({
		id: 'merge-10-ordered-file', operation: 'mergeFiles',
		profile: { input: 'file', boundary: 'cold-process', concurrency: 1 },
		corpus: { sourceCount: 10, uniqueSources: true },
		semantics: { oracles: ['page-geometry', 'page-order', 'text'], outputPageCount: 10 },
	});
});

test('warm merge workload is a separate profile with the same input semantics as cold memory merge', () => {
	const cold = selectWorkload('merge-10-ordered-memory');
	const warm = selectWorkload('merge-10-ordered-memory-warm');
	expect(smokeWorkloads.some(({ id }) => id === warm.id)).toBe(true);
	expect(warm).toMatchObject({ operation: 'merge', profile: { input: 'memory', boundary: 'warm-session', concurrency: 1 }, corpus: cold.corpus, semantics: cold.semantics });
	expect(workloadIdentity(warm).workloadDigest).not.toBe(workloadIdentity(cold).workloadDigest);
});

test('npm archive admission compares bytes with official SHA-512 SRI and rejects mismatch', () => {
	const bytes = Buffer.from('published tarball fixture');
	const integrity = `sha512-${createHash('sha512').update(bytes).digest('base64')}`;
	expect(npmPackageIntegrityMatches(bytes, integrity)).toBe(true);
	expect(npmPackageIntegrityMatches(Buffer.from('different tarball'), integrity)).toBe(false);
	expect(npmPackageIntegrityMatches(bytes, 'sha256-1234')).toBe(false);
});

test('JavaScript comparator lock pins the exact official npm dependency closure', async () => {
	const root = new URL('../../../..', import.meta.url).pathname;
	const lock = JSON.parse(await readFile(join(root, 'tools/scripts/benchmark/npm-packages.registry.json'), 'utf8')) as {
		comparator: string; version: string; source: string; registry: string; packages: Array<{ name: string; version: string; filename: string; tarball: string; integrity: string; sha256: string }>;
	};
	expect(lock).toMatchObject({ comparator: 'pdf-lib', version: '1.17.1', registry: 'https://registry.npmjs.org', source: 'https://www.npmjs.com/package/pdf-lib' });
	expect(new Set(lock.packages.map(({ name }) => name)).size).toBe(5);
	expect(lock.packages.find(({ name }) => name === 'pdf-lib')).toMatchObject({ version: '1.17.1', filename: 'pdf-lib-1.17.1.tgz' });
	expect(lock.packages.map(({ name, version }) => `${name}@${version}`)).toEqual([
		'pdf-lib@1.17.1', '@pdf-lib/standard-fonts@1.0.0', '@pdf-lib/upng@1.0.1', 'pako@1.0.11', 'tslib@1.14.1',
	]);
	for (const item of lock.packages) {
		expect(new URL(item.tarball).origin).toBe(lock.registry);
		expect(item.integrity).toMatch(/^sha512-[A-Za-z0-9+/]+={0,2}$/u);
		expect(item.sha256).toMatch(/^[a-f0-9]{64}$/u);
	}
});

test('synthetic PDF inputs are deterministic, bounded, and distinguish page order by geometry and text', () => {
	const pages = Array.from({ length: 10 }, (_, index) => pdfPageFixture(index));
	expect(Buffer.compare(Buffer.from(pages[0]!), Buffer.from(pdfPageFixture(0)))).toBe(0);
	expect(new Set(pages.map((page) => page.byteLength)).size).toBe(1);
	expect(pages.every((page) => Buffer.from(page).subarray(0, 8).toString('ascii') === '%PDF-1.4')).toBe(true);
	expect(pages[0]).not.toEqual(pages[1]);
	expect(() => pdfPageFixture(10)).toThrow(RangeError);
});


test('file and memory profiles share exact source PDFs while declaring distinct transfer modes', async () => {
	const directory = await mkdtemp(join(tmpdir(), 'yampdf-benchmark-contract-'));
	try {
		const fileDirectory = join(directory, 'files');
		const memoryDirectory = join(directory, 'memory');
		await Promise.all([mkdir(fileDirectory), mkdir(memoryDirectory)]);
		const fileInput = await writeInputs(fileDirectory, smokeWorkload);
		const memoryWorkload = selectWorkload('merge-10-ordered-memory');
		const memoryInput = await writeInputs(memoryDirectory, memoryWorkload);
		expect(fileInput.manifest.inputMode).toBe('file');
		expect(memoryInput.manifest.inputMode).toBe('memory');
		expect(fileInput.manifest.sourceDigests).toEqual(memoryInput.manifest.sourceDigests);
		expect(memoryInput.manifest.sourcesBase64).toHaveLength(10);
		expect(Buffer.from(memoryInput.manifest.sourcesBase64![0]!, 'base64')).toEqual(await readFile(fileInput.paths[0]!));
		expect(fileInput.digest).not.toBe(memoryInput.digest);
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
});

test('render input shares canonical HTML, styles, geometry, and expected text between both participants', async () => {
	const directory = await mkdtemp(join(tmpdir(), 'yampdf-benchmark-render-'));
	try {
		const first = await writeInputs(directory, renderSmokeWorkload);
		const second = await writeInputs(directory, renderSmokeWorkload);
		expect(first.digest).toBe(second.digest);
		expect(first.manifest.renderInput).toMatchObject({ widthMm: 210, heightMm: 297, expectedText: expect.arrayContaining(['Invoice', 'Item', '163901-1-12']) });
		expect(first.manifest.sourceDigests).toHaveLength(1);
		expect(first.manifest.renderInput?.html).toContain('<table>');
		expect(first.manifest.renderInput?.css).toContain('@page {size:210mm 297mm');
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
});

test('render fidelity oracle checks qpdf geometry, Poppler text, and declared raster tolerances', () => {
	const input = {
		html: '', css: '', widthMm: 210, heightMm: 297,
		expectedText: ['Invoice', '163901-1-1'],
	};
	const qpdf = JSON.stringify({
		pages: [{ object: '2 0 R' }], qpdf: [{}, { 'obj:2 0 R': { value: { '/MediaBox': [0, 0, 210 * 72 / 25.4, 297 * 72 / 25.4] } } }],
	});
	const validEvidence = verifyRenderOutputEvidence(qpdf, 'Invoice\n163901-1-1', input);
	expect(validEvidence.passed).toBe(true);
	const label = JSON.parse(qpdf);
	label.qpdf[1]['obj:2 0 R'].value['/MediaBox'] = [0, 0, 282.95999, 169.92];
	const drift = verifyRenderOutputEvidence(JSON.stringify(label), 'Madrid', {
		...input, widthMm: 100, heightMm: 60, expectedText: ['Madrid'],
	}, selectWorkload('render-label'));
	expect(drift.missingText).toEqual([]);
	expect(drift.expectedBox[2]! - drift.boxes[0]![2]!).toBeCloseTo(0.50458, 4);
	expect(drift.passed).toBe(false);
	expect(renderOracleHasExpectedPageCount({ evidence: validEvidence }, 1)).toBe(true);
	expect(verifyRenderOutputEvidence(qpdf, 'Invoice', input).missingText).toEqual(['163901-1-1']);
	const twoPageRoot = JSON.parse(qpdf) as { pages: Array<{ object: string }>; qpdf: Array<Record<string, unknown>> };
	twoPageRoot.pages.push({ object: '3 0 R' });
	(twoPageRoot.qpdf[1] as Record<string, unknown>)['obj:3 0 R'] = { value: { '/MediaBox': [0, 0, 210 * 72 / 25.4, 297 * 72 / 25.4] } };
	const extraPageEvidence = verifyRenderOutputEvidence(JSON.stringify(twoPageRoot), 'Invoice\n163901-1-1', input);
	expect(extraPageEvidence.pageCount).toBe(2);
	expect(extraPageEvidence.passed).toBe(false);
	expect(renderOracleHasExpectedPageCount({ evidence: extraPageEvidence }, 1)).toBe(false);
	const invalidReceipt = createRenderSemanticOracleReceipt({ participant: 'yampdf', pair: 1, status: 'invalid-output', output: { path: '/out.pdf', bytes: 42, sha256: 'a'.repeat(64) }, qpdfVersion: 'qpdf test', exitCode: 0, cleanupOk: true, evidence: extraPageEvidence, rawEvidence: { qpdfJson: JSON.stringify(twoPageRoot), extractedText: 'Invoice\n163901-1-1', stdout: 'raw stdout', stderr: '' } });
	expect(invalidReceipt.receipt.status).toBe('invalid-output');
	expect(invalidReceipt.receiptDigest).toBe(evidenceDigest(invalidReceipt.receipt));
	expect(invalidReceipt.receiptDigest).toMatch(/^sha256:[a-f0-9]{64}$/u);
	expect(classifyRasterOutcome({ yampdfSize: [794, 1123], comparatorSize: [794, 1123], meanLumaDifference: 4.2, pixelsOver16Ratio: 0.042 }, renderSmokeWorkload.semantics.rasterTolerance!)).toBe('validated');
	expect(classifyRasterOutcome({ yampdfSize: [794, 1123], comparatorSize: [794, 1123], meanLumaDifference: 5.1, pixelsOver16Ratio: 0.042 }, renderSmokeWorkload.semantics.rasterTolerance!)).toBe('invalid-output');
});

test('raster diagnostics expose only numeric dimensions and metrics from rejected results', () => {
	for (const bad of [null, undefined, [], [1], [1, 2, 3], [1, -2], [1, 0.1], [1, 'text'], { width: 1 }]) {
		expect(rasterSize(bad)).toBeNull();
	}
	for (const bad of ['text', -1, NaN, Infinity, {}]) expect(rasterMetric(bad)).toBeNull();
	expect(rasterMetric(0)).toBe(0);
	expect(rasterSize([680, 264])).toEqual([680, 264]);
});

test('render comparator wheels and Chrome archive identity come from canonical locks', async () => {
	const root = new URL('../../../..', import.meta.url).pathname;
	const wheelLock = JSON.parse(await readFile(join(root, 'tools/scripts/benchmark/weasyprint-wheels.registry.json'), 'utf8')) as {
		version: string; target: string; wheels: Array<{ name: string; version: string; filename: string; url: string; sha256: string }>;
	};
	const chromeLock = JSON.parse(await readFile(join(root, 'product/yampdf/core/toolchain/chrome-headless-shell.json'), 'utf8')) as {
		version: string; targets: Record<string, { url: string; sha256: string; archiveRoot: string; executable: string }>;
	};
	const linux = chromeLock.targets['linux-x64-glibc'];
	if (!linux) throw new Error('Canonical Linux Chrome pin is missing');
	const comparator = wheelLock.wheels.find(({ name }) => name.toLowerCase() === 'weasyprint');
	const digest = wheelLockPackageDigest(wheelLock.wheels);
	expect(digest).toMatch(/^sha256:[a-f0-9]{64}$/u);
	expect(digest).not.toContain('sha256:sha256:');
	expect(wheelLock.version).toMatch(/^\d+(?:\.\d+){1,2}$/u);
	expect(wheelLock.target).toBe('cpython-3.11-linux-x86_64-glibc');
	expect(comparator?.filename).toContain(wheelLock.version);
	expect(comparator?.version).toBe(wheelLock.version);
	expect(wheelLock.wheels.length).toBeGreaterThan(0);
	expect(new Set(wheelLock.wheels.map(({ filename }) => filename)).size).toBe(wheelLock.wheels.length);
	const pillow = wheelLock.wheels.find(({ name }) => name.toLowerCase() === 'pillow');
	if (!pillow) throw new Error('Locked Pillow wheel is missing');
	const toolboxId = `sha256:${'a'.repeat(64)}`;
	const oracleIdentity = { toolboxId, pillow: { expectedVersion: pillow.version, expectedWheelSha256: pillow.sha256, observedVersion: pillow.version }, poppler: { expectedVersion: 'pdftoppm version 1', observedVersion: 'pdftoppm version 1' } };
	const expectedOracleIdentity = { expectedToolboxId: toolboxId, expectedPillowVersion: pillow.version, expectedPillowWheelSha256: pillow.sha256, expectedPopplerVersion: 'pdftoppm version 1' };
	expect(rasterOracleIdentityMatches({ ...expectedOracleIdentity, observed: oracleIdentity })).toBe(true);
	expect(rasterOracleIdentityMatches({ ...expectedOracleIdentity, observed: { ...oracleIdentity, pillow: { ...oracleIdentity.pillow, observedVersion: 'wrong' } } })).toBe(false);
	expect(wheelLock.wheels.every(({ url, sha256 }) => new URL(url).origin === 'https://files.pythonhosted.org' && /^[a-f0-9]{64}$/u.test(sha256))).toBe(true);
	expect(linux).toMatchObject({ url: expect.stringContaining(chromeLock.version), archiveRoot: 'chrome-headless-shell-linux64', executable: 'chrome-headless-shell' });
	expect(linux.sha256).toMatch(/^[a-f0-9]{64}$/u);
});

test('PHP comparator lock binds official FPDI and FPDF source archives with its scoped platform exception', async () => {
	const root = new URL('../../../..', import.meta.url).pathname;
	const lock = JSON.parse(await readFile(join(root, 'tools/scripts/benchmark/php-packages.registry.json'), 'utf8')) as {
		comparator: string; registry: string; packages: Array<{ name: string; version: string; archive: string; sourceCommit: string; sha256: string; license: string; requiredExtensions: string[]; measuredCorpusExtensionException?: { extension: string; reason: string } }>;
	};
	expect(lock.comparator).toBe('setasign/fpdi + setasign/fpdf');
	expect(lock.registry).toBe('https://repo.packagist.org/p2');
	expect(lock.packages.map(({ name, version }) => `${name}@${version}`)).toEqual(['setasign/fpdi@2.6.11', 'setasign/fpdf@1.9.0']);
	for (const item of lock.packages) {
		expect(item.archive).toContain(item.sourceCommit);
		expect(item.sha256).toMatch(/^[a-f0-9]{64}$/u);
		expect(item.license).toBe('MIT');
	}
	expect(lock.packages[0]?.requiredExtensions).toEqual(['zlib']);
	expect(lock.packages[1]?.requiredExtensions).toEqual(['zlib', 'gd']);
	expect(lock.packages[1]?.measuredCorpusExtensionException).toMatchObject({ extension: 'gd' });
});

test('independent qpdf oracle resolves page objects and validates geometry, text, and order', () => {
	const valid = qpdfFixtureJson();
	expect(parseQpdfPageEvidence(valid).markers).toHaveLength(10);
	expect(verifyOutputEvidence(valid, extractedMarkers()).passed).toBe(true);
	for (const text of ['', extractedMarkers().replace('PAGE_01', 'PA'), extractedMarkers().replace('01', '02'),
		extractedMarkers().replace('\f', ''), extractedMarkers() + '\f']) {
		expect(verifyOutputEvidence(valid, text).passed).toBe(false);
	}
	expect(verifyOutputEvidence(qpdfFixtureJson([1, 0, 2, 3, 4, 5, 6, 7, 8, 9]), extractedMarkers()).passed).toBe(false);
	expect(() => parseQpdfPageEvidence('{"pages":[],"qpdf":[]}')).toThrow();
});

test('qpdf text oracle follows invoked Form XObjects for FPDI-rebuilt pages', () => {
	const marker = 'YAMPDF_BENCH_PAGE_01';
	const objectTable = {
		'obj:3 0 R': { value: { '/Type': '/Page', '/MediaBox': [0, 0, 100, 150], '/Contents': '4 0 R', '/Resources': '5 0 R' } },
		'obj:4 0 R': { stream: { data: Buffer.from('q /TPL0 Do Q').toString('base64'), dict: {} } },
		'obj:5 0 R': { value: { '/XObject': { '/TPL0': '6 0 R' } } },
		'obj:6 0 R': { stream: { data: Buffer.from(`BT (${marker}) Tj ET`).toString('base64'), dict: { '/Subtype': '/Form', '/Resources': {} } } },
	};
	const json = JSON.stringify({ pages: [{ object: '3 0 R', pageposfrom1: 1 }], qpdf: [{}, objectTable] });
	expect(parseQpdfPageEvidence(json)).toEqual({ boxes: [[0, 0, 100, 150]], markers: [marker] });
});


test('toolbox comparator identity is derived from canonical Dockerfile pins and observed image identity', () => {
	const pins = parseToolboxPins([
		'FROM debian:bookworm-slim@sha256:' + 'a'.repeat(64) + ' AS toolbox-base',
		'ARG PYPDF_VERSION=9.8.7',
		'ARG PYPDF_WHEEL_URL=https://files.pythonhosted.org/packages/pypdf-9.8.7-py3-none-any.whl',
		'ARG PYPDF_WHEEL_SHA256=' + 'b'.repeat(64),
	].join('\n'));
	expect(pins).toMatchObject({ pypdfVersion: '9.8.7', pypdfWheelFilename: 'pypdf-9.8.7-py3-none-any.whl', pypdfWheelSha256: 'b'.repeat(64) });
	const image = parseToolboxImageInspection(JSON.stringify([{
		Id: `sha256:${'c'.repeat(64)}`, Created: '2026-12-14T00:00:00Z', Os: 'linux', Architecture: 'amd64',
		RepoTags: ['yampdf-toolbox:latest'], RepoDigests: null,
	}]));
	expect(image).toMatchObject({ id: `sha256:${'c'.repeat(64)}`, repoTags: ['yampdf-toolbox:latest'], repoDigests: [] });
	expect(() => parseToolboxPins('FROM debian:stable\nARG PYPDF_VERSION=9.8.7')).toThrow();
});

test('timeout cleanup and incorrect qpdf results remain explicit and cannot become measurements', () => {
	expect(cleanupWasVerified(0, '', '')).toBe(true);
	expect(cleanupWasVerified(1, '', 'Error: No such container: test')).toBe(true);
	expect(cleanupWasVerified(1, '', 'Cannot connect to the Docker daemon')).toBe(false);
	const base = { checkExitCode: 0, jsonExitCode: 0, checkTimedOut: false, jsonTimedOut: false, cleanupOk: true };
	expect(classifyQpdfOutcome({ ...base, semanticsPassed: true })).toBe('validated');
	expect(classifyQpdfOutcome({ ...base, semanticsPassed: false })).toBe('invalid-output');
	expect(classifyQpdfOutcome({ ...base, checkExitCode: 2, semanticsPassed: null })).toBe('invalid-output');
	expect(classifyQpdfOutcome({ ...base, jsonTimedOut: true, semanticsPassed: null })).toBe('timed-out');
	expect(classifyQpdfOutcome({ ...base, cleanupOk: false, semanticsPassed: true })).toBe('failed');
});

test('qpdf execution errors retain a digestable per-pair raw receipt without implying a measurement', () => {
	const receipt = qpdfExecutionFailureReceipt({
		version: '11.3.0', workloadId: 'merge-10-ordered-file', pair: 2, participant: 'yampdf',
		outputPath: '/benchmark/outputs/sample.pdf', outputBytes: 512, outputDigest: 'a'.repeat(64), error: 'qpdf child could not start',
	});
	expect(receipt).toMatchObject({
		status: 'failed', pair: 2, participant: 'yampdf',
		output: { bytes: 512, sha256: 'a'.repeat(64) },
		failure: { phase: 'oracle-execution', message: 'qpdf child could not start' },
		check: null, json: null,
	});
	expect(receipt.receiptDigest).toMatch(/^sha256:[a-f0-9]{64}$/u);
});


test('native stress admits only the seven declared file workloads', () => {
	expect(fileMergeStressWorkloads.map(({ id }) => id)).toEqual([
		'merge-10-distinct-file', 'merge-10-repeated-file',
		'merge-1000-distinct-file', 'merge-1000-repeated-file',
		'merge-150000-distinct-file', 'merge-150000-repeated-file',
		'merge-200000-distinct-file',
	]);
	expect(() => selectFileMergeStressWorkload('merge-10-distinct-memory')).toThrow('Unknown native file stress workload');
	expect(() => selectFileMergeStressWorkload('merge-10-ordered-file')).toThrow('Unknown native file stress workload');
});

test('native 200000 distinct file workload uses its declared count for generation and oracle admission', () => {
	const workload = selectFileMergeStressWorkload('merge-200000-distinct-file');
	const first = fileStressPageExpectation(workload, 0);
	const last = fileStressPageExpectation(workload, 199999);
	expect(fileStressSourceCount(workload)).toBe(200000);
	expect(last.pageNumber).toBe(200000);
	expect(last.marker).not.toBe(first.marker);
	expect(fileStressOracleArguments(workload, '/output/merged.pdf', '/expectations.jsonl')).toEqual([
		'python3', '/stress.py', 'verify', '/output/merged.pdf', '/expectations.jsonl', '200000',
	]);
	const inconsistent = { ...workload, semantics: { ...workload.semantics, outputPageCount: 199999 } };
	expect(() => fileStressSourceCount(inconsistent)).toThrow('source and output counts disagree');
	expect(() => fileStressOracleArguments(inconsistent, '/output/merged.pdf', '/expectations.jsonl'))
		.toThrow('source and output counts disagree');
	expect(() => fileStressPageExpectation(workload, 200000)).toThrow(RangeError);
});

test('native file stress materializes distinct and repeated corpora with reproducible semantics', async () => {
	const directory = await mkdtemp(join(tmpdir(), 'yampdf-file-stress-'));
	try {
		const distinct = selectFileMergeStressWorkload('merge-10-distinct-file');
		const repeated = selectFileMergeStressWorkload('merge-10-repeated-file');
		const work = async (label: string, workload: typeof distinct, expected?: string) => {
			const root = join(directory, label);
			await mkdir(root);
			return materializeFileStressCorpus(root, workload, expected);
		};
		const [uniqueInputs, repeatedInputs] = await Promise.all([
			work('distinct', distinct), work('repeated', repeated),
		]);
		expect(uniqueInputs.manifest.physicalFileCount).toBe(10);
		expect(new Set(uniqueInputs.filePaths).size).toBe(10);
		expect(repeatedInputs.manifest.physicalFileCount).toBe(1);
		expect(new Set(repeatedInputs.filePaths).size).toBe(1);
		expect(repeatedInputs.manifest.logicalBytes).toBe(10 * repeatedInputs.manifest.physicalBytes);
		expect(uniqueInputs.manifest.corpusSha256).not.toBe(repeatedInputs.manifest.corpusSha256);
		const first = fileStressPageExpectation(distinct, 0);
		expect(fileStressPageExpectation(distinct, 1)).not.toMatchObject({ marker: first.marker, media: first.media });
		expect(fileStressPageExpectation(repeated, 1)).toMatchObject({
			marker: first.marker, media: first.media, crop: first.crop, rotation: first.rotation,
			field: { name: 'source-2-label', value: first.field.value },
		});
		expect(Buffer.from(fileStressPdfFixture(repeated, 0))).toEqual(Buffer.from(fileStressPdfFixture(repeated, 9)));
		expect(Buffer.from(fileStressPdfFixture(distinct, 0))).not.toEqual(Buffer.from(fileStressPdfFixture(distinct, 9)));
		const expectations = (await readFile(repeatedInputs.expectationPath, 'utf8')).trimEnd().split('\n').map((line) => JSON.parse(line));
		expect(expectations).toHaveLength(10);
		expect(expectations[9]).toMatchObject({ marker: first.marker, field: { name: 'source-10-label' } });
		expect((await work('replay', repeated, repeatedInputs.manifest.corpusSha256)).manifest).toEqual(repeatedInputs.manifest);
		await expect(work('wrong-corpus', distinct, repeatedInputs.manifest.corpusSha256)).rejects.toThrow('disagrees');
	} finally {
		await rm(directory, { force: true, recursive: true });
	}
});


test('native stress help precedes release admission and preserves independent workload selection', () => {
	const help = parseFileMergeStressArgs(['--profile=stress', '--help']);
	expect(help).toHaveProperty('help');
	expect(help.help).toContain('--expected-corpus-sha256');
	expect(help.help).toContain('--retain-artifacts');
	expect(() => parseFileMergeStressArgs(['--profile=stress', '--workload=merge-10-distinct-file'])).toThrow('exact annotated project tag');
	expect(() => parseFileMergeStressArgs(['--profile=stress', '--release=latest'])).toThrow('exact annotated project tag');
	expect(() => parseFileMergeStressArgs(['--profile=stress', '--release=v0.27.0', '--workload=merge-10-distinct-file', '--expected-corpus-sha256=bad'])).toThrow('SHA-256');
	const parsed = parseFileMergeStressArgs(['--profile=stress', '--release=v0.27.0', '--workload=merge-10-repeated-file']);
	expect(parsed).toMatchObject({ release: 'v0.27.0', workload: { id: 'merge-10-repeated-file' }, retainArtifacts: false });
	const args = ['--profile=stress', '--release=v0.27.0', '--workload=merge-10-repeated-file', '--retain-artifacts'];
	expect(parseFileMergeStressArgs(args)).toMatchObject({ retainArtifacts: true });
	expect(() => parseFileMergeStressArgs([...args, '--retain-artifacts'])).toThrow('Invalid native file stress argument');
});

test('native stress admission rejects release, manifest and worker byte identity mismatches', () => {
	const expected = { projectTag: 'v0.27.0', revision: 'a'.repeat(40), coreVersion: '0.11.2' };
	const assets = nativePlatformTargets().map(({ id: target }) => ({
		target, filename: workerAssetFilename(target), bytes: 42, sha256: 'b'.repeat(64),
	}));
	const manifest = {
		schemaVersion: 1, releaseTag: expected.projectTag, revision: expected.revision,
		coreVersion: expected.coreVersion, assets,
	};
	const artifact = {
		filename: workerAssetFilename('linux-x64-glibc'), bytes: 42, sha256: `sha256:${'b'.repeat(64)}`,
	};
	expect(verifyFileStressWorkerIdentity(manifest, expected, artifact)).toMatchObject({
		...expected, ...artifact, target: 'linux-x64-glibc',
	});
	expect(() => verifyFileStressWorkerIdentity(manifest, { ...expected, projectTag: 'v0.28.0' }, artifact)).toThrow('exact certified project release');
	expect(() => verifyFileStressWorkerIdentity({ ...manifest, revision: 'c'.repeat(40) }, expected, artifact)).toThrow('exact certified project release');
	expect(() => verifyFileStressWorkerIdentity(manifest, expected, { ...artifact, bytes: 41 })).toThrow('exact certified project release');
	expect(() => verifyFileStressWorkerIdentity(manifest, expected, { ...artifact, sha256: `sha256:${'c'.repeat(64)}` })).toThrow('exact certified project release');
});

test('only render fixtures with declared page count and raster tolerance enter the paired runner', () => {
	const renders = smokeWorkloads.filter(({ operation }) => operation === 'render');
	expect(renders.map(({ id }) => id).sort()).toEqual(['render-invoice', 'render-label', 'render-media', 'render-preview-certificate', 'render-preview-event-ticket', 'render-preview-invoice', 'render-preview-resume', 'render-receipt', 'render-resume', 'render-statement', 'render-ticket']);
	for (const { semantics } of renders) {
		expect(semantics.outputPageCount).toBe(1);
		expect(semantics.rasterTolerance).toEqual({ dpi: 96, maxMeanLumaDifference: 5, maxPixelsOver16Ratio: 0.05 });
	}
	expect(() => selectWorkload('render-report')).toThrow('Unknown smoke workload');
});

test('public memory comparisons reject other profiles, source counts and reordered page receipts', () => {
	for (const id of ['merge-10-ordered-memory-warm', 'merge-100-ordered-memory', 'merge-2-ordered-file', 'render-invoice']) {
		expect(orderedMemoryMerge(id)).toBeUndefined();
	}
	for (const count of [2, 10, 64]) {
		const workload = orderedMemoryMerge(`merge-${count}-ordered-memory`)!;
		expect(workload.corpus.sourceCount).toBe(count);
		const order = Array.from({ length: count }, (_, index) => count - index - 1);
		expect(verifyOutputEvidence(qpdfFixtureJson(order), extractedMarkers(count), workload).passed).toBe(false);
	}
});

test('ordered cold merges check every page and reject truncated three-digit markers', () => {
	expect(() => selectWorkload('merge-100-ordered-memory')).toThrow('Unknown smoke workload');
	for (const count of [2, 10, 64, 100]) {
		const order = Array.from({ length: count }, (_, index) => index);
		for (const mode of ['file', 'memory'] as const) {
			if (count === 100 && mode === 'memory') continue;
			const workload = selectWorkload(`merge-${count}-ordered-${mode}`);
			expect(workload.profile.input).toBe(mode);
			expect(workload.corpus.sourceCount).toBe(count);
			expect(() => pdfPageFixture(count, workload)).toThrow(RangeError);
			const json = qpdfFixtureJson(order);
			expect(verifyOutputEvidence(json, extractedMarkers(count), workload).passed).toBe(true);
			expect(verifyOutputEvidence(qpdfFixtureJson(order.slice(1)), extractedMarkers(count), workload).passed).toBe(false);
			if (count === 100) {
				expect(Buffer.from(pdfPageFixture(99, workload)).toString()).toContain('YAMPDF_BENCH_PAGE_100');
				expect(verifyOutputEvidence(qpdfFixtureJson([...order.slice(0, 99), 9]), extractedMarkers(count), workload).passed).toBe(false);
			}
		}
	}
});
