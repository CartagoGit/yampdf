import { BENCHMARK_WORKLOADS } from '../workload.registry.ts';
import { classifyRasterOutcome, matchesRenderBox, readRenderBoxes, renderBox } from '../render-geometry.service.ts';
import { createHash } from 'node:crypto';
import { evidenceDigest } from '../corpus.service.ts';
import type { BenchmarkPlan, Sha256 } from './benchmark-artifacts.model.ts';
import { verifiedInvocationSampler } from './sampler-verification.helper.ts';

const PAIRS = 3;
const PARTICIPANTS = ['yampdf', 'weasyprint'] as const;

function object(value: unknown): Record<string, unknown> | null {
	return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function digest(value: unknown): Sha256 | null {
	if (typeof value !== 'string') return null;
	if (/^sha256:[a-f0-9]{64}$/u.test(value)) return value as Sha256;
	if (/^[a-f0-9]{64}$/u.test(value)) return `sha256:${value}`;
	return null;
}

function fail(message: string): never {
	throw new Error(`Render evidence ${message}.`);
}

function finite(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value);
}

function exactDigest(receipt: Record<string, unknown>, expected: unknown, label: string): void {
	if (digest(expected) !== evidenceDigest(receipt)) fail(`${label} digest does not match its receipt`);
}

function withoutReceiptMetadata(receipt: Record<string, unknown>): Record<string, unknown> {
	const { receiptPath: _path, receiptDigest: _digest, receiptWriteError: _error, ...content } = receipt;
	return content;
}

function verifyEngine(summary: Record<string, unknown>, plan: BenchmarkPlan): void {
	const expected = plan.renderEngine;
	const actual = object(summary.engine);
	if (!expected || !actual || actual.version !== expected.version
		|| digest(actual.archiveSha256) !== expected.archiveSha256
		|| digest(actual.executableSha256) !== expected.executableSha256) {
		fail('does not identify the engine archive and executable pinned by the plan');
	}
}

function verifyComparator(summary: Record<string, unknown>, plan: BenchmarkPlan): void {
	const participants = object(summary.participants);
	const participant = object(participants?.weasyprint);
	const comparator = object(participant?.comparator);
	const evidence = object(object(object(participant?.evidence)?.participant));
	const wheels = Array.isArray(comparator?.wheels) ? comparator.wheels.map(object) : [];
	const expected = plan.participants.find(({ id }) => id === 'weasyprint');
	if (!participant || !comparator || comparator.comparator !== 'weasyprint' || !expected
		|| comparator.version !== expected.version || evidence?.version !== expected.version
		|| evidence.library !== 'weasyprint' || evidence.language !== 'python' || evidence.source !== 'public-release'
		|| wheels.length !== plan.packageClosure.length || wheels.some((wheel) => !wheel)) {
		fail('is missing the exact WeasyPrint comparator lock');
	}
	const actualClosure = wheels.map((wheel) => ({
		name: wheel!.name,
		version: wheel!.version,
		filename: wheel!.filename,
		sha256: digest(wheel!.sha256),
		integrity: typeof wheel!.sha256 === 'string' ? `sha256:${wheel!.sha256}` : null,
	}));
	const expectedClosure = plan.packageClosure.map((pin) => ({ name: pin.name, version: pin.version, filename: pin.filename, sha256: pin.sha256, integrity: pin.integrity }));
	if (JSON.stringify(actualClosure) !== JSON.stringify(expectedClosure)) fail('WeasyPrint wheel closure differs from the ordered plan pins');
	const packageDigest = evidenceDigest(wheels.map((wheel) => ({ filename: wheel!.filename, sha256: wheel!.sha256 })));
	if (expected.sha256 !== packageDigest || digest(evidence.packageDigest) !== packageDigest
		|| digest(participant.packageDigest) !== packageDigest) {
		fail('WeasyPrint package identity digest differs from its ordered wheel lock');
	}
}

