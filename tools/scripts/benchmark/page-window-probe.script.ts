#!/usr/bin/env bun
// Feasibility only: known one-page source-local stress corpus, immutable export, real viewer canvas.
import { createHash } from 'node:crypto';
import { chmodSync, closeSync, createReadStream, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, statfsSync, statSync, writeFileSync, writeSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { fileStressPageExpectation, fileStressPdfFixture, selectFileMergeStressWorkload } from '../../../libs/benchmark-contract/pdf-corpus.service.ts';
import { workloadIdentity } from '../../../libs/benchmark-contract/corpus.service.ts';
import { cleanupWasVerified, FILE_STRESS_RESOURCE_POLICY, fileStressContainerArgs } from '../../../libs/benchmark-contract/toolbox-evidence.service.ts';
import { fileMergeManifest } from '../../../apps/preview/src/domain/file-merge-upload.model.ts';
import { openOwnedPreviewBrowser } from '../../../apps/preview/tests/devtools-browser.helper.ts';
import { managedChromeTarget, chromeToolchain } from '../../../libs/native/chrome-toolchain.helper.ts';
import { arrangePages, inspect, mergeFiles, split, YamPdfBindingError } from '../../../product/yampdf/bindings/ts/src/index.ts';

const root = resolve(import.meta.dir, '../../..');
const worker = resolve(process.env.YAMPDF_WORKER ?? join(root, 'product/yampdf/core/target/release/yampdf-worker'));
const pdfjs = join(root, 'apps/preview/node_modules/pdfjs-dist');
const { values } = parseArgs({ options: { publication: { type: 'string' }, baseline: { type: 'string' }, output: { type: 'string' }, large: { type: 'boolean' }, packed: { type: 'boolean' }, 'engine-checkout': { type: 'string' } }, strict: true });
if (!values.publication || !values.output) throw new Error('Provide --publication=<retained directory> --output=<new evidence directory> [--baseline=<retained paired flat directory>] [--engine-checkout=<checkout with verified pinned browser>] [--large] [--packed].');
const retained = resolve(values.publication);
const output = resolve(values.output);
const original = join(retained, 'merged.pdf');
const engineCheckout = resolve(values['engine-checkout'] ?? root);

interface Raster { page: number; width: number; height: number; rgbaSha256: string }
interface Receipt {
	status: string; workloadId: string;
	corpus: { workloadDigest: string; semanticsDigest: string; corpusSha256: string; sourceCount: number; physicalBytes: number; logicalBytes: number };
	framed: { bytes: number; sha256: string };
	generation: { sourceSha256: string; pdfSha256: string; finalPageCount: number; byteLength: number; publicationId: string; generationRevision: number };
	exported: { bytes: number; sha256: string };
	browser: { version: string; sha256: string; binarySha256: string };
	browserTiming: { firstRaster: Raster; firstCanvasAfterHeadersMs: number; documentOpenMs: number; rangeResponseBytes: number };
	deepJump: { page: number; raster: Raster; durationMs: number };
	independentOracle: { oracle: { pagesVerified: number } };
}
const receipt = JSON.parse(readFileSync(join(retained, 'summary.json'), 'utf8')) as Receipt;
const workload = selectFileMergeStressWorkload(receipt.workloadId);
const count = workload.corpus.sourceCount;
const paired = values.baseline ? { path: resolve(values.baseline), receipt: JSON.parse(readFileSync(join(resolve(values.baseline), 'summary.json'), 'utf8')) as Receipt } : null;
mkdirSync(output);
const scratch = mkdtempSync(join(output, 'leased-'));
const requireProof: (condition: unknown, detail: string) => asserts condition = (condition, detail) => { if (!condition) throw new Error(detail); };
const digest = (data: Uint8Array | string) => createHash('sha256').update(data).digest('hex');
async function fileDigest(path: string) {
	const hash = createHash('sha256');
	for await (const chunk of createReadStream(path)) hash.update(chunk);
	return hash.digest('hex');
}
const observations: unknown[] = [];
const admission = workloadIdentity(workload);
const canvasMatches = (a: Raster, b: Raster) => a.width === b.width && a.height === b.height && a.rgbaSha256 === b.rgbaSha256;

/** Measure only the owned browser tree and parent probe, without global process attribution. */
function treeRss(pid: number): number {
	try {
		const rss = Number(/^VmRSS:\s+(\d+)/mu.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))?.[1] ?? 0) * 1024;
		const children = readFileSync(`/proc/${pid}/task/${pid}/children`, 'utf8').trim();
		return rss + (children ? children.split(' ').reduce((sum, child) => sum + treeRss(Number(child)), 0) : 0);
	} catch { return 0; }
}

