import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {superviseOwnCommand} from '../bookmarks401-production/supervisor.mjs';
import {validateRequest,verifyQa,hash} from './contracts.mjs';
const [requestFile,requestSha256]=process.argv.slice(2),raw=fs.readFileSync(requestFile);
assert.equal(hash(raw),requestSha256);const r=validateRequest(JSON.parse(raw));assert.equal(process.platform,r.hostPlatform);
const out=path.resolve(r.output),rel=path.relative(process.cwd(),out);assert(rel.startsWith('.local'+path.sep)&&!rel.split(path.sep).includes('..'));
assert(!fs.existsSync(out),'Fresh output, no automatic retry');fs.mkdirSync(out,{recursive:true});
const timer=setTimeout(()=>{fs.writeFileSync(path.join(out,'hard-stop.json'),JSON.stringify({status:'TIMEOUT',cleanupUnconfirmed:true,at:Date.now()}));process.exit(124);},Math.max(1,r.deadlineMs-Date.now()));
try{
  await verifyQa(r);
  const result=await superviseOwnCommand({command:process.execPath,args:[fileURLToPath(new URL('./runner.mjs',import.meta.url)),path.resolve(requestFile),requestSha256],cwd:process.cwd(),env:{...process.env,B401_SUPERVISED:'1',B401_PARENT_PID:String(process.pid),B401_DEADLINE:String(r.deadlineMs)},deadlineEpochMs:r.deadlineMs,receiptPath:path.join(out,'supervisor.json'),metadata:{source:r.source,tree:r.tree,qaSource:r.qaSource,requestSha256,scope:r.scope}});
  process.exitCode=result.status==='PASS'?0:result.timedOut?124:1;console.log(JSON.stringify(result));if(result.timedOut)process.exit(124);
}finally{clearTimeout(timer);}
