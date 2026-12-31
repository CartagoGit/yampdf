import { describe, expect, test } from 'bun:test';
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { evidenceDigest } from '../../../../libs/benchmark-contract/corpus.service.ts';
import type { BenchmarkPlan, Sha256, VerifiedBenchmarkRecord } from '../../../../libs/benchmark-contract/artifacts/benchmark-artifacts.model.ts';
import { EMPTY_BENCHMARK_MANIFEST } from '../../../../libs/benchmark-contract/artifacts/benchmark-artifacts.model.ts';
import { benchmarkComparisonSlotKey, benchmarkPlanKey, createVerifiedManifest, manifestDigest, parseBenchmarkManifest, refreshPlan, sha256, verifyAttemptEnvelope } from '../../../../libs/benchmark-contract/artifacts/refresh.service.ts';
import { parseVerifyArgs } from '../verify.script.ts';
import { resolveCertifiedPythonInputs, verifyPublicPhpSource } from '../provenance.service.ts';
import { mergeRefreshWorkloads, parseArgs, refreshPlanSet, updateLaneIndex } from '../refresh.script.ts';

const digest = (char: string): Sha256 => `sha256:${char.repeat(64)}` as Sha256;

describe('offline verifier arguments', () => {
	test('the acceptance command selects the documented local artifact by default', () => {
		expect(parseVerifyArgs(['--profile=smoke'])).toEqual({
			profile: 'smoke', artifact: join(import.meta.dir, '../../../..', '.cache/yampdf/benchmark-refresh-local'), attempt: null, lastGoodArtifact: null,
		});
	});
});

describe('public Composer refresh', () => {
	test('accepts only pinned PHP merge inputs and a matching public source', () => {
		const args = ['--profile=smoke', '--output=/tmp/php-refresh', '--language=php'];
		expect(parseArgs(args).language).toBe('php');
		expect(mergeRefreshWorkloads('php').map(({ id }) => id)).toEqual(['merge-10-ordered-memory', 'merge-2-ordered-memory', 'merge-64-ordered-memory']);
		expect(() => parseArgs([...args, '--worker=/tmp/override'])).toThrow('require --language=python');
		const commit = 'a'.repeat(40);
		const version = '0.17.1';
		const php = {
			kind: 'verified-composer-p2-publication', registry: 'packagist', package: 'yampdf/yampdf', version,
			componentTag: 'php/v0.17.1', composerTag: version, commit, workerRevision: 'b'.repeat(40),
			workerReleaseTag: 'v0.58.0', coreVersion: '0.19.0', publicDefaultConsumer: { version, commit, sha256: 'c'.repeat(64) },
		};
		const ledger = { publicationReceipts: { php }, published: { php: version }, components: { php: { publishedVersion: version } } };
		const source = { type: 'git', url: 'https://github.com/CartagoGit/yampdf.git', reference: commit };
		const metadata = { packages: { 'yampdf/yampdf': [{ name: 'yampdf/yampdf', version, source }] } };
		expect(verifyPublicPhpSource(ledger, metadata)).toMatchObject({ version, commit, workerRevision: php.workerRevision });
		source.reference = php.workerRevision;
		expect(() => verifyPublicPhpSource(ledger, metadata)).toThrow('Packagist');
		source.reference = commit;
		php.publicDefaultConsumer.commit = php.workerRevision;
		expect(() => verifyPublicPhpSource(ledger, metadata)).toThrow('Packagist');
	});
});

describe('public Java refresh', () => {
	test('selects all registered cold memory merges and accepts no local package overrides', () => {
		const args = ['--profile=smoke', '--output=/tmp/java-refresh', '--language=java'];
		expect(parseArgs(args).language).toBe('java');
		expect(mergeRefreshWorkloads('java').map(({ id }) => id)).toEqual(['merge-10-ordered-memory', 'merge-2-ordered-memory', 'merge-64-ordered-memory']);
		expect(() => parseArgs([...args, '--worker=/tmp/override'])).toThrow('require --language=python');
	});
});

