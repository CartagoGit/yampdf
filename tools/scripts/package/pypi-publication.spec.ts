import { afterEach, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from '../release/engine/git.helper.ts';
import { publishPythonCandidate, type PypiPublicationDependencies } from './pypi-publication.script.ts';
import { pythonProducerInputsSha256, type AdmittedPythonCandidate } from './python-consumer-proof.service.ts';
import type { PypiVersionObservation } from '../release/engine/pypi-metadata.service.ts';
const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });
function fixture(authorized = false) {
 const root = mkdtempSync(join(tmpdir(), 'pypi-unit-')); dirs.push(root);
 const archives = ['yampdf-0.1.0-py3-none-any.whl', 'yampdf-0.1.0.tar.gz'].map(file => { writeFileSync(join(root,file),file); return {file,bytes:file.length,sha256:hash(file)}; });
 const worker = JSON.parse(readFileSync(join(ROOT,'product/yampdf/bindings/php/src/worker-assets.json'),'utf8'));
 const manifestBytes = Buffer.from(JSON.stringify(worker));
 const asset = worker.assets.find((entry:{target:string})=>entry.target==='linux-x64-glibc');
 const candidate: AdmittedPythonCandidate = { directory: root, version:'0.1.0',commit:'a'.repeat(40),tag:'python/v0.1.0',promotion:1,certifiedCandidate:'b'.repeat(40),archives,receiptSha256:'c'.repeat(64),manifestBytes,worker,enginePin:{version:'1',targets:{'linux-x64-glibc':{sha256:'d'.repeat(64),archiveRoot:'browser',executable:'chrome'}}} };
 const render = {version:{bindingVersion:candidate.version,coreVersion:worker.coreVersion},noWorkerProcessRemained:true,qpdf:'passed',pages:1,size:'A5',text:'YamPdf candidate python installed default render',mergedPages:2,bytes:2,sha256:'e'.repeat(64),milliseconds:1};
 const now = new Date().toISOString();
 const proof = { schemaVersion:1,protocol:'python-candidate-installed-default-render-v1',kind:'python',origin:'candidate',result:'passed',expectedVersion:candidate.version,expectedCommit:candidate.commit,producerInputsSha256:pythonProducerInputsSha256(),importInert:true,scratchRemoved:true,registryWrites:0,platform:'linux-x64-glibc',runtime:'3.11',startedAt:now,finishedAt:now,network:{cold:'bridge',warm:'none'},candidate:{receiptSha256:candidate.receiptSha256,tag:candidate.tag,promotion:1,certifiedCandidate:candidate.certifiedCandidate,archives},worker:{releaseTag:worker.releaseTag,revision:worker.revision,coreVersion:worker.coreVersion,bytes:asset.bytes,sha256:asset.sha256,manifestSha256:hash(manifestBytes)},engine:{version:'1',archiveSha256:'d'.repeat(64),binarySha256:'e'.repeat(64),recordSha256:'f'.repeat(64)},cold:render,warm:render};
 const proofPath = join(root,'proof.json'); writeFileSync(proofPath,JSON.stringify(proof));
 let uploaded = false; const calls:string[]=[];
 const observation = (): PypiVersionObservation => ({status:uploaded?'verified':'absent',version:candidate.version,pep440Version:candidate.version,metadataUrl:'https://pypi.org/pypi/yampdf/0.1.0/json',metadataSha256:uploaded?'f'.repeat(64):null,files:uploaded?archives.map(a=>({...a,format:a.file.endsWith('.whl')?'wheel':'sdist',url:'https://files.pythonhosted.org/packages/aa/bb/'+a.file})):[],missing:uploaded?[]:archives.map(a=>a.file)});
 const deps: PypiPublicationDependencies = {context:()=>({repository:'CartagoGit/yampdf',ref:'refs/heads/main',sha:'f'.repeat(40),run:2,attempt:1}),source:()=>({commit:'f'.repeat(40),promotion:2,certifiedCandidate:'e'.repeat(40),authorized}),admit:async()=>candidate,proof:()=>proof,credentials:()=>{calls.push('auth');return {};},observe:async()=>observation(),archive:async()=>Buffer.alloc(0),ancestor:()=>{},fixture:()=>{const p=join(root,'scratch');mkdirSync(p);return p;},remove:p=>rmSync(p,{recursive:true,force:true}),check:()=>{calls.push('check');},attest:(scratch,files)=>{calls.push('attest');for(const file of files)writeFileSync(join(scratch,'archives',`${file}.publish.attestation`),'{}');},upload:()=>{calls.push('upload');uploaded=true;},pause:async()=>{}};
 return {root,proof,deps,calls,request:{directory:root,proof:proofPath,tag:candidate.tag,promotion:1,workflowCommit:'f'.repeat(40),apply:true}};
}
test('unauthorized and private read-only paths never request credentials',async()=>{const f=fixture();await expect(publishPythonCandidate(f.request,f.root,f.deps)).rejects.toThrow('not authorized');expect(f.calls).toEqual([]);expect(await publishPythonCandidate({...f.request,apply:false},f.root,f.deps)).toHaveProperty('authenticated',false);expect(f.calls).toEqual([]);});
test('exact candidate proof and source authority precede upload; retry does not acquire credentials',async()=>{const f=fixture(true);expect(await publishPythonCandidate(f.request,f.root,f.deps)).toHaveProperty('published',true);expect(f.calls).toEqual(['check','auth','attest','upload']);expect(await publishPythonCandidate(f.request,f.root,f.deps)).toHaveProperty('uploadPerformed',false);expect(f.calls).toEqual(['check','auth','attest','upload']);});
test('wrong proof promotion and public protocol fail before OIDC',async()=>{const f=fixture(true);f.proof.candidate.promotion=2;await expect(publishPythonCandidate(f.request,f.root,f.deps)).rejects.toThrow('promotion identity');f.proof.candidate.promotion=1;f.proof.protocol='python-public-installed-default-render-v1';await expect(publishPythonCandidate(f.request,f.root,f.deps)).rejects.toThrow();expect(f.calls).toEqual([]);});
test('terminal upload error is sanitized, no token-bearing exception escapes',async()=>{
 const f=fixture(true); f.deps.upload=()=>{throw new Error('SECRET_TOKEN_SENTINEL');};
 try { await publishPythonCandidate(f.request,f.root,f.deps); throw new Error('unexpected success'); }
 catch(error){expect(String(error)).toContain('Exact Python files not verified public after upload');expect(String(error)).not.toContain('SECRET_TOKEN_SENTINEL');}
});


