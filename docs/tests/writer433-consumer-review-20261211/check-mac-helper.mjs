/** Pure counterchecks of the exact consumer helper. No browser, clipboard or input. */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
const author='C:/Users/alper/.codex/worktrees/validate-writer433-20261211/open-office-studio';
const head='ed5150938c0121df11d0cc70fbc701bc05db93f8';
const dir=new URL('.',import.meta.url);
const raw=readFileSync(author+'/qa/writer-433-production/mac-input.mjs');
assert.equal(createHash('sha256').update(raw).digest('hex'),'a613bcd2e960228f26170abcc2a8fe1e0bc2f49630ce97eef24be5462f331912');
assert.deepEqual(raw,execFileSync('git',['show',head+':qa/writer-433-production/mac-input.mjs'],{cwd:author}));
const {functionalMacPlain}=await import(pathToFileURL(author+'/qa/writer-433-production/mac-input.mjs'));
const original=Object.getOwnPropertyDescriptor(process,'platform');
Object.defineProperty(process,'platform',{value:'darwin',configurable:true});
const results=[];
async function check(name,options={},expectedError){
 const calls=[],timeouts=[],record=[];
 const owner={tag:'TEXTAREA',editor:true,story:'body'};
 const ack={trusted:true,types:['text/plain'],html:'',plainText:'BOLD ITALIC tail',target:owner,focus:owner,...options.ack};
 const budget={check(){if(options.expired)throw Error('expired');},timeout(ms){timeouts.push(ms);return Math.min(ms,25);}};
 const page={keyboard:{async down(key){calls.push('down:'+key);if(options.downFailure===key)throw Error('down failed');},async up(key){calls.push('up:'+key);if(options.upFailure===key)throw Error('up failed');}},async waitForFunction(fn,arg,opts){calls.push('wait:'+opts.timeout);if(options.noAck)throw Error('no acknowledgement');},async evaluate(){calls.push('observe');if(options.observeHang)return await new Promise(()=>{});return ack;}};
 const session={async send(method,packet){calls.push(method+':'+packet.type);if(options.sendFailure===packet.type)throw Error('send failed');if(options.sendHang===packet.type)return await new Promise(()=>{});}};
 let error;try{await functionalMacPlain({page,session,budget,record,expectedPlainText:'BOLD ITALIC tail'});}catch(e){error=e;}
 if(options.expired){assert.equal(error?.message,'expired');assert.deepEqual(calls,[]);assert.deepEqual(record,[]);}
 else if(expectedError){assert(error);assert.equal(error.code,expectedError);}else assert.equal(error,undefined);
 if(!options.expired){assert.equal(record.length,1);assert.equal(calls.filter(c=>c==='Input.dispatchKeyEvent:rawKeyDown').length,options.downFailure?0:1);assert.deepEqual(calls.filter(c=>c.startsWith('up:')),['up:Shift','up:Meta']);assert.equal(calls.filter(c=>c==='Input.dispatchKeyEvent:keyUp').length,1);}
 if(options.sendFailure||options.sendHang||options.downFailure||options.upFailure){assert(!calls.some(c=>c.startsWith('wait:')));assert(!calls.includes('observe'));}
 assert(timeouts.every(ms=>ms===1000||ms===500));
 results.push({name,pass:true,errorCode:error?.code??null,calls,timeoutsRequested:timeouts,record});
}
try{
 await check('one explicit command, releases, then passive acknowledgement');
 await check('command rejection is terminal, no replay/ack',{sendFailure:'rawKeyDown'},'MAC_EDIT_COMMAND_FAILED');
 await check('unknown command completion times out terminally without replay',{sendHang:'rawKeyDown'},'MAC_EDIT_COMMAND_FAILED');
 await check('modifier-down failure still attempts releases, no command',{downFailure:'Shift'},'MAC_EDIT_COMMAND_FAILED');
 await check('release failure is terminal, no ordinary input or ack',{upFailure:'Shift'},'MAC_EDIT_COMMAND_FAILED');
 await check('missing paste acknowledgement stops',{noAck:true},'MAC_PLAIN_DELIVERY_NOT_QUALIFIED');
 await check('untrusted paste acknowledgement stops',{ack:{trusted:false}},'MAC_PLAIN_DELIVERY_NOT_QUALIFIED');
 await check('rich MIME acknowledgement stops',{ack:{types:['text/plain','text/html']}},'MAC_PLAIN_DELIVERY_NOT_QUALIFIED');
 await check('wrong plain text acknowledgement stops',{ack:{plainText:'changed'}},'MAC_PLAIN_DELIVERY_NOT_QUALIFIED');
 await check('wrong body focus acknowledgement stops',{ack:{focus:{tag:'TEXTAREA',editor:true,story:'header'}}},'MAC_PLAIN_DELIVERY_NOT_QUALIFIED');
 await check('passive observation timeout stops before ordinary input',{observeHang:true},'MAC_PLAIN_DELIVERY_NOT_QUALIFIED');
 await check('expired budget stops before input',{expired:true});
}finally{Object.defineProperty(process,'platform',original);}
writeFileSync(new URL('mac-helper-counterchecks.json',dir),JSON.stringify({head,classification:'PURE_SIMULATED_BOUNDARIES_NOT_NATIVE_OR_BROWSER',results},null,2)+'\n');
console.log(JSON.stringify({head,pureChecks:results.length,failed:0}));
