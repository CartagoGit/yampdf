import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseGoProofArgs, verifyGoDownload, verifyGoModuleFiles } from './go-public-consumer-proof.script.ts';

const version='0.2.9', commit='a'.repeat(40), module='github.com/CartagoGit/yampdf/product/yampdf/bindings/go';
const tag='product/yampdf/bindings/go/v0.2.9';
const sum=`h1:${Buffer.alloc(32,1).toString('base64')}`, modSum=`h1:${Buffer.alloc(32,2).toString('base64')}`;
const info={Path:module,Version:`v${version}`,Sum:sum,GoModSum:modSum,Origin:{Hash:commit,Ref:`refs/tags/${tag}`}};
const sums=`${module} v${version} ${sum}\n${module} v${version}/go.mod ${modSum}\n`;

test('requires exact version, commit, promotion and new absolute destination; default is inert',()=>{
	const args=[version,commit,'--promotion=17','--output=/tmp/receipt.json'];
	expect(parseGoProofArgs(args)?.live).toBe(false);
	expect(parseGoProofArgs([...args,'--live'])?.live).toBe(true);
	for(const bad of [[...args,'--unknown'],[...args,'--promotion=17'],['latest',...args.slice(1)],[version,'main',...args.slice(2)],[version,commit,'--promotion=0',args[3]!]]){
		expect(()=>parseGoProofArgs(bad)).toThrow();
	}
});
test('checks both authenticated module sums, exact nested version and optional proxy origin',()=>{
	expect(()=>verifyGoDownload(info,module,version,commit,tag,sums)).not.toThrow();
	expect(()=>verifyGoDownload({...info,Origin:undefined},module,version,commit,tag,sums)).not.toThrow();
	for(const altered of [{...info,Version:'v0.2.8'},{...info,Sum:'fake'},{...info,GoModSum:sum},{...info,Origin:{Hash:'b'.repeat(40)}},{...info,Origin:{Ref:'refs/tags/v0.2.9'}}]){
		expect(()=>verifyGoDownload(altered,module,version,commit,tag,sums)).toThrow();
	}
	expect(()=>verifyGoDownload(info,module,version,commit,tag,`${module} v${version} ${sum}\n`)).toThrow();
});
test('rejects changed, missing, unexpected and symlinked public module files',()=>{
	const root=mkdtempSync(join(tmpdir(),'yampdf-go-proof-'));
	try{
		const hash=createHash('sha256').update('module code').digest('hex');
		const expected=new Map([['client.go',hash]]);
		expect(()=>verifyGoModuleFiles(root,expected)).toThrow();
		writeFileSync(join(root,'client.go'),'module code');
		expect(()=>verifyGoModuleFiles(root,expected)).not.toThrow();
		writeFileSync(join(root,'client.go'),'changed');
		expect(()=>verifyGoModuleFiles(root,expected)).toThrow();
		writeFileSync(join(root,'client.go'),'module code');
		writeFileSync(join(root,'other.go'),'module code');
		expect(()=>verifyGoModuleFiles(root,expected)).toThrow();
		rmSync(join(root,'other.go'));
		symlinkSync('client.go',join(root,'second.go'));
		expect(()=>verifyGoModuleFiles(root,expected)).toThrow();
	}finally{rmSync(root,{recursive:true,force:true});}
});
