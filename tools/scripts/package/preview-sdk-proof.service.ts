import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { chmod, copyFile, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { nativePlatformTargets, nativeTargetForCurrentRuntime } from '../../../libs/native/platform-package.service.ts';
import { parseWorkerAssetManifest, verifyWorkerBuildReceipts, workerAssetFilename, type WorkerAsset, type WorkerAssetManifest } from '../../../libs/native/worker-assets.service.ts';
import { verifyPinnedPreviewTestBrowser } from '../../../libs/native/native.helper.ts';
import { prepareProjectionEngine } from '../../../apps/preview/src/server/projection-engine.service.ts';
import { DOTNET_SDK_FILES, type SdkRenderEnvironment } from '../../../apps/preview/src/server/sdk-execution.service.ts';
import { DOTNET_SDK_LAUNCHER } from '../../../apps/preview/src/server/projection-resource.service.ts';
import { verifyNpmWorkerManifestIdentity } from './npm-worker-input.service.ts';
import { formatManifestVersion, parseVersion, tryParseVersion } from '../release/engine/version.helper.ts';
import { verifyRegistryReceipt } from './registry-candidate.script.ts';
import { git } from '../release/engine/git.helper.ts';
import { readRegistryGithub, readRegistryWorkflowArchive } from '../release/engine/registry-workflow-artifact.service.ts';
import { fingerprintPreviewWorkerBuild } from './preview-sdk-proof-gate.service.ts';
import {
	previewSdkComponents,
	previewSdkComponentsAt,
	type PreviewBaseSdkComponent,
	verifyPreviewProjectRehearsal,
	type PreviewProjectRehearsal,
	type PreviewProjectRelease,
	type PreviewSdkComponent as Component,
} from './preview-project-rehearsal.service.ts';

const digestPattern = /^[a-f0-9]{64}$/u;
const revisionPattern = /^[a-f0-9]{40}$/u;
const receiptLimit = 64 * 1024;
const archiveLimit = 64 * 1024 * 1024;
const fileLimit = 16 * 1024 * 1024;

interface ArchiveReceipt {
	readonly file: string;
	readonly bytes: number;
	readonly sha256: string;
}
interface CandidateReceipt {
	readonly schemaVersion: 1;
	readonly component: Component;
	readonly commit: string;
	readonly version: string;
	readonly artifacts: readonly ArchiveReceipt[];
}
interface CandidateProvenance {
	readonly schemaVersion: 1;
	readonly component: Component;
	readonly tag: string;
	readonly pullRequest: number;
	readonly commit: string;
	readonly version: string;
	readonly certifiedCandidate: string;
}
interface PreparedInstall {
	readonly directory: string;
	readonly revision: string;
	readonly version: string;
	readonly origin: 'package';
	readonly sha256: string;
	readonly dotnet?: NonNullable<SdkRenderEnvironment['installation']['dotnet']>;
}
interface PreparedWorker {
	readonly path: string;
	readonly version: string;
	readonly revision: string;
	readonly sha256: string;
	readonly origin: 'package';
	readonly releaseTag: string;
	readonly manifestPath: string;
	readonly manifestSha256: string;
}
interface VerifiedEngine {
	readonly version: string;
	readonly sha256: string;
	readonly archiveSha256?: string;
}
interface PreparedEngine extends VerifiedEngine {
	readonly path: string;
}
type SdkInstallations<Install> = Record<PreviewBaseSdkComponent, Install> & Partial<Record<'dotnet', Install>>;
type RuntimeObservation = { readonly runtimeVersion: string; readonly architecture: string; readonly system: string };
type SdkRuntimeObservations = Record<'node' | 'python' | 'php', RuntimeObservation> & Partial<Record<'dotnet', RuntimeObservation>>;

export interface SdkProofManifests {
	readonly plan: {
		readonly worker: PreparedWorker;
		readonly engine: PreparedEngine;
		readonly installations: SdkInstallations<PreparedInstall & { readonly archive: { readonly path: string; readonly sha256: string } }>;
		readonly observedRuntimes: SdkRuntimeObservations;
	};
	readonly preview: {
		readonly schema: 1;
		readonly worker: PreparedWorker;
		readonly engine: PreparedEngine;
		readonly installations: SdkInstallations<PreparedInstall>;
		readonly observedRuntimes: SdkRuntimeObservations;
	};
}
export interface SdkProofInput {
	/** Each SDK required by the candidate revision has a directory with its receipt and archives. */
	readonly receipts: string;
	/** Exact project GitHub Release asset bundle containing worker-assets.json, worker-builds.json and binaries. */
	readonly workerBundle: string;
	readonly enginePath: string;
	readonly output: string;
	readonly repositoryRoot: string;
	readonly projectRelease?: PreviewProjectRelease;
	readonly retainedWorkerReceipt?: string;
}
export interface SdkProofServices {
	readonly verifyEngine: (path: string) => VerifiedEngine | Promise<VerifiedEngine>;
	readonly observeRuntimes: () => SdkProofManifests['preview']['observedRuntimes'];
	/** Test seams for deterministic synthetic fixtures. The CLI never accepts these overrides. */
	readonly verifyCandidateReceipt?: typeof verifyRegistryReceipt;
	readonly verifyProjectRelease?: typeof verifyPreviewProjectRehearsal;
	readonly verifyTaggedProvenance?: (provenance: CandidateProvenance, root: string) => void;
	readonly verifyManifestIdentity?: (manifest: WorkerAssetManifest, revision: string) => void;
	readonly installDotnet?: typeof installDotnetLauncher;
}

function record(value: unknown, label: string): Record<string, unknown> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`Invalid ${label}`);
	return value as Record<string, unknown>;
}
function safeChild(root: string, value: string): string {
	if (!value || isAbsolute(value) || value.split(/[\\/]/u).some((part) => part === '..' || part === '')) throw new Error('Artifact path leaves its receipt directory');
	const path = resolve(root, value);
	const from = relative(root, path);
	if (!from || from === '..' || from.startsWith(`..${sep}`) || isAbsolute(from)) throw new Error('Artifact path leaves its receipt directory');
	return path;
}
async function hashFile(path: string, maximum = archiveLimit): Promise<{ bytes: number; sha256: string }> {
	const info = await lstat(path);
	if (!info.isFile() || info.isSymbolicLink() || info.size < 1 || info.size > maximum) throw new Error('Invalid or oversized proof artifact');
	const hash = createHash('sha256');
	let bytes = 0;
	for await (const chunk of createReadStream(path)) {
		bytes += chunk.length;
		if (bytes > maximum) throw new Error('Proof artifact exceeds its byte limit');
		hash.update(chunk);
	}
	return { bytes, sha256: hash.digest('hex') };
}
async function readJson(path: string, maximum: number, label: string): Promise<unknown> {
	try {
		const info = await lstat(path);
		if (!info.isFile() || info.isSymbolicLink() || info.size < 1 || info.size > maximum) throw new Error('size/type');
		return JSON.parse(await readFile(path, 'utf8')) as unknown;
	} catch {
		throw new Error(`Invalid or missing ${label}`);
	}
}
type SdkArchiveFormat = 'tar' | 'zip' | 'nuget';

