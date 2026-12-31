import { verifyMergeEvidence } from '../merge-geometry.service.ts';
import { lstat, readFile, readdir, realpath } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { evidenceDigest } from '../corpus.service.ts';
import type { BenchmarkFileReceipt, BenchmarkManifest, BenchmarkPlan, Sha256, VerifiedBenchmarkRecord } from './benchmark-artifacts.model.ts';
import { benchmarkPlanKey, parseBenchmarkManifest, sha256 } from './refresh.service.ts';
import { verifyRenderRunSummary } from './render-verification.service.ts';
import { BENCHMARK_WORKLOADS, orderedMemoryMerge } from '../workload.registry.ts';

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_RUN_BYTES = 64 * 1024 * 1024;
const MAX_RUN_FILES = 2_000;
const SMOKE_PAIRS = 3;

function object(value: unknown): Record<string, unknown> | null {
	return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function string(value: unknown): string | null {
	return typeof value === 'string' ? value : null;
}

function normalizedDigest(value: unknown): Sha256 | null {
	if (typeof value !== 'string') return null;
	if (/^sha256:[a-f0-9]{64}$/u.test(value)) return value as Sha256;
	if (/^[a-f0-9]{64}$/u.test(value)) return `sha256:${value}`;
	return null;
}

function participantEvidence(summary: Record<string, unknown>, id: string): { version: string; digest: Sha256; integrity: string | null; language: string | null; source: string | null; status: string; failedAttempts: number; packages: Array<Record<string, unknown>> } {
	const participants = object(summary.participants);
	const participant = object(participants?.[id]);
	if (!participant) throw new Error(`Run summary is missing participant ${id}.`);
	let version: unknown;
	let digest: Sha256 | null = null;
	let packageIntegrity: unknown;
	let packageRows: Array<Record<string, unknown>> = [];
	if (id === 'yampdf') {
		const pkg = object(participant.package);
		version = pkg?.version;
		digest = normalizedDigest(pkg?.sha256);
		packageIntegrity = pkg?.integrity;
	} else if (id === 'pdf-lib') {
		const comparator = object(participant.comparator);
		packageRows = Array.isArray(comparator?.packages) ? comparator.packages.map(object).filter((entry): entry is Record<string, unknown> => entry !== null) : [];
		const pkg = packageRows.find((entry) => entry.name === 'pdf-lib');
		version = pkg?.version;
		digest = normalizedDigest(pkg?.sha256);
		packageIntegrity = pkg?.integrity;
	} else if (id === 'fpdi') {
		const pins = object(participant.comparator)?.packages;
		packageRows = Array.isArray(pins) ? pins.map(object).filter((entry): entry is Record<string, unknown> => entry !== null) : [];
		const [fpdi, fpdf] = packageRows;
		if (packageRows.length !== 2 || fpdi?.name !== 'setasign/fpdi' || fpdf?.name !== 'setasign/fpdf') throw new Error('Missing PHP comparator packages.');
		version = `${fpdi.version} + FPDF ${fpdf.version}`;
		digest = normalizedDigest(evidenceDigest(packageRows.map(({ name, version, sha256 }) => ({ name, version, sha256 }))));
	} else if (id === 'pdfbox') {
		const comparator = object(participant.comparator);
		packageRows = Array.isArray(comparator?.packages) ? comparator.packages.map(object).filter((entry): entry is Record<string, unknown> => entry !== null) : [];
		version = comparator?.version;
		digest = normalizedDigest(comparator?.sha256);
		packageIntegrity = comparator?.lockSha256;
	} else if (id === 'pypdf') {
		const pkg = object(participant.package);
		version = pkg?.version;
		digest = normalizedDigest(pkg?.wheelSha256);
	} else if (id === 'weasyprint') {
		version = object(participant.comparator)?.version;
		digest = normalizedDigest(participant.packageDigest);
	} else {
		throw new Error(`The hosted smoke verifier does not yet admit ${id}.`);
	}
	const evidence = object(participant.evidence);
	const participantIdentity = object(object(evidence?.participant));
	const result = object(evidence?.result);
	const status = string(result?.status);
	const failedAttempts = result?.failedAttempts;
	if (typeof version !== 'string' || !digest || !status || !Number.isSafeInteger(failedAttempts)) {
		throw new Error(`Run summary has incomplete identity or result evidence for ${id} (version=${String(version)}, digest=${String(digest)}, status=${String(status)}, failedAttempts=${String(failedAttempts)}).`);
	}
	return { version, digest, integrity: typeof packageIntegrity === 'string' ? packageIntegrity : null,
		language: string(participantIdentity?.language), source: string(participantIdentity?.source), status, failedAttempts: failedAttempts as number, packages: packageRows };
}

function boundedOrdinal(value: unknown, count: number): value is number {
	return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= count;
}

function nonnegative(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function sampleFor(attempt: Record<string, unknown>, pair: number, version: string): Record<string, unknown> | null {
	const sampler = object(attempt.sampler);
	const digest = normalizedDigest(attempt.outputDigest);
	const wallMs = sampler?.wallMs ?? sampler?.apiWallMs;
	if (!sampler || sampler.participant !== attempt.participant || sampler.version !== version || !digest
		|| !nonnegative(wallMs) || (sampler.wallMs !== undefined && sampler.apiWallMs !== undefined && sampler.wallMs !== sampler.apiWallMs) || wallMs !== attempt.wallMs
		|| !nonnegative(attempt.outputBytes) || !Number.isSafeInteger(attempt.outputBytes) || attempt.outputBytes !== sampler.outputBytes) return null;
	return {
		wallMs, cpuMs: nonnegative(sampler.processTreeCpuMs) ? sampler.processTreeCpuMs : null,
		peakProcessTreeBytes: nonnegative(sampler.peakProcessTreeBytes) ? sampler.peakProcessTreeBytes : null,
		scratchBytes: null, outputBytes: attempt.outputBytes, outputDigest: digest, pair,
	};
}

function verifyPairedSamples(
	summary: Record<string, unknown>,
	plan: BenchmarkPlan,
	attempts: Record<string, unknown>[],
	raw?: ReadonlyMap<string, unknown>,
): void {
	const participants = object(summary.participants);
	const memoryMerge = plan.participants.some(({ language }) => language === 'java' || language === 'php')
		? orderedMemoryMerge(plan.workload.id) : undefined;
	const orders = new Set<number>();
	const expectedReceipts = new Set<string>();
	for (const participant of plan.participants) {
		const selected = attempts.filter((attempt) => attempt.participant === participant.id);
		const result = object(object(object(participants?.[participant.id])?.evidence)?.result);
		const observations = result?.observations;
		if (selected.length !== SMOKE_PAIRS || !Array.isArray(observations) || observations.length !== SMOKE_PAIRS) {
			throw new Error(`Benchmark participant ${participant.id} must have ${SMOKE_PAIRS} paired observations.`);
		}
		const pairs = new Set<number>();
		for (const attempt of selected) {
			const { pair, order } = attempt;
			if (!boundedOrdinal(pair, SMOKE_PAIRS) || !boundedOrdinal(order, attempts.length)
				|| pairs.has(pair) || orders.has(order) || attempt.workloadId !== plan.workload.id || attempt.valid !== true) {
				throw new Error(`Benchmark participant ${participant.id} has invalid or duplicate invocation identities.`);
			}
			pairs.add(pair);
			orders.add(order);
			const oracle = object(attempt.oracle);
			const sample = sampleFor(attempt, pair, participant.version);
			const matching = observations.map(object).filter((entry) => object(entry?.sample)?.pair === pair);
			if (!sample || !oracle || !normalizedDigest(oracle.receiptDigest) || matching.length !== 1
				|| evidenceDigest(matching[0]?.sample) !== evidenceDigest(sample)
				|| matching[0]?.oracleReceiptDigest !== oracle.receiptDigest) {
				throw new Error(`Summary sample for ${participant.id} pair ${pair} differs from its invocation or oracle.`);
			}
			if (raw) {
				const name = `${plan.workload.id}-${participant.id}-${String(pair).padStart(2, '0')}`;
				const attemptPath = `attempts/${String(order).padStart(2, '0')}-${name}.json`;
				const oraclePath = `oracles/${name}.qpdf.json`;
				const rawAttempt = raw.get(attemptPath);
				const rawOracle = object(raw.get(oraclePath));
				const { receiptDigest: digest, receiptPath: _path, receiptWriteError: error, passed, ...oracleEvidence } = oracle;
				if (!rawAttempt || evidenceDigest(rawAttempt) !== evidenceDigest(attempt)) {
					throw new Error(`Summary invocation differs from its raw receipt: ${attemptPath}`);
				}
				if (!rawOracle || rawOracle.oracle !== 'qpdf' || passed !== true || error !== null
					|| evidenceDigest(rawOracle) !== evidenceDigest(oracleEvidence)
					|| evidenceDigest({ ...rawOracle, receiptWriteError: error }) !== digest) {
					throw new Error(`Summary oracle differs from its independent raw receipt: ${oraclePath} (${JSON.stringify({
						found: Boolean(rawOracle), oracle: rawOracle?.oracle, passed, writeError: error,
						payloadMatches: Boolean(rawOracle) && evidenceDigest(rawOracle) === evidenceDigest(oracleEvidence),
						receiptDigestMatches: Boolean(rawOracle) && evidenceDigest({ ...rawOracle, receiptWriteError: error }) === digest,
					})})`);
				}
				if (memoryMerge) {
					const result = object(rawOracle.json);
					if (result?.exitCode !== 0 || object(result.cleanup)?.ok !== true
						|| typeof result.stdout !== 'string' || typeof result.extractedText !== 'string') {
						throw new Error(`Missing ordered merge output: ${oraclePath}`);
					}
					const replay = verifyMergeEvidence(result.stdout, result.extractedText, memoryMerge);
					if (!replay.passed || evidenceDigest(replay) !== evidenceDigest(rawOracle.evidence)) {
						throw new Error(`Raw merge pages differ from the registered workload: ${oraclePath}`);
					}
				}
				expectedReceipts.add(attemptPath);
				expectedReceipts.add(oraclePath);
			}
		}
	}
	if (raw && raw.size !== expectedReceipts.size) throw new Error('Artifact contains unexpected attempt or oracle receipts.');
}

function verifyPhpAdmission(summary: Record<string, unknown>, plan: BenchmarkPlan): void {
	const [sdk, comparator] = plan.participants;
	const admission = object(summary.admission);
	const rows = object(summary.participants);
	const yampdf = object(rows?.yampdf);
	const pkg = object(yampdf?.package);
	const worker = object(yampdf?.worker);
	const manifest = object(yampdf?.workerManifest);
	const assets = Array.isArray(manifest?.assets) ? manifest.assets.map(object) : [];
	const asset = assets.find((item) => item?.target === 'linux-x64-glibc');
	const pins = object(object(rows?.fpdi)?.comparator)?.packages;
	const closure = Array.isArray(pins) ? pins.map((pin) => {
		const row = object(pin);
		return { name: row?.name, version: row?.version, filename: row?.filename, sha256: normalizedDigest(row?.sha256), integrity: row?.sourceCommit };
	}) : [];
	closure.push({ name: 'yampdf-worker', version: worker?.version, filename: asset?.filename, sha256: normalizedDigest(worker?.sha256), integrity: worker?.revision });
	if (plan.schemaVersion !== 2 || !orderedMemoryMerge(plan.workload.id) || sdk?.id !== 'yampdf' || comparator?.id !== 'fpdi'
		|| plan.participants.some((p) => p.language !== 'php' || p.source !== 'public-registry')
		|| admission?.registry !== 'packagist' || !/^[a-f0-9]{40}$/u.test(String(pkg?.commit)) || admission.sourceCommit !== pkg?.commit
		|| sdk.artifact !== `yampdf/yampdf@${pkg?.commit}` || !worker || !manifest || !asset
		|| worker.version !== manifest.coreVersion || worker.revision !== manifest.revision || worker.releaseTag !== manifest.releaseTag
		|| worker.sha256 !== asset.sha256 || worker.bytes !== asset.bytes || asset.filename !== 'yampdf-worker-linux-x64-glibc'
		|| closure.some((pin) => !/^[a-f0-9]{40}$/u.test(String(pin.integrity))) || evidenceDigest(closure) !== evidenceDigest(plan.packageClosure)) {
		throw new Error('PHP admission differs from the verified Composer source, worker or comparator closure.');
	}
	for (const expected of plan.participants) {
		const actual = object(object(object(rows?.[expected.id])?.evidence)?.participant);
		if (actual?.library !== expected.id || actual.version !== expected.version || actual.packageDigest !== expected.sha256) {
			throw new Error('PHP participant identity differs from its measured evidence.');
		}
	}
}

function verifyJavaAdmission(summary: Record<string, unknown>, plan: BenchmarkPlan): void {
	const admission = object(summary.admission);
	const receipt = object(admission?.receipt);
	const consumer = object(receipt?.publicConsumer);
	const rows = object(summary.participants);
	const yampdf = object(rows?.yampdf);
	const sdkPackage = object(yampdf?.package);
	const worker = object(yampdf?.worker);
	const workerManifest = object(yampdf?.workerManifest);
	const workerAssets = Array.isArray(workerManifest?.assets) ? workerManifest.assets.map(object) : [];
	const workerAsset = workerAssets.find((asset) => asset?.target === 'linux-x64-glibc' && asset.filename === worker?.filename);
	const pdfbox = object(rows?.pdfbox);
	const comparator = object(pdfbox?.comparator);
	const comparatorPins = Array.isArray(comparator?.packages) ? comparator.packages.map(object).filter((entry): entry is Record<string, unknown> => entry !== null) : [];
	const lock = object(admission?.pdfboxLock);
	const lockPackages = Array.isArray(lock?.packages) ? lock.packages.map(object).filter((entry): entry is Record<string, unknown> => entry !== null) : [];
	const sdkPomText = string(admission?.sdkPomText);
	const workerManifestText = string(admission?.workerManifestText);
	const lockText = string(admission?.pdfboxLockText);
	const lockSha256 = normalizedDigest(admission?.pdfboxLockSha256);
	const pomSha256 = normalizedDigest(admission?.pomSha256);
	const workerManifestSha256 = normalizedDigest(admission?.workerManifestSha256);
	const sdkArchive = Array.isArray(receipt?.archives) ? receipt.archives.map(object).find((archive) => archive?.name === sdkPackage?.filename) : undefined;
	const pomArchive = Array.isArray(receipt?.archives) ? receipt.archives.map(object).find((archive) => archive?.name === `yampdf-java-${sdkPackage?.version}.pom`) : undefined;
	const jackson = object(admission?.jackson);
	const expectedLockPins = lockPackages.map((pin) => ({
		name: `${String(pin.groupId)}:${String(pin.artifactId)}`, version: pin.version, filename: pin.filename,
		sha256: `sha256:${String(pin.sha256)}`, integrity: `sha1:${String(pin.sha1)}`,
	}));
	const actualPins = comparatorPins.map((pin) => ({ name: pin.name, version: pin.version, filename: pin.filename,
		sha256: normalizedDigest(pin.sha256), integrity: pin.integrity }));
	const expectedClosure = [
		{ name: 'tools.jackson.core:jackson-core', version: jackson?.version, filename: `jackson-core-${String(jackson?.version)}.jar`,
			sha256: normalizedDigest(jackson?.sha256), integrity: `sha256:${String(jackson?.sha256)}` },
		...expectedLockPins.map((pin) => ({ ...pin, sha256: normalizedDigest(pin.sha256) })),
		{ name: 'yampdf-worker', version: worker?.version, filename: worker?.filename, sha256: normalizedDigest(worker?.sha256), integrity: workerManifestSha256 },
	].sort((a, b) => String(a.name).localeCompare(String(b.name)));
	const comparatorDigest = evidenceDigest(lockPackages.map((pin) => ({
		name: `${String(pin.groupId)}:${String(pin.artifactId)}`, version: pin.version, sha256: `sha256:${String(pin.sha256)}`,
	})));
	const planClosure = plan.packageClosure.map((pin) => ({ ...pin })).sort((a, b) => a.name.localeCompare(b.name));
	const manifestHashMatches = workerManifestText !== null && workerManifestSha256 !== null
		&& sha256(Buffer.from(workerManifestText, 'utf8')) === workerManifestSha256;
	const lockHashMatches = lockText !== null && lockSha256 !== null && sha256(Buffer.from(lockText, 'utf8')) === lockSha256;
	const pomHashMatches = sdkPomText !== null && pomSha256 !== null && sha256(Buffer.from(sdkPomText, 'utf8')) === pomSha256;
	const sdkManifestPinsMatch = sdkPomText !== null && jackson && sdkPomText.includes(`<artifactId>yampdf-java</artifactId>`)
		&& sdkPomText.includes(`<version>${String(sdkPackage?.version)}</version>`)
		&& sdkPomText.includes(`<jackson-core.version>${String(jackson.version)}</jackson-core.version>`)
		&& sdkPomText.includes(`<jackson-core.sha256>${String(jackson.sha256)}</jackson-core.sha256>`)
		&& sdkPomText.includes('<groupId>tools.jackson.core</groupId>') && sdkPomText.includes('<artifactId>jackson-core</artifactId>');
	const sourceReceiptMatches = receipt?.schemaVersion === 1 && receipt.kind === 'verified-maven-publication'
		&& receipt.registry === 'maven-central' && receipt.package === 'io.github.cartagogit:yampdf-java'
		&& receipt.version === sdkPackage?.version && receipt.commit === admission?.commit && receipt.projectTag === admission?.projectTag
		&& receipt.componentTag === `java/v${String(sdkPackage?.version)}` && consumer?.protocol === 'maven-public-installed-default-render-v1'
		&& consumer.origin === 'public' && consumer.package === receipt.package && consumer.version === receipt.version && consumer.commit === receipt.commit
		&& consumer.jarSha256 === sdkPackage?.sha256 && consumer.pomSha256 === admission?.pomSha256
		&& consumer.workerSha256 === admission?.workerSha256 && consumer.workerManifestSha256 === admission?.workerManifestSha256
		&& typeof consumer.run === 'number' && consumer.result === 'passed'
		&& sdkArchive?.sha256 === sdkPackage?.sha256 && sdkArchive?.bytes === sdkPackage?.bytes
		&& pomArchive?.sha256 === admission?.pomSha256;
	if (plan.schemaVersion !== 2 || !orderedMemoryMerge(plan.workload.id)
		|| plan.participants[0]?.id !== 'yampdf' || plan.participants[1]?.id !== 'pdfbox'
		|| plan.participants.some((participant) => participant.language !== 'java' || participant.source !== 'public-registry')
		|| admission?.registry !== 'maven-central' || admission.package !== 'io.github.cartagogit:yampdf-java'
		|| !sourceReceiptMatches || !sdkManifestPinsMatch || !pomHashMatches || !manifestHashMatches || !lockHashMatches
		|| !worker || !workerManifest || !workerAsset || workerManifest.releaseTag !== admission?.workerReleaseTag
		|| workerManifest.revision !== admission?.workerCommit || workerManifest.coreVersion !== worker.version
		|| workerAsset.sha256 !== worker.sha256 || workerAsset.bytes !== worker.bytes
		|| worker.sha256 !== admission?.workerSha256 || workerManifestSha256 !== normalizedDigest(consumer?.workerManifestSha256)
		|| lock?.schemaVersion !== 1 || lock?.comparator !== 'org.apache.pdfbox:pdfbox' || lock?.version !== comparator?.version
		|| lockPackages.length !== 4 || actualPins.length !== 4 || evidenceDigest(actualPins) !== evidenceDigest(expectedLockPins.map((pin) => ({ ...pin, sha256: normalizedDigest(pin.sha256) })))
		|| comparator?.sha256 !== plan.participants[1]?.sha256 || evidenceDigest(planClosure) !== evidenceDigest(expectedClosure)
		|| plan.participants[0]?.version !== sdkPackage?.version || plan.participants[0]?.sha256 !== `sha256:${String(sdkPackage?.sha256)}`
		|| plan.participants[1]?.version !== lock.version || plan.participants[1]?.sha256 !== comparatorDigest) {
		throw new Error(`Java/PDFBox admission differs from the exact published Maven SDK, worker, POM dependency, or comparator closure: ${JSON.stringify({
			sourceReceiptMatches, sdkManifestPinsMatch, pomHashMatches, manifestHashMatches, lockHashMatches,
			workerReleaseTagMatches: workerManifest?.releaseTag === admission?.workerReleaseTag,
			workerRevisionMatches: workerManifest?.revision === admission?.workerCommit,
			workerCoreVersionMatches: workerManifest?.coreVersion === worker?.version,
			workerAssetMatches: workerAsset?.sha256 === worker?.sha256 && workerAsset?.bytes === worker?.bytes,
			workerAdmissionHashMatches: worker?.sha256 === admission?.workerSha256,
			workerReceiptManifestMatches: workerManifestSha256 === normalizedDigest(consumer?.workerManifestSha256),
			lockShapeMatches: lock?.schemaVersion === 1 && lock?.comparator === 'org.apache.pdfbox:pdfbox' && lock?.version === comparator?.version
				&& lockPackages.length === 4 && actualPins.length === 4,
			lockPinDigestMatches: evidenceDigest(actualPins) === evidenceDigest(expectedLockPins.map((pin) => ({ ...pin, sha256: normalizedDigest(pin.sha256) }))),
			planClosureMatches: evidenceDigest(planClosure) === evidenceDigest(expectedClosure),
			planClosure, expectedClosure,
			pdfboxPlanMatches: plan.participants[1]?.version === lock?.version && plan.participants[1]?.sha256 === comparatorDigest,
		})}`);
	}
	for (const expected of plan.participants) {
		const actual = object(object(object(rows?.[expected.id])?.evidence)?.participant);
		if (actual?.library !== expected.id || actual.version !== expected.version || actual.packageDigest !== expected.sha256) {
			throw new Error('Java participant identity differs from its measured evidence.');
		}
	}
}

export function verifyRunSummary(summaryValue: unknown, plan: BenchmarkPlan, raw?: ReadonlyMap<string, unknown>): void {
	const summary = object(summaryValue);
	if (!summary || summary.schemaVersion !== 1 || typeof summary.runId !== 'string' || !summary.runId
		|| !Array.isArray(summary.attempts)) throw new Error('Benchmark run summary has an unsupported schema.');
	const workload = object(summary.workload);
	const identity = object(summary.identity);
	const toolbox = object(summary.toolbox);
	const build = object(object(toolbox?.buildEvidence));
	const measuredEnvironment = object(identity?.environment);
	const registeredWorkload = BENCHMARK_WORKLOADS.find(({ id, version }) => id === plan.workload.id && version === plan.workload.version);
	const workloadProfile = object(workload?.profile);
	const [expectedPlatform, expectedArchitecture] = plan.toolbox.platform.split('-', 2);
	const measuredPlatform = string(measuredEnvironment?.platform);
	if (!registeredWorkload || !workloadProfile || evidenceDigest(workloadProfile) !== evidenceDigest(registeredWorkload.profile)) {
		throw new Error('Run summary workload profile is missing or differs from the registered profile.');
	}
	if (workload?.id !== plan.workload.id || workload.version !== plan.workload.version
		|| !identity || identity.workloadDigest !== plan.workload.digest || identity.semanticsDigest !== plan.workload.semanticsDigest
		|| !normalizedDigest(identity.inputDigest) || normalizedDigest(toolbox?.imageId) !== plan.toolbox.imageId
		|| normalizedDigest(build?.dockerfileSha256) !== plan.toolbox.dockerfileSha256
		|| (plan.schemaVersion === 2 && (normalizedDigest(identity.inputDigest) !== plan.inputDigest
			|| !measuredPlatform?.startsWith(expectedPlatform ?? '') || measuredEnvironment?.architecture !== expectedArchitecture))) {
		throw new Error('Run summary workload, corpus, toolbox, or input identity differs from the admitted plan.');
	}
	if (plan.participants.some(({ language }) => language === 'java' || language === 'php')) {
		if (object(workload.corpus)?.sourceCount !== registeredWorkload.corpus.sourceCount
			|| object(summary.oracles)?.expectedPageCount !== registeredWorkload.semantics.outputPageCount) {
			throw new Error('Merge source or page count differs from the registered workload.');
		}
	}
	const participants = object(summary.participants);
	if (!participants) throw new Error('Run summary participant list is missing.');
	if (plan.participants.some((p) => p.language === 'php' || p.id === 'fpdi')) verifyPhpAdmission(summary, plan);
	if (plan.participants.some((p) => p.language === 'java' || p.id === 'pdfbox')) verifyJavaAdmission(summary, plan);
	for (const expected of plan.participants) {
		const evidence = object(object(participants[expected.id])?.evidence);
		const participantProfile = object(object(evidence?.identity)?.profile);
		if (plan.schemaVersion === 2 && (!participantProfile
			|| evidenceDigest(participantProfile) !== evidenceDigest(registeredWorkload.profile))) {
			throw new Error(`Run summary participant ${expected.id} workload profile is missing or differs from the registered profile.`);
		}
		const actual = participantEvidence(summary, expected.id);
		if (actual.version !== expected.version || actual.digest !== expected.sha256
			|| (expected.integrity !== undefined && actual.integrity !== expected.integrity)
			|| (plan.schemaVersion === 2 && actual.language !== expected.language)
			|| (plan.schemaVersion === 2 && actual.source !== (expected.source === 'certified-candidate' ? 'unreleased-candidate' : 'public-release'))
			|| actual.status !== 'measured' || actual.failedAttempts !== 0) {
			throw new Error(`Run summary does not contain a complete measured result for ${expected.id}@${expected.version}.`);
		}
	if (expected.id === 'pdf-lib') {
			const actualPins = actual.packages.map((pkg) => ({ name: pkg.name, version: pkg.version, filename: pkg.filename, sha256: normalizedDigest(pkg.sha256), integrity: pkg.integrity }))
				.sort((left, right) => String(left.name).localeCompare(String(right.name)));
			const expectedPins = plan.packageClosure.map((pkg) => ({ ...pkg })).sort((left, right) => left.name.localeCompare(right.name));
			if (JSON.stringify(actualPins) !== JSON.stringify(expectedPins)) throw new Error('Run summary comparator closure differs from the exact digest-pinned plan.');
		}
		if (expected.id === 'pdfbox') {
			const actualPins = actual.packages.map((pkg) => ({ name: pkg.name, version: pkg.version, filename: pkg.filename,
				sha256: normalizedDigest(pkg.sha256), integrity: pkg.integrity })).sort((left, right) => String(left.name).localeCompare(String(right.name)));
			const expectedPins = plan.packageClosure.filter((pkg) => pkg.name.startsWith('org.apache.pdfbox:') || pkg.name === 'commons-logging:commons-logging')
				.map((pkg) => ({ ...pkg })).sort((left, right) => left.name.localeCompare(right.name));
			if (JSON.stringify(actualPins) !== JSON.stringify(expectedPins)) throw new Error('Java PDFBox dependency closure differs from its exact digest-pinned plan.');
		}
	}
	const attempts = summary.attempts.map(object);
	if (attempts.length !== SMOKE_PAIRS * plan.participants.length || attempts.some((attempt) => !attempt
		|| attempt.exitCode !== 0 || attempt.timedOut !== false
		|| object(attempt.containerCleanup)?.ok !== true
		|| string(object(attempt.oracle)?.status) !== 'validated'
		|| (attempt.pairOracle !== undefined && attempt.pairOracle !== null && string(object(attempt.pairOracle)?.status) !== 'validated'))) {
		throw new Error('Every paired invocation must succeed, clean up, and pass its independent qpdf oracle.');
	}
	const oracles = object(summary.oracles);
	if (!oracles || oracles.independent !== true || oracles.checked !== attempts.length) throw new Error('Run summary does not account for every independent qpdf output check.');
	const completeAttempts = attempts.filter((attempt): attempt is Record<string, unknown> => attempt !== null);
	if (plan.workload.id.startsWith('render-')) verifyRenderRunSummary(summary, plan, completeAttempts, raw);
	else verifyPairedSamples(summary, plan, completeAttempts, raw);
}

async function filesUnder(directory: string, root: string, result: BenchmarkFileReceipt[], total: { bytes: number }): Promise<void> {
	for (const entry of await readdir(directory, { withFileTypes: true })) {
		const fullPath = join(directory, entry.name);
		if (entry.isSymbolicLink()) throw new Error('Benchmark evidence cannot contain symbolic links.');
		if (entry.isDirectory()) { await filesUnder(fullPath, root, result, total); continue; }
		if (!entry.isFile() || !(entry.name.endsWith('.json')
			|| (entry.name.endsWith('.png') && relative(root, directory) === 'visuals'))) continue;
		const metadata = await lstat(fullPath);
		if (metadata.size > MAX_FILE_BYTES) throw new Error(`Benchmark evidence file exceeds 8 MiB: ${relative(root, fullPath)}`);
		const bytes = await readFile(fullPath);
		total.bytes += bytes.byteLength;
		if (total.bytes > MAX_RUN_BYTES || result.length >= MAX_RUN_FILES) throw new Error('Benchmark evidence run exceeds its bounded retention budget.');
		result.push({ path: relative(root, fullPath).split(sep).join('/'), bytes: bytes.byteLength, sha256: sha256(bytes) });
	}
}

export async function listRunEvidenceFiles(runDirectory: string): Promise<BenchmarkFileReceipt[]> {
	const root = resolve(runDirectory);
	const result: BenchmarkFileReceipt[] = [];
	const total = { bytes: 0 };
	for (const name of ['summary.json', 'attempts', 'oracles', 'inputs', 'visuals']) {
		const path = join(root, name);
		try {
			const info = await lstat(path);
			if (info.isFile() && name === 'summary.json') {
				if (info.size > MAX_FILE_BYTES) throw new Error('Benchmark summary exceeds 8 MiB.');
				const bytes = await readFile(path);
				total.bytes += bytes.byteLength;
				result.push({ path: 'summary.json', bytes: bytes.byteLength, sha256: sha256(bytes) });
			} else if (info.isDirectory()) await filesUnder(path, root, result, total);
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
		}
	}
	if (!result.some(({ path }) => path === 'summary.json')) throw new Error('Benchmark run is missing summary.json.');
	return result.sort((left, right) => left.path.localeCompare(right.path));
}

export async function readBenchmarkFile(root: string, receipt: BenchmarkFileReceipt): Promise<Buffer> {
	const rootPath = await realpath(root);
	const { path: relativePath, bytes: expectedBytes, sha256: expectedDigest } = receipt;
	if (relativePath.includes('\\') || relativePath.includes(':')
		|| relativePath.split('/').some((part) => part === '..' || part === '' || part === '.')) {
		throw new Error('Benchmark evidence path is not a safe relative path.');
	}
	const path = resolve(rootPath, relativePath);
	const metadata = await lstat(path);
	if (!metadata.isFile() || await realpath(path) !== path) throw new Error(`Benchmark evidence path is not a regular file: ${relativePath}`);
	if (expectedBytes < 0 || expectedBytes > MAX_FILE_BYTES || metadata.size !== expectedBytes) {
		throw new Error(`Benchmark raw receipt failed its size: ${relativePath}`);
	}
	const bytes = await readFile(path);
	if (bytes.byteLength !== expectedBytes || sha256(bytes) !== expectedDigest) {
		throw new Error(`Benchmark raw receipt failed its digest: ${relativePath}`);
	}
	return bytes;
}

export async function verifyBenchmarkArtifact(root: string, profile?: string): Promise<BenchmarkManifest> {
	const manifestPath = join(resolve(root), 'manifest.json');
	const metadata = await lstat(manifestPath);
	if (!metadata.isFile() || metadata.size > MAX_FILE_BYTES) throw new Error('Benchmark manifest is not a bounded regular file.');
	const manifest = parseBenchmarkManifest(await readFile(manifestPath, 'utf8'));
	if (profile && manifest.records.some((record) => record.profile !== profile)) throw new Error(`Benchmark artifact contains records outside profile ${profile}.`);
	const environmentPartitions = new Set(manifest.records.map((record) => record.plan.environment));
	if (environmentPartitions.size > 1) throw new Error('Benchmark artifact mixes local and hosted evidence partitions.');
	for (const record of manifest.records) {
		if (record.key !== benchmarkPlanKey(record.plan)) throw new Error('Benchmark run record does not match its plan identity.');
		const fileReceipts = new Map(record.files.map((file) => [file.path, file]));
		if (fileReceipts.size !== record.files.length || record.files.length > MAX_RUN_FILES
			|| record.files.reduce((sum, file) => sum + file.bytes, 0) > MAX_RUN_BYTES) {
			throw new Error('Benchmark evidence run exceeds its bounded retention budget or contains duplicate receipts.');
		}
		const runPrefix = `runs/${record.runId}/`;
		const summary = fileReceipts.get(record.summary.path);
		if (!summary || record.summary.path !== `${runPrefix}summary.json`
			|| summary.sha256 !== record.summary.sha256 || summary.bytes !== record.summary.bytes
			|| record.files.some((file) => !file.path.startsWith(runPrefix))) {
			throw new Error('Benchmark run summary is not linked by the raw evidence manifest.');
		}
		const raw = new Map<string, unknown>();
		let report: unknown;
		for (const receipt of record.files) {
			const bytes = await readBenchmarkFile(root, receipt);
			const name = receipt.path.slice(runPrefix.length);
			if (receipt.path === summary.path) report = JSON.parse(bytes.toString('utf8'));
			else if (name.startsWith('attempts/') || name.startsWith('oracles/')
				|| (record.workloadId.startsWith('render-') && name === 'inputs/manifest.json')) raw.set(name, JSON.parse(bytes.toString('utf8')));
		}
		if (object(report)?.runId !== record.runId) throw new Error('Benchmark manifest and summary run IDs differ.');
		verifyRunSummary(report, record.plan, raw);
	}
	return manifest;
}
