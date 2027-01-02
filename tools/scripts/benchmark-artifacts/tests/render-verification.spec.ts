import { createHash } from 'node:crypto';
import { describe, expect, test } from 'bun:test';
import type { BenchmarkPlan, Sha256 } from '../../../../libs/benchmark-contract/artifacts/benchmark-artifacts.model.ts';
import { verifyRunSummary } from '../../../../libs/benchmark-contract/artifacts/verify.service.ts';
import { BENCHMARK_PROFILES } from '../../../../libs/benchmark-contract/workload.registry.ts';
import { evidenceDigest } from '../../../../libs/benchmark-contract/corpus.service.ts';

const digest = (value: string): Sha256 => `sha256:${createHash('sha256').update(value).digest('hex')}`;
const imageId = digest('toolbox');
const dockerfileSha256 = digest('dockerfile');
const archiveSha256 = digest('chromium-archive');
const executableSha256 = digest('chromium-executable');
const pillowSha256 = digest('pillow-wheel');
const wheels = [
	{ name: 'weasyprint', version: '70.0', filename: 'weasyprint-70.0-py3-none-any.whl', sha256: digest('weasyprint-wheel').slice(7) },
	{ name: 'Pillow', version: '13.0.0', filename: 'pillow-13.0.0-py3-none-any.whl', sha256: pillowSha256.slice(7) },
];
const closure = wheels.map((wheel) => ({ ...wheel, sha256: `sha256:${wheel.sha256}` as const, integrity: `sha256:${wheel.sha256}` }));
const comparatorDigest = evidenceDigest(wheels.map(({ filename, sha256 }) => ({ filename, sha256 }))) as Sha256;
const plan: BenchmarkPlan = {
	schemaVersion: 2, environment: 'local', profile: 'memory-cold',
	workload: { id: 'render-invoice', version: 1, digest: digest('workload'), semanticsDigest: digest('semantics') }, inputDigest: digest('input'),
	participants: [
		{ id: 'yampdf', language: 'python', version: '0.18.0', artifact: 'yampdf-0.18.0-py3-none-any.whl', sha256: digest('yampdf-wheel'), source: 'certified-candidate' },
		{ id: 'weasyprint', language: 'python', version: '70.0', artifact: 'weasyprint wheel closure', sha256: comparatorDigest, source: 'public-release' },
	],
	packageClosure: closure,
	toolbox: { imageId, dockerfileSha256, platform: 'linux-x64-glibc' }, runnerDigest: digest('runner'),
	renderEngine: { version: '158.0.8127.107', archiveSha256, executableSha256 },
};

