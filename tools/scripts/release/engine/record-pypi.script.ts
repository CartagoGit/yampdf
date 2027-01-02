/** Read protected publisher evidence and exact public installed Python receipt. No registry writes. */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, rmSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { assertMergedPromotion, assertSameTree, verifyPrChecks, verifyTaggedCandidateCertification, type CommandRunner, type Promotion } from '../release.script.ts';
import { ROOT, git, treeRevision } from './git.helper.ts';
import { observePypiVersion, pythonRegistryVersion, readPypiArchive, verifyPypiArchiveProvenance } from './pypi-metadata.service.ts';
import { admitPythonCandidate, pythonProducerInputsSha256 } from '../../package/python-consumer-proof.service.ts';
import { pythonDefaultProofDependencies } from '../../package/python-default-proof.script.ts';
import { readPublicConsumerReceipt, validatePythonConsumerReceipt } from '../../package/public-consumer-receipt.service.ts';
import { compareVersions, tryParseVersion } from './version.helper.ts';
import { readRegistryGithub as readGithub, readRegistryWorkflowArtifact as readArtifact } from './registry-workflow-artifact.service.ts';
const repository = 'CartagoGit/yampdf';
const sha = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');
function ensure(value: unknown, detail: string): asserts value { if (!value) throw new Error(detail); }
export function assertSameRunPublicProof(artifact: Uint8Array, local: Uint8Array): void {
 ensure(artifact.length > 0 && artifact.length <= 64 * 1024 && sha(artifact) === sha(local), 'Public proof differs from same-run artifact');
}
export function updatePythonLedger(raw: string, receipt: Record<string, unknown>): string {
 const ledger = JSON.parse(raw);
 const version = String(receipt.version); const commit = String(receipt.commit);
 ensure(tryParseVersion(version) && ledger.components?.python?.releasedVersion === version && ledger.components.python.releasedCommit === commit, 'Python public receipt must match current independently released component');
 const existing = ledger.publicationReceipts?.python;
 if (existing?.version) ensure(compareVersions(version,existing.version) >= 0,'Cannot regress Python publication');
 if (existing?.version === version) {
  ensure(existing.commit === commit && JSON.stringify(existing.files) === JSON.stringify(receipt.files),'Immutable Python receipt conflict');
  if (existing.provenance !== undefined) ensure(JSON.stringify(existing.provenance) === JSON.stringify(receipt.provenance), 'Immutable PyPI provenance conflict');
  return raw;
 }
 assertNewPythonProvenance(receipt);
 ledger.published ??= {}; ledger.published.python = version;
 ledger.components.python.publishedVersion = version;
 ledger.publicationReceipts ??= {}; ledger.publicationReceipts.python = receipt;
 ledger.publicationHistory ??= {}; ledger.publicationHistory.python ??= {}; ledger.publicationHistory.python[version] = receipt;
 return JSON.stringify(ledger,null,2)+'\n';
}
function assertNewPythonProvenance(receipt: Record<string, unknown>): void {
 const archives = receipt.files as {file: string; sha256: string}[] | undefined;
 const evidence = receipt.provenance as Awaited<ReturnType<typeof verifyPypiArchiveProvenance>>[] | undefined;
 const metadataSha = /^[a-f0-9]{64}$/u;
 const signer = `https://github.com/${repository}/.github/workflows/publish-pypi.yml@refs/heads/main`;
 const pep = pythonRegistryVersion(String(receipt.version));
 ensure(receipt.pep440Version === pep && Array.isArray(archives) && archives.length === 2
  && archives.some(archive => archive?.file === `yampdf-${pep}-py3-none-any.whl`)
  && archives.some(archive => archive?.file === `yampdf-${pep}.tar.gz`)
  && Array.isArray(evidence) && evidence.length === archives.length
  && new Set(evidence.map(file => file?.file)).size === archives.length
  && archives.every(archive => archive && metadataSha.test(archive.sha256) && evidence.some(proof => proof && proof.file === archive.file
   && proof.archiveSha256 === archive.sha256 && metadataSha.test(proof.provenanceSha256)
   && proof.url === `https://pypi.org/integrity/yampdf/${receipt.pep440Version}/${archive.file}/provenance`
   && proof.signer === signer && /^[a-f0-9]{40}$/u.test(proof.workflowCommit) && proof.workflowCommit === receipt.workflowCommit
   && proof.predicate === 'https://docs.pypi.org/attestations/publish/v1')),
 'New Python receipt requires verified publish attestations for the exact wheel and sdist');
}
interface PublisherJob {
 started_at?: string;
 completed_at?: string;
 name: string;
 conclusion: string;
 steps?: { name: string; conclusion: string }[];
}

