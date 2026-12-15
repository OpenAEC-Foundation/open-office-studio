/** Import-only production UI consumer. The parent owns build/source/host authority. */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { unzipSync, strFromU8 } from "fflate";
import { DOMParser } from "@xmldom/xmldom";
import { TITLE, FIXTURE_SHA256 } from "./fixture.mjs";

const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
export function validateAllocation(allocation, budget, url, now = Date.now()) {
  assert.equal(
    allocation?.executionApproved,
    true,
    "DISABLED: explicit parent allocation required",
  );
  for (const k of ["source", "tree"])
    assert.match(allocation[k] ?? "", /^[a-f0-9]{40}$/);
  assert.match(allocation.receiptSha256 ?? "", /^[a-f0-9]{64}$/);
  assert.match(allocation.fixtureSha256 ?? "", /^[a-f0-9]{64}$/);
  assert.equal(allocation.fixtureSha256, FIXTURE_SHA256);
  assert.equal(allocation.caseId, "presentation443-one-slide-layout-history");
  const stop = Date.parse(allocation.stopAtUTC);
  assert(Number.isFinite(stop) && stop <= Date.parse("2026-12-15T13:40:00Z"));
  assert.equal(new Date(now).toISOString().slice(0, 10), "2026-12-15");
  assert(
    budget.expiresAt > now && budget.expiresAt <= Math.min(stop, now + 300000),
  );
  assert(budget.expiresAt - now > 15000, "Retain own cleanup reserve");
  const u = new URL(url);
  assert(["localhost", "127.0.0.1"].includes(u.hostname));
  assert(["/", "/office/"].includes(u.pathname));
}
export function packageParts(bytes) {
  const parts = unzipSync(bytes);
  for (const [name, raw] of Object.entries(parts)) {
    assert(
      !name.startsWith("/") &&
        !name.includes("\\") &&
        !name.split("/").includes(".."),
    );
    if (/\.(xml|rels)$/.test(name))
      new DOMParser({
        onError(level, message) {
          if (level !== "warning") throw Error(message);
        },
      }).parseFromString(strFromU8(raw), "application/xml");
  }
  return parts;
}
export function sameParts(expected, actual, except = []) {
  const a = packageParts(expected),
    b = packageParts(actual);
  assert.deepEqual(
    Object.keys(b).sort(),
    Object.keys(a).sort(),
    "Same complete package part set",
  );
  for (const k of Object.keys(a))
    if (!except.includes(k))
      assert.deepEqual(b[k], a[k], "Unchanged package part: " + k);
}
export function layoutTarget(bytes, slide = "ppt/slides/slide1.xml") {
  const rels = slide.replace(/\/([^/]+)$/, "/_rels/$1.rels");
  const parts = packageParts(bytes),
    xml = parts[rels];
  assert(xml);
  const root = new DOMParser().parseFromString(
    strFromU8(xml),
    "application/xml",
  );
  assert.equal(root.documentElement.localName, "Relationships");
  assert.equal(root.documentElement.namespaceURI, "http://schemas.openxmlformats.org/package/2006/relationships");
  const rows = [
    ...root.getElementsByTagNameNS(
      "http://schemas.openxmlformats.org/package/2006/relationships",
      "Relationship",
    ),
  ];
  const matching = rows.filter((r) =>
    r.getAttribute("Type").endsWith("/slideLayout"),
  );
  assert.equal(matching.length, 1);
  assert.notEqual(matching[0].getAttribute("TargetMode"), "External");
  const attributes = rows.map((r) =>
    Object.fromEntries([...r.attributes].map((a) => [a.name, a.value])),
  );
  assert.equal(new Set(attributes.map((a) => a.Id)).size, attributes.length);
  const target = path.posix.normalize(
    path.posix.join(
      path.posix.dirname(slide),
      matching[0].getAttribute("Target"),
    ),
  );
  assert(parts[target], "The selected layout part actually exists");
  return {
    rels,
    target,
    relationshipId: matching[0].getAttribute("Id"),
    relationships: attributes,
    document: root,
  };
}
export function titleText(bytes) {
  const raw = packageParts(bytes)["ppt/slides/slide1.xml"];
  const doc = new DOMParser().parseFromString(
    strFromU8(raw),
    "application/xml",
  );
  const P = "http://schemas.openxmlformats.org/presentationml/2006/main",
    A = "http://schemas.openxmlformats.org/drawingml/2006/main";
  const shapes = [...doc.getElementsByTagNameNS(P, "sp")].filter(
    (sp) =>
      sp.getElementsByTagNameNS(P, "cNvPr")[0]?.getAttribute("id") === "999",
  );
  assert.equal(shapes.length, 1);
  const ph = shapes[0].getElementsByTagNameNS(P, "ph")[0];
  assert.equal(ph?.getAttribute("type"), "title");
  assert.equal(ph?.getAttribute("idx"), "0");
  return [...shapes[0].getElementsByTagNameNS(A, "t")]
    .map((n) => n.textContent)
    .join("");
}
/** Exact XML tree projection; no dropped unknown nodes/attributes/namespace changes. */
export function xmlTree(node, maskedNode = null, maskedAttribute = null) {
  return { type: node.nodeType, name: node.nodeName, namespace: node.namespaceURI ?? null,
    value: node.nodeValue ?? null,
    attributes: [...(node.attributes ?? [])].map(a => [a.name, a.namespaceURI ?? null,
      node === maskedNode && a.name === maskedAttribute ? "__ONLY_ALLOWED_TARGET__" : a.value]),
    children: [...(node.childNodes ?? [])].map(n => xmlTree(n, maskedNode, maskedAttribute)) };
}
const NORMAL_REFIT_STEPS = [
  [100000, 0], [100000, 10000], [100000, 20000], [92500, 20000],
  [85000, 20000], [77500, 20000], [70000, 20000], [62500, 20000],
  [55000, 20000], [47500, 20000], [40000, 20000], [32500, 20000], [25000, 20000],
];
/** Local to the preceding title edit: declaration quotes/attribute order only. */
function titleEditTree(node) {
  const tree = { type: node.nodeType, name: node.nodeName, namespace: node.namespaceURI ?? null,
    value: node.nodeValue ?? null,
    attributes: [...(node.attributes ?? [])].map(a => [a.name, a.namespaceURI ?? null, a.value])
      .sort((a, b) => JSON.stringify(a) < JSON.stringify(b) ? -1 : JSON.stringify(a) > JSON.stringify(b) ? 1 : 0),
    children: [...(node.childNodes ?? [])].map(titleEditTree) };
  if (node.nodeType === 7 && node.nodeName === "xml") {
    assert.match(node.nodeValue.trim(), /^version=(['"])1\.0\1 encoding=(['"])UTF-8\2 standalone=(['"])yes\3$/);
    tree.value = "version=1.0 encoding=UTF-8 standalone=yes";
  }
  return tree;
}
export function sameTitleEdit(before, after, expectedText, preparedFixture) {
  assert.equal(sha(preparedFixture), FIXTURE_SHA256, "Exact reviewed prepared fixture required");
  sameParts(preparedFixture, before);
  assert.equal(expectedText, "Q" + TITLE, "Only this genuine preceding title edit is qualified");
  const name = "ppt/slides/slide1.xml"; sameParts(before, after, [name]);
  const parts = packageParts(before), a = parts[name], b = packageParts(after)[name];
  const parse = raw => new DOMParser().parseFromString(strFromU8(raw), "application/xml");
  const left = parse(a), right = parse(b), P = "http://schemas.openxmlformats.org/presentationml/2006/main", A = "http://schemas.openxmlformats.org/drawingml/2006/main";
  const children = (node, ns, local) => [...node.childNodes].filter(n => n.nodeType === 1 && n.namespaceURI === ns && n.localName === local);
  const one = (node, ns, local) => { const matches = children(node, ns, local); assert.equal(matches.length, 1, "One " + local); return matches[0]; };
  const shape = doc => [...doc.getElementsByTagNameNS(P, "sp")].filter(sp => sp.getElementsByTagNameNS(P, "cNvPr")[0]?.getAttribute("id") === "999");
  assert.equal(shape(left).length, 1); assert.equal(shape(right).length, 1);
  assert.equal(titleText(before), TITLE);
  // Exact fixture/source floor above, plus the actual relationship chain and singleton title match.
  const layout = layoutTarget(before).target;
  assert.equal(layout, "ppt/slideLayouts/slideLayout7.xml");
  const layoutDoc = parse(parts[layout]);
  assert.equal([...layoutDoc.getElementsByTagNameNS(P, "ph")].filter(ph => ["title", "ctrTitle"].includes(ph.getAttribute("type"))).length, 0);
  const layoutRels = parse(parts[layout.replace(/\/([^/]+)$/, "/_rels/$1.rels")]);
  assert.equal(layoutRels.documentElement.localName, "Relationships");
  assert.equal(layoutRels.documentElement.namespaceURI, "http://schemas.openxmlformats.org/package/2006/relationships");
  const masterRelations = [...layoutRels.documentElement.childNodes].filter(n => n.nodeType === 1 && n.getAttribute("Type").endsWith("/slideMaster"));
  assert.equal(masterRelations.length, 1); assert.notEqual(masterRelations[0].getAttribute("TargetMode"), "External");
  const master = path.posix.normalize(path.posix.join(path.posix.dirname(layout), masterRelations[0].getAttribute("Target")));
  assert.equal(master, "ppt/slideMasters/slideMaster1.xml");
  const masters = [...parse(parts[master]).getElementsByTagNameNS(P, "sp")].filter(sp => ["title", "ctrTitle"].includes(sp.getElementsByTagNameNS(P, "ph")[0]?.getAttribute("type")));
  assert.equal(masters.length, 1);
  const masterBody = one(one(masters[0], P, "txBody"), A, "bodyPr");
  const inheritedNormal = one(masterBody, A, "normAutofit");
  assert.equal(inheritedNormal.attributes.length, 0); assert.equal(inheritedNormal.childNodes.length, 0);
  assert.equal(children(masterBody, A, "noAutofit").length + children(masterBody, A, "spAutoFit").length, 0);
  const beforeBody = one(one(shape(left)[0], P, "txBody"), A, "bodyPr");
  const afterBody = one(one(shape(right)[0], P, "txBody"), A, "bodyPr");
  assert.equal(beforeBody.attributes.length, 0); assert.equal(beforeBody.childNodes.length, 0);
  const refits = children(afterBody, A, "normAutofit"); assert(refits.length <= 1, "No duplicate refit");
  let refit = null;
  if (refits.length) {
    const node = refits[0];
    assert.deepEqual([...node.attributes].map(a => [a.name, a.namespaceURI ?? null]).sort(), [["fontScale", null], ["lnSpcReduction", null]]);
    assert.equal(node.childNodes.length, 0);
    const scale = node.getAttribute("fontScale"), reduction = node.getAttribute("lnSpcReduction");
    assert.match(scale, /^(0|[1-9][0-9]*)$/); assert.match(reduction, /^(0|[1-9][0-9]*)$/);
    const pair = [Number(scale), Number(reduction)];
    assert(NORMAL_REFIT_STEPS.some(step => step[0] === pair[0] && step[1] === pair[1]), "Exact source refit pair");
    assert(pair[0] !== 100000 || pair[1] !== 0, "Inherited-default pair is not materialized by this source save filter");
    refit = { fontScale: pair[0], lnSpcReduction: pair[1], meaning: "source-qualified save-time Normal refit; numeric/pixel fit not independently verified" };
    // Remove only this one newly materialized, separately recorded property for comparison.
    afterBody.removeChild(node);
  }
  const texts = shape(left)[0].getElementsByTagNameNS(A, "t"); assert.equal(texts.length, 1);
  assert.equal(texts[0].textContent, TITLE); texts[0].textContent = expectedText;
  assert.equal(titleText(after), expectedText);
  assert.deepEqual(titleEditTree(right), titleEditTree(left), "Only the intended title text and the recorded source-qualified Normal refit may change");
  return { fixtureSha256: FIXTURE_SHA256, beforeSha256: sha(before), afterSha256: sha(after), shapeId: "999", text: expectedText, layout, master, inheritedMode: "Normal", refit };
}
export function sameLayoutChange(before, after, selectedLayout) {
  const a = layoutTarget(before),
    b = layoutTarget(after);
  sameParts(before, after, [a.rels]);
  const selected = doc => [...doc.getElementsByTagNameNS("http://schemas.openxmlformats.org/package/2006/relationships", "Relationship")].find(r => r.getAttribute("Id") === a.relationshipId);
  assert.deepEqual(xmlTree(b.document, selected(b.document), "Target"), xmlTree(a.document, selected(a.document), "Target"), "All relationship XML except the selected Target remains intact");
  assert.equal(b.target, selectedLayout);
  assert.equal(b.relationshipId, a.relationshipId);
  assert.equal(b.relationships.length, a.relationships.length);
  for (const original of a.relationships) {
    const actual = b.relationships.find((r) => r.Id === original.Id);
    assert(actual);
    if (original.Id === a.relationshipId) {
      const { Target: _old, ...oldAttributes } = original;
      const { Target: _new, ...newAttributes } = actual;
      assert.deepEqual(
        newAttributes,
        oldAttributes,
        "Only the layout Target may change",
      );
    } else
      assert.deepEqual(actual, original, "Other relationships remain intact");
  }
}

