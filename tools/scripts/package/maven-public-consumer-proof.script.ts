/** Exact certified Java candidate and ordinary Maven Central dependency proof. */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { createRepositoryFixture } from '../cache/repository-cache.service.ts';
import { git, ROOT } from '../release/engine/git.helper.ts';
import { parseWorkerAssetManifest } from '../../../libs/native/worker-assets.service.ts';
import { npmCoreVersionAt, verifyNpmWorkerManifestIdentity } from './npm-worker-input.service.ts';
import { planRegistryPublication } from './registry-publication-plan.script.ts';
import { inspectPublicMaven, prepareMavenCandidate, type MavenCandidate } from './maven-publication.service.ts';
import { prepareJavaConsumer, runJavaProofToolbox, verifyInstalledJavaRuntime, type JavaEnginePin } from './java-default-proof.script.ts';
import { validateMavenConsumerReceipt } from './public-consumer-receipt.service.ts';

export const mavenDigest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const platform = 'linux-x64-glibc';
export interface MavenRequest { directory: string; tag: string; promotion: number }
export async function admitMavenCandidate(request: MavenRequest, root = ROOT) {
	const plan = await planRegistryPublication('java', request, root);
	const admitted = plan.verifiedCandidate;
	if (!admitted || plan.registry !== 'maven-central') throw new Error('Exact Java candidate admission failed');
	const candidate = prepareMavenCandidate(request.directory, plan.onboarding.package, admitted.version, admitted.commit, admitted.archives);
	const jar = candidate.archives.find(archive => archive.name.endsWith('.jar') && !archive.name.endsWith('-sources.jar') && !archive.name.endsWith('-javadoc.jar'))!;
	const pom = candidate.archives.find(archive => archive.name.endsWith('.pom'))!;
	const manifestBytes = Buffer.from(git(['show', `${admitted.commit}:product/yampdf/bindings/java/src/main/resources/io/yampdf/worker-assets.json`], root));
	const embedded = execFileSync('unzip', ['-p', join(request.directory, jar.name), 'io/yampdf/worker-assets.json'], { timeout: 10_000, maxBuffer: 64 * 1024 });
	if (!embedded.equals(manifestBytes)) throw new Error('Certified Maven JAR has no exact managed worker manifest');
	const manifest = parseWorkerAssetManifest(JSON.parse(manifestBytes.toString()));
	verifyNpmWorkerManifestIdentity(manifest, manifest.revision, npmCoreVersionAt(manifest.revision));
	const asset = manifest.assets.find(asset => asset.target === platform);
	const engine = JSON.parse(git(['show', `${manifest.revision}:product/yampdf/core/toolchain/chrome-headless-shell.json`], root)) as JavaEnginePin;
	const target = engine.targets[platform];
	if (!asset || !target || engine.revoked?.includes(engine.version)) throw new Error('Certified Java runtime pin unavailable');
	const proofExpectation = {
		package: candidate.package, version: candidate.version, commit: candidate.commit,
		promotion: admitted.promotion, certifiedCandidate: admitted.certifiedCandidate,
		jarSha256: jar.sha256, pomSha256: pom.sha256, workerManifestSha256: mavenDigest(manifestBytes),
		workerSha256: asset.sha256, engineVersion: engine.version, engineArchiveSha256: target.sha256,
	};
	return { plan, admitted, candidate, jar, pom, manifestBytes, manifest, engine, proofExpectation };
}

