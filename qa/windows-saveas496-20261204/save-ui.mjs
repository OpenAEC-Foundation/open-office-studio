import assert from 'node:assert/strict';
/** Read-only DOM observation, also usable by Playwright's condition-based RAF wait. */
export function readSaveUi(options={}){
 const visible=e=>e.getClientRects().length>0&&!e.closest('[hidden],[inert]');
 const tabs=[...document.querySelectorAll('.office-tab[aria-selected=true][data-tabblad]')].filter(visible),tab=tabs[0];
 const save=document.querySelector('.office-snelletoegang button:has(.lucide-save)'),saveAs=document.querySelector('.office-snelletoegang button:has(.lucide-save-all)');
 const state={at:Date.now(),timeOrigin:performance.timeOrigin,url:location.href,title:document.title,tabCount:tabs.length,id:tab?.getAttribute('data-tabblad'),kind:tab?.getAttribute('data-soort'),name:tab?.querySelector('.office-tabnaam')?.textContent,dirty:!!tab?.classList.contains('is-gewijzigd'),saveReady:!!save&&!save.disabled&&!!saveAs&&!saveAs.disabled,dialogs:[...document.querySelectorAll('[role=dialog],[role=alertdialog]')].filter(visible).map(d=>d.textContent.slice(0,1500)),errors:[...document.querySelectorAll('.office-melding[data-toon=fout]')].filter(visible).map(e=>e.textContent.slice(0,1500))};
 if(!options.until)return state;
 if(state.errors.length||state.tabCount!==1||(options.id&&state.id!==options.id))return state;
 if(options.allowInitialSaveAsPending&&state.dialogs.length&&!state.errors.length&&state.dialogs.every(d=>d.trimStart().startsWith('Save as')))return false;
 if(state.dialogs.length)return state;
 if(options.until==='dirty')return state.dirty&&state.saveReady?state:false;
 return !state.dirty&&state.saveReady&&!/[•●]/.test(state.title)?state:false;
}
export function assertUiReady(state){assert.equal(state.tabCount,1);assert(state.id&&state.kind&&state.name);assert.equal(state.saveReady,true);assert.deepEqual(state.dialogs,[]);assert.deepEqual(state.errors,[]);}
export function qualifyUiSave(before,after,expectedName=before.name){
 assertUiReady(before);assertUiReady(after);assert.equal(before.dirty,true,'A real dirty state must be observed before CtrlS');assert.equal(after.dirty,false);
 for(const k of['id','kind','url','timeOrigin'])assert.equal(after[k],before[k],'Same actual document/page must finish save: '+k);
 assert.equal(after.name,expectedName);assert(!/[•●]/.test(after.title),'Clean title must agree with selected tab');assert(after.at>=before.at);
 return{kind:'UI_SOURCE_QUALIFIED_SAVE',at:after.at,before,after,transport:'UNKNOWN_UNLESS_SEPARATELY_OBSERVED',atomicWrite:'NOT_DIRECTLY_OBSERVED'};
}
export function qualifyNoWrite(before,after){assertUiReady(before);assertUiReady(after);assert.equal(before.dirty,false);assert.equal(after.dirty,false);for(const k of['id','kind','name','url','timeOrigin'])assert.equal(after[k],before[k]);assert(!/[•●]/.test(before.title)&&!/[•●]/.test(after.title));assert(after.at>=before.at);return{kind:'UNCHANGED_NO_SAVE_REQUESTED',at:after.at,before,after,noWriteRequested:true};}
export function supplementalSaveEvidence(observation){if(observation?.record?.terminal){assert.equal(observation.record.terminal.httpStatus,200);assert.equal(observation.record.terminal.status,'opgeslagen','An observed failure cannot be overridden by clean UI');}return observation??{state:'UNKNOWN',reason:'No CDP network save receipt observed'};}
/** One content read after the source-qualified UI terminal; never poll the target file. */
export async function uiDiskSnapshot({proof,metadata,read,inspect,record,now=Date.now}){
 if(proof.kind==='UI_SOURCE_QUALIFIED_SAVE')qualifyUiSave(proof.before,proof.after,proof.after.name);else {assert.equal(proof.kind,'UNCHANGED_NO_SAVE_REQUESTED');qualifyNoWrite(proof.before,proof.after);}
 record.uiTerminal=proof;record.beforeRead=await metadata();record.readStartedAt=now();assert(record.readStartedAt>=proof.at);const bytes=await read();record.readEndedAt=now();record.afterRead=await metadata();
 for(const k of['bytes','mtimeMs','birthtimeMs','windowsAttributes'])assert.equal(record.afterRead[k],record.beforeRead[k],'File changed during post-UI-terminal read: '+k);
 record.snapshot=inspect(bytes);return{bytes,snapshot:record.snapshot};
}

export function recordUiTerminal(record,before,after,expectedName=before.name){record.beforeUi=before;(record.terminalUiStates??=[]).push(after);return qualifyUiSave(before,after,expectedName);}
