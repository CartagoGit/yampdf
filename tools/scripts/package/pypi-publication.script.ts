/** Exact PyPI publication kernel. Default plan is read-only; ambient OIDC is read only after every guard. */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { createRepositoryFixture } from '../cache/repository-cache.service.ts';
import { ROOT } from '../release/engine/git.helper.ts';
import { observePypiVersion, PypiVisibilityTimeout, readPypiArchive, type PypiVersionObservation } from '../release/engine/pypi-metadata.service.ts';
import { verifyRegistryWorkflowSource, type CommandRunner } from '../release/release.script.ts';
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
	return verifyRegistryWorkflowSource(commit, 'python', 'publish-pypi.yml', 'publish-pypi', (command, args) => run(command, args, root));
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
function runPythonPublisher(scratch: string, module: 'pypi_attestations' | 'twine', args: readonly string[], credentials: Record<string, string>): void {
	ensure(Object.keys(credentials).sort().join(',') === 'ACTIONS_ID_TOKEN_REQUEST_TOKEN,ACTIONS_ID_TOKEN_REQUEST_URL,GITHUB_ACTIONS', 'Unexpected publisher credential provider');
	const name = `yampdf-pypi-upload-${randomUUID()}`;
	const entry = 'import json,os,runpy,sys; os.environ.update(json.load(sys.stdin)); sys.argv=sys.argv[1:]; runpy.run_module(sys.argv[0],run_name="__main__")';
	const mount = `type=bind,src=${join(scratch, 'archives')},dst=/archives${module === 'twine' ? ',readonly' : ''}`;
	try {
		execFileSync('docker', ['run', '--pull=never', '--rm', '--init', '-i', '--name', name, '--user', `${process.getuid!()}:${process.getgid!()}`,
			'--network', 'bridge', '--tmpfs', '/tmp:rw,nosuid,nodev,mode=1777', '--mount', mount, 'yampdf-toolbox',
			'env', '-i', 'PATH=/usr/local/bin:/usr/bin:/bin', 'HOME=/tmp', 'PYTHON_KEYRING_BACKEND=keyring.backends.null.Keyring',
			'/opt/yampdf-publisher/bin/python', '-c', entry, module, ...args],
			{ input: JSON.stringify(credentials), timeout: 240_000, maxBuffer: 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'] });
	} catch { throw new Error(module === 'twine' ? 'Exact trusted Python upload did not complete' : 'Exact Python archive signing did not complete'); }
	finally { try { execFileSync('docker', ['rm', '--force', name], { timeout: 15_000, stdio: 'ignore' }); } catch { /* --rm removed it. */ } }
}
function attestPythonArchives(scratch: string, files: readonly string[], credentials: Record<string, string>): void {
	runPythonPublisher(scratch, 'pypi_attestations', ['sign', ...files.map(file => `/archives/${file}`)], credentials);
}
export function uploadPythonArchives(scratch: string, files: readonly string[], credentials: Record<string, string>): void {
	runPythonPublisher(scratch, 'twine', ['upload', '--attestations', '--non-interactive', '--config-file', '/dev/null',
		'--disable-progress-bar', '--repository-url', 'https://upload.pypi.org/legacy/',
		...files.flatMap(file => [`/archives/${file}`, `/archives/${file}.publish.attestation`])], credentials);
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
	attest: typeof attestPythonArchives;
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
	attest: attestPythonArchives, upload: uploadPythonArchives, pause: milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds)),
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
			try { deps.attest(scratch, observation.missing, credentials); }
			catch { throw new Error('Exact Python archive signing did not complete'); }
			for (const file of observation.missing) {
				const archive = candidate.archives.find(entry => entry.file === file);
				const path = join(scratch, 'archives', file);
				const metadata = lstatSync(path);
				ensure(archive && metadata.isFile() && metadata.size === archive.bytes && digest(readFileSync(path)) === archive.sha256, 'Python archive changed after signing');
				const sidecar = `${path}.publish.attestation`;
				ensure(existsSync(sidecar), 'Python publish attestation is missing');
				const attestation = lstatSync(sidecar);
				ensure(attestation.isFile() && attestation.size > 0 && attestation.size <= 1024 * 1024, 'Invalid Python publish attestation file');
			}
			try { deps.upload(scratch, observation.missing, credentials); uploaded = true; }
			catch { /* Re-observe: a successful concurrent exact upload is idempotent; all conflicts still fail. */ }
		} finally { deps.remove(scratch); ensure(!existsSync(scratch), 'Publisher private scratch remains'); }
		for (let attempt = 0; attempt < 20; attempt++) {
			observation = await deps.observe(candidate.version, candidate.archives);
			await verifyObservedFiles(observation, deps);
			if (observation.status === 'verified') break;
			if (attempt < 19) await deps.pause(5_000);
		}
	}
	if (observation.status !== 'verified') throw new PypiVisibilityTimeout('Exact Python files not verified public after upload observation');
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
	} catch (error) {
		console.error(error instanceof PypiVisibilityTimeout ? error.message : PYPI_PUBLICATION_USAGE);
		process.exitCode = 1;
	}
}
