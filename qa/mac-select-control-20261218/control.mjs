/** Import-only synthetic control. Parent owns browser/launch and the original clock. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

export function qualify({ output, budget, allocation }, now = Date.now(), platform = process.platform) {
  assert.equal(allocation?.authorized, true, 'DISABLED');
  assert.equal(allocation.scope, 'mac-select-synthetic-control');
  assert.equal(platform, 'darwin'); assert.equal(allocation.platform, platform);
  assert.equal(resolve(output), resolve(allocation.output));
  assert.match(allocation.manifestSHA256 ?? '', /^[a-f0-9]{64}$/);
  assert.equal(typeof budget?.check, 'function');
  assert.ok(Number.isFinite(budget.workDeadlineMs) && Number.isFinite(budget.cleanupDeadlineMs));
  assert.ok(now < budget.workDeadlineMs && budget.workDeadlineMs < budget.cleanupDeadlineMs);
  assert.ok(budget.cleanupDeadlineMs - now <= 600000);
  assert.equal(Date.parse(allocation.stopAtUTC), budget.cleanupDeadlineMs);
  assert.ok(!budget.signal?.aborted); budget.check();
}
export async function bounded(action, deadline, check) {
  check(); const left = deadline - Date.now(); assert.ok(left > 0, 'Original deadline');
  let timer;
  try { return await Promise.race([Promise.resolve().then(() => { check();
    assert.ok(Date.now() < deadline, 'Original deadline'); return action(); }),
  new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Original deadline')), left); })]); }
  finally { clearTimeout(timer); }
}

/** Fixed public Chromium packets, no private driver modification or DOM dispatch. */
export function neutralPackets() {
  return [{ type: 'rawKeyDown', modifiers: 0, windowsVirtualKeyCode: 38, code: 'ArrowUp', key: 'ArrowUp',
    text: '', unmodifiedText: '', autoRepeat: false, location: 0, isKeypad: false, commands: [] },
  { type: 'keyUp', modifiers: 0, key: 'ArrowUp', windowsVirtualKeyCode: 38, code: 'ArrowUp', location: 0 }];
}
export async function sendNeutralPair(session, ledger, work) {
  assert.ok([0,2].includes(ledger.length), 'Exactly two fixed pairs maximum');
  for (const params of neutralPackets()) {
    const row = { method: 'Input.dispatchKeyEvent', params, attemptedAt: Date.now(), resolved: false };
    ledger.push(row);
    await work(() => session.send(row.method, params)); row.resolved = true;
  }
}

/** Tracks late resource creation, without acquiring new resources during cleanup. */
export class Owned {
  constructor(budget, check) { this.budget = budget; this.check = check; this.pending = []; this.rows = []; this.closing = false; }
  create(kind, action) {
    assert.equal(this.closing, false); this.check();
    const token = { kind, settled: false };
    token.promise = Promise.resolve().then(() => { assert.equal(this.closing,false); this.check(); return action(); }).then(value => {
      token.settled = true; token.row = { kind, value, closed: false }; this.rows.push(token.row); return value;
    }, error => { token.settled = true; token.rejected = String(error); throw error; });
    token.promise.catch(() => {}); this.pending.push(token); return token.promise;
  }
  async close(row, deadline, check) {
    if (row.closed) return;
    assert.ok(!row.closeAttempted, 'No repeated close after unknown close failure'); row.closeAttempted=true;
    await bounded(() => row.kind === 'session' ? row.value.detach() : row.value.close(), deadline, check);
    row.closed = true;
  }
  async cleanup() {
    this.closing = true; const errors = [], deadline = this.budget.cleanupDeadlineMs;
    const drain = async () => { for (const row of [...this.rows].reverse()) if (!row.closed && !row.closeAttempted) {
      try { await this.close(row, deadline, () => {}); } catch (e) { errors.push(String(e)); }
    } };
    await drain(); // Close known resources before waiting on any unresolved creation.
    for (const token of this.pending) if (!token.settled) {
      try { await bounded(() => token.promise, deadline, () => {}); }
      catch (e) { errors.push('creation unresolved/rejected: ' + String(e)); }
      await drain();
    }
    await drain();
    return { closed: this.pending.every(t => t.settled) && this.rows.every(r => r.closed) && errors.length === 0,
      resources: this.rows.map(r => ({ kind: r.kind, closed: r.closed })),
      unresolved: this.pending.filter(t => !t.settled).map(t => t.kind), errors };
  }
}