interface Artifact { id: string; path: string; sha256: string; bytes: number; sourcePages: number[]; expiresAt: number; originalSha256: string }
const artifacts = new Map<string, Artifact>();
const rangeStats = new Map<string, { bytes: number; requests: number }>();
let server: ReturnType<typeof Bun.serve> | undefined;
let browser: Awaited<ReturnType<typeof openOwnedPreviewBrowser>> | undefined;
let timer: ReturnType<typeof setInterval> | undefined;
let peakRss = 0;
let status = 'failed';
const result: Record<string, unknown> = { schemaVersion: 1, kind: 'source-local-page-window-spike', retained, policy: { maxPages: 7, readOnly: true, knownCorpusOnly: true }, observations };

function admit(artifact: Artifact, signal: AbortSignal, now = Date.now()): void {
	signal.throwIfAborted();
	if (artifact.expiresAt <= now) throw new Error('expired source-local window lease');
	if (artifact.originalSha256 !== receipt.exported.sha256) throw new Error('window source identity mismatch');
	if (artifact.id !== 'original' && (artifact.sourcePages.length < 1 || artifact.sourcePages.length > 7 || artifact.sourcePages.some((page) => !Number.isSafeInteger(page) || page < 1 || page > count))) throw new Error('unsupported source-local span');
}

function fileResponse(request: Request, artifact: Artifact): Response {
	if (request.method !== 'GET') return new Response(null, { status: 405 });
	try { admit(artifact, request.signal); } catch { return new Response(null, { status: 410 }); }
	const etag = `"${artifact.sha256}"`;
	const match = /^bytes=(\d+)-(\d+)$/u.exec(request.headers.get('range') ?? '');
	if (!match || request.headers.get('if-range') !== etag) return new Response(null, { status: 412 });
	const begin = Number(match[1]); const end = Number(match[2]) + 1;
	if (!Number.isSafeInteger(begin) || !Number.isSafeInteger(end) || begin < 0 || begin >= end || end > artifact.bytes) return new Response(null, { status: 416 });
	const stats = rangeStats.get(artifact.id) ?? { bytes: 0, requests: 0 };
	stats.bytes += end - begin; stats.requests++; rangeStats.set(artifact.id, stats);
	return new Response(Bun.file(artifact.path).slice(begin, end), { status: 206, headers: { etag, 'content-type': 'application/pdf', 'content-length': String(end - begin), 'content-range': `bytes ${begin}-${end - 1}/${artifact.bytes}`, 'cache-control': 'no-store' } });
}

async function measure(artifact: Artifact, localPage: number, globalPage: number) {
	admit(artifact, new AbortController().signal);
	rangeStats.delete(artifact.id);
	const observed = await browser!.client.evaluate(`window.probe(${JSON.stringify({ url: `/artifact/${artifact.id}`, byteLength: artifact.bytes, sha256: artifact.sha256, localPage, globalPage })})`) as { raster: Raster; elapsedMs: number; documentOpenMs: number };
	return { ...observed, ...rangeStats.get(artifact.id) };
}

