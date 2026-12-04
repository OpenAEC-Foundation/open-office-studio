/** Actual launch adapter/controller-diff controls. Pure observations; no app/host. */
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {posix} from 'node:path';
import {UI_SOURCE,readinessProbe,awaitCompleteUI} from './readiness.mjs';
const base='qa/native-linux-chord380/',old='a7b3f530e74bd9ad009dd13810cb35b0781bcf5f',sha=b=>createHash('sha256').update(b).digest('hex');
const actual=readFileSync(new URL('./controller.mjs',import.meta.url),'utf8').replaceAll('\r\n','\n'),prior=execFileSync('git',['show',old+':'+base+'controller.mjs'],{encoding:'utf8'});
const oldWait=`  await wait(()=>evaluate(\`return [...document.querySelectorAll('[data-testid="xlsx-formula-input"]')].some(e=>e.getClientRects().length)\`),'Actual native spreadsheet must render',90000);`;
const a=actual.indexOf('  // One original, clipped launch window.'),b=actual.indexOf('\n  const tab=',a);
assert(a>0&&b>a);assert.equal(actual.slice(0,a)+oldWait+actual.slice(b),prior.replace("import {pointerActions} from './pointer.mjs';","import {pointerActions} from './pointer.mjs';\nimport {UI_SOURCE,readinessProbe,awaitCompleteUI} from './readiness.mjs';"),'Only exact launch-wait replacement and one import; all other controller blocks identical');
for(const name of ['native.mjs','plan.json','pointer.mjs','geometry.mjs','oracle.py','intake.py','budget.py','launcher.py','prepare-host.sh','chain.mjs','source-chain-model.json','probe-model.mjs'])assert(readFileSync(new URL(name,import.meta.url)).equals(execFileSync('git',['show',old+':'+base+name])),name+' must stay exact a7 Git bytes');
const launch=actual.slice(actual.indexOf(' async function launch(file){'),actual.indexOf('\n async function capture('));
const sourceBytes=Object.fromEntries(UI_SOURCE.inputs.map(p=>[p.path,execFileSync('git',['show',UI_SOURCE.commit+':'+p.path])])),payload=Buffer.from('synthetic correct ELF');
const usable={count:1,visibleCount:1,firstIsOnly:true,tag:'INPUT',connected:true,visible:true,disabled:false,readOnly:false,tabIndex:0,inert:false,ownPane:true,topmost:true,rect:{x:1,y:1,width:100,height:20}};
const good={url:'tauri://localhost/index.html',readyState:'complete',documentContext:{timeOrigin:1000000,rootConnected:true},native:true,documentHasFocus:true,tabCount:1,tab:{id:'tab-1',kind:'xlsx',controls:'pane-1',fileMatches:true,connected:true,visible:true,role:'tab'},pane:{id:'pane-1',role:'tabpanel',labelMatches:true,visible:true,inert:false},namebox:usable,formula:usable,fatalOwnEditorCount:0};
function fixture(options={}){
 let clock=1000,pidReads=0,probes=0;const globalDeadline=options.globalDeadline??100000,records=[],requests=[],shutdown=new AbortController();let context;
 const owned={pid:123,state:'running',command:['/owned/app','/fixture/own.xlsx']};
 const data={assert,UI_SOURCE,readinessProbe,basename:posix.basename,join:posix.join,sha,process:{env:{OOS_CANDIDATE_SOURCE:'/source'}},config:{application:{commit:UI_SOURCE.commit,tree:UI_SOURCE.tree,version:UI_SOURCE.version,id:'org.openaec.office-studio',name:'Open Office Studio'}},contract:{payloadSha256:sha(payload)},here:'/qa',app:'/owned/app',receipts:'/receipts',lastClosedPid:122,currentFile:undefined,session:undefined,currentReceipt:undefined,deadline:globalDeadline,shutdown,
  env:{XDG_CONFIG_HOME:'/own/profile'},Date:{now:()=>clock},record:v=>records.push(v),report:{lifecycle:[]},
  pids:async()=>vm.runInContext(JSON.stringify(++pidReads===1?[]:(options.changedPid&&pidReads>2?[999]:[123])),context),
  request:async(method,route)=>{requests.push({method,route,deadline:context.deadline});assert(clock<context.deadline);return {sessionId:'owned-session'};},
  readFile:async path=>{if(path==='/proc/123/exe')return options.badElf?Buffer.from('wrong ELF'):payload;if(path==='/receipts/owned.json')return JSON.stringify(owned);const pin=UI_SOURCE.inputs.find(p=>path==='/source/'+p.path);assert(pin,'Unexpected read: '+path);return options.badSource?Buffer.from('changed source'):sourceBytes[pin.path];},
  readdir:async()=>['owned.json'],realpath:async()=>'/owned/app',delay:async(ms,_value,{signal})=>{clock+=ms;if(options.abort)shutdown.abort(Error('WORK STOP'));if(signal.aborted)throw signal.reason;},
  evaluate:async script=>{assert(clock<context.deadline);if(script===readinessProbe){probes++;requests.push({probe:true,deadline:context.deadline});if(options.driverError)throw Error('BROKEN_W3C_CONTEXT');clock+=options.readTime??0;return structuredClone(options.partial?{...good,namebox:{...usable,count:0}}:good);}if(script.includes('const e=document.querySelector'))return {kind:'xlsx',text:'own.xlsx'};if(script.includes('return typeof window'))return 'function';assert(script.includes('__candidateKeyTrace'));return null;},
  evaluateAsync:async()=>({id:'org.openaec.office-studio',version:UI_SOURCE.version,name:'Open Office Studio',platform:'Linux x86_64'}),
  wait:async check=>{const value=await check();assert(value);return value;},
  awaitCompleteUI:opts=>awaitCompleteUI({...opts,now:()=>clock}),
 };
 context=vm.createContext(data);
 return {run:()=>vm.runInContext(launch+';launch("/fixture/own.xlsx")',context),context,records,requests,get probes(){return probes;},get clock(){return clock;},globalDeadline};
}
const ok=fixture();assert.equal(await ok.run(),123);assert.equal(ok.context.deadline,ok.globalDeadline);assert.equal(ok.probes,2);assert(ok.requests.filter(r=>r.probe).every(r=>r.deadline===91000));assert.equal(ok.records[0].uiReadiness.binding.pid,123);assert.equal(ok.context.report.lifecycle.length,1);
const clipped=fixture({globalDeadline:1400});await clipped.run();assert.equal(clipped.context.deadline,1400);assert(clipped.requests.filter(r=>r.probe).every(r=>r.deadline===1400));
for(const [name,opts]of Object.entries({badSource:{badSource:true},badElf:{badElf:true},changedPid:{changedPid:true},driverError:{driverError:true},timeout:{partial:true,globalDeadline:1400},abort:{partial:true,abort:true},lateRead:{readTime:500,globalDeadline:1400}})){
 const f=fixture(opts);await assert.rejects(f.run(),undefined,name);assert.equal(f.context.report.lifecycle.length,0);assert(f.context.deadline<=f.globalDeadline,name+' cannot reset work clock');if(name==='driverError')assert.equal(f.probes,1);if(name==='timeout')assert.equal(f.clock,1400);if(name==='abort')assert.equal(f.context.deadline,f.clock);
}
console.log(JSON.stringify({status:'PASS_ACTUAL_LAUNCH_READINESS_ADAPTER_OFFLINE',exactA7Files:12,onlyControllerImportAndWaitChanged:true,oneOriginal90sWindow:true,globalClippingAndAbortRestoration:true,negatives:7,normalCloseAndNativeCriteriaUnchanged:true,nativeExecuted:false}));
