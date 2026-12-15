// Pure fake DOM: execute the actual embedded passive JS, never a browser/app.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { performance } = require('node:perf_hooks');
const payload = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
const source = payload.source;
let actionCount = 0;
class Element {
  constructor(tag, attrs = {}, value = '') { this.tagName = tag; this.attrs = attrs; this._value = value;
    this.isConnected = true; this.disabled = false; this.readOnly = false; this.selectionStart = 0; this.selectionEnd = 0; }
  get value() { return this._value; }
  set value(_v) { actionCount++; throw Error('No DOM setter allowed'); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  matches(selector) { return selector === '.rekenblad-naamvak' && this === name; }
  getBoundingClientRect() { return {x:1,y:2,width:100,height:20}; }
  focus() { actionCount++; throw Error('No focus action allowed'); }
  select() { actionCount++; throw Error('No select action allowed'); }
}
const input = new Element('INPUT', {'data-testid':'xlsx-formula-input'}, 'Rasterproef');
const name = new Element('INPUT', {}, 'A1');
const cell = new Element('SPAN', {'aria-colindextext':'A','aria-rowindextext':'2','aria-selected':'true'});
const grid = new Element('DIV', {'data-testid':'xlsx-scroll'});
grid.querySelectorAll = () => [cell];
const pane = new Element('DIV'); pane.querySelectorAll = () => [grid];
const children = Array.from({length:40}, () => new Element('SPAN', {class:'synthetic-node'}));
pane.contains = e => [input,name,grid,cell,...children].includes(e);
const tab = new Element('BUTTON'); tab.textContent = 'Raster.xlsx';
const handlers = [];
const context = { performance, location:{href:'tauri://localhost'}, NodeFilter:{SHOW_ELEMENT:1},
  window:{addEventListener(type, fn, options) { assert.equal(options.capture, true); assert.equal(options.passive, true); handlers.push({type,fn}); }},
  document:{activeElement:input, readyState:'complete', hasFocus:() => true, scripts:[{src:'tauri://localhost/assets/exact.js'}],
    querySelector(selector) {
      if (selector === '.rekenblad-naamvak') return name;
      if (selector === '[data-testid=xlsx-formula-input]') return input;
      throw Error('Unexpected getter selector');
    },
    querySelectorAll(selector) {
      if (selector === '.office-tabpaneel:not([hidden])') return [pane];
      if (selector === '.rekenblad-naamvak') return [name];
      if (selector === '[data-testid=xlsx-formula-input]') return [input];
      if (selector === '.office-tab[aria-selected=true]') return [tab];
      throw Error('Unexpected selector: '+selector);
    },
    createTreeWalker() { let n = 0; return {nextNode:() => children[n++] ?? null}; }},
};
Object.defineProperty(context, 'api', {get() { throw Error('No SDK getter allowed'); }});
vm.createContext(context); vm.runInContext(source, context);
context.oosRasterInstall('owned');
const first = context.oosRasterSnapshot('before-enter', 'owned');
assert.equal(first.nameBox.value, 'A1'); assert.equal(first.selected[0], 'A2');
assert.equal(first.formula.focused, true); assert.equal(first.dom.length, 16); assert.equal(first.domClipped, true);
assert.throws(() => context.oosRasterInstall('wrong'), /already installed/);
assert.match(context.oosRasterSnapshot('stale','wrong').diagnosticError, /identity/);
for (let i=0;i<1000;i++) for (const {type,fn} of handlers) if(type==='keydown') fn({
  type, target:input, isTrusted:true, key:'Enter', code:'Enter', ctrlKey:false,metaKey:false,
  altKey:false,shiftKey:false,isComposing:false,
  preventDefault() { throw Error('Passive observer cannot prevent input'); },
});
const ledger = context.oosRasterSnapshot('after-enter', 'owned');
assert.ok(ledger.events.length <= 64); assert.ok(ledger.dropped >= 936);
assert.equal(ledger.events[0].trusted, true); assert.equal(ledger.events[0].focused, true);
const begin = performance.now(); let maximum = 0;
for (let i=0;i<200;i++) maximum = Math.max(maximum, JSON.stringify(context.oosRasterSnapshot('measure','owned')).length);
const wallMs = performance.now() - begin;
const q = context.window.__oosNativeRasterProof;
function execute(script, args = ['stage','stale-token']) {
  return vm.runInContext('(function(){' + script + '\n}).apply(null,' + JSON.stringify(args) + ')', context);
}
const fullBegin = performance.now();
for (let i=0;i<200;i++) assert.equal(execute(payload.read, ['measure','owned']).actual, 'A1');
const fullWrapperWallMs = performance.now() - fullBegin;
const measuredProbeCpuMs = q.probeMs;
q.probeMs = 0;
const rectangle = input.getBoundingClientRect;
input.getBoundingClientRect = () => { throw Error('DIAGNOSTIC_DOM_FAILURE'); };
assert.throws(() => context.oosRasterSnapshot('fault','owned'), /DIAGNOSTIC_DOM_FAILURE/);
assert.ok(q.probeMs > 0, 'Failed diagnostics also count against the CPU budget');
input.getBoundingClientRect = rectangle;
q.probeMs = 100;
assert.equal(context.oosRasterSnapshot('capped','owned').probeCapped, true);
q.eventMs = 10;
const priorDropped = q.dropped;
handlers.find(h => h.type === 'keydown').fn({type:'keydown'});
assert.equal(q.dropped, priorDropped + 1);
assert.equal(execute(payload.read).actual, 'A1', 'Original value survives diagnostic stale identity');
assert.throws(() => execute(payload.readThrows), /ORIGINAL_GETTER_FAILURE/);
assert.throws(() => execute(payload.focusThrows), /ORIGINAL_FOCUS_FAILURE/);
assert.equal(actionCount, 0);
assert.ok(maximum < 32768, 'Bounded transport receipt');
console.log(JSON.stringify({pass:true, probes:200, wallMs, fullWrapperCompiles:200,
  fullWrapperWallMs, fullWrapperSourceBytes:Buffer.byteLength(payload.read),
  probeCpuMsBeforeForcedCap:measuredProbeCpuMs,
  maxTransportJsonBytes:maximum, events:q.events.length, dropped:q.dropped, domNodes:first.dom.length,
  directUiOrSdkActions:actionCount, nativeOverhead:'NOTRUN; fake-DOM measurement only'}));