function expectedRenderInput(raw: ReadonlyMap<string, unknown> | undefined, summary: Record<string, unknown>): Record<string, unknown> | null {
	if (!raw) return null;
	const manifest = object(raw.get('inputs/manifest.json'));
	const workload = object(summary.workload);
	const identity = object(summary.identity);
	const input = object(manifest?.renderInput);
	const sourceDigests = manifest?.sourceDigests;
	if (!manifest || !workload || !identity || !input || !Array.isArray(sourceDigests) || sourceDigests.length !== 1
		|| manifest.workloadId !== workload.id || manifest.workloadVersion !== workload.version
		|| typeof input.html !== 'string' || typeof input.css !== 'string'
		|| !finite(input.widthMm) || input.widthMm <= 0 || !finite(input.heightMm) || input.heightMm <= 0
		|| !Array.isArray(input.expectedText) || input.expectedText.some((value) => typeof value !== 'string' || !value)) {
		fail('is missing the exact retained render input manifest');
	}
	const sourceDigest = createHash('sha256').update(JSON.stringify(input)).digest('hex');
	if (sourceDigests[0] !== sourceDigest) fail('render input digest does not match the retained render input');
	const expectedInputDigest = evidenceDigest({
		identity: { workloadDigest: identity?.workloadDigest, semanticsDigest: identity?.semanticsDigest },
		profile: workload?.profile,
		semantics: workload?.semantics,
		sourceDigests,
	});
	if (identity?.inputDigest !== expectedInputDigest) fail('input identity does not match the retained render input');
	return input;
}

function verifySemanticReceipt(attempt: Record<string, unknown>, pair: number, input: Record<string, unknown> | null, summary: Record<string, unknown>): void {
	const receipt = object(attempt.oracle);
	const evidence = object(receipt?.evidence);
	const rawEvidence = object(receipt?.rawEvidence);
	const output = object(receipt?.output);
	const expectedText = input?.expectedText;
	if (!receipt || !evidence || !rawEvidence || !output || receipt.schemaVersion !== 1
		|| JSON.stringify(receipt.oracle) !== JSON.stringify(['qpdf', 'pdftotext'])
		|| receipt.participant !== attempt.participant || receipt.pair !== pair || receipt.status !== 'validated'
		|| receipt.exitCode !== 0 || receipt.cleanupOk !== true
		|| typeof receipt.version !== 'string' || receipt.version !== object(summary.toolbox)?.qpdfVersion
		|| output.path !== attempt.outputPath || output.bytes !== attempt.outputBytes
		|| digest(output.sha256) !== digest(attempt.outputDigest)
		|| evidence.passed !== true || !Array.isArray(evidence.boxes) || !Array.isArray(evidence.textFound)
		|| !Array.isArray(evidence.missingText) || evidence.missingText.length !== 0
		|| typeof rawEvidence.qpdfJson !== 'string' || typeof rawEvidence.extractedText !== 'string') {
		fail(`has an incomplete semantic receipt for ${String(attempt.participant)} pair ${pair}`);
	}
	let boxes: number[][];
	try { boxes = readRenderBoxes(rawEvidence.qpdfJson); }
	catch { fail(`cannot replay raw page geometry for ${String(attempt.participant)} pair ${pair}`); }
	const semantics = object(object(summary.workload)?.semantics);
	const expectedPages = semantics?.outputPageCount;
	if (boxes.length !== expectedPages || evidence.pageCount !== expectedPages
		|| (input !== null && (!Array.isArray(expectedText) || evidence.textFound.length !== expectedText.length
			|| evidence.textFound.some((text, index) => text !== expectedText[index])))) {
		fail(`semantic page or text evidence is invalid for ${String(attempt.participant)} pair ${pair}`);
	}
	const expectedBox = input && renderBox(input.widthMm as number, input.heightMm as number);
	if (JSON.stringify(evidence.boxes) !== JSON.stringify(boxes)
		|| (expectedBox && boxes.some(box => !matchesRenderBox(box, expectedBox)))) {
		fail(`page geometry evidence is invalid for ${String(attempt.participant)} pair ${pair}`);
	}
	const normalized = rawEvidence.extractedText.normalize('NFKC').replace(/\s+/gu, ' ').toLocaleLowerCase('en');
	if (input && (expectedText as string[]).some((text) => !normalized.includes(text.normalize('NFKC').toLocaleLowerCase('en')))) {
		fail(`extracted text omits expected content for ${String(attempt.participant)} pair ${pair}`);
	}
}

