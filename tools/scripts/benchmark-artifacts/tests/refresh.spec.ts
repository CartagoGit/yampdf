import { describe, expect, test } from 'bun:test';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { evidenceDigest } from '../../../../libs/benchmark-contract/corpus.service.ts';
import type { BenchmarkPlan, Sha256, VerifiedBenchmarkRecord } from '../../../../libs/benchmark-contract/artifacts/benchmark-artifacts.model.ts';
import { EMPTY_BENCHMARK_MANIFEST } from '../../../../libs/benchmark-contract/artifacts/benchmark-artifacts.model.ts';
import { benchmarkPlanKey, createVerifiedManifest, manifestDigest, parseBenchmarkManifest, refreshPlan, sha256, verifyAttemptEnvelope } from '../../../../libs/benchmark-contract/artifacts/refresh.service.ts';
import { parseVerifyArgs } from '../verify.script.ts';

const digest = (char: string): Sha256 => `sha256:${char.repeat(64)}` as Sha256;

describe('offline verifier arguments', () => {
	test('the acceptance command selects the documented local artifact by default', () => {
		expect(parseVerifyArgs(['--profile=smoke'])).toEqual({
			profile: 'smoke', artifact: join(import.meta.dir, '../../../..', '.cache/yampdf/benchmark-refresh-local'), attempt: null, lastGoodArtifact: null,
		});
	});
});

function plan(version = '0.11.5'): BenchmarkPlan {
	return {
		schemaVersion: 1,
		environment: 'hosted',
		profile: 'smoke',
		workload: { id: 'merge-10-ordered-memory', version: 1, digest: digest('1'), semanticsDigest: digest('2') },
		participants: [
			{ id: 'yampdf', version, artifact: `yampdf-${version}.tgz`, sha256: digest(version.endsWith('6') ? '6' : '5'), source: 'public-registry' },
			{ id: 'pdf-lib', version: '1.17.1', artifact: 'pdf-lib-1.17.1.tgz', sha256: digest('a'), source: 'public-registry' },
		],
		packageClosure: [{ name: 'pdf-lib', version: '1.17.1', filename: 'pdf-lib-1.17.1.tgz', sha256: digest('a'), integrity: 'sha512-test' }],
		toolbox: { imageId: digest('b'), dockerfileSha256: digest('c'), platform: 'linux-x64' },
		runnerDigest: digest('d'),
	};
}

function record(createdAt = '2026-12-14T00:00:00.000Z'): Omit<VerifiedBenchmarkRecord, 'key' | 'plan' | 'profile' | 'workloadId'> {
	return {
		createdAt, runId: '01234567-89ab-cdef-0123-456789abcdef',
		summary: { path: 'runs/01234567/summary.json', bytes: 42, sha256: digest('e') },
		files: [{ path: 'runs/01234567/summary.json', bytes: 42, sha256: digest('e') }],
	};
}

describe('benchmark refresh and retention', () => {
	test('a changed admitted participant version invokes execution and promotes only its verified record', async () => {
		const priorPlan = plan('0.11.5');
		const priorManifest = createVerifiedManifest(null, priorPlan, record(), new Date('2026-12-14T00:00:00Z'));
		const nextPlan = plan('0.11.6');
		let executions = 0;
		const result = await refreshPlan(priorManifest, nextPlan, async () => { executions += 1; return record('2026-12-15T00:00:00.000Z'); }, new Date('2026-12-15T00:00:00Z'));
		expect(executions).toBe(1);
		expect(result.outcome).toBe('measured');
		expect(result.manifest.current[nextPlan.workload.id]).toBe(benchmarkPlanKey(nextPlan));
		expect(result.manifest.records).toHaveLength(2);
		expect(result.manifest.records.find(({ key }) => key === result.attempt.planKey)?.plan.participants[0]?.version).toBe('0.11.6');
	});

	test('the exact same compatible tuple is idempotent and skips the runner', async () => {
		const currentPlan = plan();
		const current = createVerifiedManifest(null, currentPlan, record());
		let executions = 0;
		const result = await refreshPlan(current, currentPlan, async () => { executions += 1; return record(); });
		expect(executions).toBe(0);
		expect(result.outcome).toBe('unchanged');
		expect(result.manifest).toBe(current);
		expect(result.attempt.status).toBe('unchanged');
	});

	test('a failed refresh preserves the last verified pointer and records the newer candidate', async () => {
		const priorPlan = plan('0.11.5');
		const prior = createVerifiedManifest(null, priorPlan, record());
		const result = await refreshPlan(prior, plan('0.11.6'), async () => { throw new Error('qpdf rejected candidate output'); });
		expect(result.outcome).toBe('failed');
		expect(result.manifest).toBe(prior);
		expect(result.manifest.current[priorPlan.workload.id]).toBe(benchmarkPlanKey(priorPlan));
		expect(result.attempt.candidateVersion).toBe('0.11.6');
		expect(result.attempt.currentVersion).toBe('0.11.5');
		expect(result.attempt.reason).toBe('qpdf rejected candidate output');
	});

	test('manifest validation rejects a dangling current pointer or a plan key that was altered', () => {
		const currentPlan = plan();
		const manifest = createVerifiedManifest(null, currentPlan, record());
		expect(parseBenchmarkManifest(JSON.stringify(manifest))).toEqual(manifest);
		expect(() => parseBenchmarkManifest(JSON.stringify({ ...manifest, current: { [currentPlan.workload.id]: digest('f') } }))).toThrow('does not name a retained');
		const recordWithBadPlan = { ...manifest.records[0]!, plan: plan('0.11.6') };
		expect(() => parseBenchmarkManifest(JSON.stringify({ ...manifest, records: [recordWithBadPlan] }))).toThrow('invalid or duplicate');
	});

	test('retention keeps only the configured newest records while dropping stale pointers', () => {
		let manifest = EMPTY_BENCHMARK_MANIFEST;
		for (let index = 1; index <= 3; index += 1) {
			const version = `0.11.${index + 4}`;
			manifest = createVerifiedManifest(manifest, plan(version), record(`2026-12-${14 + index}T00:00:00.000Z`), new Date(`2026-12-${14 + index}T00:00:00.000Z`), 2);
		}
		expect(manifest.records).toHaveLength(2);
		expect(manifest.current['merge-10-ordered-memory']).toBe(manifest.records[0]?.key);
	});
});

