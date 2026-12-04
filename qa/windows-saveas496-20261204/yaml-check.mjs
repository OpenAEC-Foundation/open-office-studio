import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {dirname,resolve} from 'node:path';
// Reuse the bundled parser; no dependency installation or hand-written YAML parser.
const require=createRequire(import.meta.url);
function bundledYaml(){
 const candidates=[resolve(dirname(process.execPath),'../node_modules/playwright-core/lib/utilsBundle.js')];
 try{candidates.push(resolve(dirname(require.resolve('playwright/package.json')),'../playwright-core/lib/utilsBundle.js'));}catch{}
 for(const path of candidates){try{const yaml=require(path).yaml;if(typeof yaml?.parseDocument==='function')return yaml;}catch{}}
 throw Error('A real bundled YAML parseDocument implementation is required');
}
export function parseWorkflow(source){
 const document=bundledYaml().parseDocument(source,{uniqueKeys:true});
 assert.deepEqual(document.errors.map(e=>e.message),[],'Workflow must be valid unambiguous YAML');
 const value=document.toJS();assert.equal(value.jobs.native.if,"startsWith(github.event.head_commit.message, 'qa: execute SaveAs496 ')");
 assert.equal(value.jobs.native['timeout-minutes'],25);assert.equal(value.jobs.native['runs-on'],'windows-latest');
 assert.deepEqual(value.on.push.branches,['codex/windows-saveas-release496-20261204']);assert.deepEqual(value.on.push.paths,['qa/windows-saveas496-20261204/request.json']);
 return value;
}
