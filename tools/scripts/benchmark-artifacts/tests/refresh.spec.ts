import { describe, expect, test } from 'bun:test';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

import { verifyBenchmarkArtifact, verifyRunSummary } from '../../../../libs/benchmark-contract/artifacts/verify.service.ts';

function summaryFor(planValue: BenchmarkPlan) {
	return {
		schemaVersion: 1, runId: '01234567-89ab-cdef-0123-456789abcdef',
		workload: { id: planValue.workload.id, version: planValue.workload.version },
		identity: { workloadDigest: planValue.workload.digest, semanticsDigest: planValue.workload.semanticsDigest, inputDigest: digest('8') },
		toolbox: { imageId: planValue.toolbox.imageId, buildEvidence: { dockerfileSha256: planValue.toolbox.dockerfileSha256 } },
		participants: {
			yampdf: { package: { version: planValue.participants[0]!.version, sha256: planValue.participants[0]!.sha256, integrity: planValue.participants[0]!.integrity }, evidence: { result: { status: 'measured', failedAttempts: 0 } } },
			'pdf-lib': { comparator: { packages: planValue.packageClosure.map((pkg) => ({ name: pkg.name, version: pkg.version, filename: pkg.filename, sha256: pkg.sha256, integrity: pkg.integrity })) }, evidence: { result: { status: 'measured', failedAttempts: 0 } } },
		},
		attempts: Array.from({ length: 6 }, (_, index) => ({
			participant: index % 2 ? 'yampdf' : 'pdf-lib', exitCode: 0, timedOut: false,
			containerCleanup: { ok: true }, oracle: { status: 'validated' }, pairOracle: { status: 'validated' },
		})),
		oracles: { independent: true, checked: 6 },
	};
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
	test('verifies a self-contained summary and fails closed if a retained raw receipt changes', async () => {
		const directory = await mkdtemp(join(tmpdir(), 'yampdf-benchmark-artifact-'));
		try {
			const planValue = plan();
			const runId = '01234567-89ab-cdef-0123-456789abcdef';
			const summaryPath = join(directory, 'runs', runId, 'summary.json');
			const summaryValue = summaryFor(planValue);
			const bytes = Buffer.from(`${JSON.stringify(summaryValue)}\n`);
			await mkdir(join(directory, 'runs', runId), { recursive: true });
			await writeFile(summaryPath, bytes);
			const summaryReceipt = { path: `runs/${runId}/summary.json`, bytes: bytes.byteLength, sha256: sha256(bytes) };
			const manifest = createVerifiedManifest(null, planValue, {
				createdAt: '2026-12-15T00:00:00.000Z', runId, summary: summaryReceipt, files: [summaryReceipt],
			});
			await writeFile(join(directory, 'manifest.json'), JSON.stringify(manifest));
			expect((await verifyBenchmarkArtifact(directory, 'smoke')).records).toHaveLength(1);
			await writeFile(summaryPath, `${JSON.stringify({ ...summaryValue, runId: 'fedcba98-7654-3210-fedc-ba9876543210' })}\n`);
			await expect(verifyBenchmarkArtifact(directory, 'smoke')).rejects.toThrow('raw receipt failed its digest');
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
