import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { unzipSync,zipSync,strFromU8,strToU8 } from 'fflate';
const out=process.env.OUT??'.local/issue399/browser';fs.mkdirSync(out,{recursive:true});
const url=process.env.BASE_URL??'http://127.0.0.1:1483/';
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),harnessSha256:sha(fs.readFileSync(new URL(import.meta.url))),platform:process.platform,route:'Suite browser /',native:false,records:[],browserPids:[],errors:[],passed:false};
let browser;
async function launch(){browser=await chromium.launch({headless:true});report.browser=await browser.version();const cdp=await browser.newBrowserCDPSession();const info=await cdp.send('SystemInfo.getProcessInfo');report.browserPids.push(info.processInfo.find(p=>p.type==='browser').id);await cdp.detach();}
async function open(file){
  const page=await browser.newPage({viewport:{width:1366,height:900}});page.on('pageerror',e=>report.errors.push(e.message));
  await page.addInitScript(()=>localStorage.setItem('openaec-office-instellingen',JSON.stringify({taal:'en',thema:'light'})));
  await page.goto(url);
  if(file)await page.locator('input[type=file]').first().setInputFiles(file);
  else await page.getByText('Blank presentation',{exact:true}).click();
  const canvas=page.getByTestId('pptx-slide-canvas');await canvas.waitFor({timeout:120000});
  await page.waitForTimeout(500);
  await canvas.dblclick({position:{x:210,y:170}});
  await page.keyboard.press('Home');await page.keyboard.press('End');
  return page;
}
async function replaceTitle(page,text){
  await page.keyboard.press('Home');await page.keyboard.press('Shift+End');await page.keyboard.type(text);
}
function textOf(bytes){
  const xml=strFromU8(unzipSync(bytes)['ppt/slides/slide1.xml']);
  const first=xml.match(/<p:sp(?:\s[^>]*)?>[\s\S]*?<\/p:sp>/)?.[0];assert(first,'first title shape');
  const texts=[...first.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)].map(m=>m[1].replaceAll('&amp;','&').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&quot;','"').replaceAll('&apos;',"'"));
  return {xml,text:texts.join('')};
}
async function save(page,name,expected){
  await page.keyboard.press('Control+Shift+s');const dialog=page.getByRole('dialog',{name:'Save as',exact:true});
  await dialog.getByLabel(/File name/i).fill(name);const next=page.waitForEvent('download');
  await dialog.getByRole('button',{name:'Save',exact:true}).click();const download=await next;
  const file=path.resolve(out,name+'.pptx');await download.saveAs(file);
  const bytes=fs.readFileSync(file),actual=textOf(bytes);fs.writeFileSync(path.resolve(out,name+'.xml'),actual.xml);
  report.records.push({name,expected,actual:actual.text,passed:actual.text===expected,bytes:bytes.length,sha256:sha(bytes)});
  fs.writeFileSync(path.join(out,'progress.json'),JSON.stringify(report,null,2));
  assert.equal(actual.text,expected,name);await dialog.waitFor({state:'hidden'});return {file,bytes,actual};
}
try{
  let page,pre;
  await launch();
  if(process.env.REUSE){
    const priorFile=path.resolve(process.env.REUSE,'report.json'),prior=JSON.parse(fs.readFileSync(priorFile));
    assert.equal(prior.source,report.source);assert.equal(prior.records.filter(r=>r.passed).length,21);
    report.reusedSuccessful={file:priorFile,sha256:sha(fs.readFileSync(priorFile)),records:prior.records.filter(r=>r.passed),previousOverallPassed:prior.passed};
    pre={file:path.resolve(process.env.REUSE,'preflight.pptx')};pre.bytes=fs.readFileSync(pre.file);
    assert.equal(sha(pre.bytes),prior.records.find(r=>r.name==='preflight').sha256);
  }else{
    page=await open();await replaceTitle(page,'Een mooi woord');
    pre=await save(page,'preflight','Een mooi woord');await browser.close();
    await launch();page=await open(pre.file);await page.keyboard.type('!');
    await save(page,'preflight-fresh-browser','Een mooi woord!');await page.close();
  }
  const cases=[
    ['word','Een mooi woord',[], 'Een mooi '],
    ['trailing-spaces','Een mooi woord  ',[],'Een mooi '],
    ['punctuation','woord!!!',[],'woord'],
    ['dutch','één café',[],'één '],
    ['combining','cafe\u0301',[],''],
    ['emoji','Hoi 👩‍👩‍👧‍👦',[],'Hoi '],
    ['middle','Een mooi woord',['ArrowLeft','ArrowLeft'],'Een mooi rd'],
    ['start','Een mooi woord',['Home'],'Een mooi woord'],
    ['selection','Een mooi woord',['Shift+ArrowLeft','Shift+ArrowLeft'],'Een mooi woo'],
  ];
  for(const [name,text,keys,expected] of process.env.REUSE?[]:cases){
    // Playwright's Unicode insertText fallback is not this canvas's key-input
    // route. Unicode deletion is tested from a real loaded PPTX fixture instead.
    const parts=unzipSync(pre.bytes),original=strFromU8(parts['ppt/slides/slide1.xml']);
    assert.equal(original.split('<a:t>Een mooi woord</a:t>').length,2);
    const escaped=text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    parts['ppt/slides/slide1.xml']=strToU8(original.replace('<a:t>Een mooi woord</a:t>',`<a:t xml:space="preserve">${escaped}</a:t>`));
    const fixture=path.resolve(out,name+'-source.pptx');fs.writeFileSync(fixture,zipSync(parts));
    assert.equal(textOf(fs.readFileSync(fixture)).text,text);
    page=await open(fixture);const before=await save(page,name+'-before',text);await page.close();page=await open(before.file);
    for(const key of keys)await page.keyboard.press(key);
    await page.keyboard.press('Control+Backspace');await save(page,name,expected);await page.close();
  }
  if(process.env.EXTRAS){
    const parts=unzipSync(pre.bytes),xml=strFromU8(parts['ppt/slides/slide1.xml']);
    const before=xml.match(/<a:p>[\s\S]*?<\/a:p>/)[0];
    const formatted='<a:p><a:r><a:rPr b="1"/><a:t xml:space="preserve">Een </a:t></a:r><a:r><a:rPr i="1"/><a:t xml:space="preserve">mooi </a:t></a:r><a:r><a:rPr b="1"/><a:t>woord</a:t></a:r></a:p>';
    parts['ppt/slides/slide1.xml']=strToU8(xml.replace(before,formatted));
    const formatFile=path.resolve(out,'formatted-source.pptx');fs.writeFileSync(formatFile,zipSync(parts));
    page=await open(formatFile);const beforeFormat=await save(page,'formatted-before','Een mooi woord');await page.close();
    page=await open(beforeFormat.file);await page.keyboard.press('Control+Backspace');const formattedAfter=await save(page,'formatted-after','Een mooi ');
    assert.match(formattedAfter.actual.xml,/<a:rPr[^>]*\bb="1"/);assert.match(formattedAfter.actual.xml,/<a:rPr[^>]*\bi="1"/);
    await page.screenshot({path:path.join(out,'formatted.png')});await page.close();
    parts['ppt/slides/slide1.xml']=strToU8(xml.replace('<a:t>Een mooi woord</a:t>','<a:t xml:space="preserve">Een mooi </a:t>'));
    const rapidFile=path.resolve(out,'rapid-source.pptx');fs.writeFileSync(rapidFile,zipSync(parts));
    page=await open(rapidFile);await save(page,'rapid-before','Een mooi ');await page.close();
    page=await open(rapidFile);await page.keyboard.type('nieuw woord');await page.keyboard.press('Control+Backspace');await page.keyboard.press('Control+Backspace');await page.keyboard.type('klaar');
    await save(page,'rapid-type-delete-delete-type','Een mooi klaar');await page.close();
    page=await open(pre.file);await page.keyboard.press('Backspace');await save(page,'ordinary-backspace','Een mooi woor');
  }else{
  page=await open(pre.file);await page.keyboard.press('Control+Backspace');await save(page,'history-deleted','Een mooi ');
  await page.getByTestId('pptx-slide-canvas').click({position:{x:20,y:20}});
  await page.keyboard.press('Control+z');await save(page,'history-undo','Een mooi woord');
  await page.getByTestId('pptx-slide-canvas').click({position:{x:20,y:20}});
  await page.keyboard.press('Control+y');const saved=await save(page,'history-redo','Een mooi ');
  await page.screenshot({path:path.join(out,'saved.png')});await browser.close();
  await launch();page=await open(saved.file);await page.keyboard.type('nieuw');
  await save(page,'fresh-browser-reopen-type','Een mooi nieuw');
  await page.screenshot({path:path.join(out,'fresh-reopen.png')});
  }
  assert.equal(new Set(report.browserPids).size,report.browserPids.length);
  assert.deepEqual(report.errors,[]);report.passed=true;
}catch(error){report.failure=String(error.stack??error);throw error;}
finally{await browser?.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));}