function verifyRasterReceipt(attempt: Record<string, unknown>, pair: number, summary: Record<string, unknown>, plan: BenchmarkPlan): void {
	const receipt = object(attempt.pairOracle);
	const result = object(receipt?.result);
	const semantics = object(object(summary.workload)?.semantics);
	const tolerance = BENCHMARK_WORKLOADS.find(workload => workload.id === plan.workload.id)?.semantics.rasterTolerance;
	const build = object(object(summary.toolbox)?.buildEvidence);
	const observed = object(build?.observed);
	const pins = plan.packageClosure;
	const pillow = pins.find(({ name }) => name.toLowerCase() === 'pillow');
	const rasterCommands = object(result?.poppler)?.rasterCommands;
	const qpdfCounts = object(result?.qpdfPageCounts);
	const pdfinfoCounts = object(result?.pdfinfoPageCounts);
	if (!receipt || !result || !semantics || !tolerance || !pillow || !Array.isArray(rasterCommands)
		|| receipt.oracle !== 'Poppler raster + Pillow' || receipt.status !== 'validated'
		|| receipt.exitCode !== 0 || receipt.identityValidated !== true
		|| receipt.toolboxId !== plan.toolbox.imageId || result.toolboxId !== plan.toolbox.imageId
		|| result.status !== 'validated' || result.oracle !== 'Poppler raster + Pillow pixel diff'
		|| result.expectedPageCount !== semantics.outputPageCount || result.dpi !== tolerance.dpi
		|| object(result.tolerance)?.maxMeanLumaDifference !== tolerance.maxMeanLumaDifference
		|| object(result.tolerance)?.maxPixelsOver16Ratio !== tolerance.maxPixelsOver16Ratio
		|| evidenceDigest(semantics.rasterTolerance) !== evidenceDigest(tolerance)
		|| classifyRasterOutcome(result, tolerance) !== 'validated'
		|| !qpdfCounts || qpdfCounts.yampdf !== semantics.outputPageCount || qpdfCounts.comparator !== semantics.outputPageCount
		|| !pdfinfoCounts || pdfinfoCounts.yampdf !== semantics.outputPageCount || pdfinfoCounts.comparator !== semantics.outputPageCount
		|| object(receipt.pillow)?.expectedVersion !== pillow.version
		|| digest(object(receipt.pillow)?.expectedWheelSha256) !== pillow.sha256
		|| object(receipt.pillow)?.observedVersion !== pillow.version
		|| object(result.pillow)?.expectedVersion !== pillow.version
		|| digest(object(result.pillow)?.expectedWheelSha256) !== pillow.sha256
		|| object(result.pillow)?.observedVersion !== pillow.version
		|| object(result.poppler)?.expectedVersion !== observed?.popplerVersion
		|| object(result.poppler)?.observedVersion !== observed?.popplerVersion
		|| rasterCommands.length !== 2 || rasterCommands.some((command) => object(command)?.exitCode !== 0)
		|| object(object(result.poppler)?.versionProbe)?.exitCode !== 0) {
		fail(`has an invalid independent raster receipt for pair ${pair}`);
	}
	let parsed: unknown;
	try { parsed = JSON.parse(String(receipt.stdout).trim()); } catch { fail(`has malformed raster stdout for pair ${pair}`); }
	if (evidenceDigest(parsed) !== evidenceDigest(result)) fail(`raster stdout differs from its parsed receipt for pair ${pair}`);
}

