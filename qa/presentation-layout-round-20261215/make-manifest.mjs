/** Canonical source inventory; no execution authority, no self-hash. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {sha256,APP_SOURCE,APP_TREE} from './authority.mjs';
const root=path.resolve(fileURLToPath(new URL('../..',import.meta.url))),folder='qa/presentation-layout-round-20261215',leaf='qa/presentation-layout-history-20261215';
const paths=['.github/workflows/office-tab-focus.yml',...[folder,leaf].flatMap(d=>fs.readdirSync(path.join(root,d)).filter(p=>!['manifest.json','controls.tap','results.json'].includes(p)).map(p=>d+'/'+p))].sort();
const inputs=paths.map(p=>{assert(fs.lstatSync(path.join(root,p)).isFile());const raw=fs.readFileSync(path.join(root,p)),b=Buffer.from(raw.toString('utf8').replace(/\r\n/g,'\n'));assert(raw.equals(b)||raw.equals(Buffer.from(b.toString('utf8').replace(/\n/g,'\r\n'))));return{path:p,bytes:b.length,sha256:sha256(b)};});
const raw=Buffer.from(JSON.stringify({schema:'presentation443-parent-inputs-v1',appSource:APP_SOURCE,appTree:APP_TREE,inputs},null,2)+'\n');fs.writeFileSync(path.join(root,folder,'manifest.json'),raw);console.log(JSON.stringify({inputs:inputs.length,sha256:sha256(raw)}));
