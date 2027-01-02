import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { arch, cpus, platform, release, totalmem } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { orderedMemoryMerge, type BenchmarkWorkload } from '../../../libs/benchmark-contract/workload.registry.ts';
import type { BenchmarkEvidence, BenchmarkSample } from '../../../libs/benchmark-contract/benchmark.model.ts';
import type { BenchmarkPlan, Sha256 } from '../../../libs/benchmark-contract/artifacts/benchmark-artifacts.model.ts';
import { evidenceDigest, workloadIdentity } from '../../../libs/benchmark-contract/corpus.service.ts';
import type { stagePublicJavaInputs } from '../benchmark-artifacts/provenance.service.ts';
import { cleanupWasVerified, parseToolboxImageInspection, pdfEvidenceCommand, selectWorkload, sha256, textSeparator, verifyOutputEvidence, writeInputs } from './benchmark.service.ts';

const ROOT = resolve(import.meta.dir, '../../..');
const TOOLBOX = process.env.YAMPDF_TOOLBOX_IMAGE ?? 'yampdf-toolbox';
const TIMEOUT_MS = 90_000;
const RESOURCE_POLICY = {
	network: 'none', readOnlyRootFilesystem: true, memoryBytes: 256 * 1024 * 1024,
	memorySwapBytes: 256 * 1024 * 1024, cpuCount: 1, pidsLimit: 64,
	tmpfsBytes: 32 * 1024 * 1024, nofile: 256, concurrency: 1,
} as const;
type Participant = 'yampdf' | 'pdfbox';
type ChildResult = {
	status: number | null; signal: NodeJS.Signals | null; stdout: string; stderr: string; wallMs: number;
	cleanup: { exitCode: number | null; stdout: string; stderr: string; ok: boolean }; timedOut: boolean;
};
type Attempt = {
	participant: Participant; workloadId: string; pair: number; order: number; wallMs: number; containerWallMs: number;
	exitCode: number | null; signal: string | null; timedOut: boolean; stdout: string; stderr: string;
	sampler: Record<string, unknown> | null; outputPath: string | null; outputBytes: number | null; outputDigest: string | null;
	oracle: Record<string, unknown> | null; oracleStatus: 'validated' | 'invalid-output' | 'failed' | 'timed-out' | null;
	pairOracle: null; pairOracleStatus: null; containerCleanup: ChildResult['cleanup']; valid: boolean;
};

function run(command: string, args: string[], timeout = TIMEOUT_MS, maxBuffer = 8 * 1024 * 1024) {
	const start = process.hrtime.bigint();
	const result = spawnSync(command, args, { cwd: ROOT, encoding: 'utf8', timeout, maxBuffer });
	return {
		...result,
		wallMs: Number(process.hrtime.bigint() - start) / 1_000_000,
		stdout: typeof result.stdout === 'string' ? result.stdout : '',
		stderr: typeof result.stderr === 'string' ? result.stderr : '',
	};
}

function runContainer(name: string, args: string[], timeout = TIMEOUT_MS, maxBuffer = 8 * 1024 * 1024): ChildResult {
	let result: ReturnType<typeof run> | undefined;
	let cleanup: ReturnType<typeof run> | undefined;
	try { result = run('/usr/bin/docker', args, timeout, maxBuffer); }
	finally { cleanup = run('/usr/bin/docker', ['rm', '--force', name], 10_000); }
	if (!result || !cleanup) throw new Error(`Java benchmark container ${name} has no complete cleanup receipt.`);
	const error = result.error as (Error & { code?: string }) | undefined;
	return {
		status: result.status, signal: result.signal, stdout: result.stdout, stderr: result.stderr, wallMs: result.wallMs,
		cleanup: { exitCode: cleanup.status, stdout: cleanup.stdout, stderr: cleanup.stderr, ok: cleanupWasVerified(cleanup.status, cleanup.stdout, cleanup.stderr) },
		timedOut: error?.code === 'ETIMEDOUT' || Boolean(error?.message.toLowerCase().includes('timed out')),
	};
}