describe('hosted Python refresh arguments', () => {
	test('requires the exact selected project release tag with local candidate inputs', () => {
		const base = ['--profile=smoke', '--output=/tmp/python-refresh', '--language=python', '--wheel=/tmp/yampdf.whl',
			'--wheel-receipt=/tmp/receipt.json', '--worker=/tmp/yampdf-worker', '--worker-manifest=/tmp/worker-assets.json'];
		expect(() => parseArgs(base)).toThrow('--worker-tag');
		expect(parseArgs([...base, '--worker-tag=v0.22.0']).workerTag).toBe('v0.22.0');
		expect(() => parseArgs(['--profile=smoke', '--output=/tmp/js-refresh', '--language=javascript', '--worker-tag=v0.22.0'])).toThrow('require --language=python');
	});
});

describe('offline Python artifact admission', () => {
	test('admits only matching receipt, wheel bytes, and exact target worker bytes', async () => {
		const root = await mkdtemp(join(tmpdir(), 'benchmark-python-admission-'));
		try {
			const wheel = join(root, 'yampdf-0.11.2-py3-none-any.whl');
			const receiptPath = join(root, 'receipt.json');
			const worker = join(root, 'yampdf-worker-linux-x64-glibc');
			const manifestPath = join(root, 'worker-assets.json');
			const wheelBytes = Buffer.from('synthetic-package-bytes');
			const workerBytes = Buffer.from('synthetic-certified-worker-bytes');
			await Promise.all([writeFile(wheel, wheelBytes), writeFile(worker, workerBytes)]);
			const wheelDigest = sha256(wheelBytes).slice('sha256:'.length);
			const workerDigest = sha256(workerBytes).slice('sha256:'.length);
			await writeFile(receiptPath, JSON.stringify({ schemaVersion: 1, component: 'python', commit: 'a'.repeat(40), version: '0.11.2', artifacts: [{ file: 'yampdf-0.11.2-py3-none-any.whl', bytes: wheelBytes.byteLength, sha256: wheelDigest }], consumers: [{ platform: 'linux-x64-glibc', archives: [wheelDigest] }] }));
			await writeFile(manifestPath, JSON.stringify({ schemaVersion: 1, releaseTag: 'v0.22.0', revision: 'a'.repeat(40), coreVersion: '0.10.2', assets: [{ target: 'linux-x64-glibc', filename: 'yampdf-worker-linux-x64-glibc', bytes: workerBytes.byteLength, sha256: workerDigest }] }));
			const admitted = await resolveCertifiedPythonInputs(wheel, receiptPath, worker, manifestPath, 'v0.22.0');
			expect(admitted.packageIdentity).toMatchObject({ id: 'yampdf', language: 'python', version: '0.11.2', source: 'certified-candidate', sha256: `sha256:${wheelDigest}` });
			expect(admitted.comparatorIdentity).toMatchObject({ id: 'pypdf', language: 'python', version: '7.3.1', source: 'public-release', sha256: 'sha256:2068a8b29c28e498eb1c1fe531c53ef8f9be323252cb42fb9b3d1d3190ea91c3' });
			await expect(resolveCertifiedPythonInputs(wheel, receiptPath, worker, manifestPath, 'v0.23.0')).rejects.toThrow('selected release tag');
			const alias = join(root, 'wheel-alias.whl');
			await symlink(wheel, alias);
			await expect(resolveCertifiedPythonInputs(alias, receiptPath, worker, manifestPath, 'v0.22.0')).rejects.toThrow('regular files without symlink paths');
		} finally { await rm(root, { recursive: true, force: true }); }
	});
});

describe('independent benchmark lane status', () => {
	test('records an unavailable refresh without replacing the exact prior lane receipt', async () => {
		const root = await mkdtemp(join(tmpdir(), 'benchmark-lane-status-'));
		try {
			const prior = { language: 'python' as const, receipt: { attemptSha256: digest('a'), manifestSha256: digest('b') } };
			await writeFile(join(root, 'lane-status.json'), JSON.stringify({ schemaVersion: 1, lanes: [prior] }));
			await updateLaneIndex(root, { language: 'python', unavailable: { status: 'awaiting-verification', attemptedAt: '2026-12-14T00:00:00.000Z',
				candidateVersion: '0.11.7', currentVersion: '0.11.2', reason: 'Exact candidate staging has expired.' } });
			const updated = JSON.parse(await readFile(join(root, 'lane-status.json'), 'utf8')) as { lanes: unknown[] };
			expect(updated.lanes).toEqual([{ language: 'python', receipt: prior.receipt, unavailable: { status: 'awaiting-verification',
				attemptedAt: '2026-12-14T00:00:00.000Z', candidateVersion: '0.11.7', currentVersion: '0.11.2', reason: 'Exact candidate staging has expired.' } }]);
		} finally { await rm(root, { force: true, recursive: true }); }
	});
});