export async function proveMavenConsumer(origin: 'candidate' | 'public', request: MavenRequest, root = ROOT) {
	if (process.platform !== 'linux' || process.arch !== 'x64') throw new Error('Measured Maven consumer qualification requires Linux x64');
	const admission = await admitMavenCandidate(request, root);
	const { candidate, jar, pom, manifestBytes, manifest, engine, proofExpectation } = admission;
	if (origin === 'public' && await inspectPublicMaven(candidate) !== 'matching') throw new Error('Exact public Maven coordinate unavailable');
	const scratch = createRepositoryFixture(root);
	const proof: Record<string, unknown> = {
		protocol: `maven-${origin}-installed-default-render-v1`, schemaVersion: 1, kind: 'java',
		origin, ...proofExpectation, platform, network: { cold: 'bridge', warm: 'none' },
		archiveSource: origin === 'public' ? 'central' : 'proof-candidate',
		workflowCommit: process.env.GITHUB_SHA ?? git(['rev-parse', 'HEAD'], root).trim(),
		run: Number(process.env.GITHUB_RUN_ID ?? 0), attempt: Number(process.env.GITHUB_RUN_ATTEMPT ?? 0),
	};
	try {
		for (const path of ['consumer/src/main/java', 'repo', 'home', 'runtime-cache', 'runtime-tmp']) mkdirSync(join(scratch, path), { recursive: true });
		const pomBytes = readFileSync(join(request.directory, pom.name));
		if (mavenDigest(pomBytes) !== pom.sha256) throw new Error('Candidate POM changed before consumer proof');
		const [group, artifact] = candidate.package.split(':') as [string, string];
		if (origin === 'candidate') {
			const directory = join(scratch, 'candidate-repo', candidate.coordinate);
			mkdirSync(directory, { recursive: true });
			for (const item of [jar, pom]) {
				const bytes = readFileSync(join(request.directory, item.name));
				if (bytes.length !== item.bytes || mavenDigest(bytes) !== item.sha256) throw new Error('Candidate archive changed before installation');
				writeFileSync(join(directory, item.name), bytes);
				for (const hash of ['sha1', 'md5']) writeFileSync(join(directory, `${item.name}.${hash}`), createHash(hash).update(bytes).digest('hex'));
			}
		}
		prepareJavaConsumer(scratch, pomBytes.toString(), group, artifact, candidate.version, origin === 'candidate');
		runJavaProofToolbox(scratch, ['mvn', '--batch-mode', '--strict-checksums', '--no-transfer-progress', '-Dmaven.repo.local=/proof/repo', '-DskipTests', 'package'], true);
		const installed = join(scratch, 'repo', candidate.coordinate);
		const sourceMarkers = readFileSync(join(installed, '_remote.repositories'), 'utf8');
		for (const item of [jar, pom]) {
			const bytes = readFileSync(join(installed, item.name));
			if (bytes.length !== item.bytes || mavenDigest(bytes) !== item.sha256
				|| sourceMarkers.split('\n').filter(line => line.startsWith(`${item.name}>`)).join('\n') !== `${item.name}>${proof.archiveSource}=`) throw new Error('Maven resolved dependency from an unexpected source or bytes');
		}
		Object.assign(proof, verifyInstalledJavaRuntime(scratch, `/proof/repo/${candidate.coordinate}/${jar.name}`, pomBytes.toString(), manifestBytes, manifest, engine));
	} finally { rmSync(scratch, { recursive: true, force: true }); }
	const result = { ...proof, result: 'passed', scratchRemoved: !existsSync(scratch) };
	validateMavenConsumerReceipt(result, { ...proofExpectation, origin });
	return result;
}

if (import.meta.main) {
	try {
		const { values } = parseArgs({ options: {
			candidate: { type: 'string' }, tag: { type: 'string' }, promotion: { type: 'string' }, origin: { type: 'string' },
			'allow-downloads': { type: 'boolean', default: false },
		}, strict: true });
		if (!values.candidate || !values.tag || !values.promotion || !/^[1-9]\d*$/u.test(values.promotion)
			|| (values.origin !== 'candidate' && values.origin !== 'public') || !values['allow-downloads'])
			throw new Error('Explicit candidate, tag, promotion, origin and download consent required');
		const proof = await proveMavenConsumer(values.origin, { directory: values.candidate, tag: values.tag, promotion: Number(values.promotion) });
		console.log(JSON.stringify(proof, null, 2));
	} catch { console.error('Maven consumer proof failed or lacks exact certified admission.'); process.exitCode = 1; }
}