function renderEvidence(reportedBox = [0, 0, 595.276, 841.89], rawBox: unknown = reportedBox, raster: Record<string, unknown> = {}) {
	const input = { html: '<html><body>Invoice</body></html>', css: '', widthMm: 210, heightMm: 297, expectedText: ['Invoice'] };
	const sourceDigests = [digest(JSON.stringify(input)).slice(7)];
	const manifest = { workloadId: plan.workload.id, workloadVersion: plan.workload.version, seed: 1, inputMode: 'memory', sourceDigests, renderInput: input };
	const semantics = { oracles: ['page-geometry', 'raster', 'text'], outputPageCount: 1, rasterTolerance: { dpi: 96, maxMeanLumaDifference: 5, maxPixelsOver16Ratio: 0.05 } };
	const identityBase = { workloadDigest: plan.workload.digest, semanticsDigest: plan.workload.semanticsDigest };
	const inputDigest = evidenceDigest({ identity: identityBase, profile: BENCHMARK_PROFILES.coldMemory, semantics, sourceDigests }) as Sha256;
	const output = (participant: string, pair: number) => ({ path: `/runs/render-invoice-${participant}-${pair}.pdf`, bytes: 100 + pair, sha256: digest(`${participant}-${pair}`) });
	const makeSemantic = (participant: string, pair: number) => {
		const pdf = output(participant, pair);
		const qpdfJson = JSON.stringify({ pages: [{ object: '1 0 R' }], qpdf: [{}, { 'obj:1 0 R': { value: { '/MediaBox': rawBox } } }] });
		const bare = { schemaVersion: 1, oracle: ['qpdf', 'pdftotext'], version: 'qpdf version 11.3.0', participant, pair, status: 'validated', output: pdf,
			exitCode: 0, cleanupOk: true, evidence: { pageCount: 1, boxes: [reportedBox], textFound: ['Invoice'], missingText: [], passed: true },
			rawEvidence: { qpdfJson, extractedText: 'Invoice', stdout: '', stderr: '' } };
		return { ...bare, receiptPath: `oracles/${participant}-${pair}.semantic.json`, receiptDigest: evidenceDigest(bare), receiptWriteError: null };
	};
	const makeRaster = (pair: number) => {
		const result = { status: 'validated', oracle: 'Poppler raster + Pillow pixel diff', toolboxId: imageId, expectedPageCount: 1,
			qpdfPageCounts: { yampdf: 1, comparator: 1 }, pdfinfoPageCounts: { yampdf: 1, comparator: 1 }, dpi: 96,
			tolerance: semantics.rasterTolerance, meanLumaDifference: 1, pixelsOver16Ratio: 0.01,
			yampdfSize: [794, 1123], comparatorSize: [794, 1123], ...raster,
			pillow: { expectedVersion: '13.0.0', expectedWheelSha256: pillowSha256.slice(7), observedVersion: '13.0.0' },
			poppler: { expectedVersion: 'pdftoppm version 22.12.0', observedVersion: 'pdftoppm version 22.12.0',
				rasterCommands: [{ exitCode: 0 }, { exitCode: 0 }], versionProbe: { exitCode: 0 } } };
		const bare = { oracle: 'Poppler raster + Pillow', status: 'validated', version: 'pdftoppm version 22.12.0', toolboxId: imageId,
			pillow: { expectedVersion: '13.0.0', expectedWheelSha256: pillowSha256.slice(7), observedVersion: '13.0.0' },
			identityValidated: true, exitCode: 0, stdout: JSON.stringify(result), stderr: '', cleanup: { ok: true }, result };
		return { ...bare, receiptPath: `oracles/render-pair-${pair}.raster.json`, receiptDigest: evidenceDigest(bare), receiptWriteError: null };
	};
	const attempts = Array.from({ length: 6 }, (_, index) => {
		const participant = index % 2 === 0 ? 'yampdf' : 'weasyprint';
		const pair = Math.floor(index / 2) + 1;
		const pdf = output(participant, pair);
		const oracle = makeSemantic(participant, pair);
		const pairOracle = makeRaster(pair);
		return { participant, pair, order: index + 1, workloadId: plan.workload.id, wallMs: 1, valid: true, exitCode: 0, timedOut: false,
			outputPath: pdf.path, outputBytes: pdf.bytes, outputDigest: pdf.sha256,
			sampler: { participant, version: participant === 'yampdf' ? '0.18.0' : '70.0', apiWallMs: 1, processTreeCpuMs: 1, peakProcessTreeBytes: 1, outputBytes: pdf.bytes },
			containerCleanup: { ok: true }, oracle, pairOracle, pairOracleStatus: 'validated' };
	});
	const participantRecord = (id: 'yampdf' | 'weasyprint') => ({ evidence: { identity: { profile: BENCHMARK_PROFILES.coldMemory }, participant: { language: 'python', library: id, version: id === 'yampdf' ? '0.18.0' : '70.0',
			packageDigest: id === 'yampdf' ? plan.participants[0]!.sha256 : comparatorDigest,
			source: id === 'yampdf' ? 'unreleased-candidate' : 'public-release' }, result: { status: 'measured', failedAttempts: 0,
			observations: attempts.filter((attempt) => attempt.participant === id).map((attempt) => ({ sample: { pair: attempt.pair, wallMs: 1, cpuMs: 1, peakProcessTreeBytes: 1, scratchBytes: null, outputBytes: attempt.outputBytes, outputDigest: attempt.outputDigest }, oracleReceiptDigest: attempt.pairOracle.receiptDigest })) } } });
	const summary = { schemaVersion: 1, runId: 'render-run', workload: { id: plan.workload.id, version: 1, operation: 'render', profile: BENCHMARK_PROFILES.coldMemory, semantics },
		identity: { ...identityBase, inputDigest, environment: { platform: 'linux 6.8', architecture: 'x64' } },
		toolbox: { imageId, qpdfVersion: 'qpdf version 11.3.0', buildEvidence: { dockerfileSha256, observed: { popplerVersion: 'pdftoppm version 22.12.0' } } },
		engine: { version: '158.0.8127.107', archiveSha256, executableSha256 },
		participants: { yampdf: { ...participantRecord('yampdf'), package: { version: '0.18.0', sha256: plan.participants[0]!.sha256 } },
			weasyprint: { ...participantRecord('weasyprint'), packageDigest: comparatorDigest, comparator: { comparator: 'weasyprint', version: '70.0', wheels: structuredClone(wheels) } } },
		attempts, oracles: { independent: true, checked: attempts.length } };
	const raw = new Map<string, unknown>([['inputs/manifest.json', manifest]]);
	for (const attempt of attempts) {
		const name = `${plan.workload.id}-${attempt.participant}-${String(attempt.pair).padStart(2, '0')}`;
		const { receiptPath: _a, receiptDigest: _ad, receiptWriteError: _ae, ...semantic } = attempt.oracle;
		const { receiptPath: _r, receiptDigest: _rd, receiptWriteError: _re, ...raster } = attempt.pairOracle;
		raw.set(`attempts/${String(attempt.order).padStart(2, '0')}-${name}.json`, attempt);
		raw.set(`oracles/${name}.semantic.json`, semantic);
		raw.set(`oracles/render-pair-${attempt.pair}.raster.json`, raster);
	}
	return { summary, raw, renderPlan: { ...plan, inputDigest } };
}

