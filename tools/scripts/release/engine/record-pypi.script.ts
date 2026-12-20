/** Read protected publisher evidence and exact public installed Python receipt. No registry writes. */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { assertMergedPromotion, assertSameTree, verifyPrChecks, verifyTaggedCandidateCertification, type CommandRunner, type Promotion } from '../release.script.ts';
import { ROOT, git } from './git.helper.ts';
import { observePypiVersion, readPypiArchive } from './pypi-metadata.service.ts';
import { admitPythonCandidate, pythonProducerInputsSha256 } from '../../package/python-consumer-proof.service.ts';
import { pythonDefaultProofDependencies } from '../../package/python-default-proof.script.ts';
import { readPublicConsumerReceipt, validatePythonConsumerReceipt } from '../../package/public-consumer-receipt.service.ts';
import { compareVersions, tryParseVersion } from './version.helper.ts';
const repository = 'CartagoGit/yampdf';
const sha = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');
function ensure(value: unknown, detail: string): asserts value { if (!value) throw new Error(detail); }
function readGithub(path: string) { return execFileSync('gh', ['api','--method','GET',`repos/${repository}/${path}`], { timeout:30_000,maxBuffer:16*1024*1024,stdio:['ignore','pipe','pipe'] }); }
function readArtifact(run: number, attempt: number, prefix: string, file: string, commit: string): Buffer {
 const name = `${prefix}-${run}-${attempt}`;
 const list = JSON.parse(readGithub(`actions/runs/${run}/artifacts?per_page=100`).toString());
 ensure(list.total_count <= 100 && Array.isArray(list.artifacts), 'Unbounded artifact list');
 const matches = list.artifacts.filter((item: any) => item.name === name);
 ensure(matches.length === 1, 'Expected one exact Python workflow artifact');
 const item = matches[0];
 ensure(!item.expired && Number.isSafeInteger(item.id) && item.id > 0 && item.workflow_run?.id === run && item.workflow_run.head_sha === commit, 'Artifact source differs');
 const zip = readGithub(`actions/artifacts/${item.id}/zip`);
 ensure(item.digest === `sha256:${sha(zip)}`, 'Artifact digest differs');
 const dir = mkdtempSync(join(tmpdir(),'yampdf-pypi-record-'));
 try {
  const path = join(dir,'artifact.zip'); writeFileSync(path,zip,{mode:0o600});
  ensure(execFileSync('unzip',['-Z1',path],{encoding:'utf8'}).trim() === file,'Unexpected publisher artifact inventory');
  return execFileSync('unzip',['-p',path,file],{timeout:10_000,maxBuffer:1024*1024});
 } finally { rmSync(dir,{recursive:true,force:true}); }
}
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
  return raw;
 }
 ledger.published ??= {}; ledger.published.python = version;
 ledger.components.python.publishedVersion = version;
 ledger.publicationReceipts ??= {}; ledger.publicationReceipts.python = receipt;
 ledger.publicationHistory ??= {}; ledger.publicationHistory.python ??= {}; ledger.publicationHistory.python[version] = receipt;
 return JSON.stringify(ledger,null,2)+'\n';
}
async function main() {
 const {values,positionals}=parseArgs({options:{candidate:{type:'string'},tag:{type:'string'},promotion:{type:'string'},run:{type:'string'},attempt:{type:'string'},'public-proof':{type:'string'},record:{type:'boolean'}}});
 ensure(!positionals.length && values.candidate && values.tag && values['public-proof'] && [values.run,values.attempt,values.promotion].every(value=>/^[1-9]\d*$/u.test(value??'')&&Number.isSafeInteger(Number(value))),'Expected candidate/tag/promotion/run/attempt/public-proof');
 const run=Number(values.run),attempt=Number(values.attempt);
 const workflow=JSON.parse(readGithub(`actions/runs/${run}/attempts/${attempt}`).toString());
 ensure(workflow.id===run && workflow.run_attempt===attempt && workflow.path==='.github/workflows/publish-pypi.yml' && workflow.event==='workflow_dispatch' && workflow.status==='completed' && workflow.conclusion==='success' && workflow.head_branch==='main' && workflow.repository?.full_name===repository && workflow.head_repository?.full_name===repository && /^[a-f0-9]{40}$/u.test(workflow.head_sha),'Expected successful exact protected Python workflow');
 const jobs=JSON.parse(readGithub(`actions/runs/${run}/attempts/${attempt}/jobs?per_page=100`).toString());
 ensure(jobs.total_count<=100 && jobs.jobs.filter((job:any)=>job.name==='publish' && job.conclusion==='success' && job.steps?.some((step:any)=>step.name==='Publish only independently certified exact archives' && step.conclusion==='success')).length===1,'Missing successful Python publisher job');
 const evidence=JSON.parse(readArtifact(run,attempt,'python-publication','python-publication.json',workflow.head_sha).toString());
 const candidate=await admitPythonCandidate({directory:values.candidate,tag:values.tag,promotion:Number(values.promotion)},ROOT,pythonDefaultProofDependencies);
 git(['merge-base','--is-ancestor',workflow.head_sha,'refs/remotes/origin/main'],ROOT);
 const authorityRunner: CommandRunner = (command,args,cwd=ROOT)=>{const call=spawnSync(command,[...args],{cwd,encoding:'utf8',timeout:60000,maxBuffer:8*1024*1024});return {status:call.status,stdout:call.stdout??'',stderr:call.stderr??''};};
 ensure(Number.isSafeInteger(evidence.workflowPromotion) && evidence.workflowPromotion>0,'Missing workflow promotion');
 const authority=JSON.parse(execFileSync('gh',['pr','view',String(evidence.workflowPromotion),'--json','number,state,baseRefName,headRefName,headRefOid,mergeCommit'],{cwd:ROOT,encoding:'utf8',timeout:30000,maxBuffer:1024*1024})) as Promotion;
 assertMergedPromotion(authority,authority.headRefOid,workflow.head_sha);
 assertSameTree(git(['rev-parse',`${authority.headRefOid}^{tree}`],ROOT),git(['rev-parse',`${workflow.head_sha}^{tree}`],ROOT));
 ensure(authority.headRefOid===evidence.workflowCertifiedCandidate,'Workflow certification differs');
 verifyPrChecks(authorityRunner,authority); verifyTaggedCandidateCertification(authorityRunner,authority.headRefOid);

 git(['merge-base','--is-ancestor',candidate.commit,workflow.head_sha],ROOT);
 ensure(evidence.kind==='verified-pypi-publication' && evidence.published===true && evidence.run===run && evidence.attempt===attempt && evidence.workflowCommit===workflow.head_sha && evidence.packageCommit===candidate.commit && evidence.packagePromotion===candidate.promotion && evidence.packageCertifiedCandidate===candidate.certifiedCandidate && evidence.componentTag===candidate.tag && evidence.version===candidate.version && evidence.candidateReceiptSha256===candidate.receiptSha256,'Publisher evidence identity differs');
 const expectation={kind:'python' as const,version:candidate.version,commit:candidate.commit,archives:candidate.archives,worker:candidate.worker,engine:{version:candidate.enginePin.version,archiveSha256:candidate.enginePin.targets['linux-x64-glibc']!.sha256},producerInputsSha256:pythonProducerInputsSha256(),workerManifestSha256:sha(candidate.manifestBytes),receiptSha256:candidate.receiptSha256};
 const privateBytes=readArtifact(run,attempt,'python-candidate-proof','python-candidate-proof.json',workflow.head_sha);
 ensure(sha(privateBytes)===evidence.candidateProofSha256,'Private proof artifact differs');
 validatePythonConsumerReceipt(JSON.parse(privateBytes.toString()),{...expectation,origin:'candidate'});
 const publicBytes=readArtifact(run,attempt,'python-public-proof','python-public-proof.json',workflow.head_sha);
 const publicProof=readPublicConsumerReceipt(values['public-proof']);
 assertSameRunPublicProof(publicBytes,readFileSync(values['public-proof']));
 const proof=validatePythonConsumerReceipt(publicProof,{...expectation,origin:'public'});
 const observation=await observePypiVersion(candidate.version,candidate.archives);
 ensure(observation.status==='verified','Exact Python public artifacts missing');
 for (const archive of observation.files) await readPypiArchive(archive);
 const receipt={schemaVersion:1,kind:'verified-pypi-publication',registry:'pypi',package:'yampdf',version:candidate.version,pep440Version:observation.pep440Version,commit:candidate.commit,componentTag:candidate.tag,packagePromotion:candidate.promotion,workflowCommit:workflow.head_sha,run,attempt,files:observation.files,publicConsumer:proof,observedAt:new Date().toISOString()};
 const path=join(ROOT,'releases/state.json');const raw=readFileSync(path,'utf8');const after=updatePythonLedger(raw,receipt);
 if(values.record && after!==raw){const pending=`${path}.${randomUUID()}.pending`;try{writeFileSync(pending,after,{flag:'wx',mode:0o644});ensure(readFileSync(path,'utf8')===raw,'Concurrent ledger modification');renameSync(pending,path);}finally{rmSync(pending,{force:true});}}
 console.log(JSON.stringify({receipt,recorded:Boolean(values.record)},null,2));
}
if(import.meta.main) try{await main();}catch{console.error('Python publication recording requires exact successful workflow evidence and ordinary public consumer proof.');process.exitCode=1;}
