import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { observeGoPublicModule, updateGoLedger, validateGoPublicProof, type GoProofExpectation } from '../record-go.script.ts';
import { goPublicSentinel, goProducerInputsSha256 } from '../../../package/go-public-consumer-proof.script.ts';
import { parseWorkerAssetManifest } from '../../../../../libs/native/worker-assets.service.ts';
import { ROOT } from '../git.helper.ts';

const sha=(value: string)=>createHash('sha256').update(value).digest('hex');
const version='0.2.9', commit='a'.repeat(40), candidate='b'.repeat(40), promotion=81;
const module='github.com/CartagoGit/yampdf/product/yampdf/bindings/go';
const nestedTag=`product/yampdf/bindings/go/v${version}`;
const manifestRaw=readFileSync(join(ROOT,'product/yampdf/bindings/go/worker-assets.json'),'utf8');
const worker=parseWorkerAssetManifest(JSON.parse(manifestRaw));
const asset=worker.assets.find(asset=>asset.target==='linux-x64-glibc')!;
const mod='module '+module+'\n';
const zip='synthetic module archive';
const engine={version:'158.0.8127.107',archiveSha256:'c'.repeat(64)};
const expected:GoProofExpectation={version,commit,promotion,certifiedCandidate:candidate,componentTag:`go/v${version}`,nestedTag,module,
	sourceFiles:18,goModSha256:sha(mod),worker,manifestSha256:sha(manifestRaw),engine,producerInputsSha256:goProducerInputsSha256()};
const sum=`h1:${Buffer.alloc(32,1).toString('base64')}`, goModSum=`h1:${Buffer.alloc(32,2).toString('base64')}`;
const phase={qpdf:'passed',pages:1,mergedPages:2,size:'A5',text:goPublicSentinel,noWorkerProcessRemained:true,
	bytes:100,mergedBytes:200,sha256:'d'.repeat(64),mergedSha256:'e'.repeat(64),milliseconds:321};
const now=Date.now();
const proof={schemaVersion:1,protocol:'go-public-installed-default-render-v1',kind:'go',result:'passed',expectedVersion:version,expectedCommit:commit,
	promotion,certifiedCandidate:candidate,nestedTag,producerInputsSha256:expected.producerInputsSha256,platform:'linux-x64-glibc',registryWrites:0,
	importInert:true,pdfOnlyBeforeBrowser:true,scratchRemoved:true,network:{cold:'bridge',warm:'none'},startedAt:new Date(now-3000).toISOString(),finishedAt:new Date(now).toISOString(),
	registry:{module,version:`v${version}`,installTarget:module,proxy:'https://proxy.golang.org',sumdb:'sum.golang.org',exactSourceFiles:expected.sourceFiles,
		runtime:'go1.27.5',sum,goModSum,archiveSha256:sha(zip),archiveBytes:Buffer.byteLength(zip)},
	worker:{releaseTag:worker.releaseTag,revision:worker.revision,coreVersion:worker.coreVersion,sha256:asset.sha256,bytes:asset.bytes,manifestSha256:expected.manifestSha256},
	engine:{...engine,binarySha256:'f'.repeat(64),recordSha256:'1'.repeat(64)},cold:phase,warm:phase};
const archive={sha256:sha(zip),bytes:Buffer.byteLength(zip),sum,goModSum};
const info={Version:`v${version}`,Time:'2026-12-20T08:00:00Z',Origin:{VCS:'git',URL:'https://github.com/CartagoGit/yampdf',Subdir:'product/yampdf/bindings/go',Hash:commit,Ref:`refs/tags/${nestedTag}`}};
const base=`https://proxy.golang.org/github.com/!cartago!git/yampdf/product/yampdf/bindings/go/@v/v${version}`;

