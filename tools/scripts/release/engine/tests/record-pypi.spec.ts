import {expect,test} from 'bun:test';
import {assertObserverRetry,assertSameRunPublicProof,assertPythonPublisherJobs,updatePythonLedger} from '../record-pypi.script.ts';
const commit='a'.repeat(40);
const base=JSON.stringify({components:{python:{releasedVersion:'0.15.0',releasedCommit:commit}},published:{php:'0.14.0'},publicationReceipts:{php:{preserve:true}},publicationHistory:{php:{preserve:true}}});
const files = ['yampdf-0.15.0-py3-none-any.whl', 'yampdf-0.15.0.tar.gz'].map(file => ({file,sha256:'b'.repeat(64)}));
const workflowCommit = 'c'.repeat(40);
const provenance = files.map(file => ({file:file.file,archiveSha256:file.sha256,provenanceSha256:'d'.repeat(64),
 url:`https://pypi.org/integrity/yampdf/0.15.0/${file.file}/provenance`,
 signer:'https://github.com/CartagoGit/yampdf/.github/workflows/publish-pypi.yml@refs/heads/main',
 workflowCommit,predicate:'https://docs.pypi.org/attestations/publish/v1'}));
const receipt={version:'0.15.0',pep440Version:'0.15.0',commit,workflowCommit,files,provenance};
test('records independent Python release and preserves existing receipts; exact retry is inert',()=>{
 const result=updatePythonLedger(base,receipt); const state=JSON.parse(result); expect(state.published.python).toBe('0.15.0');expect(state.publicationReceipts.php).toEqual({preserve:true});expect(state.publicationHistory.php).toEqual({preserve:true});expect(updatePythonLedger(result,receipt)).toBe(result);
 expect(()=>updatePythonLedger(result,{...receipt,files:[]})).toThrow('conflict');expect(()=>updatePythonLedger(result,{...receipt,commit:'c'.repeat(40)})).toThrow();
});

test('requires exact nonempty same-run ordinary public proof artifact',()=>{
 const proof=Buffer.from('{"protocol":"python-public-installed-default-render-v1"}');
 expect(()=>assertSameRunPublicProof(proof,proof)).not.toThrow();
 expect(()=>assertSameRunPublicProof(proof,Buffer.from('different'))).toThrow('same-run artifact');
 expect(()=>assertSameRunPublicProof(Buffer.alloc(0),Buffer.alloc(0))).toThrow('same-run artifact');
 expect(()=>assertSameRunPublicProof(Buffer.alloc(65537),Buffer.alloc(65537))).toThrow('same-run artifact');
});


test('failed-publisher recovery requires successful candidate and qualification before the exact failed upload step', () => {
 const publishStep = 'Publish only independently certified exact archives';
 const jobs = { total_count: 4, jobs: [
  {name:'candidate / stage-candidate',conclusion:'success'}, {name:'qualify',conclusion:'success'},
  {name:'publish',conclusion:'failure',steps:[{name:publishStep,conclusion:'failure'}]}, {name:'observe',conclusion:'skipped'},
 ] };
 expect(() => assertPythonPublisherJobs(jobs, true)).not.toThrow();
 expect(() => assertPythonPublisherJobs(jobs, false)).toThrow('publisher step');
 for (const name of ['candidate / stage-candidate','qualify','observe']) {
  expect(() => assertPythonPublisherJobs({...jobs,jobs:jobs.jobs.filter(job=>job.name!==name)},true)).toThrow('qualification');
 }
 expect(() => assertPythonPublisherJobs({...jobs,jobs:jobs.jobs.map(job=>job.name==='publish'?{...job,steps:[{name:'Set up job',conclusion:'failure'}]}:job)},true)).toThrow('publisher step');
 expect(() => assertPythonPublisherJobs({...jobs,total_count:101},true)).toThrow('Unbounded');
 const success={...jobs,jobs:jobs.jobs.map(job=>job.name==='publish'?{...job,conclusion:'success',steps:[{name:publishStep,conclusion:'success'}]}:job)};
 expect(() => assertPythonPublisherJobs(success,false)).not.toThrow();
});


test('new receipt requires both attestations bound to the exact archive and workflow', () => {
 expect(() => updatePythonLedger(base, {...receipt, provenance: undefined})).toThrow('verified publish attestations');
 expect(() => updatePythonLedger(base, {...receipt, provenance: [provenance[0]]})).toThrow('verified publish attestations');
 expect(() => updatePythonLedger(base, {...receipt, provenance: [provenance[0], provenance[0]]})).toThrow('verified publish attestations');
 for (const change of [{archiveSha256:'a'.repeat(64)}, {workflowCommit:'f'.repeat(40)}, {predicate:'https://slsa.dev/provenance/v1'}, {signer:'https://github.com/CartagoGit/yampdf/.github/workflows/release.yml@refs/heads/main'}]) {
  expect(() => updatePythonLedger(base, {...receipt, provenance: [provenance[0], {...provenance[1], ...change}]})).toThrow('verified publish attestations');
 }
 const added = updatePythonLedger(base, receipt);
 expect(JSON.parse(added).publicationReceipts.python.provenance).toEqual(provenance);
 expect(() => updatePythonLedger(added, {...receipt, provenance: undefined})).toThrow('provenance conflict');
});

test('an already-recorded historical version stays byte-identical and unverified', () => {
 const historical = JSON.parse(base);
 historical.publicationReceipts.python = {...receipt, provenance: undefined};
 const raw = JSON.stringify(historical);
 expect(updatePythonLedger(raw, {...receipt, provenance: undefined})).toBe(raw);
 expect(updatePythonLedger(raw, receipt)).toBe(raw);
});

test('observation-only retries preserve the original publisher and require a successful install step', () => {
 const step = 'Prove ordinary public Python install and disconnected warm rendering';
 const run = (conclusion: string) => ({ total_count: 4, jobs: [
  ...['candidate / stage-candidate','qualify','publish'].map(name => ({
   name, conclusion: 'success', started_at: '2026-12-30T21:59:01Z', completed_at: '2026-12-30T22:09:43Z',
  })),
  { name:'observe', conclusion, steps:[{ name:step, conclusion }] },
 ] });
 const initial = run('failure'), observed = run('success');
 expect(() => assertObserverRetry(initial, observed)).not.toThrow();
 expect(() => assertObserverRetry(initial, initial)).toThrow();
 expect(() => assertObserverRetry(observed, observed)).toThrow();
 expect(() => assertObserverRetry(initial, {...observed, total_count: 5})).toThrow();
 for (const name of ['candidate / stage-candidate', 'qualify', 'publish', 'observe']) {
  const changed = observed.jobs.map(job => job.name === name ? {...job, completed_at:'2026-12-30T23:11:00Z', steps:[]} : job);
  expect(() => assertObserverRetry(initial, {...observed, jobs:changed})).toThrow();
 }
});
