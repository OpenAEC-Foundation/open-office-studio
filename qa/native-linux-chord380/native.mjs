/** One native Linux380 case. Dormant until reviewed package+host allocation. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdir,readFile,writeFile,copyFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join,dirname,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createController} from './controller.mjs';
import {geometryProbe,qualifyGeometry} from './geometry.mjs';
import {recordPointer,pointerProbe,qualifyPointer} from './pointer.mjs';
const here=dirname(fileURLToPath(import.meta.url)),config=JSON.parse(await readFile(join(here,'plan.json')));
assert(config.ready&&config.allocation?.approved,'BLOCKED: disabled380 native adapter');
assert.equal(process.platform,'linux');assert.equal(process.env.GITHUB_ACTIONS,'true');assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
assert.equal(process.env.OOS_ALLOCATION_TOKEN,config.allocation.token);assert.equal(process.env.GITHUB_WORKFLOW_REF,config.allocation.workflowRef);
const sha=b=>createHash('sha256').update(b).digest('hex'),out=resolve(process.argv[2]||'.local/linux-chord380-native');
const contract=JSON.parse(await readFile('.local/linux-chord380-input/verified.json'));
assert.equal(contract.status,'verified-official-release-deb-payload');assert.deepEqual(contract.application,config.application);assert.deepEqual(contract.release,config.release);assert.equal(contract.executionRun,process.env.GITHUB_RUN_ID);assert.equal(contract.harness,process.env.GITHUB_SHA);
const sourceDir=resolve(process.env.OOS_CANDIDATE_SOURCE);assert.equal(execFileSync('git',['-C',sourceDir,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),config.application.commit);assert.equal(execFileSync('git',['-C',sourceDir,'rev-parse','HEAD^{tree}'],{encoding:'utf8'}).trim(),config.application.tree);
for(const pin of config.sourceInputs){const b=await readFile(join(sourceDir,pin.path));assert.equal(b.length,pin.bytes);assert.equal(sha(b),pin.sha256);}
const source=join(sourceDir,config.fixture.path);assert.equal(sha(await readFile(source)),config.fixture.sha256);
await mkdir(out,{recursive:true});
const report={status:'running',issue:380,application:config.application,harness:process.env.GITHUB_SHA,contract,steps:[],lifecycle:[],cleanup:{},scope:config.scope,limits:config.limits,visualAudit:'Actual native PNG must be read after run; no visual/render acceptance from placeholders or source-only tests'};
const ui=await createController({config,contract,out,here,report});let currentFile,primaryError;
const field='[data-testid="xlsx-formula-input"]',nameBox='.rekenblad-naamvak';
async function fieldValue(){return ui.evaluate(`const e=document.querySelector(arguments[0]);return e?.value??null`,[field]);}
async function cell(address){
 await ui.click(nameBox);assert(await ui.evaluate(`return document.activeElement===document.querySelector(arguments[0])`,[nameBox]));
 await ui.press('a',ui.K.CTRL);await ui.type(address);await ui.press('\uE007');
 await ui.wait(()=>ui.evaluate(`const n=document.querySelector(arguments[0]),f=document.querySelector(arguments[1]);return !!n&&n.value.toUpperCase()===arguments[2]&&!!f&&f.getClientRects().length>0`,[nameBox,field,address]),'Actual selected cell '+address);
 return fieldValue();
}
async function edit(address,value){
 await cell(address);await ui.click(field);const focus=await ui.probe('edit-'+address+'-before-type');
 assert(focus.documentHasFocus&&focus.active?.testid==='xlsx-formula-input'&&focus.active.connected&&!focus.active.readOnly);
 await ui.press('a',ui.K.CTRL);await ui.type(value);await ui.press('\uE007');
 await ui.wait(async()=>{await cell(address);return await fieldValue()===value;},'Actual committed formula UI '+address,10000);
}
async function gridFocus(address='A1'){
 await cell(address);await ui.evaluate(recordPointer);
 const before=await ui.evaluate(pointerProbe,[address]);ui.record({gridPointerBefore:before});
 const point=qualifyPointer(before,address),traceStart=before.events.length;await ui.clickPoint(point);
 const after=await ui.wait(async()=>{const p=await ui.evaluate(pointerProbe,[address]);ui.record({gridPointerAfter:p});qualifyPointer(p,address,{afterClick:true,traceStart});return p;},'Real visible canvas click must retain intended active cell and establish grid focus',3000);
 assert.deepEqual(after.point,point,'No layout/target shift during real pointer delivery');
 await ui.probe('grid-'+address+'-before-control');
}
async function visibleValues(stage){
 assert.equal(await cell('C13'),'Note attached');
 const h=await cell('H1'),i=await cell('I1');
 if(stage==='source')assert(h===''&&i==='');
 if(stage==='preflight')assert(h==='QA380_PREFLIGHT'&&i==='');
 if(stage==='undo')assert(h===''&&i==='=40+2');
 if(stage==='edited'||stage==='reopened')assert(h==='QA_CHORD_380'&&i==='=40+2');
 if(['undo','edited','reopened'].includes(stage)){
  const label=await ui.evaluate(`return document.querySelector('[data-oos-rastercel][aria-colindextext="I"][aria-rowindextext="1"]')?.getAttribute('aria-label')`);assert(typeof label==='string'&&/(?:^|[^\d])42(?:[^\d]|$)/.test(label),'Actual visible I1 result42');
 }
 ui.record({visibleValues:{stage,C13:'Note attached',H1:h,I1:i}});
}
async function geometry(stage,capture=false){
 await gridFocus('A1');const qualified=qualifyGeometry(await ui.evaluate(geometryProbe));ui.record({nativeGeometry:{stage,...qualified}});
 if(capture)await ui.capture(stage);
 return qualified;
}
async function terminal(){
 return ui.evaluate(`const tab=document.querySelector('.office-tab[aria-selected="true"]'),s=document.querySelector('.office-snelknop[aria-label="Save"]');return {ready:!!s&&!s.disabled,clean:!!tab&&!tab.classList.contains('is-gewijzigd'),intendedTab:!!tab&&tab.textContent.includes(arguments[0]),dialog:[...document.querySelectorAll('[role="dialog"]')].some(e=>e.getClientRects().length),errors:[...document.querySelectorAll('.office-melding,.oa-toast,[role="alert"]')].map(e=>e.textContent)}`,[basename(currentFile)]);
}
async function inspect(stage,name,sendSave){
 if(sendSave)await gridFocus();const beforeBytes=await readFile(currentFile),beforeStat=await stat(currentFile,{bigint:true});
 if(sendSave)await ui.press('s',ui.K.CTRL);
 let stable=0,last;
 try{await ui.wait(async()=>{last=await terminal();stable=last.ready&&last.clean&&last.intendedTab&&!last.dialog?stable+1:0;return stable>=2;},'Native save terminal must be clean/ready/intended/no-dialog',30000);}
 catch(error){ui.record({saveTerminalFailure:{stage,last,error:String(error)}});throw error;}
 const bytes=await readFile(currentFile),afterStat=await stat(currentFile,{bigint:true}),path=join(out,name+'.xlsx');await writeFile(path,bytes);
 if(sendSave&&stage!=='source')assert(sha(bytes)!==sha(beforeBytes)||afterStat.mtimeNs!==beforeStat.mtimeNs,'Actual changed edit/save receipt');
 const actual=JSON.parse(execFileSync('python3',['-B',join(here,'oracle.py'),source,path,stage],{encoding:'utf8'}));
 const persistence={actual,terminal:last,requestedNativeSave:sendSave,beforeSha256:sha(beforeBytes),beforeMtimeNs:String(beforeStat.mtimeNs),afterMtimeNs:String(afterStat.mtimeNs),savedPath:path};
 await writeFile(path+'.json',JSON.stringify(persistence,null,2));ui.record({checkpoint:name,persistence});return actual;
}
try{
 await ui.start();
 currentFile=join(out,'Linux chord380 preflight.xlsx');await copyFile(source,currentFile);
 const first=await ui.launch(currentFile);await visibleValues('source');await geometry('preflight-source');
 await edit('H1','QA380_PREFLIGHT');await visibleValues('preflight');await inspect('preflight','preflight-saved',true);await ui.closeNormally();
 const second=await ui.launch(currentFile);assert.notEqual(second,first);await visibleValues('preflight');await geometry('preflight-reopened');await inspect('preflight','preflight-reopened',false);await ui.closeNormally();
 report.preflight={status:'passed-real-focus-type-save-normalwait0-newPID-reopen',pids:[first,second]};
 // New source copy and PID: the core Undo starts from the actual unmodified fixture.
 currentFile=join(out,'Linux chord380 core.xlsx');await copyFile(source,currentFile);const third=await ui.launch(currentFile);
 await visibleValues('source');await geometry('chord-before',true);await inspect('source','core-before',true);
 await edit('I1','=40+2');await edit('H1','QA_CHORD_380');await visibleValues('edited');
 await gridFocus('H1');await ui.press('z',ui.K.CTRL);await visibleValues('undo');
 await gridFocus('H1');await ui.press('y',ui.K.CTRL);await visibleValues('edited');
 await inspect('edited','chord-edited',true);await geometry('chord-edited');await ui.closeNormally();
 const fourth=await ui.launch(currentFile);assert.notEqual(fourth,third);await visibleValues('reopened');await geometry('chord-reopened',true);await inspect('reopened','chord-reopened',false);await ui.closeNormally();
 assert.equal(sha(await readFile(source)),config.fixture.sha256);report.sourceUnchanged=true;
 report.core={status:'passed-source-geometry-edit-UndoRedo-save-normalwait0-newPID-reopen-XML',pids:[third,fourth]};report.status='passed-native-case-awaiting-artifact-audit';
}catch(error){primaryError=error;await ui.failure(error);}
finally{primaryError=await ui.cleanup()||primaryError;}
if(primaryError)throw primaryError;
