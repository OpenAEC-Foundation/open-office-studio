/** Passive public-CDP observer. No request interception, fetch, route or supplied bytes. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
const sum=b=>createHash('sha256').update(b).digest('hex');
export async function observeKernelBodies(context,page,expected,deadlineEpochMs){
  const cdp=await context.newCDPSession(page),loaded=[],errors=[],pending=new Map(),requests=new Map(),tasks=new Set(),seen=new Set();
  let serial=0,stopped=false;
  const startup={workerSessions:[],autoAttachDisabled:false,sessionDetached:false};
  const buffers={maxTotalBufferSize:67108864,maxResourceBufferSize:33554432};
  function fail(e){if(!stopped)errors.push(String(e).slice(0,4000));}
  function send(method,params={},sessionId){
    assert(!stopped);assert(Date.now()<deadlineEpochMs);
    if(!sessionId)return cdp.send(method,params);
    const id=++serial;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{pending.delete(id);reject(new Error('CDP worker command deadline: '+method));},Math.max(1,Math.min(5000,deadlineEpochMs-Date.now())));
      pending.set(id,{resolve,reject,timer});
      cdp.send('Target.sendMessageToTarget',{sessionId,message:JSON.stringify({id,method,params})}).catch(e=>{clearTimeout(timer);pending.delete(id);reject(e);});
    });
  }
  function track(task){tasks.add(task);task.catch(fail).finally(()=>tasks.delete(task));}
  function event(method,params,sessionId){
    if(stopped)return;
    if(method==='Network.responseReceived'){
      const pin=expected.get(params.response.url);if(!pin)return;
      assert.equal(params.response.status,200,'Actual successful kernel response required');
      requests.set((sessionId??'page')+':'+params.requestId,{pin,url:params.response.url,requestId:params.requestId,sessionId});
    }
    if(method==='Network.loadingFailed'){
      if(requests.has((sessionId??'page')+':'+params.requestId))fail('Kernel response failed: '+params.errorText);
    }
    if(method==='Network.loadingFinished'){
      const item=requests.get((sessionId??'page')+':'+params.requestId);if(!item||seen.has(item.url))return;
      seen.add(item.url);
      track((async()=>{const body=await send('Network.getResponseBody',{requestId:item.requestId},sessionId);
        assert(body.body.length<=44739248,'Bounded CDP body');
        const bytes=Buffer.from(body.body,body.base64Encoded?'base64':'utf8');
        assert.equal(bytes.length,item.pin.bytes);assert.equal(sum(bytes),item.pin.sha256,'Loaded kernel bytes differ');
        loaded.push({...item.pin,url:item.url,status:200,transport:'public-CDP-actual-response',target:sessionId?'worker':'page',checkedAtEpochMs:Date.now()});
      })());
    }
  }
  cdp.on('Network.responseReceived',p=>{try{event('Network.responseReceived',p);}catch(e){fail(e);}});
  cdp.on('Network.loadingFinished',p=>{try{event('Network.loadingFinished',p);}catch(e){fail(e);}});
  cdp.on('Network.loadingFailed',p=>event('Network.loadingFailed',p));
  cdp.on('Target.receivedMessageFromTarget',({sessionId,message})=>{
    try{const msg=JSON.parse(message);if(msg.id){const p=pending.get(msg.id);if(!p)return;pending.delete(msg.id);clearTimeout(p.timer);msg.error?p.reject(new Error(JSON.stringify(msg.error))):p.resolve(msg.result);}else event(msg.method,msg.params,sessionId);}catch(e){fail(e);}
  });
  cdp.on('Target.attachedToTarget',({sessionId,targetInfo})=>{
    if(targetInfo.type!=='worker'){fail('Unexpected attached target '+targetInfo.type);return;}
    const receipt={sessionId,networkEnabled:false,resumed:false};startup.workerSessions.push(receipt);
    track((async()=>{await send('Network.enable',buffers,sessionId);receipt.networkEnabled=true;await send('Runtime.runIfWaitingForDebugger',{},sessionId);receipt.resumed=true;})());
  });
  await send('Network.enable',buffers);
  await send('Target.setAutoAttach',{autoAttach:true,waitForDebuggerOnStart:true,flatten:false,filter:[{type:'worker',exclude:false},{exclude:true}]});
  return {loaded,errors,startup,
    async ready(){while(Date.now()<deadlineEpochMs){assert.equal(errors.length,0,errors.join('\n'));if(loaded.length===expected.size){await Promise.all(tasks);assert.equal(errors.length,0,errors.join('\n'));return;}await new Promise(r=>setTimeout(r,25));}assert.equal(loaded.length,expected.size,'Missing actual kernel responses');},
    async stop(){if(stopped)return;await cdp.send('Target.setAutoAttach',{autoAttach:false,waitForDebuggerOnStart:false,flatten:false});startup.autoAttachDisabled=true;stopped=true;for(const p of pending.values()){clearTimeout(p.timer);p.reject(new Error('Observer stopped'));}pending.clear();await cdp.detach();startup.sessionDetached=true;}
  };
}
