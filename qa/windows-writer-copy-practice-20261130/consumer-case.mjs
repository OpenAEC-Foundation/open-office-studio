/** Thin adapter; all native package/CDP/lifetime/cleanup gates stay in the copied reviewed wrapper. */
import assert from'node:assert/strict';import{readFile,writeFile}from'node:fs/promises';import{join,basename}from'node:path';import{createInteractionBudget}from'../../scripts/windows-c2-combination-budget-20261130.mjs';import{readSaveUi,assertUiReady,recordUiTerminal,supplementalSaveEvidence,uiDiskSnapshot}from'../../scripts/windows-c2-save-ui-20261130.mjs';import{runWriterCopyPractice}from'./case.mjs';import{documentProjection}from'./oracle.mjs';
export async function testCombination(c){
 const evidence=c.report.copyPractice={status:'running',saveChecks:[],pids:[],normalExits:[],feedbackSend:false};const budget=createInteractionBudget(600000,{onExpire:c.abortInteraction});c.setInteractionBudget(budget);let page,currentPath,closedCount=0;
 const check=()=>budget.check();
 async function saveViaQualifiedUiAndReadOnce(path,label){
  check();assert.equal(path,currentPath);const ready=await page.waitForFunction(readSaveUi,{until:'dirty'},{timeout:budget.timeout(10000)}),before=await ready.jsonValue();assertUiReady(before);assert.equal(before.dirty,true);assert.equal(before.kind,'docx');assert.equal(before.name,basename(path));const record={label,beforeUi:before,terminalUiStates:[],beforeSave:await c.observeFile(path)};evidence.saveChecks.push(record);const observer=c.getSaveObserver(),marker=observer.mark();
  try{await page.keyboard.press('Control+s');const terminal=await page.waitForFunction(readSaveUi,{until:'clean',id:before.id},{timeout:budget.timeout(30000)}),after=await terminal.jsonValue(),proof=recordUiTerminal(record,before,after);record.supplementary=supplementalSaveEvidence(observer.supplemental(marker,'docx'));const result=await uiDiskSnapshot({proof,metadata:()=>c.observeFile(path),read:()=>readFile(path),inspect:documentProjection,record});await writeFile(join(c.out,label+'.docx'),result.bytes,{flag:'wx'});return result.bytes;}catch(error){record.error=String(error);throw error;}finally{try{record.supplementary=supplementalSaveEvidence(observer.supplemental(marker,'docx'));}catch(error){record.supplementalError=String(error);if(!record.error)throw error;}}
 }
 try{return await budget.run(()=>runWriterCopyPractice({request:c.report.identity,packageValidated:true,evidence,out:c.out,page:()=>page,checkBudget:check,
  async openOwnedDocx(path){check();currentPath=path;const pid=await c.startApplication(c.exe,c.port,path,false);page=c.getPage();evidence.pids.push(pid);},
  async normalCloseAndWaitZero(path){check();assert.equal(path,currentPath);await c.closeApplication();const bytes=await readFile(path),snapshot=documentProjection(bytes);await writeFile(join(c.out,'closed-'+(++closedCount)+'.docx'),bytes,{flag:'wx'});evidence.normalExits.push({path,snapshot});return snapshot;},
  async focusEditorByPointerAndEnd(){check();await page.locator('.canvas-page canvas:visible').first().click({position:{x:150,y:100}});await page.waitForFunction(()=>document.activeElement?.matches('.paged-editor__yrs-input'),{},{timeout:budget.timeout(10000)});await page.keyboard.press('Control+End');assert.equal(await page.evaluate(()=>document.activeElement?.matches('.paged-editor__yrs-input')),true);},
  saveViaQualifiedUiAndReadOnce,
  async screenshot(label){check();await page.screenshot({path:join(c.out,label+'.png'),timeout:budget.timeout(5000)});},
  assertFeedbackGuard:()=>{check();c.assertFeedbackGuard();}
 }));}finally{budget.dispose();}
}