/** A recovery can only observe a failed publisher whose exact candidate and qualification succeeded. */
export function assertPythonPublisherJobs(jobs: { total_count: number; jobs: PublisherJob[] }, recovery: boolean): void {
 ensure(jobs.total_count <= 100 && Array.isArray(jobs.jobs), 'Unbounded Python workflow jobs');
 const matching = (name: string, conclusion: string) => jobs.jobs.filter(job => job.name === name && job.conclusion === conclusion).length === 1;
 const publisher = jobs.jobs.filter(job => job.name === 'publish' && job.conclusion === (recovery ? 'failure' : 'success')
  && job.steps?.some(step => step.name === 'Publish only independently certified exact archives' && step.conclusion === (recovery ? 'failure' : 'success')));
 ensure(publisher.length === 1, 'Expected exact Python publisher step');
 if (recovery) ensure(matching('candidate / stage-candidate', 'success') && matching('qualify', 'success') && matching('observe', 'skipped'),
  'Recovery requires successful candidate and private qualification before the failed publisher');
}

type AttemptJobs = { total_count: number; jobs: PublisherJob[] };

export function assertObserverRetry(original: AttemptJobs, retry: AttemptJobs): void {
 const step = 'Prove ordinary public Python install and disconnected warm rendering';
 const job = (attempt: AttemptJobs, name: string, conclusion: string) => {
  ensure(attempt.total_count === 4 && attempt.jobs.length === 4, 'Expected exactly four Python jobs');
  const matches = attempt.jobs.filter(item => item.name === name);
  ensure(matches.length === 1 && matches[0]?.conclusion === conclusion, 'Unexpected Python job: ' + name);
  return matches[0];
 };
 for (const name of ['candidate / stage-candidate', 'qualify', 'publish']) {
  const prior = job(original, name, 'success');
  const carried = job(retry, name, 'success');
  // GitHub assigns fresh IDs to carried jobs, but keeps their execution times.
  ensure(prior.started_at && prior.completed_at && prior.started_at === carried.started_at
   && prior.completed_at === carried.completed_at, 'Expected an observation-only retry');
 }
 for (const [jobs, result] of [[original, 'failure'], [retry, 'success']] as const) {
  ensure(job(jobs, 'observe', result).steps?.some(item => item.name === step && item.conclusion === result),
   'Expected the Python public install and rendering step');
 }
}

function assertProofCandidateIdentity(proof: unknown, promotion: number, certifiedCandidate: string): void {
 const candidate = (proof as { candidate?: { promotion?: number; certifiedCandidate?: string } }).candidate;
 ensure(candidate?.promotion === promotion && candidate.certifiedCandidate === certifiedCandidate, 'Python proof promotion identity differs');
}

