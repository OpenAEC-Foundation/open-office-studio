// Executes only the passive observer with synthetic fetch/DOM inputs. No browser/SDK/network.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const path=require('node:path'),base=__dirname,source=fs.readFileSync(path.join(base,'frontend.js'),'utf8');
const index=fs.readFileSync(path.join(base,'expected-index.html')),literal='/assets/index-CYeeBMap.js';
const moduleBytes=Buffer.from('globalThis.__moduleWasExecuted=true; // resource bytes must never execute');
async function run(options={}){
  const calls=[],loaded={src:'tauri://localhost'+literal,getAttribute:()=>options.wrongLiteral?'/assets/wrong.js':literal};
  let context;const result=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('observer did not finish')),1000);
    context={URL,Uint8Array,TextDecoder,AbortController,setTimeout,clearTimeout,btoa:s=>Buffer.from(s,'binary').toString('base64'),location:{href:options.foreign?'https://example.invalid/index.html':'tauri://localhost'},navigator:{platform:'Linux x86_64',userAgent:'AppleWebKit/synthetic',serviceWorker:{controller:options.serviceWorker?{}:null}},window:{__TAURI_INTERNALS__:{}},document:{querySelectorAll:()=>options.ambiguous?[loaded,loaded]:[loaded]},DOMParser:class{parseFromString(){return{querySelectorAll:()=>[{getAttribute:()=>literal}]};}},fetch:async(url,settings)=>{
      calls.push(url);assert.equal(settings.redirect,'error');assert.equal(settings.credentials,'omit');assert.equal(settings.cache,'no-store');
      if(options.hang)return new Promise((_,no)=>settings.signal.addEventListener('abort',()=>no(Error('aborted')),{once:true}));
      const first=url.endsWith('/index.html'),bytes=first?(options.badIndex?Buffer.concat([index,Buffer.from(' ')]):index):(options.badUTF8?Buffer.from([255]):moduleBytes);
      return{ok:true,status:200,redirected:!!(options.redirect&&first),url:options.foreignModule&&!first?'https://example.invalid/main.js':url,arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};
    },contract:{indexBase64:index.toString('base64'),moduleLiteral:literal},done:value=>{clearTimeout(timer);resolve(value);}};
    vm.runInNewContext('(function(){'+source+'}).call(null,contract,20,done)',context,{timeout:100});
  });assert.equal(context.__moduleWasExecuted,undefined);return{result,calls};
}
(async()=>{
  let value=await run();assert.equal(value.result.ok,true);assert.equal(value.calls.length,2);assert.equal(value.result.moduleBase64,moduleBytes.toString('base64'));
  const variants=[['foreign',0],['wrongLiteral',0],['ambiguous',0],['serviceWorker',0],['badIndex',1],['redirect',1],['foreignModule',2],['badUTF8',2],['hang',1]];
  for(const [name,count]of variants){value=await run({[name]:true});assert.equal(value.result.ok,false,name);assert.equal(value.calls.length,count,name);}
  console.log(JSON.stringify({observerCases:10,networkRequests:0,SDKExecuted:false,fetchedModuleExecuted:false,pass:true}));
})().catch(error=>{console.error(error);process.exitCode=1;});
