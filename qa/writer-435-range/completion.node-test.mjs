import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { installCompletionObserver } from "./completion.mjs";

function ownedPage() {
  let ready, deliver;
  const window = {}, document = {
    documentElement: {},
    addEventListener(name, callback) { assert.equal(name, "DOMContentLoaded"); ready = callback; },
    querySelector() { return null; }, // Button has already been removed at delivery time.
  };
  const MutationObserver = class {
    constructor(callback) { deliver = callback; }
    observe(target, options) { assert.equal(target, document.documentElement); assert(options.childList && options.subtree); }
  };
  vm.runInNewContext(`(${installCompletionObserver.toString()})()`, {
    window, document, MutationObserver, performance: { now: () => 123 }, Date,
  });
  ready();
  return { window, deliver };
}

test("actual observer records a button removed before mutation delivery", () => {
  const p = ownedPage();
  const detachedButton = { nodeType: 1, matches: s => s === ".tekst-plakopties-knop", querySelector: () => null };
  p.deliver([{ addedNodes: [detachedButton] }]);
  assert.equal(p.window.__writer435Completion.via, "addedNodes-record");
  assert.equal(p.window.__writer435Completion.observedAt, 123);
  assert.equal(p.window.__writer435Completion.timeMeaning, "observer delivery, not exact mount time");
});

test("actual observer also inspects a detached added subtree", () => {
  const p = ownedPage();
  p.deliver([{ addedNodes: [{ nodeType: 1, matches: () => false, querySelector: s => s === ".tekst-plakopties-knop" ? {} : null }] }]);
  assert.equal(p.window.__writer435Completion.via, "addedNodes-record");
});

test("unrelated/text additions do not qualify; first receipt remains unchanged", () => {
  const p = ownedPage();
  p.deliver([{ addedNodes: [{ nodeType: 3 }, { nodeType: 1, matches: () => false, querySelector: () => null }] }]);
  assert.equal(p.window.__writer435Completion, null);
  p.deliver([{ addedNodes: [{ nodeType: 1, matches: () => true }] }]);
  const first = p.window.__writer435Completion;
  p.deliver([]);
  assert.equal(p.window.__writer435Completion, first);
});
