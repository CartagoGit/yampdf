/** Read-only public distribution plan and sequential isolated proof coordinator. */
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { basename, dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { resolvePackageDistributions } from '../../../libs/package-downloads/downloads.registry.ts';
import type { PackageDistribution } from '../../../libs/package-downloads/downloads.model.ts';
import { git, ROOT } from '../release/engine/git.helper.ts';
import { tryParseVersion } from '../release/engine/version.helper.ts';
import { assertPublicProofOutput, runPublicConsumerProof } from './public-consumer-proof.script.ts';
import { createRepositoryFixture } from '../cache/repository-cache.service.ts';
import { readRegistryGithub, registryEvidenceSha256 } from '../release/engine/registry-workflow-artifact.service.ts';
import { mavenBundleLayout, parseReceipt } from './registry-candidate.script.ts';
import { proveMavenConsumer } from './maven-public-consumer-proof.script.ts';

type ComponentDefinition = { tagPrefix: string; registry: string | null };
type MatrixCatalog = { components: Record<string, ComponentDefinition> };
type AdditionalChannel = { id: string; registry: string; packageName: string; format: string; status: string };
type DistributionCatalog = { candidateFormats: Record<string, { plannedRegistry?: string; additionalChannels?: AdditionalChannel[] }> };
type ReleaseVersions = { versions: Record<string, string> };
export interface MatrixLane {
	component: string;
	channel?: string;
	registry: string;
	version: string;
	componentTag: string;
	commit: string;
	publicUrl: string | null;
	installation: string | null;
	status: 'unverified' | 'ready';
}

/** The candidate catalog determines required lanes, including planned registries. */
export function planMatrixLanes(catalog: MatrixCatalog, distribution: DistributionCatalog, release: ReleaseVersions,
	packages: readonly PackageDistribution[], resolveTag: (tag: string) => string): MatrixLane[] {
	return Object.entries(distribution.candidateFormats).flatMap(([component, format]) => {
		const definition = catalog.components[component];
		const version = release.versions[component];
		const registry = definition?.registry ?? format.plannedRegistry;
		if (!definition || !registry || !version || !tryParseVersion(version)) throw new Error(`Missing matrix release identity for ${component}`);
		const componentTag = `${definition.tagPrefix}${version}`;
		const commit = resolveTag(componentTag);
		const item = packages.find(value => value.identity.componentId === component);
		const installation = item?.installation;
		const verified = item?.identity.published === true && item.verifiedPublishedVersion === version
			&& item.identity.registry === registry && item.releasedCommit === commit && installation?.kind === 'published' && installation.version === version;
		const primary: MatrixLane = { component, registry, version, componentTag, commit, publicUrl: verified ? installation.url : null,
			installation: verified ? installation.command : null, status: verified ? 'ready' : 'unverified' };
		const seen = new Set([registry]);
		const additional = (format.additionalChannels ?? []).map((channel): MatrixLane => {
			if (!/^[a-z0-9-]+$/u.test(channel.id) || !/^[a-z0-9-]+$/u.test(channel.registry) || seen.has(channel.registry)) throw new Error('Invalid or duplicate native distribution channel');
			seen.add(channel.registry);
			return { component, channel: channel.id, registry: channel.registry, version, componentTag, commit,
				publicUrl: null, installation: null, status: 'unverified' };
		});
		return [primary, ...additional];
	});
}

export function planPublicDistributionMatrix(tag: string, root = ROOT) {
	if (!tag.startsWith('v') || !tryParseVersion(tag.slice(1))) throw new Error('Exact project release tag required');
	const resolveTag = (name: string) => {
		const ref = `refs/tags/${name}`;
		if (git(['cat-file', '-t', ref], root).trim() !== 'tag') throw new Error(`Expected annotated tag ${name}`);
		return git(['rev-parse', `${ref}^{commit}`], root).trim();
	};
	const commit = resolveTag(tag);
	git(['merge-base', '--is-ancestor', commit, 'refs/remotes/origin/main'], root);
	const read = <T>(file: string): T => JSON.parse(git(['show', `${commit}:releases/${file}.json`], root));
	const distribution = read<DistributionCatalog>('distribution');
	const lanes = planMatrixLanes(read<MatrixCatalog>('components'), distribution, read<ReleaseVersions>('state'),
		resolvePackageDistributions(root), name => {
			const componentCommit = resolveTag(name);
			git(['merge-base', '--is-ancestor', componentCommit, commit], root);
			return componentCommit;
		});
	const nativeChannels = distribution.candidateFormats.core?.additionalChannels ?? [];
	const coverageBlockers = ['conan-center', 'vcpkg'].filter(registry => !nativeChannels.some(channel => channel.registry === registry))
		.map(registry => `C and C++ public registry channel ${registry} is not yet declared in the certified catalog`);
	return { schemaVersion: 1, tag, commit, lanes, coverageBlockers };
}

/** A verified listing is only a prerequisite; each live lane must return a fresh proof. */
export async function executeMatrixLanes(lanes: readonly MatrixLane[], prove: (lane: MatrixLane) => Promise<{ receiptSha256: string; receiptFile: string } | null>) {
	const results = [];
	for (const lane of lanes) {
		if (lane.status !== 'ready') {
			results.push({ ...lane, result: 'pending', reason: 'Public installation receipt unavailable' });
			continue;
		}
		try {
			const proof = await prove(lane);
			results.push(proof && /^[a-f0-9]{64}$/u.test(proof.receiptSha256) && /^[a-zA-Z0-9._-]+\.json$/u.test(proof.receiptFile)
				? { ...lane, result: 'passed', ...proof }
				: { ...lane, result: 'pending', reason: 'Public proof runner unavailable' });
		} catch {
			results.push({ ...lane, result: 'failed', reason: 'Public consumer proof failed' });
		}
	}
	return { complete: results.length > 0 && results.every(lane => lane.result === 'passed'), results };
}

interface HostedCandidateReceipt {
	kind: string;
	version: string;
	commit: string;
	workflowCommit: string;
	run: number;
	attempt: number;
	packagePromotion: number;
}

interface PythonMatrixReceipt extends HostedCandidateReceipt {
	files: { file: string }[];
	recovery?: { candidateReceiptSha256: string };
}

export function pythonArtifactInventory(receipt: PythonMatrixReceipt): string[] {
	if (!Array.isArray(receipt.files) || receipt.files.length !== 2 || !receipt.files.every(({ file }) => /^[a-zA-Z0-9._+-]+\.(?:whl|tar\.gz)$/u.test(file))
		|| new Set(receipt.files.map(({ file }) => file)).size !== 2) throw new Error('Invalid Python publication archive inventory');
	return ['SHA256SUMS', 'provenance.json', 'receipt.json', ...receipt.files.map(({ file }) => file)].sort();
}

interface MavenMatrixReceipt extends HostedCandidateReceipt {
	archives: { name: string; bytes: number; sha256: string }[];
}

/** The candidate receipt includes the private signing rehearsal artifacts; bind the four public archives to the publication record. */
export function mavenArtifactInventory(receipt: MavenMatrixReceipt, rawCandidate: unknown): string[] {
	const candidate = parseReceipt(rawCandidate);
	const expected = mavenBundleLayout(receipt.version).files;
	if (candidate.component !== 'java' || candidate.version !== receipt.version || candidate.commit !== receipt.commit
		|| !Array.isArray(receipt.archives) || receipt.archives.length !== expected.length
		|| !expected.every(name => {
			const publicFiles = receipt.archives.filter(file => file.name === name);
			return publicFiles.length === 1 && candidate.artifacts.filter(file => file.file === name && file.bytes === publicFiles[0]!.bytes && file.sha256 === publicFiles[0]!.sha256).length === 1;
		})) throw new Error('Maven publication and candidate archive identities differ');
	const names = candidate.artifacts.map(file => file.file);
	if (names.length !== expected.length + 2 || new Set(names).size !== names.length || names.some(name => !/^[a-zA-Z0-9][a-zA-Z0-9._+-]*$/u.test(name)))
		throw new Error('Invalid Maven candidate archive inventory');
	const inventory = ['SHA256SUMS', 'provenance.json', 'receipt.json', ...names].sort();
	if (new Set(inventory).size !== inventory.length) throw new Error('Duplicate Maven candidate artifact member');
	return inventory;
}

function publicationReceipt<T extends HostedCandidateReceipt>(lane: MatrixLane, kind: string): T {
	const state = JSON.parse(readFileSync(join(ROOT, 'releases/state.json'), 'utf8'));
	const receipt = (state.publicationHistory?.[lane.component]?.[lane.version] ?? state.publicationReceipts?.[lane.component]) as T | undefined;
	if (!receipt || receipt.kind !== kind || receipt.version !== lane.version || receipt.commit !== lane.commit
		|| !/^[a-f0-9]{40}$/u.test(receipt.workflowCommit) || ![receipt.run, receipt.attempt, receipt.packagePromotion].every(value => Number.isSafeInteger(value) && value > 0))
		throw new Error('Exact public publication identity unavailable');
	return receipt;
}

/** Download the exact candidate from its verified publisher run, never an arbitrary local archive. */
async function withHostedCandidate(receipt: HostedCandidateReceipt, resolveInventory: (readMember: (file: string) => Buffer) => string[], prove: (directory: string, promotion: number) => Promise<unknown>) {
	const name = `registry-candidate-${receipt.run}-${receipt.attempt}`;
	const list = JSON.parse(readRegistryGithub(`actions/runs/${receipt.run}/artifacts?per_page=100`).toString());
	if (list.total_count > 100 || !Array.isArray(list.artifacts)) throw new Error('Registry candidate artifact inventory exceeds bound');
	const matches = list.artifacts.filter((item: any) => item.name === name);
	const artifact = matches[0];
	if (matches.length !== 1 || artifact.expired || !Number.isSafeInteger(artifact.id) || artifact.id <= 0
		|| artifact.workflow_run?.id !== receipt.run || artifact.workflow_run.head_sha !== receipt.workflowCommit) throw new Error('Exact Registry candidate artifact unavailable');
	const archive = readRegistryGithub(`actions/artifacts/${artifact.id}/zip`);
	if (artifact.digest !== `sha256:${registryEvidenceSha256(archive)}`) throw new Error('Registry candidate artifact digest differs');
	const scratch = createRepositoryFixture(ROOT);
	try {
		const zip = join(scratch, 'candidate.zip');
		const directory = join(scratch, 'candidate');
		mkdirSync(directory, { mode: 0o700 });
		writeFileSync(zip, archive, { mode: 0o600, flag: 'wx' });
		const names = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8', timeout: 10_000, maxBuffer: 64 * 1024 }).trim().split('\n').sort();
		const readMember = (file: string) => execFileSync('unzip', ['-p', zip, file], { timeout: 10_000, maxBuffer: 16 * 1024 * 1024 });
		const inventory = resolveInventory(readMember);
		if (JSON.stringify(names) !== JSON.stringify(inventory)) throw new Error('Unexpected registry candidate artifact members');
		for (const file of inventory) {
			writeFileSync(join(directory, file), readMember(file), { mode: 0o600, flag: 'wx' });
		}
		return await prove(directory, receipt.packagePromotion);
	} finally { rmSync(scratch, { recursive: true, force: true }); }
}

async function withPythonCandidate(lane: MatrixLane, prove: (directory: string, promotion: number) => Promise<unknown>, retainedDirectory?: string) {
	const receipt = publicationReceipt<PythonMatrixReceipt>(lane, 'verified-pypi-publication');
	if (retainedDirectory) {
		const digest = receipt.recovery?.candidateReceiptSha256;
		const path = join(retainedDirectory, 'receipt.json');
		const info = lstatSync(path);
		if (!info.isFile() || info.isSymbolicLink() || info.size < 1 || info.size > 1024 * 1024) throw new Error('Invalid retained candidate receipt');
		if (typeof digest !== 'string' || !/^[a-f0-9]{64}$/u.test(digest)
			|| registryEvidenceSha256(readFileSync(path)) !== digest) throw new Error('Retained candidate differs from the verified recovery receipt');
		return prove(retainedDirectory, receipt.packagePromotion);
	}
	return withHostedCandidate(receipt, () => pythonArtifactInventory(receipt), prove);
}

async function replayMaven(lane: MatrixLane, path: string) {
	const receipt = publicationReceipt<MavenMatrixReceipt>(lane, 'verified-maven-publication');
	assertPublicProofOutput(ROOT, path);
	const proof = await withHostedCandidate(receipt, read => mavenArtifactInventory(receipt, JSON.parse(read('receipt.json').toString())),
		(directory, promotion) => proveMavenConsumer('public', { directory, tag: lane.componentTag, promotion }));
	writeFileSync(path, `${JSON.stringify(proof, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
	return proof;
}

if (import.meta.main) {
	try {
		const { values, positionals } = parseArgs({ options: { tag: { type: 'string' }, live: { type: 'boolean' }, output: { type: 'string' }, 'python-candidate': { type: 'string' } }, strict: true });
		if (!values.tag || positionals.length || values['python-candidate'] && !values.live) throw new Error('Use --tag=vVERSION [--live --output=ABS_NEW_CHECKPOINT_JSON [--python-candidate=RETAINED_RECOVERY_DIR]]');
		const plan = planPublicDistributionMatrix(values.tag);
		if (!values.live) console.log(JSON.stringify({ mode: 'plan', ...plan }, null, 2));
		else {
			if (!values.output) throw new Error('Live proof requires a new checkpoint output');
			assertPublicProofOutput(ROOT, values.output);
			const result = await executeMatrixLanes(plan.lanes, async lane => {
				const kind = lane.component === 'ts' ? 'npm' : lane.component === 'php' ? 'php' : lane.component === 'python' ? 'python' : lane.component === 'java' ? 'maven' : null;
				if (!kind) return null;
				const path = join(dirname(values.output!), `${basename(values.output!, '.json')}-${lane.component}-${lane.version}-public-consumer.json`);
				const args = [kind, lane.version, lane.commit, `--output=${path}`, '--live', ...(kind === 'php' ? ['--exact'] : [])];
				const proof = kind === 'maven' ? await replayMaven(lane, path) : kind === 'python'
					? await withPythonCandidate(lane, (directory, promotion) => runPublicConsumerProof([...args, `--candidate=${directory}`, `--promotion=${promotion}`]), values['python-candidate'])
					: await runPublicConsumerProof(args);
				if (!proof || typeof proof !== 'object' || !('result' in proof) || proof.result !== 'passed') throw new Error('Consumer producer did not pass');
				return { receiptSha256: createHash('sha256').update(readFileSync(path)).digest('hex'), receiptFile: basename(path) };
			});
			const report = { mode: 'live', ...plan, ...result, complete: result.complete && plan.coverageBlockers.length === 0 };
			writeFileSync(values.output, `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
			console.log(JSON.stringify(report, null, 2));
			if (!report.complete) process.exitCode = 1;
		}
	} catch (error) {
		console.error(error instanceof Error ? error.message : 'Public distribution proof failed');
		process.exitCode = 1;
	}
}