function independentWindow(artifact: Artifact, expectationFile: string) {
	const image = process.env.YAMPDF_TOOLBOX_IMAGE ?? 'yampdf-toolbox';
	const helper = join(root, 'tools/scripts/benchmark/stress_pdf_oracle_helper.py');
	const name = `yampdf-window-probe-${process.pid}-${artifact.id}`;
	const result = spawnSync('/usr/bin/docker', [
		...fileStressContainerArgs(name, image, [`${helper}:/stress.py:ro`, `${artifact.path}:/output.pdf:ro`, `${expectationFile}:/expectations.jsonl:ro`], Math.min(FILE_STRESS_RESOURCE_POLICY.oracleMemory, 256 * 1024 * 1024)),
		'python3', '/stress.py', 'verify', '/output.pdf', '/expectations.jsonl', String(artifact.sourcePages.length),
	], { encoding: 'utf8', timeout: 60_000 });
	const cleanup = spawnSync('/usr/bin/docker', ['container', 'inspect', name], { encoding: 'utf8', timeout: 5_000 });
	if (cleanup.status === 0) {
		spawnSync('/usr/bin/docker', ['container', 'rm', '-f', name], { timeout: 5_000 });
		throw new Error('window oracle container was not cleaned by its normal lifecycle');
	}
	if (!cleanupWasVerified(cleanup.status, cleanup.stdout, cleanup.stderr)) throw new Error('Could not verify oracle container cleanup');
	if (result.status !== 0) throw new Error(`window oracle failed: ${result.error ?? result.stderr}`);
	return JSON.parse(result.stdout) as { pagesVerified: number };
}