import { listRunEvidenceFiles, verifyBenchmarkArtifact, verifyRunSummary } from '../../../../libs/benchmark-contract/artifacts/verify.service.ts';

function summaryFor(planValue: BenchmarkPlan) {
	const rawOracle = { oracle: 'qpdf', status: 'validated' };
	const oracle = { ...rawOracle, passed: true, receiptWriteError: null,
		receiptDigest: evidenceDigest({ ...rawOracle, receiptWriteError: null }) };
	const workloadId = planValue.workload.id;
	const sample = { wallMs: 1, cpuMs: 2, peakProcessTreeBytes: 3, scratchBytes: null, outputBytes: 4, outputDigest: digest('4') };
	const observations = () => Array.from({ length: 3 }, (_, index) => ({
		sample: { ...sample, pair: index + 1 }, oracleReceiptDigest: oracle.receiptDigest,
	}));
	return {
		schemaVersion: 1, runId: '01234567-89ab-cdef-0123-456789abcdef',
		workload: { id: workloadId, version: planValue.workload.version },
		identity: { workloadDigest: planValue.workload.digest, semanticsDigest: planValue.workload.semanticsDigest, inputDigest: digest('8') },
		toolbox: { imageId: planValue.toolbox.imageId, buildEvidence: { dockerfileSha256: planValue.toolbox.dockerfileSha256 } },
		participants: {
			yampdf: { package: { version: planValue.participants[0]!.version, sha256: planValue.participants[0]!.sha256, integrity: planValue.participants[0]!.integrity }, evidence: { result: { status: 'measured', failedAttempts: 0, observations: observations() } } },
			'pdf-lib': { comparator: { packages: planValue.packageClosure.map((pkg) => ({ name: pkg.name, version: pkg.version, filename: pkg.filename, sha256: pkg.sha256, integrity: pkg.integrity })) }, evidence: { result: { status: 'measured', failedAttempts: 0, observations: observations() } } },
		},
		attempts: Array.from({ length: 6 }, (_, index) => {
			const participant = planValue.participants[index % 2]!;
			return { participant: participant.id, workloadId, pair: Math.floor(index / 2) + 1, order: index + 1,
				wallMs: sample.wallMs, exitCode: 0, timedOut: false, valid: true, outputDigest: sample.outputDigest, outputBytes: sample.outputBytes,
				sampler: { participant: participant.id, version: participant.version, wallMs: sample.wallMs, processTreeCpuMs: sample.cpuMs, peakProcessTreeBytes: sample.peakProcessTreeBytes, outputBytes: sample.outputBytes },
				containerCleanup: { ok: true }, oracle: { ...oracle }, pairOracle: null };
		}),
		oracles: { independent: true, checked: 6 },
	};
}

function rawFor(summary: ReturnType<typeof summaryFor>): Map<string, unknown> {
	const result = new Map<string, unknown>();
	for (const attempt of summary.attempts) {
		const name = `${attempt.workloadId}-${attempt.participant}-${String(attempt.pair).padStart(2, '0')}`;
		result.set(`attempts/${String(attempt.order).padStart(2, '0')}-${name}.json`, structuredClone(attempt));
		result.set(`oracles/${name}.qpdf.json`, { oracle: attempt.oracle.oracle, status: attempt.oracle.status });
	}
	return result;
}

