// Pure observer and real adapter-source checks only. No browser/DOM setters.
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import ts from "typescript";
import { observeNavigator447, runNavigator447 } from "./consumer.mjs";

const sha = b => createHash("sha256").update(b).digest("hex");
const dom = () => {
  const document = { body: {} };
  const node = (props = {}) => ({
    isConnected: true, ownerDocument: document, tagName: "DIV",
    style: { display: "block", visibility: "visible" },
    getClientRects() { return this.rects ?? [{}]; },
    closest() { return this.hidden ? {} : null; },
    getAttribute(name) { return this.attrs?.[name] ?? null; },
    classList: { contains() { return false; } }, ...props,
  });
  const input = node({ tagName: "TEXTAREA", parentElement: document.body,
    readOnly: false, disabled: false, attrs: {
      "data-testid": "yrs-input", "data-yrs-story": "body", "aria-label": "Document input",
    } });
  const canvas = node(), tab = node({ textContent: "fixture.docx" });
  const label = node({ textContent: "NAV447 BRAVO" });
  const nav = node({ querySelectorAll: () => [label] });
  const writer = node({ querySelectorAll: () => [canvas] });
  const lists = new Map([
    [".tw-navigator", [nav]], [".office-tekst", [writer]],
    ['.office-tab[aria-selected="true"]', [tab]],
    [".paged-editor__yrs-input", [input]], ['[role="dialog"]', []],
  ]);
  document.querySelectorAll = selector => { assert.ok(lists.has(selector), selector); return lists.get(selector); };
  document.activeElement = input;
  return { document, input, canvas, tab, nav, writer, lists, node };
};
const observe = (d, waitForFocus = false, documentName = "fixture.docx") => vm.runInNewContext(
  `(${observeNavigator447.toString()})(${JSON.stringify({ documentName, waitForFocus })})`,
  { document: d.document, getComputedStyle: n => n.style, Date },
);
let checks = 0;
const good = dom();
assert.equal(observe(good).inputFocused, true);
assert.equal(observe(good, true), true);
assert.equal(good.input.closest(".office-tekst"), null);
assert.equal(observe(good).focus.bodyPortal, true);
checks++;
const negatives = [
  ["button retains focus", d => d.document.activeElement = d.nav],
  ["duplicate input including hidden stale portal", d => d.lists.get(".paged-editor__yrs-input").push(d.node({ hidden: true }))],
  ["no input", d => d.lists.set(".paged-editor__yrs-input", [])],
  ["wrong document", d => d.tab.textContent = "other.docx"],
  ["duplicate active tab", d => d.lists.get('.office-tab[aria-selected="true"]').push(d.tab)],
  ["hidden active tab", d => d.tab.hidden = true],
  ["wrong owner document", d => d.input.ownerDocument = {}],
  ["disconnected input", d => d.input.isConnected = false],
  ["wrong portal root", d => d.input.parentElement = {}],
  ["not textarea", d => d.input.tagName = "INPUT"],
  ["wrong test id", d => d.input.attrs["data-testid"] = "other"],
  ["wrong story", d => d.input.attrs["data-yrs-story"] = "header"],
  ["wrong accessible name", d => d.input.attrs["aria-label"] = "Other"],
  ["readonly", d => d.input.readOnly = true],
  ["disabled", d => d.input.disabled = true],
  ["no rect", d => d.input.rects = []],
  ["inert or hidden", d => d.input.hidden = true],
  ["display none", d => d.input.style.display = "none"],
  ["visibility hidden", d => d.input.style.visibility = "hidden"],
  ["no Writer", d => d.lists.set(".office-tekst", [])],
  ["two Writers", d => d.lists.get(".office-tekst").push(d.writer)],
  ["no visible canvas", d => d.canvas.hidden = true],
  ["no Navigator", d => d.lists.set(".tw-navigator", [])],
  ["two Navigators", d => d.lists.get(".tw-navigator").push(d.nav)],
  ["modal", d => d.lists.get('[role="dialog"]').push(d.node())],
];
for (const [name, mutate] of negatives) {
  const d = dom(); mutate(d);
  assert.equal(observe(d).inputFocused, false, name);
  assert.equal(observe(d, true), false, name);
  checks++;
}
assert.equal(observe(dom(), true, "").valueOf(), false); checks++;
assert.equal((await runNavigator447()).status, "DISABLED"); checks++;

// Run actual production adapters without a bundler/build or evaluating SDK code.
const url = source => "data:text/javascript;base64," + Buffer.from(source).toString("base64");
const transpile = source => ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const wordSource = await readFile("scripts/tekst-woordwissen.ts", "utf8");
const engineSource = await readFile("scripts/tekstengine-compatibiliteit.ts", "utf8");
const engine = await import(url(transpile(engineSource).replace('"./tekst-woordwissen"', JSON.stringify(url(transpile(wordSource))))));
const navigationSource = await readFile("scripts/tekstnavigatie-compatibiliteit.ts", "utf8");
const navigation = await import(url(transpile(navigationSource)));
const sdkBytes = await readFile("node_modules/@betteroffice/docx-react/dist/index.mjs");
assert.equal(sha(sdkBytes), "d17b7a630163623e99d73b8c4b3678397ec0598e332237df1e4737767799e58d");
const id = "/node_modules/@betteroffice/docx-react/dist/index.mjs";
const transformed = navigation.tekstnavigatieCompatibiliteit().transform(engine.tekstengineCompatibiliteit().transform(sdkBytes.toString(), id).code, id).code;
const textarea = 'jsx("textarea",{ref:j,className:"paged-editor__yrs-input paged-editor__hidden-pm ProseMirror","data-testid":"yrs-input","data-yrs-story":d,"aria-label":"Document input"';
const portal = 'return typeof document<"u"&&document.body?createPortal(Nr,document.body):Nr';
assert.equal(transformed.split(textarea).length, 2);
assert.equal(transformed.split(portal).length, 2);
assert.ok(transformed.includes('focus:()=>j.current?.focus({preventScroll:true})'));
checks++;
const consumer = await readFile(new URL("consumer.mjs", import.meta.url), "utf8");
assert.equal(consumer.split("page.evaluate(observeNavigator447").length, 2);
assert.ok(consumer.includes('observeNavigator447,\n      { documentName, waitForFocus: true }'));
assert.ok(!consumer.includes('a.closest(".office-tekst")'));
assert.ok(!/\.focus\(|\.setSelection\(|\.insertText\(|\.launch\(|createServer/.test(consumer));
checks++;
const result = {
  status: "PASS_PURE_PORTAL_OBSERVER_AND_REAL_ADAPTER_SOURCE", checks,
  negativeCases: negatives.map(([name]) => name),
  sdk: { version: "0.5.1", indexSha256: sha(sdkBytes), transformedSha256: sha(transformed), textarea, portal },
  consumerSha256: sha(consumer), enabledBrowserRuns: 0,
  limits: ["Synthetic DOM records test the exact serialized observer; no live focus receiver or Enter success established", "Ownership only qualified for one visible Writer and one active document in a fresh context", "No old run result relabeled; old phase snapshot precedes Enter"],
};
await writeFile(new URL("portal-focus-result.json", import.meta.url), JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify({ status: result.status, checks, enabledBrowserRuns: 0 }));