/** Qualified before importing the actual public module; identity is checked against browser.browserType(). */
export async function verifyToolBytes(coreRoot, lockPath, pins) {
  coreRoot = await realpath(coreRoot);
  const hashes = {};
  for (const [file, digest] of Object.entries(pins.playwrightCore)) {
    const bytes = await readFile(join(coreRoot, file)); hashes[file] = sha(bytes); assert.equal(hashes[file], digest, file);
  }
  const lockSHA256=sha(await readFile(lockPath)); assert.equal(lockSHA256, pins.lockSHA256, 'Actual QA lock');
  return { coreRoot, version: JSON.parse(await readFile(join(coreRoot, 'package.json'), 'utf8')).version, lockSHA256, hashes };
}

export async function finish(owned, report, journal, primary) {
  try { report.cleanup=await owned.cleanup(); } catch(e) {report.cleanup={closed:false,errors:[String(e)]};}
  report.status=primary?'FAIL':report.cleanup.closed?'PASS_SYNTHETIC_MAC_SELECT_CONTROL_ONLY':'FAIL_CLEANUP';
  report.finishedAtUTC=new Date().toISOString();
  try {await journal();} catch(e) {report.evidenceError=String(e); report.status='FAIL_EVIDENCE'; if(!primary)primary=e;}
  if(primary)throw primary;
  assert.equal(report.cleanup.closed,true); return report;
}

export async function retainFailure(page,row,budget,journal) {
  const deadline=Math.min(budget.workDeadlineMs,Date.now()+750), receipt={status:'UNAVAILABLE'}; row.failure=receipt;
  const check=()=>{budget.check();assert.ok(!budget.signal?.aborted && Date.now()<budget.workDeadlineMs);};
  try { receipt.raw=await bounded(()=>page.evaluate(()=>({state:window.__macSelectControl?.read()??null,
    url:location.href,html:document.documentElement.outerHTML.slice(0,65536)})),deadline,check);
    receipt.status=receipt.raw.state?'RECORDED':'UNAVAILABLE';
  } catch(e) {receipt.error=String(e).slice(0,512);}
  try {await bounded(journal,deadline,check);} catch(e) {receipt.journalError=String(e).slice(0,512);}
}

/** Runs only on the synthetic about:blank fixture. Passive, capped, no preventDefault/focus/setters. */
export function observeControl() {
  const field = document.querySelector('#locale'), root = document.querySelector('#mac-select-control');
  const events = [], errors = []; let dropped = 0;
  const snap = () => ({ value: String(field.value).slice(0,32), focus: document.activeElement === field, connected: field.isConnected,
    documentFocus: document.hasFocus(), url: location.href });
  for (const type of ['pointerdown', 'click', 'keydown', 'keyup', 'input', 'change', 'submit'])
    window.addEventListener(type, e => {
      if (events.length >= 96) { dropped++; return; }
      try { events.push({ type, trusted: e.isTrusted, target: e.target === field ? 'SELECT' : e.target?.tagName,
        ownTarget: e.target === field, targetConnected: e.target?.isConnected === true,
        targetFocused: document.activeElement === e.target,
        key: String(e.key ?? '').slice(0, 32), code: String(e.code ?? '').slice(0, 32),
        ctrl: !!e.ctrlKey, meta: !!e.metaKey, alt: !!e.altKey, shift: !!e.shiftKey,
        x: e.clientX, y: e.clientY, ...snap() }); }
      catch (e) { if (errors.length < 8) errors.push(String(e).slice(0, 512)); }
    }, { capture: true, passive: true });
  window.__macSelectControl = { read() { const html=document.documentElement.outerHTML; return { ...snap(), events: events.slice(), dropped, errors: errors.slice(),
    fieldCount: document.querySelectorAll('#locale').length, formCount: document.forms.length,
    scripts: document.scripts.length, root: root?.isConnected, html: html.slice(0,65536), htmlTruncated:html.length>65536,
    platform: String(navigator.platform).slice(0,256), userAgent:String(navigator.userAgent).slice(0,512),
    optionCount:field.options.length,
    options: [...field.options].slice(0,16).map(o => ({ value:String(o.value).slice(0,32), label:String(o.textContent).slice(0,96) })) }; } };
}

