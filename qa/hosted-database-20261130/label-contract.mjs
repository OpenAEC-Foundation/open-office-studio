/** Explicit root allocation: tiny about:blank React/Playwright contract only. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { descriptionField,descriptionSelector,checkpoint,installKeyObserver,retainFailureEvidence } from './diagnostics.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex'),repo=process.cwd(),source='fe4796f778524115e3769fcb88059b0588684d52';
const output=process.argv[2];assert(output&&path.resolve(output).startsWith(path.resolve(repo,'.local')+path.sep));await fs.mkdir(output,{recursive:false});
const request={syntheticDataOnly:true,output},report={status:'RUNNING',scope:'ABOUT_BLANK_LIBRARY_DOM_CONTRACT_ONLY_NOT_DB_OR_OFFICE',source,descriptionSelector,networkRequests:[],cases:[]};
const require=createRequire(path.join(repo,'package.json')),esbuild=createRequire(require.resolve('vite/package.json'))('esbuild'),{chromium}=require('playwright');
const sourceBytes=execFileSync('git',['show',source+':src/feedback/FeedbackKnop.tsx'],{cwd:repo}),sourceText=sourceBytes.toString('utf8');
const field=sourceText.match(/<label>\{t\("description"\)\}<textarea[^\n]+?<\/label>/g);assert.equal(field.length,1);assert(sourceText.includes('<form id={`${id}-form`} className="office-feedback-form"'));report.canonicalFeedbackSha256=hash(sourceBytes);report.exactFieldJsx=field[0];
const jsx=`import React,{useState} from 'react';import{createRoot}from'react-dom/client';function Fixture(){const[input,setInput]=useState({description:''});const[open,setOpen]=useState(true);const sending=false,id='synthetic',t=()=> 'Description',set=part=>setInput(p=>({...p,...part}));return <><button onClick={()=>setOpen(true)}>Reopen fixture</button>{open&&<section role="dialog" aria-label="Send feedback"><form className="office-feedback-form">${field[0]}<button type="button" onClick={()=>setOpen(false)}>Cancel fixture</button></form></section>}</>}createRoot(document.getElementById('root')).render(<Fixture/>);`;
const built=esbuild.buildSync({stdin:{contents:jsx,resolveDir:repo,sourcefile:'synthetic-feedback-label.jsx',loader:'jsx'},bundle:true,format:'iife',platform:'browser',write:false,minify:false,define:{'process.env.NODE_ENV':'"production"'}}).outputFiles[0].contents;
await fs.writeFile(path.join(output,'fixture.jsx'),jsx);await fs.writeFile(path.join(output,'fixture.bundle.js'),built);report.fixtureBundleSha256=hash(built);report.dependencies=Object.fromEntries(['react','react-dom','playwright'].map(p=>[p,require(p+'/package.json').version]));
let browser,page,context;
try{
  browser=await chromium.launch({headless:true});report.browserVersion=browser.version();const cdp=await browser.newBrowserCDPSession();report.browserPid=(await cdp.send('SystemInfo.getProcessInfo')).processInfo.find(p=>p.type==='browser').id;await cdp.detach();
  context=await browser.newContext({serviceWorkers:'block'});await context.route('**/*',route=>{report.networkRequests.push(route.request().url());return route.abort('blockedbyclient');});await context.addInitScript(installKeyObserver);page=await context.newPage();await page.goto('about:blank');await page.setContent('<div id="root"></div>');await page.addScriptTag({content:Buffer.from(built).toString('utf8')});
  const dialog=page.getByRole('dialog',{name:'Send feedback',exact:true});await dialog.waitFor();assert.equal(await dialog.getByLabel('Description',{exact:true}).count(),1);await checkpoint(page,request,report,'empty-controlled-textarea');report.cases.push({name:'empty exact label',passed:true});
  await dialog.getByLabel('Description',{exact:true}).fill('Synthetic cancelled draft; no submission.');await page.getByRole('button',{name:'Cancel fixture',exact:true}).click();assert.equal(await dialog.count(),0);await page.getByRole('button',{name:'Reopen fixture',exact:true}).click();await dialog.waitFor();
  const state=await checkpoint(page,request,report,'remounted-controlled-draft');assert.equal(state.legacyExactDescriptionCount,0,'Prove actual exact-label false negative after controlled remount');assert.equal(state.fixedDescriptionCount,1);const actual=await descriptionField(dialog);assert.equal(await actual.inputValue(),'Synthetic cancelled draft; no submission.');await actual.fill('New synthetic description');assert.equal(await actual.inputValue(),'New synthetic description');report.cases.push({name:'real controlled remount legacy false-negative and fixed selector',passed:true});
  const normal='<textarea rows="5" maxlength="5000"></textarea>';
  const variants={wrongLabel:'<label>Notes'+normal+'</label>',duplicate:'<label>Description'+normal+'</label><label>Description'+normal+'</label>',hidden:'<label>Description'+normal.replace('<textarea','<textarea hidden')+'</label>',disabled:'<label>Description'+normal.replace('<textarea','<textarea disabled')+'</label>',readonly:'<label>Description'+normal.replace('<textarea','<textarea readonly')+'</label>',wrongType:'<label>Description<input type="text"></label>'};
  for(const [name,markup] of Object.entries(variants)){
    const p=await context.newPage();await p.setContent('<section role="dialog" aria-label="Send feedback"><form class="office-feedback-form">'+markup+'</form></section>');const d=p.getByRole('dialog',{name:'Send feedback',exact:true});let rejected=false,reason;try{await descriptionField(d);}catch(error){rejected=true;reason=String(error);}assert(rejected,'Fixed selector contract must reject '+name);report.cases.push({name:'reject '+name,passed:true,reason});await p.close();
  }
  assert.deepEqual(report.networkRequests,[]);report.status='PASS_LIBRARY_DOM_MECHANISM_ONLY';
}catch(error){report.status='FAIL';report.failure=String(error.stack??error);process.exitCode=1;await retainFailureEvidence(page,request,report).catch(e=>{report.evidenceError=String(e);});}
finally{try{await browser?.close();report.browserCloseCompleted=true;}catch(error){report.browserCloseError=String(error);report.status='FAIL_CLEANUP';process.exitCode=1;}await fs.writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));}
