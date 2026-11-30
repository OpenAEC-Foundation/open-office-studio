/** Passive SaveAs qualification only; no product setter or dialog autofill. */
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {unzipSync,zipSync,strFromU8,strToU8} from 'fflate';
import {DOMParser} from '@xmldom/xmldom';
import {validateSavePlan,assertArmReceipt} from './windows-saveas-arms-20261130.mjs';
import {createInteractionBudget} from './windows-saveas-budget-20261130.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
export async function testSaveAsInvestigation(c) {
  const plan=validateSavePlan(JSON.parse(await readFile('docs/tests/windows-saveas-investigation-20261130/plan.json','utf8')));
  assert.equal(c.report.identity.focusedCase,'saveas-20261130');
  assert.equal(c.report.identity.applicationCommit,plan.applicationCommit);
  const seed=await readFile('public/templates/nieuw.docx');assert.equal(sha(seed),plan.templateSha256);
  const parts=unzipSync(seed),escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;');
  const inline=s=>s.split(/([\t\v])/).map(x=>x==='\t'?'<w:tab/>':x==='\v'?'<w:br/>':`<w:t xml:space="preserve">${escape(x)}</w:t>`).join('');
  const cell=(s,n)=>`<w:tc><w:tcPr><w:tcW w:w="2880" w:type="dxa"/></w:tcPr>${s.split('\n').map(x=>`<w:p><w:r>${n===1?'<w:rPr><w:b/></w:rPr>':''}${inline(x)}</w:r></w:p>`).join('')}</w:tc>`;
  const body=`<w:tbl><w:tblPr><w:tblW w:w="8640" w:type="dxa"/></w:tblPr><w:tblGrid>${'<w:gridCol w:w="2880"/>'.repeat(3)}</w:tblGrid>${[0,3,6].map(n=>`<w:tr>${plan.baseline.slice(n,n+3).map((x,i)=>cell(x,n+i)).join('')}</w:tr>`).join('')}</w:tbl><w:p/>`;
  parts['word/document.xml']=strToU8(strFromU8(parts['word/document.xml']).replace(/(<w:body>)[\s\S]*?(<w:sectPr)/,`$1${body}$2`));
  const fixture=zipSync(parts),file=join(c.out,'Issue388 native.docx');
  await writeFile(join(c.out,'source-fixture.docx'),fixture,{flag:'wx'});
  const evidence=c.report.saveAsCase={plan,fixtureSha256:sha(fixture),profileBinding:c.profileBinding,rounds:[],status:'running',observationLimits:['Keydown may be stopped by the existing window shortcut handler before this later observer; keyup is recorded separately.','Passive tracing can itself perturb timing; four ordered rounds cannot establish general reliability.']};
  const interaction=createInteractionBudget(plan.maxInteractionMs,{onExpire:c.abortInteraction});
  c.setInteractionBudget(interaction);
  const deadline=interaction.expiresAt;evidence.interactionDeadline=deadline;
  let page;
  const budget=()=>interaction.check();
  async function disk(snapshot){
    const raw=snapshot??await readFile(file),doc=new DOMParser().parseFromString(strFromU8(unzipSync(raw)['word/document.xml']),'application/xml');
    const text=n=>n.localName==='t'?n.textContent:n.localName==='tab'?'\t':['br','cr'].includes(n.localName)?'\v':[...n.childNodes??[]].map(text).join('');
    const cells=[...doc.getElementsByTagNameNS(ns,'tc')];
    return {sha256:sha(raw),cells:cells.map(x=>[...x.getElementsByTagNameNS(ns,'p')].map(text).join('\n')),boldControl:[...cells[1].getElementsByTagNameNS(ns,'b')].some(x=>!['0','false','off'].includes(x.getAttributeNS(ns,'val')))};
  }
  const projection=a=>a.map(s=>s.replace(/\s/gu,''));
  async function visible(expected){await c.waitFor(async()=>{
    const a=await page.evaluate(()=>[...document.querySelectorAll('[role="table"]')].filter(t=>!t.closest('[hidden],[inert]')).flatMap(t=>[...t.querySelectorAll('[role="cell"]')].map(x=>x.textContent)));
    return JSON.stringify(projection(a))===JSON.stringify(projection(expected));
  },'Exact visible synthetic document must be ready');}
  async function installKeys(){
    await page.evaluate(()=>{
      const events=[];window.__qaSaveAsEvents=events;
      window.__qaInitialSaveState={at:performance.timeOrigin+performance.now(),title:document.title,saveDisabled:document.querySelector('.office-snelknop:has(.lucide-save)')?.disabled,saveAsDisabled:document.querySelector('.office-snelknop:has(.lucide-save-all)')?.disabled};
      for(const type of ['keydown','keyup','beforeinput','input'])window.addEventListener(type,e=>{
        events.push({type,at:performance.timeOrigin+performance.now(),key:e.key??null,code:e.code??null,ctrl:e.ctrlKey??null,shift:e.shiftKey??null,alt:e.altKey??null,meta:e.metaKey??null,trusted:e.isTrusted,inputType:e.inputType??null,target:e.target?.getAttribute?.('aria-label')??e.target?.tagName});
        if(events.length>250)events.shift();
      },true);
    });
  }
  async function focus(){budget();await page.locator('.canvas-page canvas').first().click({position:{x:150,y:110}});await page.waitForFunction(()=>document.activeElement?.matches('.paged-editor__yrs-input'));}
  async function state(snapshot){return {disk:await disk(snapshot),ui:await page.evaluate(()=>({title:document.title,active:document.activeElement?.outerHTML.slice(0,700),dialogs:[...document.querySelectorAll('[role="dialog"],[role="alertdialog"]')].map(d=>d.textContent.slice(0,4000)),messages:[...document.querySelectorAll('.office-melding')].map(m=>m.textContent),keys:window.__qaSaveAsEvents??[],initialSaveState:window.__qaInitialSaveState,saveDisabled:document.querySelector('.office-snelknop:has(.lucide-save)')?.disabled}))};}
  async function terminal(expected){
    budget();const end=Math.min(deadline,Date.now()+20000);
    while(Date.now()<end){
      if(await page.getByRole('dialog',{name:'Save as',exact:true}).count())return {kind:'save-as',at:Date.now(),state:await state()};
      const s=await disk();
      if(JSON.stringify(s.cells)===JSON.stringify(expected)&&!/[•●]/.test(await page.title()))return {kind:'persisted',at:Date.now(),state:{disk:s,ui:await page.evaluate(()=>({title:document.title,keys:window.__qaSaveAsEvents??[]}))}};
      await page.waitForTimeout(100);
    }
    return {kind:'timeout',at:Date.now(),state:await state()};
  }
  async function saveGesture(phase,expected,kind='keyboard'){
    budget();phase.requestedSave=kind==='keyboard'?'Control+s':'toolbar Save';phase.saveRequestedAt=Date.now();
    if(kind==='keyboard')await page.keyboard.press('Control+s');
    else await page.locator('.office-snelknop:has(.lucide-save)').click();
    phase.saveReturnedAt=Date.now();const result=await terminal(expected);phase.terminal=result;
    phase.observedSaveKeyUp=result.state.ui.keys?.filter(e=>e.type==='keyup'&&e.code==='KeyS').at(-1)??null;
    phase.modifierObservation=phase.observedSaveKeyUp?'keyup observed; handled keydown may be unavailable':'INCONCLUSIVE: no save keyup observed';
    assert(result.state.disk.boldControl);return result;
  }
  async function failure(round,phase,expected,pid){
    const tag=`round-${round.number}-${phase.name}`;
    // Preserve untouched failure before Cancel or toolbar comparison.
    await page.screenshot({path:join(c.out,`${tag}-untouched.png`)});
    const raw=await readFile(file);await writeFile(join(c.out,`${tag}-untouched.docx`),raw,{flag:'wx'});
    phase.untouched={docxSha256:sha(raw),at:Date.now(),state:await state(raw)};
    if(phase.terminal.kind==='save-as'){
      budget();
      const d=page.getByRole('dialog',{name:'Save as',exact:true});
      await d.getByRole('button',{name:'Cancel',exact:true}).click();await d.waitFor({state:'hidden'});
      if(Date.now()<deadline){
        phase.toolbarComparison={name:'one real Save button after cancelling captured dialog'};
        const outcome=await saveGesture(phase.toolbarComparison,expected,'toolbar');
        await page.screenshot({path:join(c.out,`${tag}-toolbar.png`)});
        await writeFile(join(c.out,`${tag}-toolbar.docx`),await readFile(file),{flag:'wx'});
        if(outcome.kind==='save-as')await page.getByRole('dialog',{name:'Save as',exact:true}).getByRole('button',{name:'Cancel',exact:true}).click();
      }else phase.toolbarComparison={notExecuted:'interaction budget exhausted'};
    }
    await c.closeApplication(true);
    evidence.status=phase.terminal.kind==='save-as'?'reproduced-saveas':'inconclusive-timeout';
    throw new Error(`SaveAs investigation stopped on first ${phase.terminal.kind}; original criterion retained; pid${pid}`);
  }
  try {return await interaction.run(async()=>{
  for(let n=0;n<plan.arms.length;n++){
    budget();const arm=plan.arms[n],round={number:n+1,arm,fixtureSha256:sha(fixture),profileBinding:c.profileBinding,phases:[]};evidence.rounds.push(round);
    await writeFile(file,fixture);
    assert.deepEqual((await disk()).cells,plan.baseline);
    const prefixed=['QA '+plan.baseline[0],...plan.baseline.slice(1)];
    for(const [index,expected] of [prefixed,plan.baseline].entries()){
      budget();const pid=await c.startApplication(c.exe,c.port,file,true,arm);page=c.getPage();await installKeys();
      await visible(index===0?plan.baseline:prefixed);
      if(index===1)assert.equal((await disk()).sha256,round.closedProducerSha256);
      const phase={name:index===0?'prefix-save':'reopen-remove-save',pid,arm,requestedKeys:[],inputStartedAt:Date.now()};round.phases.push(phase);
      await focus();
      async function key(k){budget();phase.requestedKeys.push({key:k,at:Date.now()});await page.keyboard.press(k);}
      await key('Control+Home');
      if(index===0){budget();phase.requestedKeys.push({type:'text',text:'QA ',at:Date.now()});await page.keyboard.type('QA ');}
      else {for(let i=0;i<3;i++)await key('Shift+ArrowRight');await key('Backspace');}
      await visible(expected);
      const result=await saveGesture(phase,expected);
      const owner=await c.captureOwnership(pid);
      phase.ownerStartedAt=owner.ownerStartedAt;phase.ownerEndedAt=owner.ownerEndedAt;phase.terminalAt=result.at;
      assertArmReceipt(arm,phase);
      if(result.kind!=='persisted')await failure(round,phase,expected,pid);
      await c.closeApplication();const closed=await disk();assert.deepEqual(closed.cells,expected);
      phase.closedProducerSnapshot=closed;
      if(index===0)round.closedProducerSha256=closed.sha256;
    }
    round.result='both direct saves and normal exits completed';
  }
  evidence.status='completed-not-reproduced';
  evidence.cause='INCONCLUSIVE: no SaveAs observed in these four ordered rounds; original failure remains unchanged';
  c.report.checks.push({name:'SaveAs experiment completed without reproducing anomaly; not a causal resolution',rounds:evidence.rounds.length});
  return {status:evidence.status};
  });}finally{interaction.dispose();}
}
