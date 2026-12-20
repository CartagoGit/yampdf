import {expect,test} from 'bun:test';
import {updatePythonLedger} from '../record-pypi.script.ts';
const commit='a'.repeat(40);
const base=JSON.stringify({components:{python:{releasedVersion:'0.15.0',releasedCommit:commit}},published:{php:'0.14.0'},publicationReceipts:{php:{preserve:true}},publicationHistory:{php:{preserve:true}}});
const receipt={version:'0.15.0',commit,files:[{sha256:'b'.repeat(64)}]};
test('records independent Python release and preserves existing receipts; exact retry is inert',()=>{
 const result=updatePythonLedger(base,receipt); const state=JSON.parse(result); expect(state.published.python).toBe('0.15.0');expect(state.publicationReceipts.php).toEqual({preserve:true});expect(state.publicationHistory.php).toEqual({preserve:true});expect(updatePythonLedger(result,receipt)).toBe(result);
 expect(()=>updatePythonLedger(result,{...receipt,files:[]})).toThrow('conflict');expect(()=>updatePythonLedger(result,{...receipt,commit:'c'.repeat(40)})).toThrow();
});
