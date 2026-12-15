import {readFileSync,writeFileSync} from 'node:fs';
import {it,expect,afterAll} from 'vitest';
import {openWorkbook,type WorkbookHandle} from '@betteroffice/xlsx';
import type {XlsxEditorApi} from '@betteroffice/xlsx-react';
import {vulSelectie} from '../../src/lint/rekenblad-toetsen';
import {regionaleInvoer} from '../../src/rekenblad/regionaleInvoer';
import {metBeginregio} from '../../src/rekenblad/werkmapregio';
const range={top:0,left:0,bottom:1,right:0},active={row:0,col:0};
const observations:unknown[]=[];
afterAll(()=>writeFileSync('.local/review448-format-observations.json',JSON.stringify(observations,null,2)));
function api(h:WorkbookHandle){return {handle:h,commands:{getState:()=>({enabled:true})},version:async()=>h.version(),applyEdits:async(r:Parameters<WorkbookHandle['applyEdits']>[0])=>h.applyEdits(r)} as unknown as XlsxEditorApi;}
function cells(h:WorkbookHandle){const r=h.readCells({ranges:[{sheetId:h.sheetInfo().sheetIds[0],range:{kind:'a1',a1:'A1:A2'}}]});if(!r.ok)throw Error(r.failure.message);return r.ranges[0].cells;}
it.each([
 ['nl-NL','12,5%',{kind:'number',value:0.125}],
 ['nl-NL','€ 12,50',{kind:'number',value:12.5}],
 ['nl-NL','1-1-2026',{kind:'number',value:46023}],
 ['en-US','01/02/2026',{kind:'number',value:46024}],
 ['fr-FR','1\u202f234,5',{kind:'number',value:1234.5}],
 ['nl-NL',"'=1+2",{kind:'text',value:'=1+2'}],
] as const)('preserves ordinary input values, format and saved reopen in %s for %s',async(locale,text,expected)=>{
 const seed=metBeginregio(readFileSync('public/templates/nieuw.xlsx'),locale),direct=openWorkbook(seed),fill=openWorkbook(seed);let reopened:WorkbookHandle|undefined;
 try{
  const target={sheetId:direct.sheetInfo().sheetIds[0],range:{kind:'a1' as const,a1:'A1:A2'}};
  expect(direct.applyEdits({expectVersion:direct.version(),steps:[regionaleInvoer(target,[[text],[text]])]}).ok).toBe(true);
  const depth=fill.historyState().undoDepth;
  await vulSelectie(api(fill),fill.sheetInfo().sheetIds[0],range,active,text);
  expect(cells(fill).map(r=>r[0].value)).toEqual([expected,expected]);
  expect(cells(fill)).toEqual(cells(direct));
  expect(fill.captureFormat(0,'A1:A2')).toEqual(direct.captureFormat(0,'A1:A2'));
  expect(fill.historyState().undoDepth).toBe(depth+1);
  fill.undo();expect(cells(fill).every(r=>r[0].value.kind==='empty')).toBe(true);fill.redo();
  reopened=openWorkbook(fill.save());expect(cells(reopened)).toEqual(cells(fill));
  observations.push({locale,text,before:fill.captureFormat(0,'A1:A2'),after:reopened.captureFormat(0,'A1:A2'),effectiveBefore:fill.selectionFormatting(0,'A1:A2'),effectiveAfter:reopened.selectionFormatting(0,'A1:A2')});
  // captureFormat.sourceFormats carries in-memory derived_from versus saved source_xf
  // provenance. Compare every resolved format property and the public effective format.
  expect(reopened.captureFormat(0,'A1:A2').formats).toEqual(fill.captureFormat(0,'A1:A2').formats);
  expect(reopened.selectionFormatting(0,'A1:A2')).toEqual(fill.selectionFormatting(0,'A1:A2'));
 }finally{reopened?.dispose();fill.dispose();direct.dispose();}
});
it('retains a text-formatted target beside an automatic target in one fill',async()=>{
 const h=openWorkbook(metBeginregio(readFileSync('public/templates/nieuw.xlsx'),'nl-NL'));
 try{h.setNumberFormat(0,'A1','plainText');await vulSelectie(api(h),h.sheetInfo().sheetIds[0],range,active,'12,5');expect(cells(h).map(r=>r[0].value)).toEqual([{kind:'text',value:'12,5'},{kind:'number',value:12.5}]);}finally{h.dispose();}
});