test('partial publication signs and uploads only the missing admitted file', async () => {
 const f = fixture(true);
 const candidate = await f.deps.admit(f.request, f.root);
 const [wheel, sdist] = candidate.archives;
 const observe = f.deps.observe;
 const sign = f.deps.attest;
 const upload = f.deps.upload;
 f.deps.observe = async (...args) => {
  const observation = await observe(...args);
  return observation.status === 'absent' ? { ...observation, status: 'partial', files: [
   { ...wheel!, format: 'wheel', url: `https://files.pythonhosted.org/packages/aa/bb/${wheel!.file}` },
  ], missing: [sdist!.file] } : observation;
 };
 f.deps.attest = (scratch, files, credentials) => {
  expect(files).toEqual([sdist!.file]);
  sign(scratch, files, credentials);
 };
 f.deps.upload = (scratch, files, credentials) => {
  expect(files).toEqual([sdist!.file]);
  upload(scratch, files, credentials);
 };
 expect(await publishPythonCandidate(f.request, f.root, f.deps)).toHaveProperty('published', true);
 expect(f.calls).toEqual(['check', 'auth', 'attest', 'upload']);
});

test('signer failure and missing or modified signing outputs fail before upload', async () => {
 for (const defect of ['signer', 'missing', 'changed'] as const) {
  const f = fixture(true);
  const sign = f.deps.attest;
  f.deps.attest = (scratch, files, credentials) => {
   if (defect === 'signer') throw new Error('SECRET_TOKEN_SENTINEL');
   if (defect === 'missing') return;
   sign(scratch, files, credentials);
   writeFileSync(join(scratch, 'archives', files[0]!), 'Changed bytes');
  };
  const reason = { signer: 'signing did not complete', missing: 'attestation is missing', changed: 'archive changed after signing' };
  await expect(publishPythonCandidate(f.request, f.root, f.deps)).rejects.toThrow(reason[defect]);
  expect(f.calls).not.toContain('upload');
  expect(existsSync(join(f.root, 'scratch'))).toBe(false);
 }
});

test('publication observes delayed exact metadata without signing or uploading twice', async () => {
 const f = fixture(true);
 const observe = f.deps.observe;
 let observations = 0;
 f.deps.observe = async (...args) => {
  const snapshot = await observe(...args);
  observations++;
  return observations < 6
   ? { ...snapshot, status: 'absent', files: [], missing: (await f.deps.admit(f.request, f.root)).archives.map(archive => archive.file) }
   : snapshot;
 };
 expect(await publishPythonCandidate(f.request, f.root, f.deps)).toHaveProperty('published', true);
 expect(observations).toBe(6);
 expect(f.calls).toEqual(['check', 'auth', 'attest', 'upload']);
});