try {
	requireProof(receipt.status === 'validated' && receipt.independentOracle.oracle.pagesVerified === count && receipt.generation.finalPageCount === count, 'Uncertified source-local corpus receipt');
	requireProof(workload.corpus.uniqueSources && (count === 1000 || count === 150000) && (count === 1000 || values.large), 'Unsupported corpus: full original reader fallback');
	requireProof(admission.workloadDigest === receipt.corpus.workloadDigest && admission.semanticsDigest === receipt.corpus.semanticsDigest, 'Corpus contract identity mismatch');
	const originalDigest = await fileDigest(original);
	requireProof(originalDigest === receipt.exported.sha256 && originalDigest === receipt.generation.pdfSha256 && statSync(original).size === receipt.exported.bytes, 'Original export identity mismatch');
	const verification = spawnSync(process.execPath, ['run', 'fetch-engine', 'verify'], {
		cwd: engineCheckout, encoding: 'utf8', timeout: 45_000,
	});
	requireProof(verification.status === 0, 'Existing pinned browser activation could not be verified');
	const pinned = JSON.parse(verification.stdout) as { ok: boolean; path: string; version: string; sha256: string };
	const engine = pinned.path;
	requireProof(pinned.ok && pinned.sha256 === managedChromeTarget()?.sha256 && pinned.version === chromeToolchain.version
		&& pinned.sha256 === receipt.browser.sha256 && pinned.version === receipt.browser.version
		&& await fileDigest(engine) === receipt.browser.binarySha256, 'Browser identity mismatch');
	if (paired) {
		const flat = paired.receipt;
		requireProof(flat.status === 'validated' && flat.workloadId === receipt.workloadId && flat.framed.sha256 === receipt.framed.sha256 && flat.browser.binarySha256 === receipt.browser.binarySha256 && flat.independentOracle.oracle.pagesVerified === count && await fileDigest(join(paired.path, 'merged.pdf')) === flat.exported.sha256 && flat.generation.pdfSha256 === flat.exported.sha256, 'Paired retained baseline identity differs');
		requireProof(canvasMatches(flat.browserTiming.firstRaster, receipt.browserTiming.firstRaster) && canvasMatches(flat.deepJump.raster, receipt.deepJump.raster), 'Paired full reader raster differs');
		result.pairedReaderBaseline = { originalSha256: flat.exported.sha256, first: flat.browserTiming, deep: flat.deepJump, source: 'prior exact retained flat publication' };
	}
	if (count === 1000) {
		const directStarted = performance.now();
		let arrangementRejection;
		try {
			arrangePages([original], [{ sourceIndex: 0, from: 1 }], { timeoutMs: 10_000 });
		} catch (error) {
			if (!(error instanceof YamPdfBindingError)) throw error;
			arrangementRejection = error.diagnostic;
		}
		requireProof(arrangementRejection?.code === 'UNSUPPORTED_CAPABILITY'
			&& /AcroForm|annotations/u.test(arrangementRejection.message), 'Direct arrangement did not reproduce the rich PDF restriction');
		const arrangementMs = performance.now() - directStarted;
		const splitStarted = performance.now();
		const [splitPage] = split(original, ['1'], { timeoutMs: 10_000 });
		const splitPath = join(scratch, 'direct-split.pdf');
		requireProof(splitPage, 'Direct split did not return its requested page');
		writeFileSync(splitPath, splitPage, { flag: 'wx', mode: 0o400 });
		const originalCatalog = inspect(original, { includeCatalog: true, timeoutMs: 10_000 }).catalog;
		const splitInspection = inspect(splitPath, { includeCatalog: true, timeoutMs: 10_000 });
		requireProof(originalCatalog && originalCatalog.formNames.length > 0 && splitInspection.pages === 1
			&& splitInspection.catalog?.formNames.length === 0, 'Direct split did not reproduce the loss of registered form fields');
		result.directRoutes = {
			originalInputBytes: receipt.exported.bytes,
			arrangePages: { diagnostic: arrangementRejection, elapsedMs: arrangementMs },
			split: { bytes: splitPage.byteLength, elapsedMs: performance.now() - splitStarted,
				originalReportedForms: originalCatalog.formNames.length, originalFormNamesTruncated: originalCatalog.formNamesTruncated,
				retainedRegisteredForms: splitInspection.catalog.formNames.length },
		};
	}
	const selected = [...new Set([1, Math.floor(count / 2), receipt.deepJump.page])];
	const globalWindows = selected.map((page) => Array.from({ length: Math.min(count, page + 3) - Math.max(1, page - 3) + 1 }, (_, index) => Math.max(1, page - 3) + index));
	const needed = new Set(globalWindows.flat());
	const staged = count === 1000 && !values.packed ? new Set(Array.from({ length: count }, (_, index) => index + 1)) : needed;
	const paths = new Map<number, string>();
	const sizes = Array.from({ length: count }, (_, index) => ({ size: fileStressPdfFixture(workload, index).byteLength }));
	const manifest = fileMergeManifest(sizes, true);
	const framed = createHash('sha256').update(manifest);
	const corpusHash = createHash('sha256');
	const expectationsHash = createHash('sha256');
	const length = Buffer.alloc(4);
	let logicalBytes = 0; let allocatedBytes = 0; let stagedBytes = 0;
	const packedPath = values.packed ? join(scratch, 'ordered-framed-sources.bin') : null;
	const offsets = packedPath ? new Float64Array(count + 1) : null;
	const packedFile = packedPath ? openSync(packedPath, 'wx', 0o600) : null;
	const writePacked = (bytes: Uint8Array): void => {
		if (packedFile === null) return;
		let written = 0;
		while (written < bytes.byteLength) {
			const size = writeSync(packedFile, bytes, written, bytes.byteLength - written);
			if (size <= 0) throw new Error('packed source lease write stopped early');
			written += size;
		}
	};
	const start = performance.now();
	let sampledSetupRss = process.memoryUsage().rss;
	try {
		writePacked(manifest);
		let batch: Uint8Array[] = [];
		for (let index = 0; index < count; index++) {
			const bytes = fileStressPdfFixture(workload, index);
			if (index % 1024 === 0) sampledSetupRss = Math.max(sampledSetupRss, process.memoryUsage().rss);
			length.writeUInt32BE(bytes.byteLength); corpusHash.update(length).update(bytes); framed.update(bytes);
			expectationsHash.update(`${JSON.stringify(fileStressPageExpectation(workload, index))}\n`);
			if (offsets) offsets[index] = manifest.byteLength + logicalBytes;
			logicalBytes += bytes.byteLength;
			if (packedFile !== null) {
				batch.push(bytes);
				if (batch.length === 1024 || index + 1 === count) { writePacked(Buffer.concat(batch)); batch = []; }
			} else if (staged.has(index + 1)) {
				const path = join(scratch, `source-${index + 1}.pdf`); writeFileSync(path, bytes, { flag: 'wx', mode: 0o400 });
				paths.set(index + 1, path); allocatedBytes += statSync(path).blocks * 512; stagedBytes += bytes.byteLength;
			}
		}
		if (offsets) offsets[count] = manifest.byteLength + logicalBytes;
	} finally { if (packedFile !== null) closeSync(packedFile); }
	let packedLease: { bytes: number; allocatedBytes: number; indexBytes: number; sourceFilesRead: number; sourceBytesRead: number; manifestBytes: number; materializationMs: number } | null = null;
	if (packedPath && offsets) {
		chmodSync(packedPath, 0o400);
		requireProof(await fileDigest(packedPath) === receipt.framed.sha256, 'Packed ordered source lease does not match the publication digest');
		const packedInfo = statSync(packedPath);
		packedLease = { bytes: packedInfo.size, allocatedBytes: packedInfo.blocks * 512, indexBytes: offsets.byteLength, sourceFilesRead: 0, sourceBytesRead: 0, manifestBytes: manifest.byteLength, materializationMs: 0 };
	}
	const setupMs = performance.now() - start;
	sampledSetupRss = Math.max(sampledSetupRss, process.memoryUsage().rss);
	requireProof(logicalBytes === receipt.corpus.logicalBytes && corpusHash.digest('hex') === receipt.corpus.corpusSha256 && framed.digest('hex') === receipt.framed.sha256 && receipt.framed.sha256 === receipt.generation.sourceSha256 && logicalBytes + manifest.byteLength === receipt.framed.bytes, 'Regenerated source corpus identity mismatch');
	requireProof(expectationsHash.digest('hex') === await fileDigest(join(retained, 'expectations.jsonl')), 'Retained semantic expectations differ');
	const block = statfsSync(scratch).bsize;
	const lease = { stagedFiles: staged.size, stagedBytes, allocatedBytes, expectedFullLeaseFiles: count, expectedFullLeaseLogicalBytes: logicalBytes, estimatedFullAllocatedDataBytes: sizes.reduce((sum, item) => sum + Math.ceil(item.size / block) * block, 0), filesystemBlockBytes: block, estimateExcludesDirectoryMetadata: true, packedStore: packedLease };
	result.admission = { originalSha256: originalDigest, sourceSha256: receipt.framed.sha256, workload: receipt.workloadId, pinned: { version: pinned.version, sha256: pinned.sha256 }, workerSha256: await fileDigest(worker), setupMs, sampledSetupRss, lease };
	result.fallback = { unsupported: ['arbitrary/unverified source graph', 'multi-page source spans without exact receipt', 'links outside verified source-local page mapping', 'global AcroForm calculations, dependencies or XFA', 'signature-preserving editing', 'encryption'], fullOriginalExport: true, productionTransportChanged: false };
	result.retainedBaseline = { first: receipt.browserTiming, deep: receipt.deepJump, source: 'prior exact retained real browser publication' };
	const expiresAt = Date.now() + 10 * 60_000;
	for (let index = 0; index < globalWindows.length; index++) {
		const pages = globalWindows[index]!;
		const seekStarted = performance.now();
		if (packedPath && offsets && packedLease) {
			for (const page of pages) {
				if (paths.has(page)) continue;
				const begin = offsets[page - 1]!;
				const end = offsets[page]!;
				requireProof(end > begin && end - begin === sizes[page - 1]!.size, 'Packed source index inconsistent');
				const bytes = new Uint8Array(await Bun.file(packedPath).slice(begin, end).arrayBuffer());
				requireProof(digest(bytes) === digest(fileStressPdfFixture(workload, page - 1)), 'Packed source seek returned different bytes');
				const path = join(scratch, `source-${page}.pdf`); writeFileSync(path, bytes, { flag: 'wx', mode: 0o400 });
				paths.set(page, path); lease.allocatedBytes += statSync(path).blocks * 512; lease.stagedBytes += bytes.byteLength;
				packedLease.sourceFilesRead++; packedLease.sourceBytesRead += bytes.byteLength;
			}
			packedLease.materializationMs += performance.now() - seekStarted;
		}
		const sourceSeekMs = performance.now() - seekStarted;
		const path = join(scratch, `window-${index}.pdf`);
		const started = performance.now();
		const published = mergeFiles(pages.map((page) => paths.get(page)!), path, { deadlineMs: 10_000 });
		requireProof(published === path, 'Native output path differs');
		const nativeDerivationMs = performance.now() - started;
		chmodSync(path, 0o400);
		const artifact: Artifact = { id: `window-${index}`, path, sha256: await fileDigest(path), bytes: statSync(path).size, sourcePages: pages, expiresAt, originalSha256: originalDigest };
		artifacts.set(artifact.id, artifact);
		const local = pages.map((page, localIndex) => { const expected = fileStressPageExpectation(workload, page - 1); return { ...expected, pageNumber: localIndex + 1, field: { ...expected.field, name: `source-${localIndex + 1}-label` } }; });
		const expectations = join(scratch, `window-${index}.jsonl`); writeFileSync(expectations, local.map((entry) => JSON.stringify(entry)).join('\n') + '\n');
		const oracleStarted = performance.now();
		const oracle = independentWindow(artifact, expectations);
		const oracleMs = performance.now() - oracleStarted;
		requireProof(oracle.pagesVerified === pages.length, 'Window independent semantic verification failed');
		observations.push({ artifact: { ...artifact, path: undefined }, globalPage: selected[index], localPage: pages.indexOf(selected[index]!) + 1, sourceSeekMs, nativeDerivationMs, oracleMs, inputBytes: pages.reduce((sum, page) => sum + sizes[page - 1]!.size, 0), formMapping: local.map((entry, localIndex) => ({ local: entry.field.name, global: fileStressPageExpectation(workload, pages[localIndex]! - 1).field.name, linkGlobalPage: pages[localIndex] })), oracle });
	}
	requireProof(await fileDigest(original) === originalDigest, 'Original export mutated');
	result.originalExportUnchanged = true;
	const first = artifacts.values().next().value!;
	let expiredRejected = false; let cancelledRejected = false; let invalidIdentityRejected = false; let unsupportedSpanRejected = false;
	try { admit(first, new AbortController().signal, expiresAt); } catch { expiredRejected = true; }
	const cancelled = new AbortController(); cancelled.abort();
	try { admit(first, cancelled.signal); } catch { cancelledRejected = true; }
	try { admit({ ...first, originalSha256: '0'.repeat(64) }, new AbortController().signal); } catch { invalidIdentityRejected = true; }
	try { admit({ ...first, sourcePages: Array(8).fill(1) }, new AbortController().signal); } catch { unsupportedSpanRejected = true; }
	requireProof(expiredRejected && cancelledRejected && invalidIdentityRejected && unsupportedSpanRejected, 'Lease admitted expired, cancelled or unsupported source');
	result.leaseTests = { expiredRejected, cancelledRejected, invalidIdentityRejected, unsupportedSpanRejected, artifactCannotReplaceOriginal: first.sha256 !== originalDigest };
	if (count === 1000) artifacts.set('original', { id: 'original', path: original, sha256: originalDigest, bytes: receipt.exported.bytes, sourcePages: [], expiresAt, originalSha256: originalDigest });
	const browserEntry = join(scratch, 'probe.ts');
	writeFileSync(browserEntry, `import {renderPdfPageWindow,destroyPdfRenderCache} from ${JSON.stringify(join(root, 'apps/preview/src/client/pdfview.ui.ts'))};\nimport{createPdfRangeSource}from ${JSON.stringify(join(root, 'apps/preview/src/client/pdf-range-source.ui.ts'))};\nwindow.probe=async({url,byteLength,sha256,localPage,globalPage})=>{await destroyPdfRenderCache();const start=performance.now();const [page]=await renderPdfPageWindow(createPdfRangeSource(url,byteLength,'"'+sha256+'"'),[localPage],{zoomRatio:1,publicationId:sha256,knownPdfSha256:sha256});const complete=performance.now();const canvas=page.canvas;const rgba=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',rgba));const opened=performance.getEntriesByName('preview-range-document-open').at(-1)?.startTime;return {raster:{page:globalPage,width:canvas.width,height:canvas.height,rgbaSha256:Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('')},elapsedMs:complete-start,documentOpenMs:opened-start};};`);
	const build = await Bun.build({ entrypoints: [browserEntry], target: 'browser' });
	requireProof(build.success && build.outputs[0], 'Viewer probe bundle failed');
	const javascript = await build.outputs[0]!.text();
	server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch(request) {
		const path = new URL(request.url).pathname;
		if (path === '/') return new Response('<!doctype html><script type="module" src="/probe.js"></script>', { headers: { 'content-type': 'text/html' } });
		if (path === '/probe.js') return new Response(javascript, { headers: { 'content-type': 'text/javascript' } });
		if (path === '/pdf.worker.js') return new Response(Bun.file(join(pdfjs, 'build/pdf.worker.mjs')), { headers: { 'content-type': 'text/javascript' } });
		if (/^\/pdfjs\/(standard_fonts|cmaps|iccs|wasm)\/[a-zA-Z0-9._-]+$/u.test(path)) {
			const candidate = join(pdfjs, path.slice('/pdfjs/'.length));
			if (existsSync(candidate) && statSync(candidate).isFile()) return new Response(Bun.file(candidate));
		}
		const artifact = artifacts.get(path.replace(/^\/artifact\//u, ''));
		return artifact && path.startsWith('/artifact/') ? fileResponse(request, artifact) : new Response(null, { status: 404 });
	} });
	const invalid = await fetch(`http://127.0.0.1:${server.port}/artifact/${first.id}`, { headers: { range: 'bytes=0-5', 'if-range': '"' + '0'.repeat(64) + '"' } });
	requireProof(invalid.status === 412, 'Window accepted wrong range identity');
	const expired = { ...first, id: 'expired', expiresAt: 0 }; artifacts.set(expired.id, expired);
	const stale = await fetch(`http://127.0.0.1:${server.port}/artifact/expired`, { headers: { range: 'bytes=0-5', 'if-range': `"${expired.sha256}"` } });
	requireProof(stale.status === 410, 'Window served expired lease');
	artifacts.delete(expired.id);
	result.httpLeaseTests = { mismatchedIdentityStatus: invalid.status, expiredStatus: stale.status };
	browser = await openOwnedPreviewBrowser({ root, enginePath: engine, url: `http://127.0.0.1:${server.port}/`, profilePrefix: 'page-window-spike-', width: 1440, height: 900, defaultEvaluateTimeoutMs: 30_000, noSandbox: false, readyExpression: 'typeof window.probe === "function"', startupStderr: 'capture', startupError: (error) => String(error), evaluateTimeoutMessage: () => 'page-window canvas deadline' });
	timer = setInterval(() => { peakRss = Math.max(peakRss, process.memoryUsage().rss + treeRss(browser!.process.pid)); }, 100);
	for (let index = 0; index < selected.length; index++) {
		const artifact = artifacts.get(`window-${index}`)!;
		const globalPage = selected[index]!;
		const localPage = artifact.sourcePages.indexOf(globalPage) + 1;
		const baseline = count === 1000 ? await measure(artifacts.get('original')!, globalPage, globalPage) : null;
		const expected = globalPage === 1 ? receipt.browserTiming.firstRaster : globalPage === receipt.deepJump.page ? receipt.deepJump.raster : baseline?.raster;
		const window = await measure(artifact, localPage, globalPage);
		requireProof(!baseline || !expected || canvasMatches(baseline.raster, expected), 'Original viewer raster differs from retained proof');
		requireProof(!expected || canvasMatches(window.raster, expected), `Source-local window raster differs at global page ${globalPage}`);
		Object.assign(observations[index] as object, { original: baseline, retainedExpectedRaster: expected ?? null, window, visualEquality: expected ? true : null });
	}
	requireProof(await fileDigest(original) === originalDigest, 'Original export mutated');
	result.originalExportUnchanged = true;
	result.peakCombinedProbeBrowserRss = peakRss;
	result.rssLimits = '100ms samples of owned browser tree and probe; synchronous native merge subprocess peak not measured';
	status = 'validated';
} catch (error) {
	result.failure = error instanceof Error ? error.message : String(error);
	throw error;
} finally {
	if (timer) clearInterval(timer);
	try { await browser?.close(); } finally { server?.stop(true); rmSync(scratch, { recursive: true, force: true }); }
	writeFileSync(join(output, 'summary.json'), JSON.stringify({ ...result, status }, null, 2) + '\n');
	console.log(JSON.stringify({ status, evidence: join(output, 'summary.json') }));
}