export function verifyRenderRunSummary(summary: Record<string, unknown>, plan: BenchmarkPlan, attempts: Record<string, unknown>[], raw?: ReadonlyMap<string, unknown>): void {
	if (!plan.workload.id.startsWith('render-') || plan.participants.length !== 2
		|| PARTICIPANTS.some((id) => !plan.participants.some((participant) => participant.id === id))) {
		fail('does not match the admitted render participant pair');
	}
	verifyEngine(summary, plan);
	verifyComparator(summary, plan);
	const input = expectedRenderInput(raw, summary);
	const pairs = new Map<number, Set<string>>();
	const orders = new Set<number>();
	const expectedRaw = new Set<string>();
	for (const attempt of attempts) {
		const pair = attempt.pair;
		const order = attempt.order;
		if (typeof pair !== 'number' || !Number.isSafeInteger(pair) || pair < 1 || pair > PAIRS
			|| typeof order !== 'number' || !Number.isSafeInteger(order) || order < 1 || order > attempts.length
			|| !PARTICIPANTS.includes(attempt.participant as typeof PARTICIPANTS[number])
			|| attempt.workloadId !== plan.workload.id || attempt.valid !== true || orders.has(order)) {
			fail('has invalid or duplicate invocation identities');
		}
		orders.add(order);
		const selected = pairs.get(pair) ?? new Set<string>();
		if (selected.has(attempt.participant as string)) fail(`has duplicate ${String(attempt.participant)} invocation for pair ${pair}`);
		selected.add(attempt.participant as string);
		pairs.set(pair, selected);
		const attemptPath = `attempts/${String(order).padStart(2, '0')}-${plan.workload.id}-${String(attempt.participant)}-${String(pair).padStart(2, '0')}.json`;
		const attemptReceipt = object(attempt.oracle);
		const pairReceipt = object(attempt.pairOracle);
		if (!attemptReceipt || !pairReceipt || (attemptReceipt.receiptWriteError !== undefined && attemptReceipt.receiptWriteError !== null)
			|| (pairReceipt.receiptWriteError !== undefined && pairReceipt.receiptWriteError !== null)
			|| typeof attemptReceipt.receiptPath !== 'string' || typeof pairReceipt.receiptPath !== 'string'
			|| digest(attemptReceipt.receiptDigest) === null || digest(pairReceipt.receiptDigest) === null
			|| evidenceDigest(withoutReceiptMetadata(attemptReceipt)) !== attemptReceipt.receiptDigest
			|| evidenceDigest(withoutReceiptMetadata(pairReceipt)) !== pairReceipt.receiptDigest) {
			fail(`is missing linked independent receipts for pair ${pair}`);
		}
		verifySemanticReceipt(attempt, pair, input, summary);
		verifyRasterReceipt(attempt, pair, summary, plan);
		const semanticName = `oracles/${plan.workload.id}-${String(attempt.participant)}-${String(pair).padStart(2, '0')}.semantic.json`;
		const rasterName = `oracles/render-pair-${pair}.raster.json`;
		expectedRaw.add(attemptPath);
		expectedRaw.add(semanticName);
		expectedRaw.add(rasterName);
		if (raw) {
			if (!raw.has(attemptPath) || evidenceDigest(raw.get(attemptPath)) !== evidenceDigest(attempt)) fail(`differs from raw invocation ${attemptPath}`);
			if (!raw.has(semanticName) || evidenceDigest(raw.get(semanticName)) !== evidenceDigest(withoutReceiptMetadata(attemptReceipt))) fail(`semantic receipt differs from raw evidence ${semanticName}`);
			if (!raw.has(rasterName) || evidenceDigest(raw.get(rasterName)) !== evidenceDigest(withoutReceiptMetadata(pairReceipt))) fail(`raster receipt differs from raw evidence ${rasterName}`);
		}
	}
	if (attempts.length !== PAIRS * PARTICIPANTS.length || pairs.size !== PAIRS
		|| [...pairs.values()].some((participants) => PARTICIPANTS.some((id) => !participants.has(id)))) fail('does not contain all six paired invocations');
	const participants = object(summary.participants);
	for (const id of PARTICIPANTS) {
		const participant = plan.participants.find((entry) => entry.id === id)!;
		const result = object(object(object(object(participants?.[id])?.evidence)?.result));
		const observations = result?.observations;
		if (result?.status !== 'measured' || result.failedAttempts !== 0 || !Array.isArray(observations) || observations.length !== PAIRS) {
			fail(`does not contain three measured observations for ${id}`);
		}
		const observedPairs = new Set<number>();
		for (const observationValue of observations) {
			const observation = object(observationValue);
			const sample = object(observation?.sample);
			const pair = sample?.pair;
			if (typeof pair !== 'number' || !pairs.has(pair) || observedPairs.has(pair)) fail(`has invalid or duplicate observation for ${id}`);
			observedPairs.add(pair);
			const attempt = attempts.find((entry) => entry.participant === id && entry.pair === pair);
			const verified = attempt && verifiedInvocationSampler(attempt, participant.version);
			const sampler = verified?.sampler;
			const oracle = object(attempt?.pairOracle);
			if (!observation || !sample || !attempt || !verified || !sampler || !oracle || !finite(sample.wallMs)
				|| sample.wallMs < 0 || sample.wallMs !== verified.wallMs
				|| sample.cpuMs !== (sampler.processTreeCpuMs ?? null)
				|| (sample.cpuMs !== null && (!finite(sample.cpuMs) || sample.cpuMs < 0))
				|| sample.peakProcessTreeBytes !== (sampler.peakProcessTreeBytes ?? null)
				|| (sample.peakProcessTreeBytes !== null && (!finite(sample.peakProcessTreeBytes)
					|| !Number.isSafeInteger(sample.peakProcessTreeBytes) || sample.peakProcessTreeBytes < 0))
				// Render participants have no scratch meter. Reject invented measurements, including zero.
				|| sample.scratchBytes !== null || sample.outputBytes !== attempt.outputBytes
				|| sample.outputBytes !== sampler.outputBytes
				|| digest(sample.outputDigest) !== digest(attempt.outputDigest)
				|| observation.oracleReceiptDigest !== oracle.receiptDigest) fail(`sample does not match its paired invocation for ${id}`);
		}
	}
	if (raw) {
		expectedRaw.add('inputs/manifest.json');
		if (raw.size !== expectedRaw.size) fail('contains unexpected raw invocation or oracle files');
	}
}
