import {readFileSync} from 'node:fs';
import {describe,it,expect,vi} from 'vitest';
import {createYrsSession,saveYrsDocx} from '@betteroffice/docx/yrs';
import {unzipSync,zipSync,strFromU8,strToU8} from 'fflate';
import {bladwijzerDoelen} from '../src/tekst/zoeken/ganaar.ts';
import {readBookmarkOracle} from './windows-bookmarks-oracle-20261130.mjs';
const source=readFileSync('docs/tests/windows-bookmarks-diagnosis-20261130/source.docx');
function ref(s){return {focus:vi.fn(),getEditorRef:()=>({getYrsSession:()=>s,syncYrsInputState:vi.fn(),yrsLocToDisplayPosition:()=>42,scrollToPosition:vi.fn()})};}
async function insertViaActualAdapter(bytes,target){
  const s=await createYrsSession();
  try{
    s.openDocx(bytes,true);
    const api=ref(s),goal=bladwijzerDoelen(api).find(x=>x.label===target);expect(goal).toBeTruthy();
    goal.ga(api);const selection=s.selection();expect(selection).toBeTruthy();
    // Independent engine input using the actual adapter-selected raw location.
    s.insertText(selection.head,'BODY_');
    return readBookmarkOracle((await saveYrsDocx(s)).bytes);
  }finally{s.destroy();}
}
describe('actual bookmark adapter coordinate regression; Node engine only',()=>{
  it('after a preceding table inserts at stored text offset5 (fails before fix)',async()=>{
    const after=await insertViaActualAdapter(source,'BodyTarget');
    expect(after.body).toBe('BODY BODY_target tail');
    expect(after.cells[0]).toBe('CELL target tail');
  });
  it('table-cell target without a block prefix is the passing control',async()=>{
    const after=await insertViaActualAdapter(source,'CellTarget');
    expect(after.cells[0]).toBe('CELL BODY_target tail');expect(after.body).toBe('BODY target tail');
  });
  it('moving the same body paragraph before the table is the passing control',async()=>{
    const parts=unzipSync(source);parts['word/document.xml']=strToU8(strFromU8(parts['word/document.xml']).replace(/(<w:body>)(<w:tbl>[\s\S]*?<\/w:tbl>)(<w:p>[\s\S]*?<\/w:p>)/,'$1$3$2'));
    const after=await insertViaActualAdapter(zipSync(parts),'BodyTarget');
    expect(after.body).toBe('BODY BODY_target tail');expect(after.cells[0]).toBe('CELL target tail');
  });
});