export function requireState(s, options) {
  assert.equal(s.url, 'about:blank'); assert.equal(s.scripts, 0); assert.equal(s.formCount, 1);
  assert.equal(s.fieldCount, 1); assert.equal(s.root, true); assert.equal(s.connected, true);
  assert.equal(s.htmlTruncated,false); assert.equal(s.optionCount,options.length);
  assert.equal(s.dropped, 0); assert.deepEqual(s.errors, []); assert.deepEqual(s.options, options);
  assert.ok(/Mac/.test(s.platform)); assert.ok(s.documentFocus);
  assert.equal(s.events.some(e => e.type === 'submit'), false, 'No Enter or form submission allowed');
}
export function requireBaseline(s) {
  assert.equal(s.value, 'en-US'); assert.equal(s.focus, true);
  const keys = s.events.filter(e => e.type === 'keydown' || e.type === 'keyup');
  assert.deepEqual(keys.map(e => e.type), ['keydown','keyup','keydown','keyup']);
  assert.ok(keys.every(e => e.key === 'ArrowUp' && e.code === 'ArrowUp' && e.value === 'en-US' &&
    e.trusted && e.target === 'SELECT' && e.ownTarget && e.targetConnected && e.targetFocused &&
    e.focus && e.connected && e.documentFocus && e.url === 'about:blank' &&
    !e.ctrl && !e.meta && !e.alt && !e.shift));
  assert.equal(s.events.some(e => e.type === 'input' || e.type === 'change'), false);
}
export function requireCommit(s, wanted, previous, eventStart) {
  assert.equal(s.value, wanted); assert.equal(s.focus, true);
  assert.ok(Number.isInteger(eventStart) && eventStart >= 0 && eventStart <= s.events.length);
  const events = s.events.slice(eventStart);
  assert.deepEqual(events.map(e => e.type), ['keydown','input','change','keyup'], 'Different event order is inconclusive');
  assert.deepEqual([events[0].key,events[0].code,events[3].key,events[3].code],
    ['ArrowUp','ArrowUp','ArrowUp','ArrowUp']);
  assert.equal(events[0].value,previous,'Keydown must precede the value change');
  assert.ok(events.slice(1).every(e => e.value === wanted),'Only the intended committed value after keydown');
  assert.ok(events.every(e => e.trusted && e.target === 'SELECT' && e.ownTarget && e.targetConnected && e.targetFocused &&
    e.focus && e.connected && e.documentFocus && e.url === 'about:blank' &&
    !e.ctrl && !e.meta && !e.alt && !e.shift));
  assert.notEqual(wanted, previous);
}

