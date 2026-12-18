/** Canonical complete QA/consumer/Q4 inventory. No execution permission. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {sha256,APP_SOURCE,APP_TREE} from './authority.mjs';
const root=path.resolve(fileURLToPath(new URL('../..',import.meta.url))),folder='qa/feature-round-20261218';
const folders=['qa/mac-select-control-20261218',folder,'qa/navigator447-20261215','qa/spreadsheet448-20261215','qa/q4-448-runtime-20261215'];
function walk(d){return fs.readdirSync(path.join(root,d),{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(d+'/'+e.name):[d+'/'+e.name]);}
const paths=['.github/workflows/office-tab-focus.yml',...folders.flatMap(walk)].filter(p=>![folder+'/manifest.json',folder+'/controls.tap',folder+'/results.json'].includes(p)).sort();
const inputs=paths.map(p=>{assert(fs.lstatSync(path.join(root,p)).isFile());const raw=fs.readFileSync(path.join(root,p)),text=!/\.(?:docx|xlsx|wasm)$/.test(p),b=text?Buffer.from(raw.toString('utf8').replace(/\r\n/g,'\n')):raw;if(text)assert(raw.equals(b)||raw.equals(Buffer.from(b.toString('utf8').replace(/\n/g,'\r\n'))),'mixed EOL:'+p);return{path:p,text,bytes:b.length,sha256:sha256(b)};});
const raw=Buffer.from(JSON.stringify({schema:'feature447448-parent-inputs-v1',appSource:APP_SOURCE,appTree:APP_TREE,inputs},null,2)+'\n');fs.writeFileSync(path.join(root,folder,'manifest.json'),raw);console.log(JSON.stringify({inputs:inputs.length,sha256:sha256(raw)}));
