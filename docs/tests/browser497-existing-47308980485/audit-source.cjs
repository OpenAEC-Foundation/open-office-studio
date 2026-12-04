const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve('.local/integration-resume-20261204'),repo=path.resolve('work/oos-integratie-2026-11-16-9635');
const source='4b96000b522774b41fc2f1c936ee9beac8a7fc71',tree='7a838b59bfc6228f972d18cb637b30c3d525ae08';
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));
const sourceHash=(file,actual)=>{const b=cp.execFileSync('git',['show',`${source}:${file}`],{cwd:repo});if(sha(b)===actual)return 'exact Git bytes';const crlf=Buffer.from(b.toString('utf8').replace(/\r?\n/g,'\r\n'));assert.equal(sha(crlf),actual,`source ${file}`);return 'exact CRLF checkout equivalent';};
const result={source,tree,recordedUTC:new Date().toISOString(),platforms:[],limits:['Read-only reuse of existing CI47308980485; no new browser/app run.', 'Retained build receipt and browser reports were checked; full emitted frontend archives were not downloaded/rehashed here.', 'Chromium on three host OSes is not native Windows/macOS editing or WebKit/Safari/Firefox acceptance.', 'These tab/history and assigned Writer checks do not certify every closed issue or all application features.']};
let cases=0,issues=0;
for(const os of ['Linux','Windows','macOS']){
 const dir=path.join(root,`browser497-${os}`,'unpacked'),row={os,routes:[]};
 for(const [route,name] of [['/','normal'],['/office/','hosted']]){
  const receiptPath=path.join(dir,`dist-focus${name==='hosted'?'-hosted':''}.build.json`),receipt=read(receiptPath);
  assert.equal(receipt.source,source);assert.equal(receipt.tree,tree);assert.equal(receipt.route,route);
  sourceHash('pnpm-lock.yaml',receipt.lockSha256);sourceHash('scripts/writer-proefbuild.mjs',receipt.builder);
  const focus=read(path.join(dir,`tab-focus${name==='hosted'?'-hosted':''}`,'report.json'));
  assert.equal(focus.codepoint,source);assert.equal(focus.route,route);assert.equal(focus.dirty,false);assert.equal(focus.errors.length,0);assert.equal(focus.cases.length,9);assert(focus.cases.every(c=>c.passed));
  const sourceBindings=Object.fromEntries(Object.entries(focus.sourceHashes).map(([f,h])=>[f,sourceHash(f,h)]));
  const summary=read(path.join(dir,`writer-combination-${name}`,'summary.json'));
  assert.equal(summary.source,source);assert.equal(summary.tree,tree);assert.equal(summary.route,route);assert.equal(summary.browserOnly,true);assert.equal(summary.passed,true);assert.equal(summary.buildReceiptSha256,sha(fs.readFileSync(receiptPath)));assert.equal(summary.issues.length,4);
  for(const item of summary.issues){assert.equal(item.passed,true);assert.equal(item.exitCode,0);assert.equal(item.signal,null);assert.equal(item.reportSha256,sha(fs.readFileSync(path.join(dir,`writer-combination-${name}-${item.issue}`,'report.json'))));}
  cases+=focus.cases.length;issues+=summary.issues.length;
  row.routes.push({route,browser:focus.browser,tabHistoryCases:focus.cases.length,writerIssueRuns:summary.issues.map(i=>i.issue),receiptSHA256:sha(fs.readFileSync(receiptPath)),recordedBuildMembers:Object.keys(receipt.files).length,sourceBindings});
 }
 result.platforms.push(row);
}
result.tabHistoryCaseCount=cases;result.assignedWriterIssueRunCount=issues;
fs.writeFileSync(path.join(root,'browser497-evidence-audit.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({tabHistoryCases:cases,assignedWriterIssueRuns:issues,routes:['/','/office/'],hosts:result.platforms.map(r=>r.os),status:'PASS_BOUNDED_RETAINED_REPORT_BINDINGS'}));