describe('offline benchmark artifact verification', () => {
	test('accepts only a complete measured run with matching package, workload, toolbox, and qpdf identities', () => {
		const planValue = plan();
		expect(() => verifyRunSummary(summaryFor(planValue), planValue)).not.toThrow();
	});

	test('rejects a failed qpdf result, changed package digest, or incomplete sample set', () => {
		const planValue = plan();
		const badOracle = summaryFor(planValue) as ReturnType<typeof summaryFor>;
		badOracle.attempts[5]!.oracle.status = 'invalid-output';
		expect(() => verifyRunSummary(badOracle, planValue)).toThrow('independent qpdf oracle');
		const badPackage = summaryFor(planValue) as ReturnType<typeof summaryFor>;
		badPackage.participants.yampdf.package.sha256 = digest('f');
		expect(() => verifyRunSummary(badPackage, planValue)).toThrow('complete measured result');
		const incomplete = summaryFor(planValue) as ReturnType<typeof summaryFor>;
		incomplete.attempts.pop();
		expect(() => verifyRunSummary(incomplete, planValue)).toThrow('Every paired invocation');
	});
});


describe('retained benchmark artifact digests', () => {
	test('rejects repeated, fabricated, absent, or discordant paired measurement receipts', () => {
		const planValue = plan();
		const summary = summaryFor(planValue);
		const raw = rawFor(summary);
		expect(() => verifyRunSummary(summary, planValue, raw)).not.toThrow();
		const duplicate = structuredClone(summary);
		duplicate.attempts[2]!.pair = duplicate.attempts[0]!.pair;
		expect(() => verifyRunSummary(duplicate, planValue)).toThrow('duplicate invocation');
		const fabricated = structuredClone(summary);
		fabricated.participants.yampdf.evidence.result.observations[0]!.sample.wallMs = 100;
		expect(() => verifyRunSummary(fabricated, planValue, raw)).toThrow('differs from its invocation or oracle');
		const attemptPath = `attempts/01-${planValue.workload.id}-yampdf-01.json`;
		const oraclePath = `oracles/${planValue.workload.id}-yampdf-01.qpdf.json`;
		expect(() => verifyRunSummary(summary, planValue, new Map(raw).set(attemptPath, { ...summary.attempts[0], outputBytes: 12 }))).toThrow('differs from its raw receipt');
		expect(() => verifyRunSummary(summary, planValue, new Map(raw).set(oraclePath, { oracle: 'qpdf', status: 'invalid-output' }))).toThrow('differs from its independent raw receipt');
		raw.delete(attemptPath);
		expect(() => verifyRunSummary(summary, planValue, raw)).toThrow('differs from its raw receipt');
	});

	test('verifies a complete artifact and rejects raw changes even when the file digests are updated', async () => {
		const directory = await mkdtemp(join(tmpdir(), 'yampdf-benchmark-artifact-'));
		try {
			const planValue = plan();
			const summary = summaryFor(planValue);
			const runDirectory = join(directory, 'runs', summary.runId);
			const prefix = `runs/${summary.runId}/`;
			const raw = rawFor(summary);
			for (const [path, value] of [['summary.json', summary] as const, ...raw]) {
				const filename = join(runDirectory, path);
				await mkdir(dirname(filename), { recursive: true });
				await writeFile(filename, `${JSON.stringify(value)}\n`);
			}
			const writeManifest = async () => {
				const files = (await listRunEvidenceFiles(runDirectory)).map((file) => ({ ...file, path: prefix + file.path }));
				const manifest = createVerifiedManifest(null, planValue, {
					createdAt: '2026-12-15T00:00:00.000Z', runId: summary.runId,
					summary: files.find((file) => file.path === `${prefix}summary.json`)!, files,
				});
				await writeFile(join(directory, 'manifest.json'), JSON.stringify(manifest));
			};
			await writeManifest();
			expect((await verifyBenchmarkArtifact(directory, 'smoke')).records).toHaveLength(1);
			const attemptPath = [...raw.keys()].find((path) => path.startsWith('attempts/'))!;
			await writeFile(join(runDirectory, attemptPath), '{}');
			await expect(verifyBenchmarkArtifact(directory, 'smoke')).rejects.toThrow('raw receipt failed its size');
			await writeManifest();
			await expect(verifyBenchmarkArtifact(directory, 'smoke')).rejects.toThrow('differs from its raw receipt');
		} finally {
			await rm(directory, { recursive: true, force: true });
		}
	});
});


describe('stale benchmark status markers', () => {
	test('links an awaiting-version marker to the exact last-good manifest without advancing it', () => {
		const currentPlan = plan('0.11.5');
		const manifest = createVerifiedManifest(null, currentPlan, record());
		const marker = {
			attempt: { schemaVersion: 1, attemptedAt: '2026-12-15T00:00:00.000Z', profile: 'smoke', workloadId: currentPlan.workload.id,
				planKey: benchmarkPlanKey(plan('0.11.6')), status: 'awaiting-verification', reason: 'release ledger has not adopted latest yet',
				candidateVersion: '0.11.6', currentVersion: '0.11.5' },
			lastGoodManifestSha256: manifestDigest(manifest),
		};
		expect(verifyAttemptEnvelope(marker, manifest).status).toBe('awaiting-verification');
		expect(() => verifyAttemptEnvelope({ ...marker, lastGoodManifestSha256: digest('f') }, manifest)).toThrow('not linked');
	});
});