describe('render evidence verification', () => {
	for (const id of ['yampdf', 'weasyprint'] as const) {
		test(`rejects duplicate ${id} render observations but accepts reordered pairs`, () => {
			const { summary, raw, renderPlan } = renderEvidence();
			const rows = summary.participants[id].evidence.result.observations;
			rows.reverse();
			expect(() => verifyRunSummary(summary, renderPlan, raw)).not.toThrow();
			rows[1] = structuredClone(rows[0]!);
			expect(() => verifyRunSummary(summary, renderPlan, raw)).toThrow('duplicate observation');
		});

		for (const retainRaw of [false, true]) {
			for (const change of ['participant', 'version', 'missing-version', 'attempt-clock', 'missing-attempt-clock'] as const) {
				test(`rejects ${id} sampler ${change} substitution ${retainRaw ? 'with matching raw' : 'without raw'}`, () => {
					const { summary, raw, renderPlan } = renderEvidence();
					const retained = new Map([...raw].map(([path, value]) => [path, structuredClone(value)]));
					const attempt = summary.attempts.find(entry => entry.participant === id)!;
					if (change === 'participant') attempt.sampler.participant = id === 'yampdf' ? 'weasyprint' : 'yampdf';
					if (change === 'version') attempt.sampler.version = '999.99.99';
					if (change === 'missing-version') Reflect.deleteProperty(attempt.sampler, 'version');
					if (change === 'attempt-clock') attempt.wallMs = 9000;
					if (change === 'missing-attempt-clock') Reflect.deleteProperty(attempt, 'wallMs');
					const path = `attempts/${String(attempt.order).padStart(2, '0')}-${renderPlan.workload.id}-${id}-${String(attempt.pair).padStart(2, '0')}.json`;
					retained.set(path, structuredClone(attempt));
					expect(() => verifyRunSummary(summary, renderPlan, retainRaw ? retained : undefined)).toThrow('sample does not match');
				});
			}
		}

		test(`rejects changed ${id} summary invocations against independently retained raw`, () => {
			const { summary, raw, renderPlan } = renderEvidence();
			const retained = new Map([...raw].map(([path, value]) => [path, structuredClone(value)]));
			summary.attempts.find(entry => entry.participant === id)!.sampler.version = '999.99.99';
			expect(() => verifyRunSummary(summary, renderPlan, retained)).toThrow('differs from raw invocation');
		});

		for (const field of ['wallMs', 'cpuMs', 'peakProcessTreeBytes', 'scratchBytes'] as const) {
			test(`rejects an unsubstantiated ${id} ${field} value`, () => {
				const { summary, raw, renderPlan } = renderEvidence();
				const row = summary.participants[id].evidence.result.observations[0]!;
				Object.assign(row.sample, { [field]: 42 });
				expect(() => verifyRunSummary(summary, renderPlan, raw)).toThrow('sample does not match');
			});
		}
	}

	test('rejects ambiguous wall clocks, missing metrics and unsupported pair identities', () => {
		const { summary, renderPlan, raw } = renderEvidence();
		const sampler = summary.attempts[0]!.sampler;
		const sample = summary.participants.yampdf.evidence.result.observations[0]!.sample;
		const verify = () => verifyRunSummary(summary, renderPlan, raw);
		Object.assign(sampler, { wallMs: 2 });
		expect(verify).toThrow('sample does not match');
		Reflect.deleteProperty(sampler, 'wallMs');
		expect(verify).not.toThrow();
		sample.pair = 4;
		expect(verify).toThrow('invalid or duplicate observation');
		sample.pair = 1;
		Reflect.deleteProperty(sample, 'cpuMs');
		expect(verify).toThrow('sample does not match');
	});

	test('accepts the runner apiWallMs clock and equivalent explicit wallMs samplers', () => {
		const { summary, renderPlan, raw } = renderEvidence();
		expect(() => verifyRunSummary(summary, renderPlan, raw)).not.toThrow();
		for (const attempt of summary.attempts) {
			Object.assign(attempt.sampler, { wallMs: attempt.sampler.apiWallMs });
		}
		expect(() => verifyRunSummary(summary, renderPlan, raw)).not.toThrow();
		for (const attempt of summary.attempts) Reflect.deleteProperty(attempt.sampler, 'apiWallMs');
		expect(() => verifyRunSummary(summary, renderPlan, raw)).not.toThrow();
	});

	test('rejects inconsistent pixel comparisons even when every linked receipt is regenerated', () => {
		for (const values of [
			{ comparatorSize: [794, 1122] }, { yampdfSize: [795, 1123] },
			{ comparatorSize: [794, 1123, 0] }, { meanLumaDifference: -1 }, { pixelsOver16Ratio: -0.01 },
		]) {
			const { summary, raw, renderPlan } = renderEvidence(undefined, undefined, values);
			expect(() => verifyRunSummary(summary, renderPlan, raw)).toThrow('invalid independent raster receipt');
		}
	});

	test('accepts paired output and independent semantic/raster receipts pinned to the plan', () => {
		const { summary, raw, renderPlan } = renderEvidence();
		expect(() => verifyRunSummary(summary, renderPlan, raw)).not.toThrow();
	});

	test('replays raw qpdf boxes even when all summary and receipt digests agree', () => {
		for (const box of [[0, 0, 595.3, 841.89], [0, 0, 282.96, 169.92], [0, 0, 595.276], null]) {
			const { summary, raw, renderPlan } = renderEvidence(undefined, box);
			expect(() => verifyRunSummary(summary, renderPlan, raw)).toThrow('geometry');
		}
	});

	test('applies the half-point limit even when raw and reported dimensions match', () => {
		const replay = (delta: number) => {
			const { summary, raw, renderPlan } = renderEvidence([0, 0, 210 * 72 / 25.4 + delta, 841.89]);
			return () => verifyRunSummary(summary, renderPlan, raw);
		};
		expect(replay(0.5)).not.toThrow();
		expect(replay(-0.5)).not.toThrow();
		expect(replay(0.5001)).toThrow('geometry');
		expect(replay(-0.5001)).toThrow('geometry');
	});

	test('rejects engine, wheel-closure, output, or independent receipt substitutions', () => {
		const changedEngine = renderEvidence();
		changedEngine.summary.engine.executableSha256 = digest('substituted-engine');
		expect(() => verifyRunSummary(changedEngine.summary, changedEngine.renderPlan, changedEngine.raw)).toThrow('pinned by the plan');
		const changedWheel = renderEvidence();
		changedWheel.summary.participants.weasyprint.comparator.wheels[0]!.sha256 = digest('substituted-wheel').slice(7);
		expect(() => verifyRunSummary(changedWheel.summary, changedWheel.renderPlan, changedWheel.raw)).toThrow();
		const firstWheelOnly = renderEvidence();
		firstWheelOnly.summary.participants.weasyprint.packageDigest = `sha256:${wheels[0]!.sha256}`;
		expect(() => verifyRunSummary(firstWheelOnly.summary, firstWheelOnly.renderPlan, firstWheelOnly.raw)).toThrow();
		const changedOutput = renderEvidence();
		changedOutput.summary.attempts[0]!.outputBytes += 1;
		expect(() => verifyRunSummary(changedOutput.summary, changedOutput.renderPlan, changedOutput.raw)).toThrow();
		const missingRaster = renderEvidence();
		missingRaster.raw.delete('oracles/render-pair-1.raster.json');
		expect(() => verifyRunSummary(missingRaster.summary, missingRaster.renderPlan, missingRaster.raw)).toThrow('raster receipt differs from raw evidence');
	});
});
