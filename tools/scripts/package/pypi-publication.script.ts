/** Exact PyPI publication kernel. Default plan is read-only; ambient OIDC is read only after every guard. */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { createRepositoryFixture } from '../cache/repository-cache.service.ts';
import { ROOT } from '../release/engine/git.helper.ts';
import { observePypiVersion, readPypiArchive, type PypiVersionObservation } from '../release/engine/pypi-metadata.service.ts';
import { assertMergedPromotion, assertSameTree, verifyPrChecks, verifyTaggedCandidateCertification, type CommandRunner, type Promotion } from '../release/release.script.ts';
import { assertPublicProofOutput } from './public-consumer-proof.script.ts';
import { readPublicConsumerReceipt, validatePythonConsumerReceipt } from './public-consumer-receipt.service.ts';
import { admitPythonCandidate, pythonProducerInputsSha256, writePythonProof, type AdmittedPythonCandidate } from './python-consumer-proof.service.ts';
import { pythonDefaultProofDependencies } from './python-default-proof.script.ts';
import { runPhpProofToolbox } from './php-default-render-proof.script.ts';

const SHA = /^[a-f0-9]{40}$/u;
const repository = 'CartagoGit/yampdf';
const digest = (data: Uint8Array | string) => createHash('sha256').update(data).digest('hex');
export const PYPI_PUBLICATION_USAGE = 'Use --candidate=DIR --proof=FILE --tag=python/vVERSION --promotion=ORIGINAL_PR --workflow-commit=MAIN_SHA --output=ABS_NEW_CHECKPOINT_JSON [--apply]; default is a read-only plan';
export interface PythonWorkflowContext { repository: string; ref: string; sha: string; run: number; attempt: number }
export interface PythonWorkflowAuthority { commit: string; promotion: number; certifiedCandidate: string; authorized: boolean }
export interface PypiPublicationRequest { directory: string; proof: string; tag: string; promotion: number; workflowCommit: string; apply: boolean }
const runner: CommandRunner = (command, args, cwd = ROOT) => {
	const value = spawnSync(command, [...args], { cwd, encoding: 'utf8', timeout: 60_000, maxBuffer: 8 * 1024 * 1024 });
	return { status: value.status, stdout: value.stdout ?? '', stderr: value.stderr ?? '' };
};
function ensure(value: unknown, detail: string): asserts value { if (!value) throw new Error(detail); }
function invoke(run: CommandRunner, command: string, args: string[], root: string): string {
	const value = run(command, args, root); ensure(value.status === 0, 'Certified workflow source unavailable'); return value.stdout.trim();
}
export function workflowContext(): PythonWorkflowContext {
	return { repository: process.env.GITHUB_REPOSITORY ?? '', ref: process.env.GITHUB_REF ?? '', sha: process.env.GITHUB_SHA ?? '',
		run: Number(process.env.GITHUB_RUN_ID), attempt: Number(process.env.GITHUB_RUN_ATTEMPT) };
}
/** The new workflow source is independently certified; historical package provenance is checked separately. */
export function verifyPythonWorkflowSource(commit: string, root = ROOT, run = runner): PythonWorkflowAuthority {
	ensure(SHA.test(commit), 'Expected exact workflow main SHA');
	ensure(invoke(run, 'git', ['rev-parse', 'HEAD'], root) === commit, 'Workflow checkout differs from exact requested main');
	ensure(invoke(run, 'git', ['status', '--porcelain', '--untracked-files=no'], root) === '', 'Workflow source is modified');
	const live = invoke(run, 'git', ['ls-remote', '--heads', 'origin', 'refs/heads/main'], root).split('\n');
	ensure(live.length === 1 && live[0] === `${commit}\trefs/heads/main`, 'Workflow main changed before publication');
	ensure(invoke(run, 'git', ['ls-tree', '--name-only', commit, '--', '.github/workflows/publish-pypi.yml'], root) === '.github/workflows/publish-pypi.yml', 'Certified main lacks PyPI workflow');
	const catalog = JSON.parse(invoke(run, 'git', ['show', `${commit}:releases/distribution.json`], root));
	const publisher = catalog.publishers?.python;
	ensure(publisher?.workflow === 'publish-pypi.yml' && publisher.environment === 'publish-pypi', 'Publisher identity differs from approved policy');
	const associated = JSON.parse(invoke(run, 'gh', ['api', '--method', 'GET', `repos/${repository}/commits/${commit}/pulls`], root));
	ensure(Array.isArray(associated) && associated.length <= 100, 'Unbounded workflow promotion list');
	const matches = associated.filter(value => value.base?.ref === 'main' && value.head?.ref === 'develop' && value.merge_commit_sha === commit && value.merged_at);
	ensure(matches.length === 1 && Number.isSafeInteger(matches[0].number) && matches[0].number > 0, 'Workflow source lacks one exact merged promotion');
	const promotion = JSON.parse(invoke(run, 'gh', ['pr', 'view', String(matches[0].number), '--json', 'number,state,baseRefName,headRefName,headRefOid,mergeCommit'], root)) as Promotion;
	assertMergedPromotion(promotion, promotion.headRefOid, commit);
	assertSameTree(invoke(run, 'git', ['rev-parse', `${promotion.headRefOid}^{tree}`], root), invoke(run, 'git', ['rev-parse', `${commit}^{tree}`], root));
	const scoped: CommandRunner = (command, args) => run(command, args, root);
	verifyPrChecks(scoped, promotion);
	verifyTaggedCandidateCertification(scoped, promotion.headRefOid);
	return { commit, promotion: promotion.number, certifiedCandidate: promotion.headRefOid, authorized: publisher.registryWriteAuthorized === true };
}
export function readAmbientPypiOidc(): Record<string, string> {
	const url = process.env.ACTIONS_ID_TOKEN_REQUEST_URL ?? '';
	const token = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN ?? '';
	const parsed = new URL(url);
	ensure(parsed.protocol === 'https:' && parsed.hostname.endsWith('.actions.githubusercontent.com') && !parsed.port
		&& !parsed.username && !parsed.password && url.length <= 8192 && token.length > 0 && token.length <= 32768 && !/[\r\n]/u.test(token), 'Ambient GitHub OIDC is unavailable');
	return { GITHUB_ACTIONS: 'true', ACTIONS_ID_TOKEN_REQUEST_URL: url, ACTIONS_ID_TOKEN_REQUEST_TOKEN: token };
}
/** Credentials travel through stdin into process memory, never Docker config/env arguments or files. */
export function uploadPythonArchives(scratch: string, files: readonly string[], credentials: Record<string, string>): void {
	ensure(Object.keys(credentials).sort().join(',') === 'ACTIONS_ID_TOKEN_REQUEST_TOKEN,ACTIONS_ID_TOKEN_REQUEST_URL,GITHUB_ACTIONS', 'Unexpected publisher credential provider');
	const name = `yampdf-pypi-upload-${randomUUID()}`;
	const entry = 'import json,os,runpy,sys; os.environ.update(json.load(sys.stdin)); sys.argv=["twine",*sys.argv[1:]]; runpy.run_module("twine",run_name="__main__")';
	try {
		execFileSync('docker', ['run', '--pull=never', '--rm', '--init', '-i', '--name', name, '--user', `${process.getuid!()}:${process.getgid!()}`,
			'--network', 'bridge', '--mount', `type=bind,src=${scratch},dst=/proof,readonly`, 'yampdf-toolbox',
			'env', '-i', 'PATH=/usr/local/bin:/usr/bin:/bin', 'HOME=/tmp', 'PYTHON_KEYRING_BACKEND=keyring.backends.null.Keyring',
			'/opt/yampdf-publisher/bin/python', '-c', entry, 'upload', '--non-interactive', '--config-file', '/dev/null',
			'--disable-progress-bar', '--repository-url', 'https://upload.pypi.org/legacy/', ...files.map(file => `/proof/archives/${file}`)],
			{ input: JSON.stringify(credentials), timeout: 240_000, maxBuffer: 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'] });
	} catch { throw new Error('Exact trusted Python upload did not complete'); }
	finally { try { execFileSync('docker', ['rm', '--force', name], { timeout: 15_000, stdio: 'ignore' }); } catch { /* --rm removed it. */ } }
}
export interface PypiPublicationDependencies {
	context: typeof workflowContext;
	source: typeof verifyPythonWorkflowSource;
	admit: (request: PypiPublicationRequest, root: string) => Promise<AdmittedPythonCandidate>;
	proof: typeof readPublicConsumerReceipt;
	credentials: typeof readAmbientPypiOidc;
	observe: typeof observePypiVersion;
	archive: typeof readPypiArchive;
	ancestor: (ancestor: string, descendant: string, root: string) => void;
	fixture: typeof createRepositoryFixture;
	remove: (path: string) => void;
	check: (scratch: string, files: readonly string[]) => void;
	upload: typeof uploadPythonArchives;
	pause: (milliseconds: number) => Promise<void>;
}
const defaults: PypiPublicationDependencies = {
	context: workflowContext, source: verifyPythonWorkflowSource,
	admit: (request, root) => admitPythonCandidate({ directory: request.directory, tag: request.tag, promotion: request.promotion }, root, pythonDefaultProofDependencies),
	proof: readPublicConsumerReceipt, credentials: readAmbientPypiOidc, observe: observePypiVersion, archive: readPypiArchive,
	ancestor: (ancestor, descendant, root) => { invoke(runner, 'git', ['merge-base', '--is-ancestor', ancestor, descendant], root); },
	fixture: createRepositoryFixture, remove: path => rmSync(path, { recursive: true, force: true }),
	check: (scratch, files) => { runPhpProofToolbox(scratch, ['/opt/yampdf-publisher/bin/python', '-m', 'twine', 'check', '--strict', ...files.map(file => `/proof/archives/${file}`)], false); },
	upload: uploadPythonArchives, pause: milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds)),
};
async function verifyObservedFiles(observation: PypiVersionObservation, deps: PypiPublicationDependencies): Promise<void> {
	for (const archive of observation.files) await deps.archive(archive);
}
export async function publishPythonCandidate(request: PypiPublicationRequest, root = ROOT, deps = defaults) {
	const candidate = await deps.admit(request, root);
	const proof = deps.proof(request.proof);
	validatePythonConsumerReceipt(proof, { kind: 'python', origin: 'candidate', version: candidate.version, commit: candidate.commit,
		archives: candidate.archives, worker: candidate.worker, engine: { version: candidate.enginePin.version,
			archiveSha256: candidate.enginePin.targets['linux-x64-glibc']!.sha256 }, producerInputsSha256: pythonProducerInputsSha256(),
		workerManifestSha256: digest(candidate.manifestBytes), receiptSha256: candidate.receiptSha256 });
	const identity = (proof as { candidate?: { promotion?: number; certifiedCandidate?: string } }).candidate;
	ensure(identity?.promotion === candidate.promotion && identity.certifiedCandidate === candidate.certifiedCandidate, 'Python proof promotion identity differs');
	let observation = await deps.observe(candidate.version, candidate.archives);
	await verifyObservedFiles(observation, deps);
	if (!request.apply) return { action: 'read-only-pypi-publication-plan', candidate: { version: candidate.version, commit: candidate.commit, tag: candidate.tag },
		workflowCommit: request.workflowCommit, observation, registryWrites: 0, authenticated: false, published: false };
	const context = deps.context();
	ensure(context.repository === repository && context.ref === 'refs/heads/main' && context.sha === request.workflowCommit
		&& Number.isSafeInteger(context.run) && context.run > 0 && Number.isSafeInteger(context.attempt) && context.attempt > 0, 'Only the exact main GitHub workflow can publish');
	const authority = deps.source(request.workflowCommit, root);
	ensure(authority.authorized === true, 'Python registry publication is not authorized by certified source');
	deps.ancestor(candidate.commit, authority.commit, root);
	let uploaded = false;
	if (observation.status !== 'verified') {
		const scratch = deps.fixture(root);
		try {
			for (const name of ['archives', 'consumer', 'home', 'runtime-cache', 'runtime-tmp', 'composer-home']) mkdirSync(join(scratch, name), { mode: 0o700 });
			for (const archive of candidate.archives) {
				const target = join(scratch, 'archives', archive.file);
				copyFileSync(join(candidate.directory, archive.file), target);
				const bytes = readFileSync(target);
				ensure(bytes.length === archive.bytes && digest(bytes) === archive.sha256, 'Python archive changed before upload');
			}
			deps.check(scratch, candidate.archives.map(archive => archive.file));
			ensure(deps.source(request.workflowCommit, root).authorized, 'Workflow authority changed before OIDC');
			const credentials = deps.credentials();
			try { deps.upload(scratch, observation.missing, credentials); uploaded = true; }
			catch { /* Re-observe: a successful concurrent exact upload is idempotent; all conflicts still fail. */ }
		} finally { deps.remove(scratch); ensure(!existsSync(scratch), 'Publisher private scratch remains'); }
		for (let attempt = 0; attempt < 4; attempt++) {
			observation = await deps.observe(candidate.version, candidate.archives);
			await verifyObservedFiles(observation, deps);
			if (observation.status === 'verified') break;
			if (attempt < 3) await deps.pause(1000 * (attempt + 1));
		}
	}
	ensure(observation.status === 'verified', 'Exact Python files not verified public after upload');
	return { schemaVersion: 1, kind: 'verified-pypi-publication', package: 'yampdf', version: candidate.version,
		pep440Version: observation.pep440Version, componentTag: candidate.tag, packageCommit: candidate.commit,
		packagePromotion: candidate.promotion, packageCertifiedCandidate: candidate.certifiedCandidate,
		workflowCommit: authority.commit, workflowPromotion: authority.promotion, workflowCertifiedCandidate: authority.certifiedCandidate,
		run: context.run, attempt: context.attempt, workflow: '.github/workflows/publish-pypi.yml', environment: 'publish-pypi',
		candidateReceiptSha256: candidate.receiptSha256, candidateProofSha256: digest(readFileSync(request.proof)),
		producerInputsSha256: pythonProducerInputsSha256(), observation, observedAt: new Date().toISOString(),
		uploadPerformed: uploaded, published: true };
}
if (import.meta.main) {
	try {
		const { values, positionals } = parseArgs({ options: { candidate: { type: 'string' }, proof: { type: 'string' }, tag: { type: 'string' },
			promotion: { type: 'string' }, 'workflow-commit': { type: 'string' }, output: { type: 'string' }, apply: { type: 'boolean' }, help: { type: 'boolean' } } });
		if (values.help && process.argv.length === 3) console.log(PYPI_PUBLICATION_USAGE);
		else {
			ensure(!values.help && !positionals.length && values.candidate && values.proof && values.tag && /^[1-9]\d*$/u.test(values.promotion ?? '')
				&& Number.isSafeInteger(Number(values.promotion)) && SHA.test(values['workflow-commit'] ?? '') && values.output, PYPI_PUBLICATION_USAGE);
			assertPublicProofOutput(ROOT, values.output);
			const result = await publishPythonCandidate({ directory: values.candidate, proof: values.proof, tag: values.tag,
				promotion: Number(values.promotion), workflowCommit: values['workflow-commit']!, apply: Boolean(values.apply) });
			writePythonProof(values.output, result); console.log(JSON.stringify(result, null, 2));
		}
	} catch { console.error(PYPI_PUBLICATION_USAGE); process.exitCode = 1; }
}