/** Same stable-center physical SELECT pointer pattern as Q4, scoped honestly to the synthetic form. */
export async function physicalPointer(page, work, ledger, journal) {
  const point = () => {
    const fields = document.querySelectorAll('#mac-select-control form label > select#locale'), e = fields[0];
    if (!e) return null;
    const r = e.getBoundingClientRect(), s = getComputedStyle(e), x = r.x+r.width/2, y = r.y+r.height/2;
    return { unique: fields.length === 1, connected: e.isConnected, enabled: !e.disabled,
      visible: r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0,
      topmost: document.elementFromPoint(x,y) === e, viewport: x>0 && y>0 && x<innerWidth && y<innerHeight,
      rect: [r.x,r.y,r.width,r.height], x,y };
  };
  function accept(p) { assert.ok(p && p.unique && p.connected && p.enabled && p.visible && p.topmost && p.viewport);
    assert.ok(p.rect.every(Number.isFinite)); return p; }
  const a = accept(await work(() => page.evaluate(point)));
  await work(() => page.waitForTimeout(100));
  const b = accept(await work(() => page.evaluate(point))); assert.deepEqual(a.rect,b.rect);
  ledger.pointer = b; await journal();
  await work(() => page.mouse.click(b.x,b.y));
}

export async function runMacSelectControl({ browser, output, budget, allocation }) {
  qualify({ output, budget, allocation });
  const alive=()=>{budget.check();assert.ok(!budget.signal?.aborted && Date.now()<budget.workDeadlineMs);};
  await bounded(()=>mkdir(output,{recursive:false}),budget.workDeadlineMs,alive);
  const report = { status: 'FAIL_OR_INCOMPLETE', scope: 'SYNTHETIC_ONLY_NO_APP', contexts: [],
    network: [], webSockets: [], networkAttempts:0, wsAttempts:0,
    noAppLoaded: 'PENDING_QUALIFICATION', originalMacFailures: 'PRESERVED' };
  let cleanupMode=false;
  const journal = () => bounded(()=>writeFile(join(output,'report.json'),JSON.stringify(report,null,2)),
    cleanupMode?budget.cleanupDeadlineMs:budget.workDeadlineMs,cleanupMode?()=>{}:alive);
  await journal();
  const check = () => { budget.check(); assert.ok(!budget.signal?.aborted && Date.now()<budget.workDeadlineMs);
    assert.deepEqual(report.network,[]); assert.deepEqual(report.webSockets,[]); assert.equal(report.pageError,undefined); };
  const work = fn => bounded(fn,budget.workDeadlineMs,check), owned = new Owned(budget,check);
  let primary, active;
  try {
    const manifestBytes = await work(() => readFile(join(HERE,'files.json')));
    assert.equal(sha(manifestBytes), allocation.manifestSHA256);
    const inventory = JSON.parse(manifestBytes);
    for (const [f,d] of Object.entries(inventory)) assert.equal(sha(await work(() => readFile(join(HERE,f)))),d,f);
    const pins = JSON.parse(await work(()=>readFile(join(HERE,'pins.json'),'utf8')));
    report.source = pins.app;
    for (const [file,d] of Object.entries(pins.appFiles)) {
      const bytes = await work(() => execFileSync('git',['show',pins.app+':'+file],{ cwd: allocation.repositoryRoot,
        timeout: Math.max(1,Math.min(5000,budget.workDeadlineMs-Date.now())),maxBuffer:1024*1024 }));
      assert.equal(sha(bytes),d,file);
    }
    report.tooling = await work(() => verifyToolBytes(allocation.playwrightCoreRoot,allocation.lockPath,pins));
    const tools = await work(() => import(pathToFileURL(join(report.tooling.coreRoot,'index.mjs')).href));
    assert.equal(browser.browserType(),tools.chromium,'Actual browser must belong to qualified loaded module');
    assert.equal(browser.browserType().name(),'chromium'); assert.equal(browser.isConnected(),true);
    report.browserVersion = browser.version(); report.nodePlatform = process.platform;
    const html = await work(()=>readFile(join(HERE,'fixture.html'),'utf8')); report.fixtureSHA256 = sha(Buffer.from(html));
    let previousContext;
    for (const arm of ['A','B']) {
      const row = { arm, status: 'INCOMPLETE', packets: [], observations: [] }; report.contexts.push(row); await journal();
      const ctx = await work(() => owned.create('context',() => browser.newContext({ locale:'en-US',
        serviceWorkers:'block',viewport:{width:1440,height:1000} })));
      assert.notEqual(ctx,previousContext,'Fresh independent control contexts'); previousContext=ctx;
      ctx.setDefaultTimeout(Math.max(1,Math.min(8000,budget.workDeadlineMs-Date.now())));
      assert.equal(typeof ctx.routeWebSocket,'function');
      await work(() => ctx.routeWebSocket('**/*',async ws => { report.wsAttempts++; if(report.webSockets.length<16)report.webSockets.push(ws.url().slice(0,512)); await ws.close(); }));
      await work(() => ctx.route('**/*',route => { report.networkAttempts++; if(report.network.length<16)report.network.push(route.request().url().slice(0,512)); return route.abort(); }));
      const page = await work(() => ctx.newPage()); page.on('pageerror',e => {report.pageError=String(e);});
      active={page,row};
      assert.equal(page.url(),'about:blank');
      await work(() => page.setContent(html)); // Synthetic fixture ONLY, no app origin or app model.
      await work(() => page.evaluate(observeControl));
      async function read(label) { const state = await work(() => page.evaluate(() => window.__macSelectControl.read()));
        row.observations.push({label,state}); await journal(); requireState(state,pins.options);
        assert.equal(state.html,html.slice(html.indexOf('<html')).trim(),'Exact synthetic body, no app markup');
        assert.equal(ctx.pages().length,1); return state; }
      const initial = await read('initial'); assert.equal(initial.value,'en-US');
      await physicalPointer(page,work,row,journal);
      let state = await read('focused');
      assert.equal(state.focus,true); assert.equal(state.value,'en-US');
      assert.ok(state.events.some(e => e.type==='pointerdown' && e.trusted && e.target==='SELECT' &&
        Math.abs(e.x-row.pointer.x)<=1 && Math.abs(e.y-row.pointer.y)<=1));
      if (arm==='A') {
        for (const key of ['ArrowUp','ArrowUp']) await work(() => page.keyboard.press(key));
        state = await read('after-two-normal-arrows'); requireBaseline(state);
        row.status='BASELINE_NONCOMMIT_REPRODUCED';
      } else {
        const session = await work(() => owned.create('session',() => ctx.newCDPSession(page)));
        row.target = await work(() => session.send('Target.getTargetInfo'));
        assert.equal(row.target.targetInfo.type,'page'); assert.equal(row.target.targetInfo.url,'about:blank'); await journal();
        let previous='en-US';
        for (const wanted of ['en-GB','nl-NL']) {
          const eventStart=state.events.length;
          await sendNeutralPair(session,row.packets,work);
          state=await read('neutral-arrow-'+wanted); requireCommit(state,wanted,previous,eventStart); previous=wanted;
        }
        row.status='NEUTRAL_CDP_SELECT_COMMIT_QUALIFIED_CONTROL_ONLY';
        await owned.close(owned.rows.find(r=>r.value===session),budget.workDeadlineMs,check);
      }
      await owned.close(owned.rows.find(r=>r.value===ctx),budget.workDeadlineMs,check); row.closed=true; await journal();
    }
    for (const [f,d] of Object.entries(inventory)) assert.equal(sha(await work(()=>readFile(join(HERE,f)))),d,f);
    assert.deepEqual(await work(()=>verifyToolBytes(allocation.playwrightCoreRoot,allocation.lockPath,pins)),report.tooling);
    report.noAppLoaded=true;
  } catch (e) { primary=e; report.error=String(e.stack??e);
    if(active && !active.row.closed) await retainFailure(active.page,active.row,budget,journal).catch(error=>{
      report.failureObservationError=String(error).slice(0,512);
    });
  }
  cleanupMode=true;
  return finish(owned,report,journal,primary);
}