test('requires exact fresh public default Go proof, signed sums, pinned worker/browser, dual PDF oracles and cleanup',()=>{
	expect(validateGoPublicProof(proof,expected,now)).toEqual(archive);
	const changes=[{...proof,result:'failed'}, {...proof,expectedCommit:candidate}, {...proof,promotion:80}, {...proof,nestedTag:'wrong'},
		{...proof,producerInputsSha256:'0'.repeat(64)}, {...proof,finishedAt:new Date(now-86400001).toISOString()}, {...proof,importInert:false},
		{...proof,pdfOnlyBeforeBrowser:false}, {...proof,scratchRemoved:false}, {...proof,network:{cold:'bridge',warm:'bridge'}},
		{...proof,registry:{...proof.registry,sum:'invalid'}}, {...proof,registry:{...proof.registry,goModSum:'invalid'}},
		{...proof,registry:{...proof.registry,installTarget:`${module}@v${version}`}}, {...proof,registry:{...proof.registry,exactSourceFiles:0}},
		{...proof,worker:{...proof.worker,sha256:'0'.repeat(64)}}, {...proof,engine:{...proof.engine,archiveSha256:'0'.repeat(64)}},
		{...proof,cold:{...phase,qpdf:'failed'}}, {...proof,warm:{...phase,mergedPages:1}}, {...proof,warm:{...phase,noWorkerProcessRemained:false}}];
	for(const change of changes) expect(()=>validateGoPublicProof(change,expected,now)).toThrow();
});

test('independently observes exact .info, .mod, .zip and rejects alternate identity or unapproved redirects',async()=>{
	const response=(url:string, options:RequestInit)=>{
		expect(options.credentials).toBe('omit');
		if(url===`${base}.info`)return Promise.resolve(Response.json(info));
		if(url===`${base}.mod`)return Promise.resolve(new Response(mod));
		if(url===`${base}.zip`)return Promise.resolve(new Response(zip));
		throw new Error('unexpected URL');
	};
	expect((await observeGoPublicModule(expected,archive,response)).proxyInfoSha256).toMatch(/^[a-f0-9]{64}$/u);
	await expect(observeGoPublicModule({...expected,commit:candidate},archive,response)).rejects.toThrow('nested tag');
	await expect(observeGoPublicModule({...expected,goModSha256:'0'.repeat(64)},archive,response)).rejects.toThrow('archive differs');
	await expect(observeGoPublicModule(expected,{...archive,bytes:0},response)).rejects.toThrow('archive differs');
	const redirect=(url:string, options:RequestInit)=>url===`${base}.zip`?Promise.resolve(new Response(null,{status:302,headers:{location:'https://example.invalid/zip'}})):response(url,options);
	await expect(observeGoPublicModule(expected,archive,redirect)).rejects.toThrow('Unapproved');
	const storage=(url:string, options:RequestInit)=>url===`${base}.zip`?Promise.resolve(new Response(null,{status:302,headers:{location:'https://storage.googleapis.com/proxy-go-test/archive'}})):
		url.startsWith('https://storage.googleapis.com/')?Promise.resolve(new Response(zip)):response(url,options);
	expect((await observeGoPublicModule(expected,archive,storage)).proxyInfoSha256).toMatch(/^[a-f0-9]{64}$/u);
});

test('records independent Go version monotonically, preserves other receipts and exact retry is inert',()=>{
	const raw=JSON.stringify({components:{go:{releasedVersion:version,releasedCommit:commit,publishedVersion:null},core:{publishedVersion:'0.15.0'}},
		published:{core:'0.15.0'},publicationReceipts:{core:{version:'0.15.0'}},publicationHistory:{core:{'0.15.0':{version:'0.15.0'}}}});
	const receipt={schemaVersion:1,kind:'verified-go-publication',registry:'go-modules',package:module,version,commit,componentTag:`go/v${version}`,projectTag:'v0.41.0',nestedTag,publicArchive:archive,publicConsumer:proof};
	const updated=updateGoLedger(raw,receipt);
	expect(JSON.parse(updated)).toMatchObject({published:{core:'0.15.0',go:version},components:{go:{publishedVersion:version}},
		publicationReceipts:{core:{version:'0.15.0'},go:receipt},publicationHistory:{core:{'0.15.0':{version:'0.15.0'}},go:{[version]:receipt}}});
	expect(updateGoLedger(updated,receipt)).toBe(updated);
	expect(()=>updateGoLedger(updated,{...receipt,publicArchive:{...archive,sha256:'0'.repeat(64)}})).toThrow('conflict');
	expect(()=>updateGoLedger(raw,{...receipt,version:'0.2.8'})).toThrow('independently released');
	expect(()=>updateGoLedger(raw,{...receipt,commit:candidate})).toThrow('independently released');
	expect(()=>updateGoLedger(raw,{...receipt,publicConsumer:{...proof,result:'failed'}})).toThrow('successful exact public consumer');
	expect(()=>updateGoLedger(raw,{...receipt,publicConsumer:{...proof,scratchRemoved:false}})).toThrow('successful exact public consumer');
});