function parseJson<T>(text: string, label: string): T {
	try { return JSON.parse(text) as T; } catch { throw new Error(`${label} is invalid JSON.`); }
}

function dockerRunBase(name: string, uid: number, gid: number) {
	return [
		'run', '--name', name, '--rm', '--network', 'none', '--read-only', '--memory=256m', '--memory-swap=256m', '--cpus=1',
		'--pids-limit=64', '--ulimit', 'nofile=256:256', '--user', `${uid}:${gid}`,
		'--tmpfs', '/tmp:rw,noexec,nosuid,size=32m',
	];
}

function seededOrder(): Array<{ pair: number; participants: Participant[] }> {
	let state = 0x4a415641;
	const next = () => { state = (state * 1664525 + 1013904223) >>> 0; return state; };
	return Array.from({ length: 3 }, (_, index) => ({
		pair: index + 1,
		participants: next() & 1 ? ['yampdf', 'pdfbox'] : ['pdfbox', 'yampdf'],
	}));
}

async function oracleReceipt(
	workload: BenchmarkWorkload,
	outputPath: string,
	runDir: string,
	pair: number,
	order: number,
	participant: Participant,
	imageId: string,
	qpdfVersion: string,
	runId: string,
) {
	const outputName = `${workload.id}-${participant}-${String(pair).padStart(2, '0')}`;
	const mountPath = `/output/${basename(outputPath)}`;
	const outputDir = dirname(outputPath);
	const uid = process.getuid?.() ?? 1000;
	const gid = process.getgid?.() ?? 1000;
	const checkName = `yampdf-bench-java-check-${runId}-${participant}-${pair}`;
	const check = runContainer(checkName, [
		...dockerRunBase(checkName, uid, gid), '-v', `${outputDir}:/output:ro`, imageId, 'qpdf', '--check', mountPath,
	], 20_000);
	const jsonName = `yampdf-bench-java-json-${runId}-${participant}-${pair}`;
	const json = runContainer(jsonName, [
		...dockerRunBase(jsonName, uid, gid), '-v', `${outputDir}:/output:ro`, imageId,
		'sh', '-c', pdfEvidenceCommand, 'oracle', mountPath,
	], 20_000, 8 * 1024 * 1024);
	const boundary = json.stdout.indexOf(textSeparator);
	const graph = boundary < 0 ? json.stdout : json.stdout.slice(0, boundary);
	const extractedText = boundary < 0 ? '' : json.stdout.slice(boundary + textSeparator.length);
	let semanticsPassed: boolean | null = null;
	let evidence: Record<string, unknown>;
	if (check.status === 0 && json.status === 0 && !check.timedOut && !json.timedOut) {
		try { evidence = verifyOutputEvidence(graph, extractedText, workload); semanticsPassed = evidence.passed === true; }
		catch (error) { evidence = { passed: false, reason: error instanceof Error ? error.message : String(error) }; }
	} else evidence = { passed: false, reason: 'qpdf or pdftotext did not produce a complete semantic receipt.' };
	const status = check.timedOut || json.timedOut ? 'timed-out'
		: !check.cleanup.ok || !json.cleanup.ok || check.status !== 0 || json.status !== 0 ? 'failed'
			: semanticsPassed ? 'validated' : 'invalid-output';
	const receipt = {
		oracle: 'qpdf', version: qpdfVersion, independentOf: 'all measured participant packages', status,
		check: { exitCode: check.status, signal: check.signal, stdout: check.stdout, stderr: check.stderr, cleanup: check.cleanup },
		json: { exitCode: json.status, signal: json.signal, stdout: graph, extractedText, stderr: json.stderr, cleanup: json.cleanup },
		evidence,
	};
	const path = join(runDir, 'oracles', `${outputName}.qpdf.json`);
	await writeFile(path, `${JSON.stringify(receipt, null, 2)}\n`);
	const receiptWriteError = null;
	const receiptWithWrite = { ...receipt, receiptWriteError };
	return { ...receiptWithWrite, receiptPath: path, receiptDigest: evidenceDigest(receiptWithWrite), passed: status === 'validated' };
}

