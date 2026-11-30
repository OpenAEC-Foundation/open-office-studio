/** Additional failure pixels only. Never a functional oracle or a reason to pass. */
import assert from 'node:assert/strict';
const pngSignature=Buffer.from([137,80,78,71,13,10,26,10]);
export async function optionalScreenshot({url,deadline,store,now=Date.now,fetchImpl=fetch,timeoutMs=750}){
 const startedAt=now(),result={purpose:'additional-failure-pixels',functionalAcceptance:false,visualAcceptance:false,startedAt};
 const budget=Math.max(0,Math.min(750,timeoutMs,deadline-startedAt));
 if(!budget)return {...result,status:'unavailable',reason:'original diagnostic reserve exhausted',finishedAt:now()};
 try{
  assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/session\/[^/]+\/screenshot$/,'Owned loopback session screenshot only');
  const response=await fetchImpl(url,{signal:AbortSignal.timeout(budget)});
  const body=await response.json();assert(response.ok&&!body.value?.error,'Screenshot endpoint failure');
  assert.equal(typeof body.value,'string');const bytes=Buffer.from(body.value,'base64');
  assert(bytes.length>pngSignature.length&&bytes.subarray(0,8).equals(pngSignature),'No actual PNG returned');
  assert(now()<deadline,'Original diagnostic reserve exhausted before storing');
  await store(bytes);
  return {...result,status:'available',bytes:bytes.length,timeoutMs:budget,finishedAt:now()};
 }catch(error){return {...result,status:'unavailable',reason:String(error),timeoutMs:budget,finishedAt:now()};}
}