function plan(version = '0.11.5'): BenchmarkPlan {
	return {
		schemaVersion: 2,
		environment: 'hosted',
		profile: 'smoke',
		workload: { id: 'merge-10-ordered-memory', version: 1, digest: digest('1'), semanticsDigest: digest('2') },
		inputDigest: digest('8'),
		participants: [
			{ id: 'yampdf', language: 'javascript', version, artifact: `yampdf-${version}.tgz`, sha256: digest(version.endsWith('6') ? '6' : '5'), source: 'public-registry' },
			{ id: 'pdf-lib', language: 'javascript', version: '1.17.1', artifact: 'pdf-lib-1.17.1.tgz', sha256: digest('a'), source: 'public-registry' },
		],
		packageClosure: [{ name: 'pdf-lib', version: '1.17.1', filename: 'pdf-lib-1.17.1.tgz', sha256: digest('a'), integrity: 'sha512-test' }],
		toolbox: { imageId: digest('b'), dockerfileSha256: digest('c'), platform: 'linux-x64' },
		runnerDigest: digest('d'),
	};
}

function pythonPlan(version = '0.11.2', workloadId = 'merge-10-ordered-memory'): BenchmarkPlan {
	const base = plan(version);
	return {
		...base,
		workload: { id: workloadId, version: 1, digest: digest(workloadId === 'merge-10-ordered-memory' ? '1' : '2'), semanticsDigest: digest(workloadId === 'merge-10-ordered-memory' ? '3' : '4') },
		participants: [
			{ id: 'yampdf', language: 'python', version, artifact: `yampdf-${version}-py3-none-any.whl`, sha256: digest('8'), source: 'certified-candidate' },
			{ id: 'pypdf', language: 'python', version: '7.3.1', artifact: 'pypdf-7.3.1-py3-none-any.whl', sha256: digest('9'), source: 'public-release' },
		],
		packageClosure: [{ name: 'pypdf', version: '7.3.1', filename: 'pypdf-7.3.1-py3-none-any.whl', sha256: digest('9'), integrity: 'sha256:package-lock' }],
	};
}

function record(createdAt = '2026-12-14T00:00:00.000Z'): Omit<VerifiedBenchmarkRecord, 'key' | 'plan' | 'profile' | 'workloadId'> {
	return {
		createdAt, runId: '01234567-89ab-cdef-0123-456789abcdef',
		summary: { path: 'runs/01234567/summary.json', bytes: 42, sha256: digest('e') },
		files: [{ path: 'runs/01234567/summary.json', bytes: 42, sha256: digest('e') }],
	};
}

