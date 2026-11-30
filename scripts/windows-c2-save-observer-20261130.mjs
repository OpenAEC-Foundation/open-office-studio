import assert from 'node:assert/strict';
import {qualifyUiSave} from './windows-c2-save-ui-20261130.mjs';
import {createHash} from 'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex');
const command=r=>{try{return decodeURIComponent(new URL(r.url()).pathname.slice(1));}catch{return '';}};
/** Passive observation only: exact request object joins its own terminal response. */
export function installSaveObserver(page,records,{now=Date.now}={}){
 let ordinal=0,chain=0,newFile=null;const pending=new Map();const transitions=[];
 page.on('request',request=>{
  if(!['bewaar_document','bewaar_als'].includes(command(request)))return;
  const record={ordinal:++ordinal,chain,command:command(request),requestAt:now(),terminal:null};records.push(record);
  const item={record};pending.set(request,item);
  item.ready=(async()=>{const headers=await request.allHeaders(),body=request.postDataBuffer();assert(body,'Save body must be observable');if(record.command==='bewaar_document')assert(headers['x-office-token'],'Save token must be present');record.format=record.command==='bewaar_document'?headers['x-office-ext']:decodeURIComponent(headers['x-office-naam']??'').split('.').at(-1);record.tokenSha256=headers['x-office-token']?sha(Buffer.from(headers['x-office-token'])):null;record.bodyBytes=body.length;record.bodySha256=sha(body);})().catch(error=>{record.observationError=String(error);});
 });
 page.on('response',response=>{
  const item=pending.get(response.request());if(!item)return;
  void(async()=>{await item.ready;const body=await response.json();item.record.terminal={at:now(),httpStatus:response.status(),status:body?.status??null,newTokenSha256:body?.token?sha(Buffer.from(body.token)):null,pathSha256:body?.pad?sha(Buffer.from(body.pad)):null,name:body?.naam??null};})().catch(error=>{item.record.observationError=String(error);});
 });
 page.on('requestfailed',request=>{const item=pending.get(request);if(item)item.record.observationError='Save transport failed: '+String(request.failure()?.errorText);});
 return{transitions,supplemental(after,format){const matches=records.filter(r=>r.ordinal>after);assert(matches.length<=1,'Multiple save requests during one explicit action');const r=matches[0];if(!r)return{state:'UNKNOWN',reason:'No CDP network save receipt observed'};if(!r.observationError)this.terminal(after,format);return{state:r.terminal&&!r.observationError?'OBSERVED':'UNKNOWN',record:r,reason:r.observationError??(!r.terminal?'Terminal not visible to CDP':null)};},commitNewFileUi(proof){assert(newFile);qualifyUiSave(proof.before,proof.after,newFile.expectedName);assert.equal(proof.expectedOutputPathSha256,newFile.expectedPathSha256);assert.equal(proof.nativeInitialSave?.status,'passed');assert.equal(proof.nativeInitialSave?.nativeSaveInvoked,true);assert.equal(proof.nativeInitialSave?.pathReadbackMatches,true);assert.match(proof.diskOutputSha256,/^[a-f0-9]{64}$/);transitions.push({at:now(),phase:'new-ui-qualified-working-file',chain,tokenSha256:null,tokenObservation:'UNKNOWN',pathSha256:newFile.expectedPathSha256,ui:proof});newFile=null;},beginUnsaved(expected){assert(!newFile,'A new file transition is already pending');assert(expected.mode==='NEW_UNSAVED_INITIAL_SAVEAS');assert(expected.expectedName&&expected.expectedPathSha256);assert(!records.some(r=>!r.terminal&&!r.observationError),'Pending save cannot change chains');chain++;newFile={...expected,chain};transitions.push({at:now(),phase:'new-unsaved',...newFile});},commitNewFile(r){assert(newFile&&r.chain===newFile.chain&&r.command==='bewaar_als');assert.equal(r.terminal?.status,'opgeslagen');assert.match(r.terminal.newTokenSha256,/^[a-f0-9]{64}$/);assert.equal(r.terminal.name,newFile.expectedName);assert.equal(r.terminal.pathSha256,newFile.expectedPathSha256);transitions.push({at:now(),phase:'new-native-working-file',chain,ordinal:r.ordinal,tokenSha256:r.terminal.newTokenSha256,pathSha256:r.terminal.pathSha256});newFile=null;},mark:()=>ordinal,terminal(after,format){const matches=records.filter(r=>r.ordinal>after);assert(matches.length<=1,'One explicit CtrlS must produce exactly one save request');if(!matches.length)return null;const r=matches[0];assert(!r.observationError,r.observationError);if(!r.format)return null;assert.equal(r.format,format,'Own save must use expected document format');assert.equal(r.command,newFile?'bewaar_als':'bewaar_document','Explicit initial SaveAs mode must not leak to existing working files');if(newFile)assert.equal(r.tokenSha256,null,'A new unsaved file must not carry an old working token');const previous=records.filter(p=>p.chain===r.chain&&p.ordinal<=after&&(p.tokenSha256||p.terminal?.newTokenSha256)).at(-1);if(previous&&r.command==='bewaar_document')assert.equal(r.tokenSha256,previous.terminal?.newTokenSha256??previous.tokenSha256,'Same working-file chain may not switch tokens');if(!r.terminal)return null;assert.equal(r.terminal.httpStatus,200);return r;}};
}
/** Exactly one content read, only after its successful matching terminal. No polling/retry. */
export async function terminalDiskSnapshot({terminal,metadata,read,inspect,record,now=Date.now}){
 assert(terminal?.terminal,'No disk content read before matching terminal');
 assert.equal(terminal.terminal.status,'opgeslagen','Every readonly/error/other outcome remains FAIL');
 record.terminalOrdinal=terminal.ordinal;record.terminalAt=terminal.terminal.at;
 record.beforeRead=await metadata();record.readStartedAt=now();assert(record.readStartedAt>=terminal.terminal.at);
 const bytes=await read();record.readEndedAt=now();record.afterRead=await metadata();
 for(const k of ['bytes','mtimeMs','birthtimeMs','windowsAttributes'])assert.equal(record.afterRead[k],record.beforeRead[k],'File changed during the one post-terminal read: '+k);
 record.snapshot=inspect(bytes);return{bytes,snapshot:record.snapshot};
}
