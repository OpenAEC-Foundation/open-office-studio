/** Disabled follow-up only: no launcher, driver, network, app/model setter or word deletion. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const K={CTRL:'\uE009',END:'\uE010'};
export const selectors={dialog:'.tw-venster[role="dialog"]',tableOption:'.tw-ganaar-soorten [role="option"]:nth-child(5)',number:'.tw-ganaar-doel input[inputmode="numeric"]',go:'.tw-venster .werkruimte-knop.is-primair'};
export const observeGoTo=`const d=document.querySelector('.tw-venster[role="dialog"]');const opts=d?[...d.querySelectorAll('.tw-ganaar-soorten [role="option"]')]:[];const b=d?.querySelector('.werkruimte-knop.is-primair');return {visible:!!d?.getClientRects().length,title:d?.querySelector('h2')?.textContent,options:opts.map(e=>({text:e.textContent,selected:e.getAttribute('aria-selected')})),targets:d?[...d.querySelectorAll('.tw-ganaar-lijst button')].map(e=>e.textContent):[],number:d?.querySelector('input[inputmode="numeric"]')?.value,goEnabled:!!b&&!b.disabled}`;
export function qualifyGoTo(value,withNumber=false){
 assert(value.visible&&value.title==='Go To');assert.equal(value.options.length,8);
 assert.equal(value.options[4].text,'Table');assert.equal(value.options[4].selected,'true');
 assert.equal(value.options.filter(o=>o.selected==='true').length,1);
 assert.equal(value.targets.length,1);assert.match(value.targets[0],/^Table 1: 1 × 1(?:\s|$)/);
 assert(value.targets[0].includes('Een mooi woord'),'Actual target table preview');assert(value.goEnabled);
 if(withNumber)assert.equal(value.number,'1');
 return value;
}
function sink(value){assert(value.documentHasFocus&&value.active?.testid==='yrs-input'&&value.active.connected&&!value.active.readOnly,'Actual Writer keyboard sink focus, not an inferred cell offset');}
export function qualifySaved(value,phase){
 assert(value.qualified&&value.structuralZipXmlValidated&&value.phase===phase&&value.table===1&&value.row===1&&value.cell===1&&value.offset===14,'Independent exact saved cell/offset is mandatory');
 assert.equal(value.fixtureSha256,'c32de032ca5ba726e9092a6d5fe52342fea9af6136cbbab20c5c023c1fdaf690');assert.match(value.sha256,/^[a-f0-9]{64}$/);
 assert.equal(value.actual,phase==='marker'?'Een mooi woordQ':'Een mooi woord');return value;
}
/** Pure orchestration, requires already-gated real UI operations; unit doubles are not native proof. */
export async function tableCaretSteps(ui){
 await ui.sourceUnchanged();
 await ui.press('g',K.CTRL);await ui.waitForDialog();
 await ui.click(selectors.tableOption);
 const selected=await ui.waitForTableChoice(observeGoTo);qualifyGoTo(selected);
 await ui.click(selectors.number);await ui.press('a',K.CTRL);await ui.type('1');
 qualifyGoTo(await ui.observe(observeGoTo),true);
 await ui.click(selectors.go);await ui.waitForDialogClosed();
 sink(await ui.probe('table-after-GoTo-before-lineEnd'));
 await ui.press(K.END);sink(await ui.probe('table-lineEnd-before-Q'));
 await ui.type('Q');
 const marked=await ui.saveCheckpoint('writer-table-caret-Q','Een mooi woordQ');
 const marker=qualifySaved(await ui.inspectTable(marked,'marker'),'marker');
 await ui.press('z',K.CTRL);
 const undone=await ui.saveCheckpoint('writer-table-caret-undo','Een mooi woord');
 const restored=qualifySaved(await ui.inspectTable(undone,'restored'),'restored');
 sink(await ui.probe('table-restored-before-any-worddelete'));await ui.sourceUnchanged();
 return {status:'qualified-by-saved-cell-control',marker,restored,wordDeletePerformed:false};
}
/** No caller/wiring exists in native.mjs. A future source/package/allocation review is required. */
export async function runTableCaretProbe(ui){
 const plan=JSON.parse(await readFile(new URL('./table-caret-plan.json',import.meta.url)));
 assert(plan.ready===true&&plan.allocation?.approved===true,'BLOCKED: disabled table probe; future code/package/root allocation unavailable');
 assert.equal(process.platform,'linux');assert.equal(process.env.GITHUB_ACTIONS,'true');assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
 assert(plan.application?.commit&&plan.application.tree&&plan.package?.artifactId&&plan.package.sha256);
 assert.equal(process.env.OOS_ALLOCATION_TOKEN,plan.allocation.token);
 throw Error('BLOCKED: future intake/native adapter binding has not been reviewed or wired');
}