describe('aggregated Python workload refresh', () => {
	test('refreshes memory and file into independent slots in one verified manifest', async () => {
		const javascript = plan();
		const initial = createVerifiedManifest(null, javascript, record());
		const memory = pythonPlan();
		const file = pythonPlan('0.11.2', 'merge-10-ordered-file');
		const executed: string[] = [];
		const refreshed = await refreshPlanSet(initial, [memory, file], async (current) => {
			executed.push(current.workload.id);
			return record(`2026-12-15T00:00:0${executed.length}.000Z`);
		});
		expect(refreshed.outcome).toBe('measured');
		expect(executed).toEqual(['merge-10-ordered-memory', 'merge-10-ordered-file']);
		if (!refreshed.manifest) throw new Error('Expected the verified aggregate.');
		expect(refreshed.manifest.records).toHaveLength(3);
		for (const current of [javascript, memory, file]) {
			expect(refreshed.manifest?.current[benchmarkComparisonSlotKey(current)]).toBe(benchmarkPlanKey(current));
		}
		const aggregateAttempt = refreshed.results[0]!.attempt;
		const wrapper = { attempt: aggregateAttempt, lastGoodManifestSha256: manifestDigest(refreshed.manifest),
			workloadAttempts: refreshed.results.map(({ attempt }) => ({ attempt, retained: true })) };
		expect(verifyAttemptEnvelope(wrapper, refreshed.manifest)).toEqual(aggregateAttempt);
	});

	test('idempotent aggregate skips both runners while retaining each current slot', async () => {
		const memory = pythonPlan();
		const file = pythonPlan('0.11.2', 'merge-10-ordered-file');
		const initial = createVerifiedManifest(createVerifiedManifest(null, plan(), record()), memory, record());
		const withFile = createVerifiedManifest(initial, file, record('2026-12-15T00:00:00.000Z'));
		let executions = 0;
		const refreshed = await refreshPlanSet(withFile, [memory, file], async () => { executions += 1; return record(); });
		expect(refreshed.outcome).toBe('unchanged');
		expect(executions).toBe(0);
		expect(refreshed.results.map(({ attempt }) => attempt.status)).toEqual(['unchanged', 'unchanged']);
		expect(refreshed.manifest).toBe(withFile);
	});

	test('one workload failure rolls back the aggregate and preserves every prior slot', async () => {
		const javascript = plan();
		const memory = pythonPlan();
		const file = pythonPlan('0.11.2', 'merge-10-ordered-file');
		const initial = createVerifiedManifest(createVerifiedManifest(null, javascript, record()), memory, record());
		const withFile = createVerifiedManifest(initial, file, record('2026-12-15T00:00:00.000Z'));
		const changedMemory = pythonPlan('0.11.3');
		const changedFile = pythonPlan('0.11.3', 'merge-10-ordered-file');
		const refreshed = await refreshPlanSet(withFile, [changedMemory, changedFile], async (current) => {
			if (current.workload.id === 'merge-10-ordered-file') throw new Error('file oracle rejected output');
			return record('2026-12-16T00:00:00.000Z');
		});
		expect(refreshed.outcome).toBe('failed');
		expect(refreshed.results.map(({ attempt }) => attempt.status)).toEqual(['measured', 'failed']);
		expect(refreshed.results[1]!.attempt.reason).toBe('file oracle rejected output');
		expect(refreshed.manifest).toBe(withFile);
		for (const current of [javascript, memory, file]) {
			expect(refreshed.manifest?.current[benchmarkComparisonSlotKey(current)]).toBe(benchmarkPlanKey(current));
		}
	});
});

describe('benchmark refresh and retention', () => {
	test('preserves the real hosted schema-1 digest and attempt linkage when admitting a new slot', async () => {
		const fixtures = join(import.meta.dir, 'fixtures');
		const rawManifest = await readFile(join(fixtures, 'legacy-hosted-manifest.json'), 'utf8');
		const legacy = parseBenchmarkManifest(rawManifest);
		const attempt = JSON.parse(await readFile(join(fixtures, 'legacy-hosted-attempt.json'), 'utf8')) as unknown;
		expect(legacy.schemaVersion).toBe(1);
		expect(manifestDigest(legacy)).toBe('sha256:2a2c5bdf8a14161c121371d6b4749d3e4c3c4dc08e147ed1fe245fad687ca46c');
		expect(verifyAttemptEnvelope(attempt, legacy).status).toBe('measured');
		const previous = legacy.records.find(({ key }) => legacy.current['merge-10-ordered-memory'] === key)!;
		expect(benchmarkPlanKey(previous.plan)).toBe(previous.key);

		const admitted = createVerifiedManifest(legacy, pythonPlan(), record('2026-12-15T00:00:00.000Z'));
		const legacySlot = benchmarkComparisonSlotKey(previous.plan);
		const pythonSlot = benchmarkComparisonSlotKey(pythonPlan());
		expect(admitted.schemaVersion).toBe(2);
		expect(admitted.current[legacySlot]).toBe(previous.key);
		expect(admitted.current[pythonSlot]).toBe(benchmarkPlanKey(pythonPlan()));
		expect(admitted.records.find(({ key }) => key === previous.key)?.plan).toEqual(previous.plan);
	});

	test('same-workload language and source identities keep independent current comparison slots', () => {
		const javascript = plan();
		const first = createVerifiedManifest(null, javascript, record());
		const python = pythonPlan();
		const second = createVerifiedManifest(first, python, record('2026-12-15T00:00:00.000Z'));
		const javascriptSlot = benchmarkComparisonSlotKey(javascript);
		const pythonSlot = benchmarkComparisonSlotKey(python);
		expect(javascriptSlot).not.toBe(pythonSlot);
		expect(second.current[javascriptSlot]).toBe(benchmarkPlanKey(javascript));
		expect(second.current[pythonSlot]).toBe(benchmarkPlanKey(python));
		expect(second.records).toHaveLength(2);
	});

	test('version changes advance only their comparison slot and never evict another current slot', () => {
		const javascript = plan();
		const python = pythonPlan();
		const first = createVerifiedManifest(null, javascript, record());
		const withPython = createVerifiedManifest(first, python, record('2026-12-15T00:00:00.000Z'), new Date('2026-12-15T00:00:00Z'), 1);
		const nextJavascript = plan('0.11.6');
		const refreshed = createVerifiedManifest(withPython, nextJavascript, record('2026-12-16T00:00:00.000Z'), new Date('2026-12-16T00:00:00Z'), 1);
		expect(refreshed.current[benchmarkComparisonSlotKey(nextJavascript)]).toBe(benchmarkPlanKey(nextJavascript));
		expect(refreshed.current[benchmarkComparisonSlotKey(python)]).toBe(benchmarkPlanKey(python));
		expect(refreshed.records).toHaveLength(2);
	});

	test('a changed admitted participant version invokes execution and promotes only its verified record', async () => {
		const priorPlan = plan('0.11.5');
		const priorManifest = createVerifiedManifest(null, priorPlan, record(), new Date('2026-12-14T00:00:00Z'));
		const nextPlan = plan('0.11.6');
		let executions = 0;
		const result = await refreshPlan(priorManifest, nextPlan, async () => { executions += 1; return record('2026-12-15T00:00:00.000Z'); }, new Date('2026-12-15T00:00:00Z'));
		expect(executions).toBe(1);
		expect(result.outcome).toBe('measured');
		expect(result.manifest.current[benchmarkComparisonSlotKey(nextPlan)]).toBe(benchmarkPlanKey(nextPlan));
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
		expect(result.manifest.current[benchmarkComparisonSlotKey(priorPlan)]).toBe(benchmarkPlanKey(priorPlan));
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
		expect(manifest.current[benchmarkComparisonSlotKey(plan('0.11.6'))]).toBe(manifest.records[0]?.key);
	});
});

