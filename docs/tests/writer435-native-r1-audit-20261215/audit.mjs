// Pure local evidence audit. Never imports the native entry or operates the UI.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {crc32} from 'node:zlib';
const [input, deps] = process.argv.slice(2);
assert(input && deps, 'Provide existing proof directory and dependency checkout');
const require = createRequire(path.resolve(deps, 'package.json'));
const {unzipSync, strFromU8} = require('fflate');
const {DOMParser} = require('@xmldom/xmldom');
const sha = b => createHash('sha256').update(b).digest('hex');
const read = p => fs.readFileSync(path.join(input, p));
const json = p => JSON.parse(read(p).toString('utf8').replace(/^\uFEFF/, ''));
const QA = 'b701c126cc7e9c8b3c54e3777f66137afac3ce3b';
const APP = '55944b6442c90074f53e9c02659993582a575710';
const PE = '317671ee383cf3cf42a2bd7e4ec39ad38241fce9df417db905771ab2b8927428';
const zip = read('original-proof.zip');
assert.equal(zip.length,355476); assert.equal(sha(zip),'d229bba353a6048a6a7dfa029293d53de065ff9121629debf5588da762fd07e1');
const eocd = zip.lastIndexOf(Buffer.from([0x50,0x4b,0x05,0x06]));
assert.equal(zip.readUInt16LE(eocd+10),16);
let offset=zip.readUInt32LE(eocd+16);
const contents=unzipSync(zip), members=[], seen=new Set(), listed=json('members.json');
for(let i=0;i<16;i++) {
  assert.equal(zip.readUInt32LE(offset),0x02014b50);
  const len=zip.readUInt16LE(offset+28), extra=zip.readUInt16LE(offset+30), comment=zip.readUInt16LE(offset+32);
  const name=zip.subarray(offset+46,offset+46+len).toString();
  assert(/^[a-zA-Z0-9._-]+$/.test(name) && !seen.has(name)); seen.add(name);
  assert.notEqual((zip.readUInt32LE(offset+38)>>>16)&0xf000,0xa000);
  const b=contents[name]; assert(b); assert.equal(b.length,zip.readUInt32LE(offset+24)); assert.equal(crc32(b),zip.readUInt32LE(offset+16));
  if(fs.existsSync(path.join(input,'unpacked')))assert.equal(sha(b),sha(read('unpacked/'+name)));
  const row=listed.find(x=>x.path===name); assert(row); assert.equal(row.bytes,b.length); assert.equal(row.sha256,sha(b));
  members.push({name,bytes:b.length,sha256:sha(b)}); offset+=46+len+extra+comment;
}
assert.equal(Object.keys(contents).length,16); assert.equal(offset,eocd);
const run=json('run.json'), jobs=json('jobs.json'), artifact=json('artifacts.json').artifacts.find(x=>x.id===16857315893), binding=json('binding.json');
assert.equal(run.id,49493713109); assert.equal(run.run_attempt,1); assert.equal(run.head_sha,QA); assert.equal(run.conclusion,'failure');
const job=jobs.jobs.find(x=>x.id===152366384163); assert(job); assert.equal(job.run_id,run.id); assert.equal(job.run_attempt,1); assert.equal(job.head_sha,QA); assert.equal(job.conclusion,'failure');
assert.equal(artifact.workflow_run.id,run.id); assert.equal(artifact.workflow_run.head_sha,QA); assert.equal(artifact.digest,'sha256:'+sha(zip)); assert.equal(artifact.size_in_bytes,zip.length);
const report=JSON.parse(strFromU8(contents['report.json']));
const producerArtifact=json('artifact.json'), producerJob=json('windows-job.json');
assert.equal(producerArtifact.id,16512045512); assert.equal(producerArtifact.workflow_run.head_sha,APP); assert.equal(producerArtifact.workflow_run.id,48761149346); assert.equal(producerJob.id,149901111493); assert.equal(producerJob.run_id,48761149346); assert.equal(producerJob.run_attempt,1); assert.equal(producerJob.head_sha,APP); assert.equal(producerJob.conclusion,'success');
assert.equal(report.qa,QA); assert.equal(report.application.source,APP); assert.equal(report.nonce,binding.nonce); assert.equal(binding.job,job.id); assert.equal(binding.run,run.id); assert.equal(report.status,'failed'); assert.deepEqual(report.events,[]);
assert.match(report.error,/0 !== 1/);
const sourceInputs=JSON.parse(strFromU8(contents['qa-inputs.json']));
for(const row of sourceInputs) {
  const b=execFileSync('git',['cat-file','blob',QA+':'+row.name]); assert.equal(sha(b),row.gitSha256);
  assert(row.actualSha256===row.gitSha256 || (row.crlfOnly && sha(Buffer.from(b.toString().replace(/\n/g,'\r\n')))===row.actualSha256));
}
assert.equal(report.artifact.id,16512045512); assert.equal(report.artifact.workflow_run.head_sha,APP); assert.equal(report.artifact.digest,'sha256:70be23073bbc425fcaca10ff4ff058c10a74560d38a43441570fcc85420c4a1a');
assert.equal(report.installer.sha256,'07829d75ea57100a50462211d2220f6fe62ea072e078b4786ae187996865f717'); assert.equal(report.installed.sha256,PE); assert.equal(report.installed.signature,'NotSigned'); assert.equal(report.installed.version,'2026.50.1');
assert.deepEqual(report.starts.map(x=>x.pid),[2616,5268,9820]);
for(const s of report.starts) { assert.equal(s.hash,PE); assert.equal(s.identity.sha256,PE); assert.equal(s.identity.pid,s.pid); assert.equal(s.identity.bytes,85124608); assert.equal(s.identity.path,s.exe); assert.deepEqual(s.focus,{tag:'TEXTAREA',body:true,story:'body',readOnly:false}); }
for(const s of report.starts.slice(0,2)) { assert.deepEqual(s.normalExit,{code:0,signal:null}); assert.equal(s.exit.code,0); }
assert(Date.parse(report.starts[1].identity.birth)>report.starts[0].exit.at);
assert(Date.parse(report.starts[2].identity.birth)>report.starts[1].exit.at);
assert.equal(report.starts[2].exit.code,1); assert.equal(report.cleanup.forcedOwnApp,true); assert.equal(report.cleanup.forceResult.status,0); assert.equal(report.cleanup.browserDisconnected,true); assert.equal(report.cleanup.policyRestore.status,0); assert.deepEqual(report.cleanup.errors,[]);
const clip=JSON.parse(strFromU8(contents['clipboard.json'])); assert.equal(clip.plain,'BOLD ITALIC tail'); assert.deepEqual(clip.formats.sort(),['HTML Format','UnicodeText']); assert(clip.html.includes('<b>BOLD</b> <i>ITALIC</i> tail')); assert.equal(clip.realWindowsClipboard,true);
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main', nodes=(n,t)=>Array.from(n.getElementsByTagNameNS(W,t));
const documents=[];
for(const [name,expected] of [['preflight','PREFLIGHT 435'],['immediate','CONTROL: ']]) {
  const b=contents[name+'.docx'], p=unzipSync(b), xml=strFromU8(p['word/document.xml']), doc=new DOMParser().parseFromString(xml,'application/xml'),body=nodes(doc,'body')[0];
  const text=nodes(body,'t').map(n=>n.textContent).join(''); assert.equal(text,expected); assert.equal(nodes(body,'p').length,1); assert.equal(nodes(body,'r').length,1); assert.equal(nodes(body,'rPr').length,0);
  for(const control of ['tab','br','cr','tbl','rStyle','pStyle'])assert.equal(nodes(body,control).length,0);
  assert.equal(sha(p['word/styles.xml']),'02d71a68ddb92c055e84526d6a9e45700be3872781ababf759241694bc30e384');
  assert.equal(sha(b),report.nativeWrites.find(x=>x.label===name).sha256);
  documents.push({name,sha256:sha(b),text,characters:text.length,bold:[],italic:[],xml});
}
const supervisors=['supervisor.json','outer-supervisor.json'].map(n=>({name:n,...JSON.parse(strFromU8(contents[n]))}));
for(const s of supervisors) { assert.equal(s.status,'FAIL'); assert.equal(s.timedOut,false); assert.equal(s.exitCode,1); assert.equal(s.ownedRootExitObserved,true); assert.equal(s.qa,QA); }
const parentCleanup=JSON.parse(strFromU8(contents['parent-cleanup.json'])); assert.equal(parentCleanup.policyRestoreCompleted,true); assert.deepEqual(parentCleanup.errors,[]);
const result={status:'AUDITED_REAL_FAILURE_DELIVERY_NOT_QUALIFIED',source:APP,qa:QA,run:run.id,attempt:1,job:job.id,artifact:artifact.id,archiveSha256:sha(zip),members,qaInputCount:sourceInputs.length,documents,processes:report.starts,supervisors,parentCleanup,observations:['First saved file contains prefix only, not the 16-character paste contribution','Preflight saved content and visible reopened screenshot agree','Main process was forcibly stopped; parent forcedPids=[] does not negate child forced cleanup','No style oracle, main Undo/Redo, or main-case normal quit/newPID reopen was reached'],limits:['Missing event and missing text do not independently establish a driver or product root cause','Installed executable and clipboard observations are run-bound receipts; no new binary download/clipboard probe by reviewer','No independent global descendant cleanup or temp-install deletion claim']};
console.log(JSON.stringify(result,null,2));
