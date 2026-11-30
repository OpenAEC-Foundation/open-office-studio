import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex');
const command=r=>{try{return decodeURIComponent(new URL(r.url()).pathname.slice(1));}catch{return '';}};
/** Passive observation only: exact request object joins its own terminal response. */
export function installSaveObserver(page,records,{now=Date.now}={}){
 let ordinal=0;const pending=new Map();
 page.on('request',request=>{
  if(command(request)!=='bewaar_document')return;
  const record={ordinal:++ordinal,requestAt:now(),terminal:null};records.push(record);
  const item={record};pending.set(request,item);
  item.ready=(async()=>{const headers=await request.allHeaders(),body=request.postDataBuffer();assert(body,'Save body must be observable');assert(headers['x-office-token'],'Save token must be present');record.format=headers['x-office-ext'];record.tokenSha256=sha(Buffer.from(headers['x-office-token']));record.bodyBytes=body.length;record.bodySha256=sha(body);})().catch(error=>{record.observationError=String(error);});
 });
 page.on('response',response=>{
  const item=pending.get(response.request());if(!item)return;
  void(async()=>{await item.ready;const body=await response.json();item.record.terminal={at:now(),httpStatus:response.status(),status:body?.status??null};})().catch(error=>{item.record.observationError=String(error);});
 });
 page.on('requestfailed',request=>{const item=pending.get(request);if(item)item.record.observationError='Save transport failed: '+String(request.failure()?.errorText);});
 return{mark:()=>ordinal,terminal(after,format){const matches=records.filter(r=>r.ordinal>after);assert(matches.length<=1,'One explicit CtrlS must produce exactly one save request');if(!matches.length)return null;const r=matches[0];assert(!r.observationError,r.observationError);if(!r.format)return null;assert.equal(r.format,format,'Own save must use expected document format');const previous=records.filter(p=>p.ordinal<=after&&p.tokenSha256).at(-1);if(previous)assert.equal(r.tokenSha256,previous.tokenSha256,'A save sequence may not switch working tokens');if(!r.terminal)return null;assert.equal(r.terminal.httpStatus,200);return r;}};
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