import { listRunEvidenceFiles, verifyBenchmarkArtifact, verifyRunSummary } from '../../../../libs/benchmark-contract/artifacts/verify.service.ts';
import { BENCHMARK_WORKLOADS } from '../../../../libs/benchmark-contract/workload.registry.ts';

function summaryFor(planValue: BenchmarkPlan) {
	const rawOracle = { oracle: 'qpdf', status: 'validated' };
	const oracle = { ...rawOracle, passed: true, receiptWriteError: null,
		receiptDigest: evidenceDigest({ ...rawOracle, receiptWriteError: null }) };
	const workloadId = planValue.workload.id;
	const registeredWorkload = BENCHMARK_WORKLOADS.find(({ id, version }) => id === workloadId && version === planValue.workload.version);
	if (!registeredWorkload) throw new Error(`Unknown test workload: ${workloadId}`);
	const sample = { wallMs: 1, cpuMs: 2, peakProcessTreeBytes: 3, scratchBytes: null, outputBytes: 4, outputDigest: digest('4') };
	const observations = () => Array.from({ length: 3 }, (_, index) => ({
		sample: { ...sample, pair: index + 1 }, oracleReceiptDigest: oracle.receiptDigest,
	}));
	return {
		schemaVersion: 1, runId: '01234567-89ab-cdef-0123-456789abcdef',
		workload: { id: workloadId, version: planValue.workload.version, profile: structuredClone(registeredWorkload.profile),
			corpus: structuredClone(registeredWorkload.corpus) },
		identity: { workloadDigest: planValue.workload.digest, semanticsDigest: planValue.workload.semanticsDigest, inputDigest: planValue.inputDigest,
			environment: { platform: 'linux 6.8', architecture: 'x64', cpu: 'synthetic fixture', logicalCpus: 4, memoryBytes: 1024, resourcePolicyDigest: digest('c') } },
		toolbox: { imageId: planValue.toolbox.imageId, buildEvidence: { dockerfileSha256: planValue.toolbox.dockerfileSha256 } },
		participants: {
			[planValue.participants[0]!.id]: { package: { version: planValue.participants[0]!.version, sha256: planValue.participants[0]!.sha256, integrity: planValue.participants[0]!.integrity }, evidence: { identity: { profile: structuredClone(registeredWorkload.profile) }, participant: { language: planValue.participants[0]!.language, source: planValue.participants[0]!.source === 'certified-candidate' ? 'unreleased-candidate' : 'public-release' }, result: { status: 'measured', failedAttempts: 0, observations: observations() } } },
			[planValue.participants[1]!.id]: planValue.participants[1]!.id === 'pdf-lib'
				? { comparator: { packages: planValue.packageClosure.map((pkg) => ({ name: pkg.name, version: pkg.version, filename: pkg.filename, sha256: pkg.sha256, integrity: pkg.integrity })) }, evidence: { identity: { profile: structuredClone(registeredWorkload.profile) }, participant: { language: planValue.participants[1]!.language, source: planValue.participants[1]!.source === 'certified-candidate' ? 'unreleased-candidate' : 'public-release' }, result: { status: 'measured', failedAttempts: 0, observations: observations() } } }
				: { package: { version: planValue.participants[1]!.version, wheelSha256: planValue.participants[1]!.sha256.slice('sha256:'.length) }, evidence: { identity: { profile: structuredClone(registeredWorkload.profile) }, participant: { language: planValue.participants[1]!.language, source: planValue.participants[1]!.source === 'certified-candidate' ? 'unreleased-candidate' : 'public-release' }, result: { status: 'measured', failedAttempts: 0, observations: observations() } } },
		},
		attempts: Array.from({ length: 6 }, (_, index) => {
			const participant = planValue.participants[index % 2]!;
			return { participant: participant.id, workloadId, pair: Math.floor(index / 2) + 1, order: index + 1,
				wallMs: sample.wallMs, exitCode: 0, timedOut: false, valid: true, outputDigest: sample.outputDigest, outputBytes: sample.outputBytes,
				sampler: { participant: participant.id, version: participant.version, wallMs: sample.wallMs, processTreeCpuMs: sample.cpuMs, peakProcessTreeBytes: sample.peakProcessTreeBytes, outputBytes: sample.outputBytes },
				containerCleanup: { ok: true }, oracle: { ...oracle }, pairOracle: null };
		}),
		oracles: { independent: true, checked: 6, expectedPageCount: registeredWorkload.semantics.outputPageCount },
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

	test('rejects the legacy string profile even when all other run evidence is valid', () => {
		const planValue = plan();
		const malformed = summaryFor(planValue);
		malformed.workload.profile = 'smoke' as unknown as typeof malformed.workload.profile;
		expect(() => verifyRunSummary(malformed, planValue)).toThrow('workload profile is missing or differs');
	});

	test('rejects a participant profile mismatch when the root workload profile is valid', () => {
		const planValue = plan();
		const malformed = summaryFor(planValue);
		const participant = malformed.participants.yampdf!;
		participant.evidence.identity.profile = 'smoke' as unknown as typeof participant.evidence.identity.profile;
		expect(() => verifyRunSummary(malformed, planValue)).toThrow('participant yampdf workload profile is missing or differs');
	});

	test('admits a measured Python wheel and pypdf pair only with matching language and source receipts', () => {
		const planValue = pythonPlan();
		const measured = summaryFor(planValue);
		expect(() => verifyRunSummary(measured, planValue)).not.toThrow();
		const relabelled = summaryFor(planValue);
		relabelled.participants.pypdf!.evidence.participant.language = 'javascript';
		expect(() => verifyRunSummary(relabelled, planValue)).toThrow('complete measured result for pypdf');
		const substituted = summaryFor(planValue);
		substituted.participants.pypdf!.package!.wheelSha256 = digest('f');
		expect(() => verifyRunSummary(substituted, planValue)).toThrow('complete measured result for pypdf');
	});

	test('rejects a failed qpdf result, changed package digest, or incomplete sample set', () => {
		const planValue = plan();
		const badOracle = summaryFor(planValue) as ReturnType<typeof summaryFor>;
		badOracle.attempts[5]!.oracle.status = 'invalid-output';
		expect(() => verifyRunSummary(badOracle, planValue)).toThrow('independent qpdf oracle');
		const badPackage = summaryFor(planValue) as ReturnType<typeof summaryFor>;
		badPackage.participants.yampdf!.package!.sha256 = digest('f');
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
	fabricated.participants.yampdf!.evidence.result.observations[0]!.sample.wallMs = 100;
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

test('the public npm lane shares the Python memory corpus without admitting file or warm runs', () => {
	const js = mergeRefreshWorkloads('javascript');
	expect(js.map(({ corpus }) => corpus.sourceCount).sort((a, b) => a - b)).toEqual([2, 10, 64]);
	expect(js.every(({ profile }) => profile.boundary === 'cold-process')).toBe(true);
	expect(js).toEqual(mergeRefreshWorkloads('python').filter(({ profile }) => profile.input === 'memory'));
});

test('PHP receipts bind the Composer source, worker, and both comparator archives', () => {
	const commit = 'a'.repeat(40);
	const pins = ['fpdi', 'fpdf'].map((name, i) => ({
		name: 'setasign/' + name, version: i ? '1.9.0' : '2.6.11', filename: name + '.zip',
		sha256: String(i).repeat(64), sourceCommit: String(i).repeat(40),
	}));
	const worker = { version: '0.19.0', releaseTag: 'v0.58.0', revision: 'b'.repeat(40), sha256: 'c'.repeat(64), bytes: 42 };
	const filename = 'yampdf-worker-linux-x64-glibc';
	const php: BenchmarkPlan = {
		...plan(),
		participants: [
			{ id: 'yampdf', version: '0.17.1', language: 'php', artifact: 'yampdf/yampdf@' + commit, sha256: digest('d'), source: 'public-registry' },
			{ id: 'fpdi', version: '2.6.11 + FPDF 1.9.0', language: 'php', artifact: 'setasign/fpdi + setasign/fpdf',
				sha256: evidenceDigest(pins.map(({ name, version, sha256 }) => ({ name, version, sha256 }))) as Sha256, source: 'public-registry' },
		],
		packageClosure: [
			...pins.map(({ name, version, filename, sha256, sourceCommit }) => ({ name, version, filename, sha256: `sha256:${sha256}` as Sha256, integrity: sourceCommit })),
			{ name: 'yampdf-worker', version: worker.version, filename, sha256: digest('c'), integrity: worker.revision },
		],
	};
	const summary = summaryFor(php);
	Object.assign(summary, { admission: { registry: 'packagist', sourceCommit: commit } });
	for (const { id, version, sha256 } of php.participants) {
		Object.assign(summary.participants[id]!.evidence.participant, { library: id, version, packageDigest: sha256 });
	}
	Object.assign(summary.participants.yampdf!.package!, { commit });
	Object.assign(summary.participants.yampdf!, { worker, workerManifest: {
		coreVersion: worker.version, releaseTag: worker.releaseTag, revision: worker.revision,
		assets: [{ target: 'linux-x64-glibc', filename, bytes: worker.bytes, sha256: worker.sha256 }],
	} });
	Object.assign(summary.participants.fpdi!, { comparator: { packages: pins } });
	expect(() => verifyRunSummary(summary, php)).not.toThrow();
	for (const change of [{ workload: { ...summary.workload, corpus: { ...summary.workload.corpus, sourceCount: 2 } } },
		{ oracles: { ...summary.oracles, expectedPageCount: 64 } }]) {
		expect(() => verifyRunSummary({ ...summary, ...change }, php)).toThrow('Merge source or page count');
	}
	// A receipt and its sample digest can agree with each other while describing a different corpus.
	const crossed = structuredClone(summary);
	const first = crossed.attempts[0]!;
	const rawOracle = {
		oracle: 'qpdf', status: 'validated', evidence: { passed: true },
		json: { exitCode: 0, cleanup: { ok: true }, stdout: JSON.stringify({ pages: [], qpdf: [{}, {}] }), extractedText: '' },
	};
	const receiptDigest = evidenceDigest({ ...rawOracle, receiptWriteError: null });
	Object.assign(first.oracle, rawOracle, { receiptDigest });
	crossed.participants[first.participant]!.evidence.result.observations[0]!.oracleReceiptDigest = receiptDigest;
	const raw = rawFor(crossed);
	raw.set(`oracles/${first.workloadId}-${first.participant}-01.qpdf.json`, rawOracle);
	expect(() => verifyRunSummary(crossed, php, raw)).toThrow('Raw merge pages differ');
	worker.revision = commit;
	expect(() => verifyRunSummary(summary, php)).toThrow('PHP admission');
	worker.revision = 'b'.repeat(40);
	pins[1]!.sha256 = 'f'.repeat(64);
	expect(() => verifyRunSummary(summary, php)).toThrow('PHP admission');
});