async function invokeParticipant(input: {
	workload: BenchmarkWorkload;
	participant: Participant; pair: number; order: number; staged: Awaited<ReturnType<typeof stagePublicJavaInputs>>;
	inputManifestPath: string; outputDir: string; runDir: string; imageId: string; runId: string; qpdfVersion: string;
}): Promise<Attempt> {
	const { workload, participant, pair, order, staged, inputManifestPath, outputDir, runDir, imageId, runId, qpdfVersion } = input;
	const sample = `${workload.id}-${participant}-${String(pair).padStart(2, '0')}`;
	const outputPath = join(outputDir, `${sample}.pdf`);
	const scratchDir = join(runDir, 'scratch', sample);
	await mkdir(join(scratchDir, 'tmp'), { recursive: true });
	const name = `yampdf-bench-java-${runId}-${participant}-${String(pair).padStart(2, '0')}`;
	const helper = join(ROOT, 'tools/scripts/benchmark/java-participant-helper.script.java');
	const shell = 'exec java -Djava.io.tmpdir=/tmp -cp "/install/lib/*:/classes" JavaParticipantHelper "$1" "$2" "$3" "$4"';
	const args = [
		...dockerRunBase(name, process.getuid?.() ?? 1000, process.getgid?.() ?? 1000),
		'-v', `${staged.libraryDir}:/install/lib:ro`, '-v', `${runDir}/classes:/classes:ro`, '-v', `${dirname(inputManifestPath)}:/input:ro`,
		'-v', `${outputDir}:/output:rw`, '-v', `${scratchDir}:/scratch:rw`, '-v', `${staged.workerPath}:/worker/yampdf-worker:ro`,
		'-e', 'YAMPDF_WORKER=/worker/yampdf-worker', '-e', 'YAMPDF_OFFLINE=1', '-e', 'YAMPDF_WORKER_CACHE=/tmp/yampdf-worker-cache',
		imageId, 'sh', '-c', shell, 'java-benchmark', participant, '/input/manifest.json', `/output/${basename(outputPath)}`, String(workload.corpus.sourceCount),
	];
	const child = runContainer(name, args);
	let sampler: Record<string, unknown> | null = null;
	try {
		const parsed = parseJson<Record<string, unknown>>(child.stdout.trim(), `${participant} Java sampler receipt`);
		const expectedVersion = participant === 'yampdf' ? staged.version : staged.lock.version;
		if (parsed.schemaVersion !== 1 || parsed.participant !== participant || parsed.version !== expectedVersion
			|| typeof parsed.runtime !== 'string' || !parsed.runtime.startsWith('21.')) throw new Error('Java participant/runtime identity differs from the admitted package and toolbox.');
		sampler = { ...parsed, wallMs: child.wallMs };
	} catch { /* Missing sampler identity remains visible in the attempt streams. */ }
	let outputBytes: number | null = null;
	let outputDigest: string | null = null;
	try {
		const bytes = await readFile(outputPath);
		outputBytes = bytes.byteLength;
		outputDigest = sha256(bytes);
	} catch { /* Missing output is a failed participant invocation. */ }
	let oracle: Record<string, unknown> | null = null;
	let oracleStatus: Attempt['oracleStatus'] = null;
	if (child.status === 0 && outputBytes !== null && outputDigest !== null) {
		oracle = await oracleReceipt(workload, outputPath, runDir, pair, order, participant, imageId, qpdfVersion, runId);
		oracleStatus = String(oracle.status) as Attempt['oracleStatus'];
	}
	const invocation: Attempt = {
		participant, workloadId: workload.id, pair, order,
		wallMs: typeof sampler?.wallMs === 'number' ? sampler.wallMs : child.wallMs,
		containerWallMs: child.wallMs, exitCode: child.status, signal: child.signal,
		timedOut: child.timedOut, stdout: child.stdout, stderr: child.stderr, sampler,
		outputPath: outputBytes === null ? null : outputPath, outputBytes, outputDigest, oracle, oracleStatus,
		pairOracle: null, pairOracleStatus: null, containerCleanup: child.cleanup,
		valid: child.status === 0 && child.cleanup.ok && sampler !== null && oracleStatus === 'validated',
	};
	await writeFile(join(runDir, 'attempts', `${String(order).padStart(2, '0')}-${sample}.json`), `${JSON.stringify(invocation, null, 2)}\n`);
	return invocation;
}

