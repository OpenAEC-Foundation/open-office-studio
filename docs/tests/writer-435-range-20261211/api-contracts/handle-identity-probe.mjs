/** Actual installed SDK ref-factory contract; no app, clipboard, browser or network. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {createHash} from 'node:crypto';
import ts from 'typescript';
const file='node_modules/@betteroffice/docx-react/dist/index.mjs';
const bytes=fs.readFileSync(file),text=bytes.toString('utf8');
const sha=data=>createHash('sha256').update(data).digest('hex');
assert.equal(sha(bytes),'d17b7a630163623e99d73b8c4b3678397ec0598e332237df1e4737767799e58d','Installed SDK source changed');
const ast=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS),found=[];
function visit(node){if(ts.isFunctionDeclaration(node)&&node.name?.text==='tm')found.push(node);ts.forEachChild(node,visit)}
visit(ast);assert.equal(found.length,1);
const code=found[0].getText(ast);
assert.equal(sha(code),'c96c0175a73aa295c72a639178893160d582b5c5147c4f7b7d9dbd15f635d624');
const hook='useImperativeHandle(r,()=>tm(_),[s,a,c,u,d,f,w,g])';assert(text.includes(hook));
const factory=vm.runInNewContext('('+code+')');
const document={identity:'synthetic same document'},sessionRef={current:document};
const args={yrsSessionRef:sessionRef,navigationEpochRef:{current:0},yrsInputRef:{current:null}};
const before=factory(args),after=factory({...args,layout:{identity:'next layout'}});
assert.notEqual(before,after);assert.equal(before.getYrsSession(),document);assert.equal(after.getYrsSession(),document);
const replacement={identity:'synthetic replacement document'};sessionRef.current=replacement;
assert.equal(before.getYrsSession(),replacement);assert.equal(after.getYrsSession(),replacement);
const output=process.argv[2]??'.local/issue435-sdk-contract/handle-identity-source-replay.json';
fs.mkdirSync(path.dirname(output),{recursive:true});
fs.writeFileSync(output,JSON.stringify({scope:'ACTUAL_SDK_HANDLE_FACTORY_CONTRACT_ONLY',sdkSha256:sha(bytes),factorySha256:sha(code),hook,differentHandles:true,sameSession:true,oldAndNewHandleFollowReplacement:true,appBrowserNativeAcceptance:false,complete:true},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({output,sha256:sha(fs.readFileSync(output)),complete:true}));
