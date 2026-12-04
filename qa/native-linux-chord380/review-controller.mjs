/** Execute exact close controller against synthetic observations only; no native acceptance. */
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
const native=await readFile(new URL('./controller.mjs',import.meta.url),'utf8');
const source=native.slice(native.indexOf('async function closeNormally(){'),native.indexOf('\n async function start('));
const sha=b=>createHash('sha256').update(b).digest('hex'),bytes=Buffer.from('independent saved file');
const running={state:'running',pid:123,launcherPid:321,started:100,command:['/owned/app','owned.docx'],forwardedSignals:[]};
const exited={...running,state:'exited',exitCode:0,normalExit:true,ended:101};
function fixture(options={}){
 let pidReads=0,receiptReads=0,fileReads=0;
 const events=[],requests=[];
 const context=vm.createContext({assert,sha,session:'qa',currentReceipt:'owned-receipt',currentFile:'owned.docx',app:'/owned/app',
  report:{steps:[{checkpoint:'independent-save',persistence:{actual:{sha256:sha(bytes)}}}],lifecycle:[]},
  pids:async()=>++pidReads===1||options.alive?[123]:[],
  profileProcesses:async()=>options.residual?[{pid:124,executable:'/owned/WebKitWebProcess'}]:[],
  element:async()=>{if(options.lookupFailure)throw Error('ElementNotFound');return 'verified-close';},
  evaluate:async()=>({visible:!options.invisible,disabled:!!options.disabled,className:'office-vensterknop-sluiten'}),
  record:v=>events.push(v),
  request:async(method,route)=>{requests.push({method,route});if(method==='POST'&&options.lost){const error=Error('original unknown error JSON');error.webdriverError='unknown error';throw error;}},
  readFile:async path=>path==='owned-receipt'?JSON.stringify(++receiptReads===1?{...running,...options.before}:{...exited,...options.after}):(++fileReads===2&&options.fileChanged?Buffer.from('changed after close'):bytes),
  wait:async(check,message)=>{if(options.timeout)throw Error('deadline timeout');const value=await check();if(!value)throw Error(message);return value;}
 });
 return {context,events,requests,run:()=>vm.runInContext(source+';closeNormally()',context)};
}
const lost=fixture({lost:true});await lost.run();const accepted=lost.context.report.lifecycle[0];
assert.equal(accepted.closeReply.status,'REPLY_LOST_AFTER_VERIFIED_CLOSE_REQUEST');assert.equal(accepted.closeReply.commandPass,false);assert.equal(accepted.closeReply.originalError,'Error: original unknown error JSON');assert.equal(accepted.receipt.exitCode,0);assert.equal(accepted.closedFile.sha256,sha(bytes));assert(lost.requests.some(v=>v.method==='DELETE'));
const ack=fixture();await ack.run();assert.equal(ack.context.report.lifecycle.length,1);
const negatives={lookup:{lookupFailure:true},invisible:{invisible:true},disabled:{disabled:true},wrongCurrentPid:{before:{pid:999}},wrongCommand:{before:{command:['/other/app','owned.docx']}},failedClickAlive:{lost:true,alive:true},nonzero:{lost:true,after:{exitCode:1}},signal:{lost:true,after:{forwardedSignals:[15]}},forced:{lost:true,after:{normalExit:false}},wrongExitedPid:{lost:true,after:{pid:999}},wrongLauncher:{lost:true,after:{launcherPid:999}},wrongStart:{lost:true,after:{started:999}},residual:{lost:true,residual:true},timeout:{lost:true,timeout:true},receiptNotExited:{lost:true,after:{state:'running'}},fileChanged:{lost:true,fileChanged:true}};
for(const [name,options]of Object.entries(negatives)){
 const test=fixture(options);await assert.rejects(test.run(),undefined,name);assert.equal(test.context.report.lifecycle.length,0,name+' cannot claim normal exit');assert(!test.requests.some(v=>v.method==='DELETE'),name+' cannot dispose as successful close');
 if(['lookup','invisible','disabled','wrongCurrentPid','wrongCommand'].includes(name))assert.equal(test.requests.length,0,name+' before click');
}
console.log(JSON.stringify({status:'PASS offline close controller only',lostReplyNeverCommandPass:true,trueOwnedWait0Required:true,savedFileHashUnchanged:true,rejected:Object.keys(negatives),nativeExecuted:false}));

// Execute the exact request function, against a real loopback controller only.
const requestSource=native.slice(native.indexOf('async function request(method,route,body){'),native.indexOf('\nconst evaluate='));
let requests=0;const server=createServer((_req,res)=>{requests++;res.setHeader('content-type','application/json');res.end(JSON.stringify({value:{controllerOnly:true}}));});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{
 const shutdown=new AbortController();shutdown.abort(Error('WORK STOP'));
 const context=vm.createContext({assert,fetch,AbortSignal,Date,JSON,Infinity,shutdown,port:server.address().port,cleanupMode:false,deadline:Date.now()+5000,cleanupDeadline:Date.now()+5000,failureObservationDeadline:undefined});
 vm.runInContext(requestSource,context);
 await assert.rejects(vm.runInContext("request('GET','/status')",context),/WORK STOP/);assert.equal(requests,0);
 context.deadline=Date.now()-1;await assert.rejects(vm.runInContext("request('GET','/status')",context),/phase deadline/);assert.equal(requests,0);
 context.cleanupMode=true;const result=await vm.runInContext("request('GET','/status')",context);assert(result.controllerOnly);assert.equal(requests,1);
 context.cleanupDeadline=Date.now()-1;await assert.rejects(vm.runInContext("request('GET','/status')",context),/phase deadline/);assert.equal(requests,1);
}finally{await new Promise(r=>server.close(r));}
console.log('PASS exact reused request after work abort: work refused; fixed cleanup reserve allowed; expired reserve refused; loopback only');