async function main() {
 const { values, positionals } = parseArgs({ options: {
  candidate: { type: 'string' }, tag: { type: 'string' }, promotion: { type: 'string' }, run: { type: 'string' }, attempt: { type: 'string' },
  'observation-attempt': { type: 'string' }, 'public-proof': { type: 'string' }, 'recovery-private-proof': { type: 'string' }, 'workflow-promotion': { type: 'string' }, record: { type: 'boolean' },
 } });
 const positive = (value: string | undefined) => /^[1-9]\d*$/u.test(value ?? '') && Number.isSafeInteger(Number(value));
 const recovery = values['recovery-private-proof'] !== undefined;
 ensure(!positionals.length && values.candidate && values.tag && values['public-proof'] && [values.run, values.attempt, values.promotion].every(positive)
  && (recovery ? positive(values['workflow-promotion']) : values['workflow-promotion'] === undefined), 'Expected candidate/tag/promotion/run/attempt/public-proof');
 const run = Number(values.run), attempt = Number(values.attempt);
 const observer = values['observation-attempt'];
 const observationAttempt = Number(observer ?? attempt);
 if (observer !== undefined) ensure(!recovery && positive(observer) && observationAttempt > attempt, 'Expected later observation attempt');
 const workflow = JSON.parse(readGithub(`actions/runs/${run}/attempts/${attempt}`).toString());
 ensure(workflow.id === run && workflow.run_attempt === attempt && workflow.path === '.github/workflows/publish-pypi.yml' && workflow.event === 'workflow_dispatch'
  && workflow.status === 'completed' && workflow.conclusion === (recovery || observer ? 'failure' : 'success') && workflow.head_branch === 'main'
  && workflow.repository?.full_name === repository && workflow.head_repository?.full_name === repository && /^[a-f0-9]{40}$/u.test(workflow.head_sha)
  && (!recovery || workflow.display_title === `PyPI ${values.tag} (publish)`),
  'Expected exact protected Python workflow');
 const jobs = JSON.parse(readGithub(`actions/runs/${run}/attempts/${attempt}/jobs?per_page=100`).toString());
 assertPythonPublisherJobs(jobs, recovery);
 if (observer) {
  const path = `actions/runs/${run}/attempts/${observationAttempt}`;
  const retry = JSON.parse(readGithub(path).toString());
  ensure(retry.id === run && retry.run_attempt === observationAttempt && retry.head_sha === workflow.head_sha
   && retry.path === workflow.path && retry.event === workflow.event && retry.head_branch === workflow.head_branch
   && retry.repository?.full_name === repository && retry.head_repository?.full_name === repository
   && retry.status === 'completed' && retry.conclusion === 'success', 'Observation must succeed on the same protected run');
  assertObserverRetry(jobs, JSON.parse(readGithub(path + '/jobs?per_page=100').toString()));
 }
 const evidence = recovery ? null : JSON.parse(readArtifact(run, attempt, 'python-publication', 'python-publication.json', workflow.head_sha).toString());
 const candidate = await admitPythonCandidate({ directory: values.candidate, tag: values.tag, promotion: Number(values.promotion) }, ROOT, pythonDefaultProofDependencies);
 git(['merge-base', '--is-ancestor', workflow.head_sha, 'refs/remotes/origin/main'], ROOT);
 const authorityRunner: CommandRunner = (command, args, cwd = ROOT) => {
  const call = spawnSync(command, [...args], { cwd, encoding: 'utf8', timeout: 60000, maxBuffer: 8 * 1024 * 1024 });
  return { status: call.status, stdout: call.stdout ?? '', stderr: call.stderr ?? '' };
 };
 const workflowPromotion = recovery ? Number(values['workflow-promotion']) : evidence.workflowPromotion;
 ensure(Number.isSafeInteger(workflowPromotion) && workflowPromotion > 0, 'Missing workflow promotion');
 const authority = JSON.parse(execFileSync('gh', ['pr', 'view', String(workflowPromotion), '--json', 'number,state,baseRefName,headRefName,headRefOid,mergeCommit'],
  { cwd: ROOT, encoding: 'utf8', timeout: 30000, maxBuffer: 1024 * 1024 })) as Promotion;
 assertMergedPromotion(authority, authority.headRefOid, workflow.head_sha);
 assertSameTree(treeRevision(authority.headRefOid, ROOT), treeRevision(workflow.head_sha, ROOT));
 if (!recovery) ensure(authority.headRefOid === evidence.workflowCertifiedCandidate, 'Workflow certification differs');
 verifyPrChecks(authorityRunner, authority);
 verifyTaggedCandidateCertification(authorityRunner, authority.headRefOid);
 git(['merge-base', '--is-ancestor', candidate.commit, workflow.head_sha], ROOT);
 const catalog = JSON.parse(git(['show', `${workflow.head_sha}:releases/distribution.json`], ROOT));
 ensure(catalog.publishers?.python?.registryWriteAuthorized === true && catalog.publishers.python.workflow === 'publish-pypi.yml'
  && catalog.publishers.python.environment === 'publish-pypi', 'Original Python workflow authority differs');
 if (!recovery) ensure(evidence.kind === 'verified-pypi-publication' && evidence.published === true && evidence.run === run && evidence.attempt === attempt
  && evidence.workflowCommit === workflow.head_sha && evidence.packageCommit === candidate.commit && evidence.packagePromotion === candidate.promotion
  && evidence.packageCertifiedCandidate === candidate.certifiedCandidate && evidence.componentTag === candidate.tag && evidence.version === candidate.version
  && evidence.candidateReceiptSha256 === candidate.receiptSha256, 'Publisher evidence identity differs');
 const expectation = { kind: 'python' as const, version: candidate.version, commit: candidate.commit, archives: candidate.archives, worker: candidate.worker,
  engine: { version: candidate.enginePin.version, archiveSha256: candidate.enginePin.targets['linux-x64-glibc']!.sha256 },
  producerInputsSha256: pythonProducerInputsSha256(), workerManifestSha256: sha(candidate.manifestBytes), receiptSha256: candidate.receiptSha256 };
 const recoveryPrivateProof = recovery ? readPublicConsumerReceipt(values['recovery-private-proof']!) : null;
 const privateBytes = recovery ? readFileSync(values['recovery-private-proof']!) : readArtifact(run, attempt, 'python-candidate-proof', 'python-candidate-proof.json', workflow.head_sha);
 if (!recovery) ensure(sha(privateBytes) === evidence.candidateProofSha256, 'Private proof artifact differs');
 const privateProof = recovery ? recoveryPrivateProof : JSON.parse(privateBytes.toString());
 const privateValidation = validatePythonConsumerReceipt(privateProof, { ...expectation, origin: 'candidate' });
 ensure(sha(JSON.stringify(JSON.parse(privateBytes.toString()))) === privateValidation.sha256, 'Private proof changed during admission');
 assertProofCandidateIdentity(privateProof, candidate.promotion, candidate.certifiedCandidate);
 const publicProof = readPublicConsumerReceipt(values['public-proof']);
 const publicBytes = readFileSync(values['public-proof']);
 if (!recovery) assertSameRunPublicProof(readArtifact(run, observationAttempt, 'python-public-proof', 'python-public-proof.json', workflow.head_sha), publicBytes);
 const proof = validatePythonConsumerReceipt(publicProof, { ...expectation, origin: 'public' });
 ensure(sha(JSON.stringify(JSON.parse(publicBytes.toString()))) === proof.sha256, 'Public proof changed during admission');
 assertProofCandidateIdentity(publicProof, candidate.promotion, candidate.certifiedCandidate);
 const observation = await observePypiVersion(candidate.version, candidate.archives);
 ensure(observation.status === 'verified', 'Exact Python public artifacts missing');
 const path = join(ROOT, 'releases/state.json');
 const raw = readFileSync(path, 'utf8');
 const recorded = JSON.parse(raw).publicationReceipts?.python;
 const historical = recorded?.version === candidate.version && recorded.commit === candidate.commit && recorded.provenance === undefined;
 const provenance: Awaited<ReturnType<typeof verifyPypiArchiveProvenance>>[] = [];
 for (const archive of observation.files) {
  if (historical) await readPypiArchive(archive);
  else provenance.push(await verifyPypiArchiveProvenance(candidate.version, archive, {
   repository, workflow: catalog.publishers.python.workflow, environment: catalog.publishers.python.environment,
   ref: 'refs/heads/main', commit: workflow.head_sha,
  }, ROOT));
 }
 const receipt = { schemaVersion: 1, kind: 'verified-pypi-publication', registry: 'pypi', package: 'yampdf', version: candidate.version,
  pep440Version: observation.pep440Version, commit: candidate.commit, componentTag: candidate.tag, packagePromotion: candidate.promotion,
  workflowCommit: workflow.head_sha, run, attempt, files: observation.files, publicConsumer: proof, observedAt: new Date().toISOString(),
  ...(!historical ? { provenance } : {}),
  ...(observer ? { observationAttempt } : {}),
  ...(recovery ? { recovery: { originalWorkflowConclusion: 'failure', originalQualification: 'success', workflowPromotion,
   workflowCertifiedCandidate: authority.headRefOid, packageCertifiedCandidate: candidate.certifiedCandidate, candidateReceiptSha256: candidate.receiptSha256,
   privateProofSha256: privateValidation.sha256, privateProofFileSha256: sha(privateBytes), publicProofFileSha256: sha(publicBytes),
   qualification: 'fresh-exact-candidate-and-public-consumer' } } : {}) };
 const after = updatePythonLedger(raw, receipt);
 if (values.record && after !== raw) {
  const pending = `${path}.${randomUUID()}.pending`;
  try { writeFileSync(pending, after, { flag: 'wx', mode: 0o644 }); ensure(readFileSync(path, 'utf8') === raw, 'Concurrent ledger modification'); renameSync(pending, path); }
  finally { rmSync(pending, { force: true }); }
 }
 console.log(JSON.stringify({ receipt, recorded: Boolean(values.record) }, null, 2));
}
if(import.meta.main) try{await main();}catch{console.error('Python publication recording requires exact workflow authority, candidate, ordinary public consumer proof and publish attestations for new versions.');process.exitCode=1;}