function median(values: readonly number[]) {
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)]!;
}

function participantEvidence(
	participant: Participant,
	attempts: Attempt[],
	staged: Awaited<ReturnType<typeof stagePublicJavaInputs>>,
	plan: BenchmarkPlan,
	environment: BenchmarkEvidence['identity']['environment'],
) {
	const good = attempts.filter((attempt) => attempt.valid && typeof attempt.sampler?.wallMs === 'number' && attempt.outputDigest && attempt.outputBytes !== null);
	const invalid = attempts.find(({ oracleStatus }) => oracleStatus === 'invalid-output');
	const timedOut = attempts.some(({ timedOut, oracleStatus }) => timedOut || oracleStatus === 'timed-out');
	const failedAttempts = attempts.length - good.length;
	const identity = plan.participants.find(({ id }) => id === participant)!;
	const wall = good.map(({ sampler }) => sampler!.wallMs as number);
	const result: BenchmarkEvidence['result'] = invalid ? { status: 'invalid-output', reason: `qpdf rejected or mismatched output in pair ${invalid.pair}.`, oracleReceiptDigest: String(invalid.oracle?.receiptDigest ?? '') }
		: timedOut ? { status: 'timed-out', reason: 'A Java process or qpdf child exceeded its bounded timeout.' }
			: failedAttempts > 0 ? { status: 'failed', reason: `${failedAttempts} of ${attempts.length} Java invocations or oracle checks failed.` }
				: { status: 'measured', failedAttempts: 0, observations: good.map((attempt) => ({
					sample: { wallMs: attempt.sampler!.wallMs as number,
						cpuMs: typeof attempt.sampler!.processTreeCpuMs === 'number' ? attempt.sampler!.processTreeCpuMs : null,
						peakProcessTreeBytes: typeof attempt.sampler!.peakProcessTreeBytes === 'number' ? attempt.sampler!.peakProcessTreeBytes : null,
						scratchBytes: null, outputBytes: attempt.outputBytes!, outputDigest: `sha256:${attempt.outputDigest}`, pair: attempt.pair } satisfies BenchmarkSample,
					oracleReceiptDigest: String(attempt.oracle?.receiptDigest ?? ''),
				})) };
	const evidence: BenchmarkEvidence = {
		schemaVersion: 1,
		identity: { workloadDigest: plan.workload.digest, semanticsDigest: plan.workload.semanticsDigest, inputDigest: plan.inputDigest!, profile: selectWorkload(plan.workload.id).profile, environment },
		participant: { language: 'java', library: participant, version: identity.version,
			packageDigest: identity.sha256, runtime: String(good[0]?.sampler?.runtime ?? 'Java runtime unavailable'), engine: null, source: 'public-release' },
		result,
	};
	return {
		evidence,
		stats: { measuredSamples: good.length, failedAttempts, medianWallMs: wall.length ? median(wall) : null,
			minWallMs: wall.length ? Math.min(...wall) : null, maxWallMs: wall.length ? Math.max(...wall) : null,
			spread: 'sample min/max only; three smoke pairs are not a confidence interval', candidateSpeedup: null },
	};
}

