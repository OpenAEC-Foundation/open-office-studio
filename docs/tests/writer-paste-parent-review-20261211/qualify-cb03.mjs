/** Source/pure review only; never invokes a command supervisor or browser. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const head='cb03f727b8189376b62316928f8e99c77b1f2a92';
const sha=b=>createHash('sha256').update(b).digest('hex');
const git=(...args)=>execFileSync('git',args);
const source=p=>git('show',head+':'+p);
const m=JSON.parse(source('qa/writer-paste-round-20261211/manifest.json'));
for(const row of m.inputs){const b=source(row.path);assert.equal(b.length,row.bytes);assert.equal(sha(b),row.sha256);}
const provenance=JSON.parse(source('qa/writer-paste-round-20261211/own-command-provenance.json'));
assert.deepEqual(source('qa/writer-paste-round-20261211/own-command.mjs'),git('show',provenance.source+':'+provenance.path));
assert.equal(sha(source('qa/writer-paste-round-20261211/own-command.mjs')),provenance.sha256);
const diff=git('diff','--name-only','6b3affdc39376ae0d99e43db52381f40e791bf4e',head).toString().trim().split(/\r?\n/);assert(diff.every(p=>p==='.github/workflows/office-tab-focus.yml'||p.startsWith('qa/writer-paste-round-20261211/')));
const result={head,tree:git('rev-parse',head+'^{tree}').toString().trim(),status:'CHANGES_REQUIRED',findings:[JSON.parse(readFileSync(new URL('cb03-budget-finding.json',import.meta.url)))],canonicalManifestEntriesVerified:m.inputs.length,ownCommandExactReuse:provenance,tests:{baseActualFunctionsAndTempGit:67,baseYAMLWithCorrectExistingBundle:1,note:'Initial workflow parser invocation used a nonexistent dependency path and failed MODULE_NOT_FOUND; only that test was rerun with the existing validate-writer433 checkout bundle and passed. No source/guard change.'},reviewedChain:['First authority/35+5+3 clock before both immutable checkouts, strict day/actor/ref/workflow/attempt/run and <=5min start window','Exact APP and QA Git trees, allowed QA-only diff, immutable dependency/builder equality, canonical manifest plus separate consumer/helper hashes','Original normal browser job and PR paths preserved; private defaults disabled; no main/release authority','Fixed child command choices, offline QA store, source-bound standard production builds on root and hosted routes','Each route uses existing tabs/Writer-combination and one reviewed consumer call; functional Mac lane distinct from physical shortcut acceptance','Receipt-only loopback serving, HTTP/WS/SW controls, receipt/source verification before/after, owned context/browser/server cleanup, child hard supervisor'],pending:['Five-minute child budget closure','Exact forthcoming diagnostic baseline purpose/module/observer delta and final root-assembled consumer closure','No runtime host/build/browser/native acceptance'],cleanup:{GUI:false,capture:false,browser:false,clipboard:false,host:false,build:false,main:false,publication:false,temporaryGitControlsDisposed:true}};
writeFileSync(new URL('review-cb03.json',import.meta.url),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({head,status:result.status,entries:m.inputs.length,ownCommandSHA:provenance.sha256}));
