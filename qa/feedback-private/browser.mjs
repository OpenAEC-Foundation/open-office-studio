// Single real shell per process; all non-local requests intercepted/blocked.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createServer } from 'vite';
import { chromium } from 'playwright';
const key = process.argv[2] || 'office', language = process.argv[3] || 'en';
const products = { office: 'Open Office Studio', writer: 'Open Writer Studio', spreadsheet: 'Open Spreadsheet Studio', presentation: 'Open Presentation Studio', email: 'Open Email Studio', notition: 'Open Notition Studio', database: 'Open Database Studio' };
assert(products[key]); assert(['en','nl'].includes(language));
const out = resolve(`.local/feedback-private-${key}-${language}`); await fs.mkdir(out, { recursive: true });
const report = { source: execFileSync('git', ['rev-parse','HEAD'], { encoding:'utf8' }).trim(), harnessSha256:createHash('sha256').update(await fs.readFile(new URL(import.meta.url))).digest('hex'), started:new Date().toISOString(), key, language, platform:process.platform, cases:[], unexpectedExternal:[], requests:[], errors:[], cleanup:false };
const endpoint = 'https://open-feedback-studio.pages.dev/api/private-feedback';
let server, browser, mode = 'success';
const pass = name => { report.cases.push(name); console.log('PASS', key, language, name); };
try {
  process.env.VITE_STUDIO_VARIANT = key;
  server = await createServer({ configFile:resolve(key === 'database' ? 'apps/database-studio/vite.config.ts' : 'vite.config.ts'), define:{'import.meta.env.VITE_STUDIO_VARIANT':JSON.stringify(key)}, optimizeDeps:{entries:['index.html'],holdUntilCrawlEnd:false}, cacheDir:resolve(out,'vite'), server:{host:'127.0.0.1',port:0,strictPort:false,fs:{allow:[process.cwd(),await fs.realpath('node_modules')]}} });
  await server.listen();
  // Qualify the test server before the unchanged 20s UI checks. Default Vite
  // scans every HTML fixture; this shell test has one actual entry point.
  const prepStart=Date.now();let prepTimer;
  try{await Promise.race([server.environments.client.depsOptimizer?.scanProcessing,new Promise((_,reject)=>{prepTimer=setTimeout(()=>reject(Error('Vite dependency scan exceeded60s preflight')),60000);})]);}
  finally{clearTimeout(prepTimer);}
  report.preflight={entry:'index.html',dependencyScanComplete:true,elapsedMs:Date.now()-prepStart,uiTimeoutMs:20000};
  browser = await chromium.launch({headless:true});
  const context = await browser.newContext({viewport:language === 'nl' ? {width:800,height:600} : {width:1280,height:900}, serviceWorkers:'block'});
  await context.addInitScript(language => localStorage.setItem('openaec-office-instellingen',JSON.stringify({taal:language,thema:'light'})),language);
  const page = await context.newPage(); page.setDefaultTimeout(20000);
  const loaded = []; page.on('request',request=>loaded.push(request.url())); page.on('pageerror',error=>report.errors.push(String(error)));
  await context.route('**/*',async route=>{
    const url = route.request().url();
    if (/^http:\/\/127\.0\.0\.1:\d+\//.test(url)) return route.continue();
    if (url !== endpoint) { report.unexpectedExternal.push(url); return route.abort('blockedbyclient'); }
    const request = route.request(); report.requests.push({url,method:request.method(),body:request.postDataJSON()});
    if(mode === 'network')return route.abort('failed');
    if(mode === 'slow')await new Promise(resolve=>setTimeout(resolve,600));
    const status=mode==='limited'?429:mode==='validation'?400:mode==='duplicate'?409:200;
    const body=status>=400?{error:'Mock rejection'}:mode==='publicReceipt'?{success:true,githubIssueUrl:'https://github.com/OpenAEC-Foundation/open-office-studio/issues/123'}:{success:true,visibility:'private',githubIssueUrl:null,imageKeys:null};
    return route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)}).catch(()=>{});
  });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`,{waitUntil:'domcontentloaded'});
  const en=language==='en', title=en?'Send feedback':'Feedback verzenden';
  const trigger=page.getByRole('button',{name:title,exact:true}); await trigger.click();
  const dialog=page.getByRole('dialog',{name:title}); await dialog.waitFor();
  const titleInput=dialog.getByLabel(en?'Title':'Titel',{exact:true}), description=dialog.getByLabel(en?'Description':'Beschrijving',{exact:true});
  const send=dialog.getByRole('button',{name:title,exact:true});
  assert.equal(await titleInput.evaluate(node=>node===document.activeElement),true);
  assert((await dialog.innerText()).includes(products[key]));
  assert((await dialog.innerText()).includes(en?'private review inbox':'besloten reviewinbox'));
  assert.equal(await dialog.locator('input[type=file]').count(),0); assert.equal(await dialog.getByRole('link').count(),0);
  assert.equal(await dialog.getByLabel(en?'Name (optional)':'Naam (optioneel)',{exact:true}).inputValue(),'');
  assert.equal(await send.isEnabled(),false);
  for(let n=0;n<12;n++){await page.keyboard.press('Tab'); assert.equal(await page.evaluate(()=>!!document.activeElement?.closest('[role=dialog]')),true);}
  await page.keyboard.press('Shift+Tab'); assert.equal(await page.evaluate(()=>!!document.activeElement?.closest('[role=dialog]')),true);
  await page.keyboard.press('Escape'); await dialog.waitFor({state:'hidden'});
  assert.equal(await trigger.evaluate(node=>node===document.activeElement),true); assert.equal(report.requests.length,0);
  pass('private notice; no attachment or GitHub controls; autofocus/Tab/Escape restore; cancel sends nothing');
  await page.keyboard.press('Enter'); await dialog.waitFor();
  await titleInput.fill('Synthetic private review check'); await description.fill('Intercepted local test only; no real submission.');
  const fill=async()=>{await titleInput.fill('Synthetic private review check');await description.fill('Intercepted local test only; no real submission.');};
  if(language==='nl'){
    const email=dialog.getByLabel('E-mail (optioneel)',{exact:true}); await email.fill('ongeldig'); assert.equal(await send.isEnabled(),false); await email.fill('');
    assert.equal(await send.isEnabled(),true); const footer=await dialog.locator('.oa-modal-voet').boundingBox(); assert(footer.y+footer.height<=600);
    await page.screenshot({path:resolve(out,'private-dutch-800x600.png'),fullPage:true});
    await dialog.getByRole('button',{name:'Annuleren',exact:true}).click(); assert.equal(report.requests.length,0);
    pass('Dutch privacy copy/contact validation and 800x600 footer; no submission');
  }else{
    if(key==='office'){
      await page.screenshot({path:resolve(out,'private-light.png'),fullPage:true});
      await dialog.getByRole('button',{name:'Cancel',exact:true}).click(); await page.locator('.office-themaknop').click(); await trigger.click();
      assert.equal(await page.locator('.oa-modal-overlay').getAttribute('data-thema'),'forge'); assert.equal(await titleInput.inputValue(),'Synthetic private review check');
      await page.screenshot({path:resolve(out,'private-forge.png'),fullPage:true}); pass('cancel retains draft; Forge dialog');
      mode='limited';await send.click();await dialog.getByRole('alert').filter({hasText:'Too many messages'}).waitFor();
      mode='validation';await send.click();await dialog.getByRole('alert').filter({hasText:'Check the title'}).waitFor();
      mode='slow';await titleInput.click();await page.keyboard.press('Enter');await page.keyboard.press('Enter');await dialog.getByRole('status').waitFor();
      assert.equal(report.requests.length,3); assert((await dialog.getByRole('status').innerText()).includes('private review inbox'));
      assert.equal(await dialog.getByRole('link').count(),0);await page.screenshot({path:resolve(out,'private-received.png'),fullPage:true});
      pass('400/429 draft and explicit retry; repeated Enter sends once; private receipt has no GitHub link');
      await dialog.getByRole('button',{name:'New feedback'}).click();await fill();mode='duplicate';await send.click();await dialog.getByRole('status').waitFor();
      const duplicate=await dialog.getByRole('status').innerText();assert(duplicate.includes('already received'));assert(!duplicate.includes('private review inbox'));assert.equal(await dialog.getByRole('link').count(),0);
      pass('409 duplicate does not claim fresh private persistence or offer an old issue URL');
      for(const bad of ['publicReceipt','network']){
        await dialog.getByRole('button',{name:'New feedback'}).click();await fill();mode=bad;await send.click();await dialog.getByRole('alert').filter({hasText:'No receipt was confirmed'}).waitFor();
        assert.equal(await send.isEnabled(),false);assert.equal(await dialog.getByRole('link').count(),0);
        await page.keyboard.press('Escape');await trigger.click();await dialog.getByRole('alert').filter({hasText:'No receipt was confirmed'}).waitFor();assert.equal(await send.isEnabled(),false);
        pass(`${bad}: uncertain draft retained across close/reopen; no retry or public fallback`);
      }
      await dialog.getByRole('button',{name:'New feedback'}).click();await fill();const count=report.requests.length;await context.setOffline(true);await send.click();
      await dialog.getByRole('alert').filter({hasText:'You are offline'}).waitFor();assert.equal(report.requests.length,count);assert.equal(await dialog.getByRole('link').count(),0);await context.setOffline(false);
      mode='slow';await send.click();await dialog.getByRole('button',{name:'Cancel',exact:true}).click();await trigger.click();await dialog.getByRole('alert').filter({hasText:'No receipt was confirmed'}).waitFor();assert.equal(await send.isEnabled(),false);
      pass('offline prevents POST and has no public fallback; in-flight cancellation preserves uncertain state');
    }else{
      if(key==='database')await page.screenshot({path:resolve(out,'private-database.png'),fullPage:true});
      await send.click();await dialog.getByRole('status').waitFor();assert((await dialog.getByRole('status').innerText()).includes('private review inbox'));assert.equal(await dialog.getByRole('link').count(),0);
    }
    for(const request of report.requests){
      assert.equal(request.url,endpoint);assert.equal(request.method,'POST');assert.equal(request.body.app,'open-office-studio');assert.equal(request.body.appVersion,'2026.48.2');
      assert(request.body.message.includes(`Product: ${products[key]}`));assert(request.body.message.includes('Windows · browser'));
      assert.deepEqual(Object.keys(request.body).sort(),['app','appVersion','category','message','website']);
    }
    assert(report.requests.length>0);pass('only private JSON endpoint and explicit allowlisted fields; correct product/version/platform');
  }
  if(key==='database'){assert(!loaded.some(url=>url.includes('/src/OfficeStudio.tsx')));pass('independent Database shell does not load full Suite');}
  assert.equal(report.errors.length,0);assert.equal(report.unexpectedExternal.length,0);report.passed=true;
}catch(error){report.passed=false;report.failure=String(error.stack||error);process.exitCode=1;}
finally{await browser?.close();await server?.close();report.cleanup=true;report.finished=new Date().toISOString();await fs.writeFile(resolve(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({key,language,passed:report.passed,cases:report.cases.length,failure:report.failure,cleanup:report.cleanup}));}