export async function measureJavaWorkload(
	staged: Awaited<ReturnType<typeof stagePublicJavaInputs>>,
	plan: BenchmarkPlan,
	outputInput: string,
) {
	const workload = orderedMemoryMerge(plan.workload.id);
	if (!workload || plan.participants[0]?.language !== 'java' || plan.participants[1]?.id !== 'pdfbox') {
		throw new Error('Java/PDFBox lane accepts only registered cold in-memory merge plans.');
	}
	const output = resolve(outputInput);
	const runId = randomUUID();
	await mkdir(output, { recursive: true });
	await Promise.all(['inputs', 'outputs', 'scratch', 'attempts', 'oracles', 'admission', 'classes'].map((name) => mkdir(join(output, name), { recursive: true })));
	const inputProof = await writeInputs(join(output, 'inputs'), workload);
	const inputManifestPath = join(output, 'inputs/manifest.json');
	await writeFile(inputManifestPath, `${JSON.stringify(inputProof.manifest, null, 2)}\n`);
	const uid = process.getuid?.() ?? 1000;
	const gid = process.getgid?.() ?? 1000;
	const imageResult = run('/usr/bin/docker', ['image', 'inspect', TOOLBOX], 15_000);
	if (imageResult.status !== 0) throw new Error(`Pinned toolbox image is unavailable: ${imageResult.stderr || imageResult.stdout}`);
	const image = parseToolboxImageInspection(imageResult.stdout);
	if (image.id !== plan.toolbox.imageId) throw new Error('Java benchmark toolbox image changed after its plan was admitted.');
	const javaProbeName = `yampdf-bench-java-probe-${runId}`;
	const probe = runContainer(javaProbeName, [...dockerRunBase(javaProbeName, uid, gid), image.id, 'java', '-version'], 15_000);
	const javaVersion = (probe.stderr || probe.stdout).trim();
	const dockerfile = await readFile(join(ROOT, 'docker/toolbox/Dockerfile'), 'utf8');
	const javaRelease = /^ARG JAVA_RELEASE=([^\s]+)$/mu.exec(dockerfile)?.[1];
	const javaBuild = /^ARG JAVA_BUILD=([^\s]+)$/mu.exec(dockerfile)?.[1];
	if (!javaRelease || !javaBuild) throw new Error('Toolbox Dockerfile does not declare its exact JDK release and build.');
	if (probe.status !== 0 || !probe.cleanup.ok || !javaVersion.includes(`${javaRelease}+${javaBuild}`)) throw new Error('Installed toolbox Java runtime differs from its pinned JDK build.');
	const qpdfProbeName = `yampdf-bench-java-qpdf-${runId}`;
	const qpdfProbe = runContainer(qpdfProbeName, [...dockerRunBase(qpdfProbeName, uid, gid), image.id, 'qpdf', '--version'], 15_000);
	const qpdfVersion = qpdfProbe.stdout.trim().split('\n')[0] ?? '';
	if (qpdfProbe.status !== 0 || !qpdfProbe.cleanup.ok || !qpdfVersion) throw new Error('Pinned toolbox qpdf runtime could not be observed.');
	const compileName = `yampdf-bench-java-compile-${runId}`;
	const helperPath = join(ROOT, 'tools/scripts/benchmark/java-participant-helper.script.java');
	const compile = runContainer(compileName, [
		...dockerRunBase(compileName, uid, gid),
		'-v', `${staged.libraryDir}:/install/lib:ro`, '-v', `${output}/classes:/classes:rw`, '-v', `${helperPath}:/JavaParticipantHelper.java:ro`,
		image.id, 'javac', '--release', '17', '-encoding', 'UTF-8', '-cp', '/install/lib/*', '-d', '/classes', '/JavaParticipantHelper.java',
	], 30_000);
	if (compile.status !== 0 || !compile.cleanup.ok) throw new Error(`Offline Java benchmark adapter compilation failed: ${(compile.stderr || compile.stdout).slice(0, 3_000)}`);
	const probes: Record<Participant, Record<string, unknown>> = {} as Record<Participant, Record<string, unknown>>;
	for (const participant of ['yampdf', 'pdfbox'] as const) {
		const name = `yampdf-bench-java-api-${participant}-${runId}`;
		const result = runContainer(name, [
			...dockerRunBase(name, uid, gid), '-v', `${staged.libraryDir}:/install/lib:ro`, '-v', `${output}/classes:/classes:ro`,
			image.id, 'java', '-cp', '/install/lib/*:/classes', 'JavaParticipantHelper', '--probe', participant,
		], 15_000);
		if (result.status !== 0 || !result.cleanup.ok) throw new Error(`${participant} Java package probe failed: ${(result.stderr || result.stdout).slice(0, 2_000)}`);
		const value = parseJson<Record<string, unknown>>(result.stdout.trim(), `${participant} Java package probe`);
		const expected = participant === 'yampdf' ? staged.version : staged.lock.version;
		if (value.participant !== participant || value.version !== expected || typeof value.runtime !== 'string' || !value.runtime.startsWith('21.')) {
			throw new Error(`${participant} Java package probe does not match the admitted artifact and JDK.`);
		}
		probes[participant] = value;
	}
	const order = seededOrder();
	const attempts: Attempt[] = [];
	let sequence = 0;
	for (const pair of order) {
		for (const participant of pair.participants) {
			sequence += 1;
			attempts.push(await invokeParticipant({ workload, participant, pair: pair.pair, order: sequence, staged, inputManifestPath,
				outputDir: join(output, 'outputs'), runDir: output, imageId: image.id, runId, qpdfVersion }));
		}
	}
	const environment: BenchmarkEvidence['identity']['environment'] = {
		platform: `${platform()} ${release()}`, architecture: arch(),
		cpu: readFileSyncCpuModel(), logicalCpus: cpus().length, memoryBytes: totalmem(), toolboxDigest: image.id,
		resourcePolicyDigest: `sha256:${createHash('sha256').update(JSON.stringify(RESOURCE_POLICY)).digest('hex')}`,
	};
	const identity = workloadIdentity(workload);
	const yampdf = participantEvidence('yampdf', attempts.filter(({ participant }) => participant === 'yampdf'), staged, plan, environment);
	const pdfbox = participantEvidence('pdfbox', attempts.filter(({ participant }) => participant === 'pdfbox'), staged, plan, environment);
	const receipt = {
		schemaVersion: 1, runId, createdAt: new Date().toISOString(),
		workload: { id: plan.workload.id, version: plan.workload.version, operation: workload.operation, profile: workload.profile,
			corpus: workload.corpus, semantics: workload.semantics },
		identity: { workloadDigest: identity.workloadDigest, semanticsDigest: identity.semanticsDigest, inputDigest: inputProof.digest, environment },
		participants: {
			yampdf: { evidence: yampdf.evidence, stats: yampdf.stats,
				package: { version: staged.version, sha256: staged.sdkSha256, filename: staged.sdkFilename, bytes: staged.sdkBytes, integrity: null },
				worker: { version: staged.coreVersion, revision: staged.workerManifest.revision, releaseTag: staged.workerManifest.releaseTag,
					filename: basename(staged.workerPath), sha256: staged.workerSha256, bytes: (await readFile(staged.workerPath)).byteLength },
				workerManifest: staged.workerManifest },
			pdfbox: { evidence: pdfbox.evidence, stats: pdfbox.stats,
				comparator: { version: staged.lock.version, sha256: plan.participants[1]!.sha256,
					packages: staged.lock.packages.map((pin) => ({ name: `${pin.groupId}:${pin.artifactId}`, version: pin.version,
						filename: pin.filename, sha256: `sha256:${pin.sha256}`, integrity: `sha1:${pin.sha1}`, license: pin.license,
						licenseFile: pin.licenseFile, licenseBytes: pin.licenseBytes, licenseSha256: pin.licenseSha256,
						noticeFile: pin.noticeFile, noticeBytes: pin.noticeBytes, noticeSha256: pin.noticeSha256 })) } },
		},
		admission: { registry: 'maven-central', package: staged.receipt.package, version: staged.version, commit: staged.commit, receipt: staged.receipt,
			componentTag: staged.receipt.componentTag, projectTag: staged.receipt.projectTag, publicConsumer: staged.consumer,
			workerReleaseTag: staged.workerTag, workerCommit: staged.workerCommit,
			sdkSha256: staged.sdkSha256, pomSha256: staged.pomSha256,
			sdkPomText: staged.sdkPomText, workerManifestText: staged.workerManifestText,
			jackson: { version: staged.jacksonVersion, sha256: staged.jacksonSha256 },
			workerManifestSha256: staged.workerManifestSha256, workerSha256: staged.workerSha256,
			pdfboxLock: staged.lock, pdfboxLockText: staged.lockText, pdfboxLockSha256: sha256(Buffer.from(staged.lockText, 'utf8')),
			toolboxJavaVersion: javaVersion, packageProbes: probes,
		},
		pairing: { seed: '0x4a415641', order, sampleCount: 3, warmups: 0,
			boundary: 'fresh constrained offline container and cold Java process per participant operation',
			sampleClock: 'wall clock starts before Java process launch and includes JVM startup, input decoding, merge, and output write; adapter compilation and qpdf validation are outside timed intervals',
			inputBoundary: `same ${workload.corpus.sourceCount} deterministic memory-backed synthetic PDFs in the same declared page order for both participants` },
		attempts, toolbox: { imageId: image.id, imageIdentity: image, javaVersion, qpdfVersion,
		buildEvidence: { dockerfileSha256: sha256(Buffer.from(dockerfile, 'utf8')), javaRelease: javaVersion,
				adapterCompile: { exitCode: compile.status, stdout: compile.stdout, stderr: compile.stderr, cleanup: compile.cleanup } } },
		resourcePolicy: RESOURCE_POLICY,
		oracles: { qpdfVersion, independent: true, expectedPageCount: workload.semantics.outputPageCount, checked: attempts.length },
		limitations: [
			`YamPdf Java ${staged.version} and PDFBox ${staged.lock.version} consume the same ${workload.corpus.sourceCount} deterministic single-page PDFs as in-memory byte arrays; each result is a fresh Java process in a network-disabled constrained toolbox container.`,
			'Each timed sample includes Java process startup, decoding the staged memory-input manifest, the merge operation, and writing the result. The Java helper compile and independent qpdf verification are outside the measured interval.',
			'qpdf independently checks every output page geometry, source order, and text marker. The text-only corpus does not measure images, forms, annotations, signatures, encryption, or rendering.',
			'PDFBox optional Bouncy Castle dependencies are excluded because this deterministic corpus has no encrypted PDFs. Results are limited to this memory-merge workload and make no general performance claim.',
		],
	};
	await writeFile(join(output, 'summary.json'), `${JSON.stringify(receipt, null, 2)}\n`);
	const statuses = [yampdf.evidence.result.status, pdfbox.evidence.result.status];
	console.log(JSON.stringify({ runId, runDir: output, status: statuses.every((status) => status === 'measured') ? 'measured' : 'failed-or-invalid',
		sampleCountPerParticipant: 3, qpdfVersion, javaVersion }, null, 2));
	if (!statuses.every((status) => status === 'measured')) {
		const failedAttempts = attempts.filter((attempt) => !attempt.valid).map(({ participant, pair, exitCode, signal, timedOut, stderr, oracleStatus, oracle }) => ({
			participant, pair, exitCode, signal, timedOut, stderr: stderr.slice(0, 1_000), oracleStatus,
			oracleReason: objectValue(oracle?.evidence)?.reason ?? null,
			oracleChecks: oracle ? {
				check: objectValue(oracle.check) && { exitCode: objectValue(oracle.check)!.exitCode, stderr: String(objectValue(oracle.check)!.stderr ?? '').slice(0, 1_000), cleanup: objectValue(objectValue(oracle.check)!.cleanup) },
				json: objectValue(oracle.json) && { exitCode: objectValue(oracle.json)!.exitCode, stderr: String(objectValue(oracle.json)!.stderr ?? '').slice(0, 1_000), cleanup: objectValue(objectValue(oracle.json)!.cleanup) },
			} : null,
		}));
		throw new Error(`Java/PDFBox benchmark did not pass all six independent output checks: ${JSON.stringify({ results: statuses, failedAttempts })}`);
	}
}

function readFileSyncCpuModel() {
	try { return readFileSync('/proc/cpuinfo', 'utf8').match(/^model name\s+: (.+)$/mu)?.[1]?.trim() ?? 'unreported'; }
	catch { return 'unreported'; }
}

function objectValue(value: unknown): Record<string, unknown> | null {
	return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
