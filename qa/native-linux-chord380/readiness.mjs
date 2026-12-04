/** Passive UI readiness only. Never clicks, focuses, selects or sets app/model state. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
export const UI_SOURCE=JSON.parse(readFileSync(new URL('./readiness-source.json',import.meta.url)));
export const readinessProbe=`
const expected=arguments[0],tabs=[...document.querySelectorAll('.office-tab[aria-selected="true"]')],t=document.querySelector('.office-tab[aria-selected="true"]'),pane=t?document.getElementById(t.getAttribute('aria-controls')||''):null,labels=t?[...t.querySelectorAll('.office-tabnaam')]:[],active=document.activeElement;
function visible(e){if(!e||!e.isConnected||!e.getClientRects().length)return false;for(let p=e;p;p=p.parentElement){const s=getComputedStyle(p);if(s.display==='none'||s.visibility!=='visible'||Number(s.opacity)<=0)return false;}return true;}
function field(selector){const all=[...document.querySelectorAll(selector)],e=document.querySelector(selector),r=e?.getBoundingClientRect(),x=r?r.x+r.width/2:null,y=r?r.y+r.height/2:null,inside=!!r&&r.width>0&&r.height>0&&x>=0&&y>=0&&x<innerWidth&&y<innerHeight;return {count:all.length,visibleCount:all.filter(visible).length,firstIsOnly:all.length===1&&e===all[0],tag:e?.tagName??null,connected:!!e?.isConnected,visible:visible(e)&&inside,disabled:!!e?.disabled||!!e?.matches(':disabled')||e?.getAttribute('aria-disabled')==='true',readOnly:!!e?.readOnly,tabIndex:e?.tabIndex??-1,inert:!!e?.closest('[inert]'),ownPane:!!e&&!!pane&&e.closest('.office-tabpaneel')===pane,topmost:inside&&document.elementFromPoint(x,y)===e,rect:r?{x:r.x,y:r.y,width:r.width,height:r.height}:null};}
return {url:location.protocol+'//'+location.host+location.pathname,readyState:document.readyState,documentContext:{timeOrigin:performance.timeOrigin,rootConnected:!!document.documentElement?.isConnected},native:typeof window.__TAURI_INTERNALS__?.invoke==='function',documentHasFocus:document.hasFocus(),active:active?{tag:active.tagName,role:active.getAttribute('role'),testid:active.getAttribute('data-testid'),connected:active.isConnected,ownPane:!!pane&&active.closest('.office-tabpaneel')===pane}:null,tabCount:tabs.length,tab:t?{id:t.id,connected:t.isConnected,visible:visible(t),role:t.getAttribute('role'),kind:t.getAttribute('data-soort'),controls:t.getAttribute('aria-controls'),fileMatches:labels.length===1&&labels[0].textContent===expected}:null,pane:pane?{id:pane.id,role:pane.getAttribute('role'),labelMatches:pane.getAttribute('aria-labelledby')===t?.id,visible:visible(pane),inert:pane.hasAttribute('inert')}:null,namebox:field('.rekenblad-naamvak'),formula:field('[data-testid="xlsx-formula-input"]'),fatalOwnEditorCount:pane?[...pane.querySelectorAll('.office-editorfout[role="alert"]')].filter(visible).length:0};`;
const usable=f=>f?.count===1&&f.visibleCount===1&&f.firstIsOnly&&f.tag==='INPUT'&&f.connected&&f.visible&&!f.disabled&&!f.readOnly&&f.tabIndex>=0&&!f.inert&&f.ownPane&&f.topmost;
export async function awaitCompleteUI({read,expected,deadline,signal,now=Date.now,pause,record}){
 const start=now();assert(Number.isFinite(deadline)&&deadline>start&&deadline-start<=90000,'Single clipped launch window, never reset');
 assert(expected.session&&expected.pid>0&&expected.source.commit===UI_SOURCE.commit&&expected.source.tree===UI_SOURCE.tree&&expected.source.version===UI_SOURCE.version);
 const receipt={status:'waiting',start,deadline,binding:expected,first:null,changes:[],last:null,suppressedChanges:0};let priorSignature,lastReady,lastReadyAt,stable=0,lockedIdentity,lockedContext;
 try{
  while(now()<deadline){
   if(signal.aborted)throw signal.reason||Error('Work aborted');
   const snapshot=await read();const observed={at:now(),snapshot};receipt.first??=observed;receipt.last=observed;
   const signature=JSON.stringify(snapshot);if(signature!==priorSignature){if(receipt.changes.length<16)receipt.changes.push(observed);else receipt.suppressedChanges++;priorSignature=signature;}
   if(signal.aborted)throw signal.reason||Error('Work aborted');assert(now()<deadline,'UI readiness deadline exhausted during request');
   assert.deepEqual(snapshot.binding,expected,'Changed session/PID/source identity STOP');
   const validDocumentContext=Number.isFinite(snapshot.documentContext?.timeOrigin)&&snapshot.documentContext.timeOrigin>0&&snapshot.documentContext.rootConnected===true;
   const context={url:snapshot.url,native:snapshot.native,readyState:snapshot.readyState,documentContext:snapshot.documentContext};
   // Context loss is terminal after the first qualified document lock, even
   // when every selected-tab/pane/control is absent in this observation.
   if(lockedContext){
    assert.deepEqual(context,lockedContext,'Changed native/document context identity STOP');
    const locked=JSON.parse(lockedIdentity);
    if(snapshot.tab)assert.deepEqual(snapshot.tab,locked.tab,'Changed selected document identity STOP');
    if(snapshot.pane)assert.equal(snapshot.pane.id,locked.paneId,'Changed own pane identity STOP');
   }
   assert(snapshot.tabCount<=1,'Ambiguous selected document STOP');
   if(snapshot.tab?.kind==='xlsx')assert(snapshot.tab.fileMatches,'Wrong XLSX source tab STOP');
   if(snapshot.tab?.kind&&!['xlsx','start'].includes(snapshot.tab.kind))throw Error('Wrong selected document kind STOP');
   if(snapshot.tab?.fileMatches&&snapshot.tab.kind==='xlsx'&&snapshot.pane){
    assert(snapshot.tab.id&&snapshot.tab.controls&&snapshot.tab.controls===snapshot.pane.id&&snapshot.pane.role==='tabpanel'&&snapshot.pane.labelMatches,'Wrong own pane identity STOP');
    assert(snapshot.fatalOwnEditorCount===0,'Source-bound fatal own editor error STOP');
    const identity=JSON.stringify({url:snapshot.url,tab:snapshot.tab,paneId:snapshot.pane.id});
    if(lockedIdentity)assert.equal(identity,lockedIdentity,'Changed document/context identity STOP');
    if(snapshot.native&&snapshot.readyState==='complete'&&validDocumentContext){lockedContext??=structuredClone(context);lockedIdentity??=identity;}
   }
   const ready=validDocumentContext&&snapshot.readyState==='complete'&&snapshot.tab?.connected&&snapshot.tab.visible&&snapshot.tab.role==='tab'&&snapshot.native&&snapshot.documentHasFocus&&snapshot.tabCount===1&&snapshot.tab?.kind==='xlsx'&&snapshot.tab.fileMatches&&snapshot.pane?.visible&&!snapshot.pane.inert&&usable(snapshot.namebox)&&usable(snapshot.formula);
   stable=ready?(lastReady===signature&&observed.at-lastReadyAt>=150?stable+1:1):0;lastReady=ready?signature:null;lastReadyAt=ready?observed.at:null;
   if(stable>=2){receipt.status='complete-two-stable-observations';return snapshot;}
   const remaining=deadline-now();if(remaining<=0)break;await pause(Math.min(150,remaining),signal);
  }
  throw Error('Complete UI readiness timed out inside original clipped launch deadline');
 }catch(error){receipt.status='failed';receipt.error=String(error);throw error;}
 finally{receipt.finished=now();record({uiReadiness:receipt});}
}