function archiveList(path: string, format: SdkArchiveFormat): string[] {
	const args = format === 'tar' ? ['-tzf', path] : ['-Z1', path];
	const result = spawnSync(format === 'tar' ? 'tar' : 'unzip', args, { encoding: 'utf8', timeout: 10_000, maxBuffer: 128 * 1024 });
	if (result.status !== 0 || result.error) throw new Error('Could not inspect a verified SDK archive');
	const names = result.stdout.split('\n').filter(Boolean);
	if (!names.length || names.length > 256 || names.some((name) => {
		if (format === 'nuget' && name === '[Content_Types].xml') return false;
		return !/^[A-Za-z0-9._/+@-]+$/u.test(name) || name.startsWith('/')
			|| name.split('/').some((part) => part === '..' || part === '.');
	})) throw new Error('SDK archive has unsafe or excessive members');
	if (new Set(names).size !== names.length) throw new Error('SDK archive has duplicate members');
	return names;
}
function archiveMember(path: string, member: string, format: SdkArchiveFormat): Buffer {
	if (!/^[A-Za-z0-9._/+@-]+$/u.test(member) || member.startsWith('-')) throw new Error('Invalid SDK archive member name');
		const args = format === 'tar' ? ['-xOzf', path, '--', member] : ['-p', path, member];
	const result = spawnSync(format === 'tar' ? 'tar' : 'unzip', args, { encoding: 'buffer', timeout: 10_000, maxBuffer: fileLimit });
	if (result.status !== 0 || result.error || !Buffer.isBuffer(result.stdout) || result.stdout.length > fileLimit) {
		throw new Error(`Could not read verified SDK archive member ${member}`);
	}
	return result.stdout;
}
function verifyTaggedProvenance(provenance: CandidateProvenance, root: string): void {
	const execute = (args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8', timeout: 5_000, maxBuffer: 128 * 1024 }).trim();
	const tagRef = `refs/tags/${provenance.tag}`;
	if (execute(['cat-file', '-t', tagRef]) !== 'tag'
		|| execute(['rev-parse', '--verify', `${tagRef}^{commit}`]) !== provenance.commit
		|| execute(['rev-parse', '--verify', `${provenance.certifiedCandidate}^{commit}`]) !== provenance.certifiedCandidate
		|| execute(['rev-parse', `${provenance.certifiedCandidate}^{tree}`]) !== execute(['rev-parse', `${provenance.commit}^{tree}`])) {
		throw new Error(`Registry provenance does not match the annotated ${provenance.tag} release`);
	}
	const ledger = JSON.parse(execute(['show', `${provenance.commit}:releases/state.json`])) as { versions?: Record<string, string> };
	if (ledger.versions?.[provenance.component] !== provenance.version) {
		throw new Error(`Registry provenance version does not match the ${provenance.component} release ledger`);
	}
}
function verifyProvenanceIdentity(value: unknown, component: Component): CandidateProvenance {
	const provenance = record(value, `${component} candidate provenance`);
	if (provenance.schemaVersion !== 1 || provenance.component !== component || typeof provenance.tag !== 'string'
		|| !Number.isSafeInteger(provenance.pullRequest) || (provenance.pullRequest as number) < 1
		|| typeof provenance.commit !== 'string' || !revisionPattern.test(provenance.commit)
		|| typeof provenance.version !== 'string' || typeof provenance.certifiedCandidate !== 'string'
		|| !revisionPattern.test(provenance.certifiedCandidate)) throw new Error(`Invalid ${component} registry candidate provenance`);
	return provenance as unknown as CandidateProvenance;
}
async function verifyReceipt(directory: string, component: Component, services: SdkProofServices, repositoryRoot: string, rehearsal?: PreviewProjectRehearsal): Promise<{ receipt: CandidateReceipt; archive: string; artifact: ArchiveReceipt; provenance?: CandidateProvenance }> {
	const root = resolve(directory);
	const value = record(await readJson(join(root, 'receipt.json'), receiptLimit, `${component} receipt`), `${component} receipt`);
	if (value.schemaVersion !== 1 || value.component !== component || typeof value.commit !== 'string'
		|| !revisionPattern.test(value.commit) || typeof value.version !== 'string' || !Array.isArray(value.artifacts)
		|| value.artifacts.length < 1 || value.artifacts.length > 8) throw new Error(`Invalid ${component} registry receipt identity`);
	const receipt = value as unknown as CandidateReceipt;
	let provenance: CandidateProvenance | undefined;
	if (rehearsal) {
		if (receipt.commit !== rehearsal.commit || receipt.version !== rehearsal.versions[component]) {
			throw new Error(`${component} receipt differs from the certified project rehearsal revision or ledger version`);
		}
	} else {
		provenance = verifyProvenanceIdentity(await readJson(join(root, 'provenance.json'), receiptLimit, `${component} candidate provenance`), component);
		if (provenance.commit !== receipt.commit || provenance.version !== receipt.version) {
			throw new Error(`${component} registry receipt differs from its certified candidate provenance`);
		}
		const prefix = `${component}/v`;
		if (provenance.tag !== `${prefix}${receipt.version}`) throw new Error(`${component} provenance tag disagrees with its candidate version`);
		(services.verifyTaggedProvenance ?? verifyTaggedProvenance)(provenance, repositoryRoot);
	}
	const expected = { component, commit: receipt.commit, version: receipt.version };
	const verified = await (services.verifyCandidateReceipt ?? verifyRegistryReceipt)(root, expected, value, rehearsal ? ['linux-x64-glibc'] : []);
	const eligible = verified.artifacts.filter(({ file }) => component === 'ts' ? file.endsWith('.tgz')
		: component === 'python' ? file.endsWith('.whl') : component === 'dotnet' ? file.endsWith('.nupkg') : file.endsWith('.zip'));
	if (eligible.length !== 1) throw new Error(`Expected one installable ${component} archive in its verified receipt`);
	const artifact = eligible[0]!;
	return { receipt: verified as CandidateReceipt, archive: safeChild(root, artifact.file), artifact, ...(provenance && { provenance }) };
}
async function verifyWorkerBundle(directory: string, npmManifest: WorkerAssetManifest, commit: string): Promise<{ manifest: WorkerAssetManifest; assets: WorkerAsset[] }> {
	const root = await realpath(resolve(directory));
	const manifestPath = join(root, 'worker-assets.json');
	const workerManifest = parseWorkerAssetManifest(await readJson(manifestPath, 128 * 1024, 'worker asset manifest'));
	if (workerManifest.revision !== commit || workerManifest.releaseTag !== npmManifest.releaseTag
		|| workerManifest.coreVersion !== npmManifest.coreVersion || JSON.stringify(workerManifest.assets) !== JSON.stringify(npmManifest.assets)) {
		throw new Error('The npm worker manifest does not match the exact project release worker assets');
	}
	verifyWorkerBuildReceipts(await readJson(join(root, 'worker-builds.json'), 128 * 1024, 'worker build receipts'), workerManifest);
	const sumPath = join(root, 'SHA256SUMS');
	const sumInfo = await lstat(sumPath);
	if (!sumInfo.isFile() || sumInfo.isSymbolicLink() || sumInfo.size < 1 || sumInfo.size > 64 * 1024) throw new Error('Invalid worker checksum manifest');
	const sums = await readFile(sumPath, 'utf8');
	if (sums.length > 64 * 1024) throw new Error('Worker checksum manifest exceeds its limit');
	const expectedFiles = new Set(['worker-assets.json', 'worker-builds.json', 'worker-notices.tar.gz', ...workerManifest.assets.map(({ filename }) => filename)]);
	const listed = new Map<string, string>();
	for (const line of sums.trimEnd().split('\n')) {
		const match = /^([a-f0-9]{64})  ([A-Za-z0-9._-]+)$/u.exec(line);
		if (!match || listed.has(match[2]!)) throw new Error('Invalid worker checksum manifest');
		listed.set(match[2]!, match[1]!);
	}
	if (listed.size !== expectedFiles.size || [...expectedFiles].some((file) => !listed.has(file))) throw new Error('Worker checksum manifest does not cover the release bundle');
	for (const file of expectedFiles) {
		const info = await lstat(join(root, file));
		if (!info.isFile() || info.isSymbolicLink()) throw new Error(`Worker release asset is not a regular file: ${file}`);
		const measured = await hashFile(join(root, file));
		if (listed.get(file) !== measured.sha256) throw new Error(`Worker release checksum mismatch for ${file}`);
	}
	const assets: WorkerAsset[] = [];
	for (const asset of workerManifest.assets) {
		const measured = await hashFile(join(root, asset.filename));
		if (measured.bytes !== asset.bytes || measured.sha256 !== asset.sha256) throw new Error(`Worker release asset mismatch for ${asset.target}`);
		assets.push(asset);
	}
	return { manifest: workerManifest, assets };
}
export interface PreviewWorkerReuseInput {
	readonly current: PreviewProjectRelease;
	readonly previous: PreviewProjectRelease;
	readonly workflowRun: number;
	readonly attempt: number;
	readonly output: string;
	readonly repositoryRoot: string;
}

interface PreviewWorkerReuseServices {
	readonly read?: (path: string) => Buffer;
	readonly verifyProjectRelease?: typeof verifyPreviewProjectRehearsal;
}

const workerBundleLimit = 128 * 1024 * 1024;
const canonicalWorkerRepository = 'CartagoGit/yampdf';
const previewWorkerWorkflow = '.github/workflows/preview-sdk-proof.yml';
const npmWorkerWorkflow = '.github/workflows/publish-npm.yml';
const workerRecipe = `${canonicalWorkerRepository}/.github/workflows/worker-artifacts.yml`;
const npmPreviewJob = 'packaged-preview-proof / package-execution';

interface WorkerWorkflowJob {
	readonly name?: string;
	readonly status?: string;
	readonly conclusion?: string;
	readonly run_id?: number;
	readonly run_attempt?: number;
	readonly head_sha?: string;
	readonly steps?: readonly WorkerWorkflowJob[];
}

function uniqueSuccessfulJob(jobs: readonly WorkerWorkflowJob[], match: (name: string) => boolean) {
	const matched = jobs.filter(job => typeof job?.name === 'string' && match(job.name));
	const [job] = matched;
	return matched.length === 1 && job?.status === 'completed' && job.conclusion === 'success' ? job : undefined;
}

function verifyPreviousWorkerWorkflow(
	run: number, attempt: number, commit: string, read: (path: string) => Buffer,
) {
	const path = `actions/runs/${run}/attempts/${attempt}`;
	const workflow = JSON.parse(read(path).toString('utf8'));
	const npm = workflow.path === npmWorkerWorkflow;
	if (workflow.id !== run || workflow.run_attempt !== attempt || workflow.status !== 'completed'
		|| (workflow.conclusion !== 'success' && !(npm && workflow.conclusion === 'failure'))
		|| workflow.head_sha !== commit || workflow.head_branch !== 'main'
		|| (!npm && workflow.path !== previewWorkerWorkflow) || workflow.event !== 'workflow_dispatch'
		|| workflow.repository?.full_name !== canonicalWorkerRepository || workflow.head_repository?.full_name !== canonicalWorkerRepository) {
		throw new Error('Expected a trusted workflow attempt for the original worker release');
	}
	const { total_count: totalCount, jobs } = JSON.parse(read(`${path}/jobs?per_page=100`).toString('utf8')) as {
		total_count: number;
		jobs: WorkerWorkflowJob[];
	};
	if (!Number.isSafeInteger(totalCount) || !Array.isArray(jobs) || jobs.length !== totalCount || totalCount > 100) {
		throw new Error('Invalid original worker workflow job list');
	}
	const prefix = npm ? 'build-worker-artifacts /' : 'prepare-workers /';
	const source = uniqueSuccessfulJob(jobs, name => name === `${prefix} certify-source`);
	const assembly = uniqueSuccessfulJob(jobs, name => name === `${prefix} assemble-artifacts`);
	const targets = nativePlatformTargets();
	if (!source || !assembly || !targets.every(({ id }) => uniqueSuccessfulJob(jobs, name => name.startsWith(`${prefix} build-worker (${id},`)))) {
		throw new Error('Original worker artifact lacks successful target and assembly evidence');
	}
	if (!npm) return previewWorkerWorkflow;

	const recipes: unknown = workflow.referenced_workflows;
	const resolved = Array.isArray(recipes) && recipes.filter(recipe => typeof recipe?.path === 'string' && recipe.path.startsWith(`${workerRecipe}@`));
	if (!resolved || resolved.length !== 1 || resolved[0].path !== `${workerRecipe}@${commit}`
		|| resolved[0].sha !== commit || resolved[0].ref !== 'refs/heads/main'
		|| jobs.filter(job => job?.name?.startsWith(`${prefix} `)).length !== targets.length + 2
		|| jobs.some(job => job?.run_id !== run || job.run_attempt !== attempt || job.head_sha !== commit || job.status !== 'completed')
		|| !Array.isArray(source.steps) || !uniqueSuccessfulJob(source.steps, name => name === 'Verify the certified promotion and project tag')
		|| !Array.isArray(assembly.steps) || !uniqueSuccessfulJob(assembly.steps, name => name === 'Assemble and verify all certified target artifacts')
		|| !uniqueSuccessfulJob(assembly.steps, name => /^Run actions\/upload-artifact@v[0-9]+$/u.test(name))) {
		throw new Error('Expected the original npm attempt and its exact successful worker recipe');
	}
	const failures = jobs.filter(job => job.conclusion !== 'success' && job.conclusion !== 'skipped');
	if (workflow.conclusion === 'success' ? failures.length !== 0
		: failures.length !== 1 || failures[0]?.name !== npmPreviewJob || failures[0].conclusion !== 'failure'
			|| jobs.filter(job => job.name === npmPreviewJob).length !== 1) {
		throw new Error('Original npm attempt has a failure outside the downstream packaged Preview job');
	}
	return npmWorkerWorkflow;
}

/** Stage verified original worker bytes and receipts without assigning them a new build revision. */
export async function admitPreviewWorkerReuse(input: PreviewWorkerReuseInput, services: PreviewWorkerReuseServices = {}) {
	const { workflowRun, attempt, repositoryRoot } = input;
	if (![workflowRun, attempt].every(number => Number.isSafeInteger(number) && number > 0)) {
		throw new Error('Expected an exact previous worker run and attempt');
	}
	const verify = services.verifyProjectRelease ?? verifyPreviewProjectRehearsal;
	const current = verify(input.current, repositoryRoot);
	const previous = verify(input.previous, repositoryRoot);
	if (previous.commit === current.commit) throw new Error('Worker reuse requires an earlier certified release');
	git(['merge-base', '--is-ancestor', previous.commit, current.commit], repositoryRoot);
	const buildInputs = fingerprintPreviewWorkerBuild(current.commit, repositoryRoot);
	if (fingerprintPreviewWorkerBuild(previous.commit, repositoryRoot) !== buildInputs) {
		throw new Error('Native worker build inputs differ between the certified releases');
	}

	const read = services.read ?? (path => path.endsWith('/zip') ? readRegistryGithub(path, archiveLimit) : readRegistryGithub(path));
	const workflowPath = verifyPreviousWorkerWorkflow(workflowRun, attempt, previous.commit, read);
	const artifactName = `certified-workers-${previous.tag}-${workflowRun}-${attempt}`;
	const archive = readRegistryWorkflowArchive(workflowRun, artifactName, previous.commit, read);
	if (archive.zip.length === 0 || archive.zip.length > archiveLimit) throw new Error('Original worker artifact exceeds the archive limit');
	const output = resolve(input.output);
	const directory = dirname(output);
	await mkdir(directory, { recursive: true, mode: 0o700 });
	if ((await readdir(directory)).includes(basename(output))) throw new Error('Choose a new retained worker output directory');
	const temporary = await mkdtemp(join(directory, '.preview-worker-reuse-'));
	try {
		const zipPath = join(temporary, 'worker-bundle.zip');
		const bundle = join(temporary, 'bundle');
		await mkdir(bundle, { mode: 0o700 });
		await writeFile(zipPath, archive.zip, { flag: 'wx', mode: 0o600 });
		const expected = ['worker-assets.json', 'worker-builds.json', 'worker-notices.tar.gz', 'SHA256SUMS',
			...nativePlatformTargets().map(({ id }) => workerAssetFilename(id))];
		const members = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8', timeout: 10_000, maxBuffer: 64 * 1024 }).trimEnd().split('\n');
		if (members.length !== expected.length || new Set(members).size !== expected.length || expected.some(name => !members.includes(name))) {
			throw new Error('Unexpected original worker artifact inventory');
		}
		let bytes = 0;
		for (const name of expected) {
			const entry = execFileSync('unzip', ['-p', zipPath, name], { timeout: 25_000, maxBuffer: archiveLimit });
			bytes += entry.length;
			if (entry.length === 0 || bytes > workerBundleLimit) throw new Error('Expanded worker artifact exceeds its size limit');
			await writeFile(join(bundle, name), entry, { flag: 'wx', mode: 0o600 });
		}
		const manifest = parseWorkerAssetManifest(await readJson(join(bundle, 'worker-assets.json'), 128 * 1024, 'original worker asset manifest'));
		if (manifest.releaseTag !== previous.tag || manifest.coreVersion !== coreVersionAt(current.commit, repositoryRoot)) {
			throw new Error('Original worker manifest disagrees with the verified release or current core version');
		}
		await verifyWorkerBundle(bundle, manifest, previous.commit);
		await rename(bundle, output);
		return {
			schemaVersion: 1, kind: 'verified-preview-worker-reuse', buildInputs, current, previous,
			workflowRun, attempt, workflowPath, artifact: { name: artifactName, id: archive.id, sha256: archive.sha256 }, manifest,
		} as const;
	} finally {
		await rm(temporary, { recursive: true, force: true });
	}
}


/** Search a bounded window. The selected run still has to pass full artifact admission. */
export async function findPreviewWorkerReuse(
	current: PreviewProjectRelease, output: string, repositoryRoot: string, services: PreviewWorkerReuseServices = {},
) {
	const verify = services.verifyProjectRelease ?? verifyPreviewProjectRehearsal;
	const certified = verify(current, repositoryRoot);
	const read = services.read ?? (path => path.endsWith('/zip') ? readRegistryGithub(path, archiveLimit) : readRegistryGithub(path));
	const sources = [[previewWorkerWorkflow, 'success'], [npmWorkerWorkflow, 'completed']] as const;
	const runs = sources.flatMap(([workflow, status]) => {
		try {
			const path = `actions/workflows/${basename(workflow)}/runs?branch=main&event=workflow_dispatch&status=${status}&per_page=8`;
			const { workflow_runs: candidates } = JSON.parse(read(path).toString('utf8'));
			if (!Array.isArray(candidates) || candidates.length > 8) throw new Error('Invalid worker workflow run list');
			return candidates.filter(run => Number.isSafeInteger(run?.id) && run.id > 0);
		} catch (error) {
			console.error(`Preview worker reuse could not list ${workflow}: ${error instanceof Error ? error.message : String(error)}`);
			return [];
		}
	}).sort((left, right) => right.id - left.id);
	const currentBuildInputs = fingerprintPreviewWorkerBuild(certified.commit, repositoryRoot);
	for (const run of runs) {
		if (!Number.isSafeInteger(run.run_attempt) || run.run_attempt <= 0
			|| typeof run.head_sha !== 'string' || !revisionPattern.test(run.head_sha) || run.head_sha === certified.commit) continue;
		try {
			git(['merge-base', '--is-ancestor', run.head_sha, certified.commit], repositoryRoot);
			if (fingerprintPreviewWorkerBuild(run.head_sha, repositoryRoot) !== currentBuildInputs) continue;
			const { version } = JSON.parse(git(['show', `${run.head_sha}:package.json`], repositoryRoot));
			if (typeof version !== 'string' || !tryParseVersion(version)) continue;
			const promotions = JSON.parse(read(`commits/${run.head_sha}/pulls?per_page=100`).toString('utf8'));
			if (!Array.isArray(promotions) || promotions.length >= 100) continue;
			const matching = promotions.filter(pr => pr.base?.ref === 'main' && pr.head?.ref === 'develop'
				&& pr.state === 'closed' && pr.merged_at && pr.merge_commit_sha === run.head_sha);
			if (matching.length !== 1) continue;
			return await admitPreviewWorkerReuse({
				current, previous: { tag: `v${version}`, pullRequest: matching[0].number },
				workflowRun: run.id, attempt: run.run_attempt, output, repositoryRoot,
			}, { read, verifyProjectRelease: release => release === current ? certified : verify(release, repositoryRoot) });
		} catch (error) {
			console.error(`Preview worker reuse declined for run ${run.id}: ${error instanceof Error ? error.message : String(error)}`);
		}
	}
	return undefined;
}


async function verifyRetainedWorkerProjection(
	original: string, receiptFile: string, current: PreviewProjectRehearsal, repositoryRoot: string,
) {
	const receipt = record(await readJson(receiptFile, receiptLimit, 'retained worker receipt'), 'retained worker receipt');
	const admitted = record(receipt.current, 'retained worker current release');
	const previous = record(receipt.previous, 'retained worker previous release');
	const artifact = record(receipt.artifact, 'retained worker artifact');
	const manifest = parseWorkerAssetManifest(receipt.manifest);
	if (receipt.schemaVersion !== 1 || receipt.kind !== 'verified-preview-worker-reuse'
		|| admitted.tag !== current.tag || admitted.commit !== current.commit || admitted.pullRequest !== current.pullRequest
		|| admitted.certifiedCandidate !== current.certifiedCandidate || previous.tag !== manifest.releaseTag
		|| previous.commit !== manifest.revision || previous.commit === current.commit || !Number.isSafeInteger(previous.pullRequest)
		|| !Number.isSafeInteger(receipt.workflowRun) || (receipt.workflowRun as number) <= 0
		|| !Number.isSafeInteger(receipt.attempt) || (receipt.attempt as number) <= 0
		|| (receipt.workflowPath !== undefined && receipt.workflowPath !== previewWorkerWorkflow && receipt.workflowPath !== npmWorkerWorkflow)
		|| artifact.name !== `certified-workers-${previous.tag}-${receipt.workflowRun}-${receipt.attempt}`
		|| !Number.isSafeInteger(artifact.id) || (artifact.id as number) <= 0
		|| typeof artifact.sha256 !== 'string' || !digestPattern.test(artifact.sha256)
		|| manifest.coreVersion !== coreVersionAt(current.commit, repositoryRoot)) {
		throw new Error('Retained worker receipt does not identify this certified Preview rehearsal');
	}
	const previousRef = `refs/tags/${manifest.releaseTag}`;
	if (git(['cat-file', '-t', previousRef], repositoryRoot).trim() !== 'tag'
		|| git(['rev-parse', '--verify', `${previousRef}^{commit}`], repositoryRoot).trim() !== manifest.revision) {
		throw new Error('Retained worker receipt does not identify the original annotated tag');
	}
	git(['merge-base', '--is-ancestor', manifest.revision, current.commit], repositoryRoot);
	if (receipt.buildInputs !== fingerprintPreviewWorkerBuild(current.commit, repositoryRoot)
		|| receipt.buildInputs !== fingerprintPreviewWorkerBuild(manifest.revision, repositoryRoot)) {
		throw new Error('Retained worker receipt has different native build inputs');
	}
	await verifyWorkerBundle(original, manifest, manifest.revision);
	const distribution = parseWorkerAssetManifest({ ...manifest, releaseTag: current.tag, revision: current.commit });
	return { distribution, receipt };
}

/** Prepare only the distribution manifest and original worker bytes for a private SDK rehearsal. */
export async function projectRetainedPreviewWorkers(
	original: string, receipt: string, current: PreviewProjectRehearsal, output: string, repositoryRoot: string,
) {
	const { distribution } = await verifyRetainedWorkerProjection(original, receipt, current, repositoryRoot);
	await mkdir(output, { mode: 0o700 });
	try {
		for (const asset of distribution.assets) await copyFile(join(original, asset.filename), join(output, asset.filename));
		await writeFile(join(output, 'worker-assets.json'), `${JSON.stringify(distribution, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
	} catch (error) {
		await rm(output, { recursive: true, force: true });
		throw error;
	}
}

function packageJson(bytes: Buffer): Record<string, unknown> {
	try { return record(JSON.parse(bytes.toString('utf8')) as unknown, 'npm package manifest'); }
	catch { throw new Error('Invalid npm package manifest'); }
}
function runtimeObservations(): SdkProofManifests['preview']['observedRuntimes'] {
	const probe = (runtime: 'node' | 'python3' | 'php', code: string, parse: (stdout: string) => { runtimeVersion: string; architecture: string; system: string }) => {
		const args = runtime === 'node' ? ['-e', code] : runtime === 'python3' ? ['-c', code] : ['-r', code];
		const result = spawnSync('/usr/bin/docker', ['run', '--rm', '--network', 'none', 'yampdf-toolbox', runtime, ...args], {
			encoding: 'utf8', timeout: 30_000, maxBuffer: 64 * 1024, env: {},
		});
		if (result.status !== 0 || result.error) throw new Error(`Could not observe the toolbox ${runtime} runtime`);
		return parse(result.stdout.trim());
	};
	return {
		node: probe('node', 'console.log(JSON.stringify({runtimeVersion:process.versions.node,architecture:process.arch,system:process.platform}))', (stdout) => JSON.parse(stdout) as { runtimeVersion: string; architecture: string; system: string }),
		python: probe('python3', 'import json,platform; print(json.dumps({"runtimeVersion":platform.python_version(),"architecture":platform.machine(),"system":platform.system().lower()}))', (stdout) => JSON.parse(stdout) as { runtimeVersion: string; architecture: string; system: string }),
		php: probe('php', 'echo json_encode(["runtimeVersion"=>PHP_VERSION,"architecture"=>php_uname("m"),"system"=>strtolower(PHP_OS_FAMILY)]);', (stdout) => JSON.parse(stdout) as { runtimeVersion: string; architecture: string; system: string }),
	};
}
function validateRuntimeObservations(observations: SdkProofManifests['preview']['observedRuntimes'], target: NonNullable<ReturnType<typeof nativeTargetForCurrentRuntime>>): void {
	const expectedArchitecture = target.cpu === 'x64' ? new Set(['x64', 'x86_64', 'amd64']) : new Set(['arm64', 'aarch64']);
	for (const runtime of Object.values(observations)) {
		if (!runtime || !/^\d+\.\d+\.\d+/u.test(runtime.runtimeVersion) || runtime.system.toLowerCase() !== 'linux'
			|| !expectedArchitecture.has(runtime.architecture.toLowerCase())) {
			throw new Error('Toolbox runtime observation does not match the selected worker architecture');
		}
	}
}
const engineByteLimit = 512 * 1024 * 1024;
const defaultServices: SdkProofServices = {
	verifyEngine: async (path) => {
		const executable = await hashFile(path, engineByteLimit);
		const archive = verifyPinnedPreviewTestBrowser(path);
		return { version: archive.version, sha256: executable.sha256, archiveSha256: archive.sha256 };
	},
	observeRuntimes: runtimeObservations,
};

function coreVersionAt(revision: string, root: string): string {
	let ledger: unknown;
	try {
		ledger = JSON.parse(execFileSync('git', ['show', `${revision}:releases/compatibility.json`], {
			cwd: root, encoding: 'utf8', timeout: 5_000, maxBuffer: 128 * 1024,
		})) as unknown;
	} catch {
		throw new Error('The SDK receipts refer to an unavailable source revision');
	}
	const core = record(record(ledger, 'compatibility ledger').components, 'compatibility components').core;
	const version = record(core, 'core component').version;
	if (typeof version !== 'string' || !/^\d+\.\d+\.\d+(?:-(?:alpha|beta)\.\d+)?$/u.test(version)) {
		throw new Error('The source revision has no valid core version');
	}
	return version;
}

async function stagedPackageHash(root: string, component: Component): Promise<string> {
	const prefix = component === 'ts' || component === 'dotnet' ? '' : component === 'python' ? 'yampdf' : 'src';
	const base = prefix ? join(root, prefix) : root;
	const names = component === 'ts' ? ['package.json', 'dist/index.cjs']
		: component === 'dotnet' ? [...DOTNET_SDK_FILES] : (await readdir(base, { withFileTypes: true })).filter((entry) => entry.isFile()
			&& entry.name.endsWith(component === 'python' ? '.py' : '.php')).map(({ name }) => join(prefix, name));
	if (!names.length) throw new Error(`The verified ${component} archive does not contain its executable SDK files`);
	const hash = createHash('sha256');
	for (const name of names.sort()) {
		const path = join(root, name);
		const bytes = await readFile(path);
		if (!bytes.length || bytes.length > fileLimit) throw new Error(`Invalid installed ${component} SDK file`);
		hash.update(JSON.stringify([name, createHash('sha256').update(bytes).digest('hex')]));
	}
	return hash.digest('hex');
}
async function stageArchive(component: PreviewBaseSdkComponent, archive: string, target: string): Promise<void> {
	await mkdir(target, { recursive: true, mode: 0o700 });
	if (component === 'ts') {
		const members = archiveList(archive, 'tar');
		const packagePrefix = 'package/';
		const selected = members.filter((member) => member.startsWith(packagePrefix)
			&& (member === 'package/package.json' || member === 'package/dist/index.cjs'
				|| member === 'package/dist/worker-assets.json'));
		if (!selected.includes('package/package.json') || !selected.includes('package/dist/index.cjs')) throw new Error('The npm archive lacks the selected SDK entrypoint');
		for (const member of selected) {
			const relativePath = member.slice(packagePrefix.length);
			const destination = join(target, relativePath);
			await mkdir(dirname(destination), { recursive: true, mode: 0o700 });
			await writeFile(destination, archiveMember(archive, member, 'tar'), { mode: 0o600 });
		}
		const manifest = packageJson(await readFile(join(target, 'package.json')));
		if (manifest.name !== 'yampdf') throw new Error('The TypeScript archive is not the public yampdf package');
	} else {
		const names = archiveList(archive, 'zip');
		const expectedPrefix = component === 'python' ? 'yampdf/' : 'src/';
		const selected = names.filter((member) => member.startsWith(expectedPrefix)
			&& member.endsWith(component === 'python' ? '.py' : '.php'));
		if (!selected.length || selected.length > 64) throw new Error(`The ${component} archive has no bounded SDK source set`);
		for (const member of selected) {
			const destination = join(target, member);
			await mkdir(dirname(destination), { recursive: true, mode: 0o700 });
			await writeFile(destination, archiveMember(archive, member, 'zip'), { mode: 0o600 });
		}
	}
}
async function validateArchiveIdentity(component: Component, archive: string, version: string): Promise<void> {
	if (component === 'ts') {
		const manifest = packageJson(archiveMember(archive, 'package/package.json', 'tar'));
		if (manifest.name !== 'yampdf' || manifest.version !== version) throw new Error('npm package identity differs from its registry receipt');
		return;
	}
	const format = component === 'dotnet' ? 'nuget' : 'zip';
	const names = archiveList(archive, format);
	if (component === 'dotnet') {
		const nuspec = names.filter((name) => /^[^/]+\.nuspec$/u.test(name));
		if (nuspec.length !== 1) throw new Error('NuGet archive must contain one package specification');
		const metadata = archiveMember(archive, nuspec[0]!, format).toString('utf8');
		if (!/<id>YamPdf<\/id>/u.test(metadata) || /<version>([^<]+)<\/version>/u.exec(metadata)?.[1] !== version) {
			throw new Error('NuGet package identity differs from its registry receipt');
		}
		return;
	}
	if (component === 'python') {
		const metadata = names.filter((name) => name.endsWith('.dist-info/METADATA'));
		if (metadata.length !== 1) throw new Error('Python wheel must contain one package metadata file');
		const contents = archiveMember(archive, metadata[0]!, format).toString('utf8');
		const wheelVersion = formatManifestVersion(parseVersion(version), 'python');
		const escaped = wheelVersion.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
		if (!/^Name: yampdf\r?$/mu.test(contents) || !new RegExp(`^Version: ${escaped}\\r?$`, 'mu').test(contents)) {
			throw new Error('Python wheel identity differs from its registry receipt');
		}
		return;
	}
	if (!names.includes('composer.json')) throw new Error('Composer archive has no package manifest');
	const manifest = packageJson(archiveMember(archive, 'composer.json', format));
	if (manifest.name !== 'yampdf/yampdf' || manifest.version !== version) throw new Error('Composer package identity differs from its registry receipt');
}
type DotnetStage = { readonly provenance: NonNullable<PreparedInstall['dotnet']>; readonly runtime: RuntimeObservation };

export async function installDotnetLauncher(archive: string, version: string, target: string, commit: string, root: string): Promise<DotnetStage> {
	const imageTag = process.env.YAMPDF_TOOLBOX_IMAGE ?? 'yampdf-toolbox';
	const docker = (args: readonly string[], encoding?: 'utf8') => execFileSync('/usr/bin/docker', args, {
		encoding, timeout: 120_000, maxBuffer: 512 * 1024,
	});
	const imageId = String(docker(['image', 'inspect', '--format', '{{.Id}}', imageTag], 'utf8')).trim();
	if (!/^sha256:[a-f0-9]{64}$/u.test(imageId)) throw new Error('Expected the verified .NET toolbox image identity');
	const user = `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`;
	const container = ['run', '--rm', '--pull=never', '--network', 'none', '--user', user];
	const runtimeLines = String(docker([...container, imageId, '/usr/local/bin/dotnet', '--list-runtimes'], 'utf8')).split('\n');
	const runtimes = runtimeLines.flatMap((line) => /^(?:Microsoft\.NETCore\.App) (10\.\d+\.\d+) /u.exec(line)?.slice(1) ?? []);
	if (runtimes.length !== 1) throw new Error('Expected one pinned .NET 10 toolbox runtime');
	const architecture = String(docker([...container, imageId, 'uname', '-sm'], 'utf8')).trim();
	if (architecture !== 'Linux x86_64') throw new Error('The installed .NET proof requires a Linux x64 toolbox');
	const build = await mkdtemp(join(dirname(target), '.dotnet-build-'));
	const sources = ['PreviewDotnetRender.csproj', 'Program.cs'];
	try {
		await Promise.all([
			mkdir(join(build, 'runtime'), { mode: 0o700 }),
			...sources.map((file) => writeFile(join(build, file), execFileSync('git', [
				'show', `${commit}:apps/preview/sdk-execution/dotnet/${file}`,
			], { cwd: root, timeout: 5_000, maxBuffer: 64 * 1024 }), { mode: 0o600 })),
		]);
		docker([...container,
			'--mount', `type=bind,source=${build},target=/build`,
			'--mount', `type=bind,source=${dirname(archive)},target=/feed,readonly`,
			'--env', 'DOTNET_CLI_HOME=/build/home', '--env', 'XDG_RUNTIME_DIR=/build/runtime', '--env', 'XDG_DATA_HOME=/build/xdg',
			'--workdir', '/build', imageId, 'sh', '-euc',
			'dotnet restore --source /feed --packages /build/packages -p:YamPdfSdkVersion="$1" && dotnet build -c Release --no-restore -p:YamPdfSdkVersion="$1"',
			'preview-dotnet', version,
		]);
		await mkdir(target, { mode: 0o700 });
		for (const name of DOTNET_SDK_FILES) await copyFile(join(build, 'bin/Release/net10.0', name), join(target, name));
		const assemblies = archiveList(archive, 'nuget').filter((name) => /^lib\/net[0-9.]+\/YamPdf\.dll$/u.test(name));
		if (assemblies.length !== 1 || !(await readFile(join(target, 'YamPdf.dll'))).equals(archiveMember(archive, assemblies[0]!, 'zip'))) {
			throw new Error('The .NET launcher does not use the installed NuGet assembly');
		}
		return {
			provenance: { archivePath: archive, archiveSha256: (await hashFile(archive)).sha256,
				launcherSha256: (await hashFile(join(target, DOTNET_SDK_LAUNCHER))).sha256, toolboxImageId: imageId },
			runtime: { runtimeVersion: runtimes[0]!, system: 'linux', architecture: 'x64' },
		};
	} finally {
		await rm(build, { recursive: true, force: true });
	}
}

async function installReceipt(
	component: Component,
	prepared: Awaited<ReturnType<typeof verifyReceipt>>,
	destination: string,
	artifactDestination: string,
	commit: string,
	repositoryRoot: string,
	installDotnet: typeof installDotnetLauncher,
): Promise<{ installation: PreparedInstall & { archive: { path: string; sha256: string } }; dotnet?: RuntimeObservation }> {
	if (prepared.receipt.commit !== commit) throw new Error('SDK registry receipts do not share one candidate revision');
	await mkdir(artifactDestination, { recursive: true, mode: 0o700 });
	const copiedArchive = join(artifactDestination, basename(prepared.archive));
	await copyFile(prepared.archive, copiedArchive);
	const measured = await hashFile(copiedArchive);
	if (measured.bytes !== prepared.artifact.bytes || measured.sha256 !== prepared.artifact.sha256) throw new Error(`Copied ${component} archive differs from its receipt`);
	await validateArchiveIdentity(component, copiedArchive, prepared.receipt.version);
	const dotnet = component === 'dotnet'
		? await installDotnet(copiedArchive, prepared.receipt.version, destination, commit, repositoryRoot)
		: undefined;
	if (component !== 'dotnet') await stageArchive(component, copiedArchive, destination);
	const sdkHash = await stagedPackageHash(destination, component);
	return { installation: { directory: destination, revision: commit, version: prepared.receipt.version, origin: 'package', sha256: sdkHash,
		archive: { path: copiedArchive, sha256: prepared.artifact.sha256 }, ...(dotnet ? { dotnet: dotnet.provenance } : {}) },
		...(dotnet ? { dotnet: dotnet.runtime } : {}),
	};
}
async function syncTree(source: string, destination: string): Promise<void> {
	await mkdir(destination, { recursive: true, mode: 0o700 });
	for (const entry of await readdir(source, { withFileTypes: true })) {
		if (entry.isSymbolicLink()) throw new Error('Worker release bundle cannot contain symbolic links');
		const from = join(source, entry.name);
		const to = join(destination, entry.name);
		if (entry.isDirectory()) await syncTree(from, to);
		else if (entry.isFile()) await copyFile(from, to);
		else throw new Error('Worker release bundle contains an unsupported filesystem entry');
	}
}
export async function buildSdkProof(input: SdkProofInput, services: SdkProofServices = defaultServices): Promise<SdkProofManifests> {
	const receiptsRoot = resolve(input.receipts);
	const workerRoot = resolve(input.workerBundle);
	const output = resolve(input.output);
	const enginePath = resolve(input.enginePath);
	const repositoryRoot = resolve(input.repositoryRoot);
	if (![receiptsRoot, workerRoot, output, enginePath, repositoryRoot].every(isAbsolute)) throw new Error('Proof paths must be absolute');
	const rehearsal = input.projectRelease
		? (services.verifyProjectRelease ?? verifyPreviewProjectRehearsal)(input.projectRelease, repositoryRoot)
		: undefined;
	const ts = await verifyReceipt(join(receiptsRoot, 'ts'), 'ts', services, repositoryRoot, rehearsal);
	const components = rehearsal?.versions.dotnet || (!rehearsal && previewSdkComponentsAt(ts.receipt.commit, repositoryRoot).includes('dotnet'))
		? [...previewSdkComponents, 'dotnet' as const] : previewSdkComponents;
	const prepared = Object.fromEntries(await Promise.all(components.map(async (component) => [component,
		component === 'ts' ? ts : await verifyReceipt(join(receiptsRoot, component), component, services, repositoryRoot, rehearsal),
	] as const))) as Record<Component, Awaited<ReturnType<typeof verifyReceipt>>>;
	const commits = new Set(components.map((component) => prepared[component].receipt.commit));
	if (commits.size !== 1) throw new Error('TypeScript, Python and PHP receipts must share one candidate revision');
	if (!rehearsal && new Set(components.map((component) => prepared[component].provenance?.certifiedCandidate)).size !== 1) {
		throw new Error('TypeScript, Python and PHP candidate receipts must share one certified promotion');
	}
	if (!rehearsal && new Set(components.map((component) => prepared[component].provenance?.pullRequest)).size !== 1) {
		throw new Error('TypeScript, Python and PHP candidate receipts must share one promotion PR');
	}
	const commit = [...commits][0]!;
	const tsArchive = prepared.ts.archive;
	const sdkMembers = archiveList(tsArchive, 'tar');
	if (!sdkMembers.includes('package/dist/worker-assets.json')) throw new Error('The npm package lacks its exact worker asset manifest');
	const npmManifest = parseWorkerAssetManifest(JSON.parse(archiveMember(tsArchive, 'package/dist/worker-assets.json', 'tar').toString('utf8')) as unknown);
	const coreVersion = coreVersionAt(commit, repositoryRoot);
	if (npmManifest.coreVersion !== coreVersion) throw new Error('The npm worker manifest has a different core version from its source revision');
	(services.verifyManifestIdentity ?? ((manifest, revision) => verifyNpmWorkerManifestIdentity(manifest, revision, coreVersion)))(npmManifest, commit);
	if (input.retainedWorkerReceipt && !rehearsal) throw new Error('Retained workers require a private project rehearsal');
	const retained = input.retainedWorkerReceipt && rehearsal
		? await verifyRetainedWorkerProjection(workerRoot, input.retainedWorkerReceipt, rehearsal, repositoryRoot)
		: undefined;
	if (retained && JSON.stringify(npmManifest) !== JSON.stringify(retained.distribution)) {
		throw new Error('Packaged SDK worker distribution does not match the retained build assets');
	}
	const release = retained ? { manifest: retained.distribution, assets: retained.distribution.assets }
		: await verifyWorkerBundle(workerRoot, npmManifest, commit);
	if (rehearsal && release.manifest.releaseTag !== rehearsal.tag) throw new Error('The worker bundle does not belong to the certified project rehearsal tag');
	const target = nativeTargetForCurrentRuntime();
	if (!target || target.id !== 'linux-x64-glibc') throw new Error('The pinned Preview proof is qualified for Linux x64 glibc only');
	const selectedAsset = release.assets.find((asset) => asset.target === target.id);
	if (!selectedAsset) throw new Error('The exact project release lacks the current Preview worker');
	const engine = await services.verifyEngine(enginePath);
	if ((engine.archiveSha256 !== undefined && !digestPattern.test(engine.archiveSha256))
		|| !digestPattern.test(engine.sha256) || !/^\d+\.\d+\.\d+(?:\.\d+)?$/u.test(engine.version)) throw new Error('The managed Preview engine lacks verified pin metadata');
	const parent = dirname(output);
	await mkdir(parent, { recursive: true, mode: 0o700 });
	const base = basename(output);
	if ((await readdir(parent)).some((name) => name === base || name.startsWith(`.${base}.partial-`))) {
		throw new Error('Proof output or a stale partial output already exists; choose a fresh output directory');
	}
	const temporary = await mkdtemp(join(parent, `.${base}.partial-`));
	try {
		const stageRoot = join(temporary, 'stage');
		const archives = join(temporary, 'archives');
		const workers = join(temporary, 'worker-release');
		await Promise.all([mkdir(stageRoot, { mode: 0o700 }), mkdir(archives, { mode: 0o700 })]);
		if (retained) {
			await mkdir(workers, { mode: 0o700 });
			await copyFile(join(workerRoot, selectedAsset.filename), join(workers, selectedAsset.filename));
			await writeFile(join(workers, 'worker-assets.json'), `${JSON.stringify(retained.distribution, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
		} else {
			await syncTree(workerRoot, workers);
		}
		const finalStage = join(output, 'stage');
		const finalArchives = join(output, 'archives');
		const installationEntries = {} as SdkProofManifests['plan']['installations'];
		const observedRuntimes = services.observeRuntimes();
		for (const component of components) {
			const staged = await installReceipt(component, prepared[component],
				join(stageRoot, component), join(archives, component), commit, repositoryRoot, services.installDotnet ?? installDotnetLauncher);
			installationEntries[component] = staged.installation;
			if (staged.dotnet) observedRuntimes.dotnet = staged.dotnet;
		}
		const nativeTarget = nativePlatformTargets().find(({ id }) => id === target.id);
		if (!nativeTarget) throw new Error('Current Preview worker target is absent from the native package catalog');
		const workerExecutable = join(workers, nativeTarget.binaryFilename);
		await copyFile(join(workers, selectedAsset.filename), workerExecutable);
		await chmod(workerExecutable, 0o700);
		const installedWorker = await hashFile(workerExecutable);
		if (installedWorker.sha256 !== selectedAsset.sha256 || installedWorker.bytes !== selectedAsset.bytes) {
			throw new Error('Installed Preview worker differs from the verified release asset');
		}
		const finalWorkerPath = join(output, 'worker-release', nativeTarget.binaryFilename);
		const finalWorkerManifest = join(output, 'worker-release/worker-assets.json');
		const worker: PreparedWorker = {
			path: finalWorkerPath, version: release.manifest.coreVersion, revision: commit, sha256: selectedAsset.sha256,
			origin: 'package', releaseTag: release.manifest.releaseTag, manifestPath: finalWorkerManifest,
			manifestSha256: (await hashFile(join(workers, 'worker-assets.json'), 128 * 1024)).sha256,
		};
		await writeFile(join(workers, 'package.json'), `${JSON.stringify({ name: nativeTarget.packageName, version: release.manifest.coreVersion, private: true }, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
		const finalEngine = join(output, 'engine', basename(enginePath));
		const engineDirectory = join(temporary, 'engine');
		const stagedEngine = join(engineDirectory, basename(enginePath));
		if (engine.archiveSha256) {
			const bundle = prepareProjectionEngine(undefined, await realpath(enginePath), temporary);
			await rename(bundle.hostPath, engineDirectory);
		} else {
			await mkdir(engineDirectory, { mode: 0o700 });
			await copyFile(enginePath, stagedEngine);
			await chmod(stagedEngine, 0o700);
		}
		const engineCopy = await hashFile(stagedEngine, engineByteLimit);
		if (engineCopy.sha256 !== engine.sha256) throw new Error('Copied managed Preview engine differs from its verified pin');
		const preparedEngine: PreparedEngine = { path: finalEngine, ...engine };
		const planInstallations = Object.fromEntries(components.map((component) => {
			const installation = installationEntries[component]!;
			const archive = { ...installation.archive, path: join(finalArchives, component, basename(installation.archive.path)) };
			return [component, { ...installation, archive, directory: join(finalStage, component),
				...(installation.dotnet ? { dotnet: { ...installation.dotnet, archivePath: archive.path } } : {}),
			}];
		})) as SdkProofManifests['plan']['installations'];
		const previewInstallations = Object.fromEntries(components.map((component) => {
			const { archive: _archive, ...installation } = planInstallations[component]!;
			return [component, installation];
		})) as SdkProofManifests['preview']['installations'];
		validateRuntimeObservations(observedRuntimes, target);
		if (rehearsal) {
			await writeFile(join(temporary, 'project-rehearsal.json'), `${JSON.stringify({
				...rehearsal, worker, engine: preparedEngine, installations: planInstallations, observedRuntimes,
				...(retained && { workerBuild: retained.receipt, originalBuildReceipts: await readJson(join(workerRoot, 'worker-builds.json'), 128 * 1024, 'original worker build receipts') }),
			}, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
		}
		const manifests: SdkProofManifests = {
			plan: { worker, engine: preparedEngine, installations: planInstallations, observedRuntimes },
			preview: { schema: 1, worker, engine: preparedEngine, installations: previewInstallations, observedRuntimes },
		};
		for (const component of components) {
			const directory = join(temporary, rehearsal ? 'rehearsal-receipts' : 'provenance', component);
			const { receipt, provenance } = prepared[component];
			await mkdir(directory, { recursive: true, mode: 0o700 });
			await writeFile(join(directory, 'receipt.json'), `${JSON.stringify(receipt, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
			if (provenance) {
				await writeFile(join(directory, 'provenance.json'), `${JSON.stringify(provenance, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
			}
		}
		await writeFile(join(temporary, 'plan.json'), `${JSON.stringify(manifests.plan, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
		await writeFile(join(temporary, 'preview-publication.json'), `${JSON.stringify(manifests.preview, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
		await rename(temporary, output);
		return manifests;
	} catch (error) {
		await rm(temporary, { recursive: true, force: true });
		throw error;
	}
}
