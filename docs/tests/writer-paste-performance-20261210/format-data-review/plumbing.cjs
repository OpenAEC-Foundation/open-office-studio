// Execute only three exact source string-transform functions, no SDK/app load.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {createRequire}=require('node:module');
const root=process.cwd(),sdkRoot='C:/Users/alper/.codex/worktrees/writer-perf-integration-20261210/open-office-studio';
const req=createRequire(path.join(sdkRoot,'package.json')),ts=req('typescript');
const source=cp.execFileSync('git',['show','06463900c679f0c2780006999f639f19dbdde215:scripts/tekstengine-compatibiliteit.ts'],{encoding:'utf8'});
const names=['herstelCelBreedteBron','herstelNootverwijzingOpmaak','herstelVormOpslag'];
const ast=ts.createSourceFile('actual.ts',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
const selected=ast.statements.filter(n=>ts.isFunctionDeclaration(n)&&names.includes(n.name?.text));assert.equal(selected.length,3);
const out=ts.transpileModule(selected.map(n=>n.getText(ast)).join('\n'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const m={exports:{}};vm.runInThisContext(`(function(exports){${out}\n})`)(m.exports);
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const report=[];
for(const [file,fn] of [['chunk-N5NWITJ6.mjs',names[0]],['chunk-HAZBP3QT.mjs',names[1]],['chunk-VJFO26DF.mjs',names[2]]]){
 const original=fs.readFileSync(path.join(sdkRoot,'node_modules/@betteroffice/docx/dist',file));
 let result=m.exports[fn](original.toString());
 if(fn===names[2]) result=result.replace('openaec-tekst-vormopslag','file:///home/runner/work/open-office-studio/open-office-studio/src/tekst/vormen/opslag.ts');
 report.push({naam:file,oorspronkelijkSha256:sha(original),sha256:sha(result)});
}
process.stdout.write(JSON.stringify({sourceSha256:sha(source),aansluiting:report,sdkExecution:false},null,2)+'\n');