/** Every subsequent input rechecks the SAME work clock after the previous await. */
export const titleStartShortcut = platform => platform === "darwin" ? "Meta+ArrowUp" : "Control+Home";
export async function guardedChoose(select, value, page, input, platform = process.platform) {
 const options = await select.locator("option").evaluateAll(nodes => nodes.map(n => n.value));
 const index = options.indexOf(value); assert(index >= 0 && options.length <= 128);
 if (platform === "darwin") {
  const details = await select.locator("option").evaluateAll(nodes => nodes.map(n => ({value:n.value,label:n.label,disabled:n.disabled})));
  const target = details[index];
  assert.equal(details.filter(n => n.value === value).length, 1, "Ambiguous native option value");
  assert(!target.disabled && /^[A-Za-z0-9 ()-]{1,100}$/.test(target.label), "Unqualified native type-ahead label");
  assert.equal(details.filter(n => n.label.toLowerCase() === target.label.toLowerCase()).length, 1, "Ambiguous native option label");
  // DiaOntwerp renders Name immediately after this select. Actual Tab input
  // focuses the closed native select; no popup click or script focus is used.
  const name = select.locator("xpath=../following-sibling::label[1]/input[@type='text']");
  assert.equal(await name.count(), 1);
  assert(await select.evaluate(n => n.tagName === "SELECT" && n.getAttribute("aria-label") === "Master or layout" && n.closest('[role="dialog"]')?.classList.contains("presentatie-ontwerp") && n.parentElement.nextElementSibling?.textContent.trim() === "Name"), "Unexpected layout select/Name source route");
  assert(await name.isVisible() && await name.isEnabled() && await name.isEditable());
  await input(() => name.click());
  assert(await name.evaluate(n => n.ownerDocument.activeElement === n), "Name pointer did not acquire focus");
  await input(() => page.keyboard.press("Shift+Tab"));
  assert(await select.evaluate(n => n.ownerDocument.activeElement === n), "Native select not reached by Shift+Tab");
  for (const character of target.label) {
   assert(await select.evaluate(n => n.ownerDocument.activeElement === n), "Native select lost focus");
   await input(() => page.keyboard.type(character));
  }
  assert.equal(await select.inputValue(), value, "Native type-ahead did not select intended layout");
  await input(() => page.keyboard.press("Tab"));
  assert(await name.evaluate(n => n.ownerDocument.activeElement === n), "Tab did not return to Name");
  assert.equal(await select.inputValue(), value);
  return {route:"mac-native-typeahead",label:target.label,value};
 }
 await input(() => select.click());
 await input(() => page.keyboard.press("Home"));
 for (let i=0;i<index;i++) await input(() => page.keyboard.press("ArrowDown"));
 await input(() => page.keyboard.press("Enter"));
 assert.equal(await select.inputValue(), value);
}
/** Playwright FilePayload.buffer must be a Node Buffer, including a subarray's exact view. */
export function presentationFilePayload(bytes, name) {
  assert(bytes instanceof Uint8Array && bytes.byteLength > 0, "Nonempty byte view required");
  assert(typeof name === "string" && name.endsWith(".pptx"));
  return { name, mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation", buffer: Buffer.from(bytes) };
}
/** Source-qualified filename field: one fixed selector, no label-name fallback. */
export function assertFilenameObservation(o) {
 for (const key of ["connected", "owned", "onlyModal", "ownLabel", "spanWrapper", "visible", "enabled", "writable"]) assert.equal(o[key], true, "Filename guard: " + key);
 assert.equal(o.tag, "INPUT"); assert.equal(o.type, "text"); assert.equal(o.labelCount, 1);
 assert.equal(o.labelText, "File name"); assert.equal(o.extensionCount, 1); assert.equal(o.extension, ".pptx"); assert.equal(o.title, "Save as");
}
export async function fillSaveAsFilename(dialog, value, input) {
 assert.equal(await dialog.count(), 1, "One source-qualified Save as dialog");
 const field = dialog.locator(".opslaanals-naam input[type=text]");
 assert.equal(await field.count(), 1, "One source-qualified filename control");
 const observe = node => {
  const owner = node.closest('[role="dialog"]'), label = node.closest('label'), span = node.parentElement;
  const visible = n => {const r=n.getBoundingClientRect(),s=getComputedStyle(n);return r.width>0&&r.height>0&&s.display!=="none"&&s.visibility!=="hidden";};
  const modals = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].filter(visible);
  const extensions = span?.querySelectorAll('em') ?? [];
  return {connected:node.isConnected,owned:!!owner?.matches('.office-dialoog.opslaanals[aria-modal="true"]'),onlyModal:modals.length===1&&modals[0]===owner,
   ownLabel:!!label?.matches('label.opslaanals-naam')&&node.labels?.[0]===label,labelCount:node.labels?.length??0,
   spanWrapper:span?.tagName==="SPAN"&&span.parentElement===label,tag:node.tagName,type:node.type,
   labelText:[...(label?.childNodes??[])].filter(n=>n.nodeType===3).map(n=>n.nodeValue).join('').trim(),extensionCount:extensions.length,extension:extensions[0]?.textContent,
   title:owner?.querySelector('h2')?.textContent,visible:visible(node),enabled:!node.disabled&&!node.closest('fieldset[disabled]'),writable:!node.readOnly,
   focused:document.activeElement===node,value:node.value};
 };
 const before = await field.evaluate(observe); assertFilenameObservation(before);
 await input(() => field.fill(value));
 const after = await field.evaluate(observe); assertFilenameObservation(after); assert.equal(after.value, value); assert.equal(after.focused, true);
 return {selector:".opslaanals-naam input[type=text]",before,after};
}
export async function runPresentationLayoutHistory({
  browser,
  url,
  fixture,
  output,
  budget,
  allocation,
}) {
  validateAllocation(allocation, budget, url);
  assert.equal(process.env.CI, "true", "Parent isolated CI host only");
  assert.equal(sha(fixture), allocation.fixtureSha256);
  assert.equal(browser.browserType().name(), "chromium");
  await fs.mkdir(output, { recursive: false });
  const report = {
    status: "running",
    source: allocation.source,
    tree: allocation.tree,
    receiptSha256: allocation.receiptSha256,
    fixtureSha256: sha(fixture),
    route: new URL(url).pathname,
    nativeAcceptance: false,
    startedAtMs: Date.now(),
    files: [],
    stages: [],
    events: [],
    errors: [],
    networkAttempts: [],
    cleanup: { contextsClosed: false, errors: [] },
  };
  const contexts = [];
  let current;
  const origin = new URL(url).origin;
  const workEnd = budget.expiresAt - 10000;
  const mark = (name) => report.stages.push({ name, wallMs: Date.now() });
  const mod = process.platform === "darwin" ? "Meta" : "Control";
  const timeout = (cap) => {
    budget.check();
    assert(Date.now() < workEnd, "Input work deadline");
    return Math.max(1, Math.min(cap, workEnd - Date.now()));
  };
  const input = async action => { timeout(1); const result = await action(); timeout(1); return result; };
  async function close(context) {
    let timer;
    try {
      await Promise.race([
        context.close(),
        new Promise((_, reject) => {
          timer = setTimeout(
            () =>
              reject(
                Error("Owned context close timeout; parent drain required"),
              ),
            Math.max(1, Math.min(5000, budget.expiresAt - Date.now())),
          );
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }
  async function open(bytes, name) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      serviceWorkers: "block",
      acceptDownloads: true,
    });
    contexts.push(context);
    await context.route("**/*", (route) => {
      const u = new URL(route.request().url());
      if (u.origin === origin || ["data:", "blob:"].includes(u.protocol))
        return route.continue();
      report.networkAttempts.push({
        url: u.href,
        kind: "HTTP",
        at: Date.now(),
      });
      return route.abort();
    });
    assert.equal(typeof context.routeWebSocket, "function");
    await context.routeWebSocket("**/*", (ws) => {
      report.networkAttempts.push({
        url: ws.url(),
        kind: "WS",
        at: Date.now(),
      });
      ws.close();
    });
    const page = await context.newPage();
    current = { context, page };
    page.setDefaultTimeout(timeout(8000));
    page.setDefaultNavigationTimeout(timeout(15000));
    page.on("pageerror", (e) => report.errors.push(String(e.stack ?? e)));
    await page.addInitScript(() => {
      localStorage.setItem(
        "openaec-office-instellingen",
        JSON.stringify({
          taal: "en",
          thema: "light",
          spelling: { controleren: false },
        }),
      );
      window.__layout443Events = [];
      for (const kind of ["keydown", "keyup", "input", "change", "pointerdown"])
        document.addEventListener(
          kind,
          (e) => {
            const n = document.activeElement;
            window.__layout443Events.push({
              kind,
              trusted: e.isTrusted,
              key: e.key,
              at: performance.now(),
              target: e.target?.tagName,
              focus: n?.tagName,
              outline: !!n?.closest?.(".dia-overzicht"),
            });
          },
          true,
        );
    });
    await input(() => page.goto(url));
    await input(() => page.bringToFront());
    assert.equal(
      await page.evaluate(() =>
        Boolean(
          window.__TAURI_INTERNALS__ ||
            window.proefApi ||
            document.querySelector('script[src*="/@vite/client"]'),
        ),
      ),
      false,
    );
    await input(() => page.locator(".office input[type=file]").first().setInputFiles(presentationFilePayload(bytes, name)));
    await page
      .locator('[data-testid="pptx-slide-canvas"]')
      .waitFor({ state: "visible" });
    mark("opened:" + name);
    return page;
  }
  async function save(label) {
    const page = current.page;
    mark("save:" + label + ":start");
    const download = page.waitForEvent("download", { timeout: timeout(10000) });
    const dialog = page.getByRole("dialog", { name: "Save as", exact: true });
    const route = Promise.race([
      download.then(() => "download"),
      dialog
        .waitFor({ state: "visible", timeout: timeout(10000) })
        .then(() => "dialog"),
    ]);
    await input(() => page.keyboard.press(mod + "+s"));
    const how = await route;
    if (how === "dialog") {
      report.stages.push({name:"save:"+label+":filename",wallMs:Date.now(),field:await fillSaveAsFilename(dialog,label,input)});
      await input(() => dialog.getByRole("button", { name: "Save", exact: true }).click());
    }
    const d = await download;
    assert.match(d.suggestedFilename(), /\.pptx$/i);
    const file = path.join(output, label + ".pptx");
    await d.saveAs(file);
    const bytes = await fs.readFile(file);
    report.files.push({
      name: label + ".pptx",
      bytes: bytes.length,
      sha256: sha(bytes),
      route: how,
    });
    mark("save:" + label + ":retained");
    return bytes;
  }
  async function choose(select,value) {
    const result = await guardedChoose(select,value,current.page,input);
    report.stages.push({name:"choose:confirmed",wallMs:Date.now(),platform:process.platform,value,route:result?.route ?? "native-home-arrows-enter"});
    return result;
  }
  async function layoutDialog() {
    const p = current.page;
    await input(() => p.getByRole("tab", { name: "Slide", exact: true }).click());
    await input(() => p
      .getByRole("button", { name: "Masters and layouts", exact: true })
      .click());
    const d = p.getByRole("dialog", {
      name: "Masters and layouts",
      exact: true,
    });
    await d.waitFor({ state: "visible" });
    assert.equal(
      await d.getByLabel("Apply to", { exact: true }).inputValue(),
      "current",
    );
    assert.equal(
      await d
        .getByLabel("Reset placeholder positions", { exact: true })
        .isChecked(),
      false,
    );
    return d;
  }
  async function apply(layout) {
    const d = await layoutDialog();
    await choose(d.getByLabel("Master or layout", { exact: true }), layout);
    assert(
      await d
        .getByText(
          "Apply to one slide keeps Undo history. Other design changes clear Undo history.",
          { exact: true },
        )
        .isVisible(),
    );
    await input(() => d.getByRole("button", { name: "Apply", exact: true }).click());
    await d.waitFor({ state: "hidden" });
    mark("layout:applied:" + layout);
  }
  async function history(op) {
    await input(() => current.page
      .locator('[data-testid="pptx-slide-canvas"]')
      .click({ position: { x: 5, y: 5 } }));
    await input(() => current.page.keyboard.press(mod + "+" + (op === "undo" ? "z" : "y")));
    mark(op);
  }
  let failure;
  try {
    let page = await open(fixture, "Layout443.pptx");
    const baseline = await save("baseline"),
      originalLayout = layoutTarget(baseline);
    sameParts(fixture, baseline);
    assert.equal(titleText(baseline), TITLE);
    await input(() => page.getByRole("button", { name: "Outline", exact: true }).click());
    const fields = page
      .locator(".dia-overzicht article")
      .first()
      .locator("textarea");
    await fields.first().waitFor();
    let target;
    for (let i = 0; i < (await fields.count()); i++) {
      const f = fields.nth(i),
        v = await f.inputValue();
      if (v === TITLE && (await f.isEditable())) {
        target = f;
        report.originalTitle = v;
        break;
      }
    }
    assert(target, "A real editable first-slide title/paragraph is required");
    await input(() => target.click());
    await input(() => page.keyboard.press(titleStartShortcut(process.platform)));
    const focus = await target.evaluate((n) => ({
      active: n === document.activeElement,
      readonly: n.readOnly,
      tag: n.tagName,
    }));
    assert.deepEqual(focus, { active: true, readonly: false, tag: "TEXTAREA" });
    await input(() => page.keyboard.type("Q"));
    assert.equal(await target.inputValue(), "Q" + report.originalTitle);
    await input(() => page
      .getByRole("button", { name: "Normal view", exact: true })
      .click());
    const edited = await save("edited");
    report.titleEditOracle = sameTitleEdit(baseline, edited, "Q" + TITLE, fixture);
    await apply(originalLayout.target);
    const noop = await save("same-layout");
    sameParts(edited, noop);
    let d = await layoutDialog();
    const select = d.getByLabel("Master or layout", { exact: true });
    const choices = await select
      .locator("option")
      .evaluateAll((nodes) => nodes.map((n) => n.value));
    const next = choices.find(
      (v) => v.startsWith("ppt/slideLayouts/") && v !== originalLayout.target,
    );
    assert(next);
    await input(() => d.getByRole("button", { name: "Cancel", exact: true }).click());
    await apply(next);
    const changed = await save("layout");
    sameLayoutChange(edited, changed, next);
    await history("undo");
    sameParts(edited, await save("undo-layout"));
    await history("undo");
    sameParts(baseline, await save("undo-title"));
    await history("redo");
    sameParts(edited, await save("redo-title"));
    await history("redo");
    const final = await save("redo-layout");
    sameParts(changed, final);
    await page.screenshot({
      path: path.join(output, "after-redo.png"),
      timeout: timeout(5000),
    });
    report.events.push(
      ...(await page.evaluate(() => window.__layout443Events)),
    );
    await close(current.context);
    page = await open(final, "Layout443-reopened.pptx");
    const reopened = await save("reopened");
    sameParts(final, reopened);
    assert.equal(layoutTarget(reopened).target, next);
    await page.screenshot({
      path: path.join(output, "reopened.png"),
      timeout: timeout(5000),
    });
    report.events.push(
      ...(await page.evaluate(() => window.__layout443Events)),
    );
    assert.deepEqual(report.networkAttempts, []);
    assert.deepEqual(report.errors, []);
    budget.check();
    report.status = "passed";
  } catch (e) {
    failure = e;
    report.status = "failed";
    report.error = { name: e.name, message: e.message, stack: e.stack };
    if (current && budget.expiresAt > Date.now()) {
      let diagnosticTimer;
      try {
        report.failureFields = await Promise.race([
          current.page.locator('.office-dialoog[role="dialog"]').evaluateAll(dialogs => dialogs.map(d => ({
            role:d.getAttribute('role'),className:d.className,modal:d.getAttribute('aria-modal'),title:d.querySelector('h2')?.textContent,
            fields:[...d.querySelectorAll('input,select')].slice(0,32).map(n=>({tag:n.tagName,type:n.type,ariaLabel:n.getAttribute('aria-label'),labels:[...(n.labels??[])].map(l=>l.textContent),focused:document.activeElement===n,connected:n.isConnected,disabled:n.disabled,readOnly:n.readOnly,value:n.value}))
          }))),
          new Promise((_,no)=>{diagnosticTimer=setTimeout(()=>no(Error('Passive field receipt deadline')),Math.max(1,Math.min(1500,budget.expiresAt-Date.now())));})
        ]);
      } catch (diagnosticError) { report.failureFieldsError={name:diagnosticError.name,message:diagnosticError.message,stack:diagnosticError.stack}; }
      finally { clearTimeout(diagnosticTimer); }
    }

    if (current && budget.expiresAt > Date.now())
      try {
        await current.page.screenshot({
          path: path.join(output, "failure.png"),
          timeout: timeout(2000),
        });
      } catch (e) {
        report.captureError = String(e);
      }
  } finally {
    for (const context of contexts)
      try {
        await close(context);
      } catch (e) {
        report.cleanup.errors.push(String(e));
      }
    report.cleanup.contextsClosed = report.cleanup.errors.length === 0;
    report.finishedAtMs = Date.now();
    if (
      !report.cleanup.contextsClosed ||
      report.finishedAtMs >= budget.expiresAt
    )
      report.status = "failed";
    await fs.writeFile(
      path.join(output, "report.json"),
      JSON.stringify(report, null, 2) + "\n",
    );
  }
  if (failure) throw failure;
  assert.equal(report.status, "passed");
  return report;
}
