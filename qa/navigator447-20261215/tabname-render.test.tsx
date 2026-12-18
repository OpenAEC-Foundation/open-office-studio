/** Actual production component/reducer/i18n render; modeled focus/layout only. */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DOMParser } from "@xmldom/xmldom";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TabBalk } from "../../src/TabBalk";
import { beginToestand, tabbladReducer, type TabbladToestand } from "../../src/tabbladen";
import i18next, { zetTaal } from "../../src/i18n/config";
import { observeNavigator447 } from "./consumer.mjs";
import vm from "node:vm";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";

const name = "navigator447-three-headings.docx";
const sha = (s: string | Uint8Array) => createHash("sha256").update(s).digest("hex");
const noAction = () => { throw new Error("SSR must not invoke application actions"); };
const render = (state: TabbladToestand) => renderToStaticMarkup(<TabBalk
  tabbladen={state.tabbladen} actief={state.actief}
  activeer={noAction} sluit={noAction} verplaats={noAction} nieuw={noAction}
/>);

// Name/dirty/selection fields come from the REAL component HTML. Only the
// unrelated Writer/canvas/portal records and layout/focus are modeled.
function observeRendered(markup: string, expectedName = name) {
  const parsed = new DOMParser().parseFromString(markup, "text/html");
  const all = Array.from(parsed.getElementsByTagName("*"));
  const selected = all.filter(n => n.getAttribute("role") === "tab" && n.getAttribute("aria-selected") === "true");
  const document: any = { body: {} };
  const adapter = (n: any): any => ({
    tagName: n.tagName.toUpperCase(), textContent: n.textContent,
    ownerDocument: document, isConnected: true,
    classList: { contains: (c: string) => (n.getAttribute("class") ?? "").split(/\s+/).includes(c) },
    getAttribute: (a: string) => n.getAttribute(a),
    getClientRects: () => [{}],
    closest: () => null,
    querySelectorAll: (selector: string) => {
      expect(selector).toBe(":scope > .office-tabnaam");
      return Array.from(n.childNodes).filter((child: any) => child.nodeType === 1 &&
        (child.getAttribute("class") ?? "").split(/\s+/).includes("office-tabnaam")).map(adapter);
    },
  });
  const visibleRecord = { isConnected: true, ownerDocument: document, getClientRects: () => [{}], closest: () => null };
  const canvas = { ...visibleRecord };
  const writer = { ...visibleRecord, querySelectorAll: () => [canvas] };
  const navigator = { ...visibleRecord, querySelectorAll: () => [] };
  const input = { ...visibleRecord, tagName: "TEXTAREA", parentElement: document.body,
    readOnly: false, disabled: false,
    getAttribute: (a: string) => ({ "data-testid": "yrs-input", "data-yrs-story": "body", "aria-label": "Document input" }[a] ?? null),
  };
  const lists: Record<string, any[]> = {
    '.office-tab[aria-selected="true"]': selected.map(adapter),
    ".office-tekst": [writer], ".tw-navigator": [navigator],
    ".paged-editor__yrs-input": [input], '[role="dialog"]': [],
  };
  document.querySelectorAll = (selector: string) => { expect(selector in lists).toBe(true); return lists[selector]; };
  document.activeElement = input;
  const observation = vm.runInNewContext(`(${observeNavigator447.toString()})(${JSON.stringify({ documentName: expectedName })})`, {
    document, Date, getComputedStyle: () => ({ display: "block", visibility: "visible" }),
  });
  return { observation, parsed, selected };
}

describe("447 exact production TabBalk filename on clean/unsaved render", () => {
  let state: TabbladToestand, clean: string, dirty: string, restored: string;
  const receipts: any[] = [];
  beforeAll(async () => {
    await zetTaal("en");
    const bytes = new Uint8Array(await readFile(new URL("fixtures/three-headings.docx", import.meta.url)));
    expect(sha(bytes)).toBe("278ace9f78143dc951dc3b8b247549be8635b8c7af1c6731cace0e23db5f1eab");
    state = tabbladReducer(beginToestand, { type: "openDocument", naam: name,
      soort: "docx", bytes });
    clean = render(state);
    state = tabbladReducer(state, { type: "werkBij", id: state.actief!, wijziging: { gewijzigd: true } });
    dirty = render(state);
    state = tabbladReducer(state, { type: "werkBij", id: state.actief!, wijziging: { gewijzigd: false } });
    restored = render(state);
  });
  afterAll(async () => {
    const output = ".local/navigator447-tab-render-20261215";
    await mkdir(output, { recursive: true });
    for (const [file, html] of Object.entries({ clean, dirty, restored })) await writeFile(`${output}/${file}.html`, html);
    await writeFile(`${output}/result.json`, JSON.stringify({
      scope: "Actual production TabBalk + reducer + i18n SSR; exact c65 observer; modeled focus/layout only",
      receipts, markup: { clean: sha(clean), dirty: sha(dirty), restored: sha(restored) },
      browserStarted: false, nativeAcceptance: false,
      limits: ["No mounted React effects or live DOM focus/layout", "gewijzigd is changed by the real reducer; no new body edit/save/Undo acceptance", "Original R3 FAIL and real Q evidence remain separate"],
    }, null, 2) + "\n");
    await zetTaal("nl");
  });
  it("qualifies clean exact filename from actual rendered span", () => {
    const { observation: o, selected } = observeRendered(clean);
    expect(selected).toHaveLength(1);
    expect(o.focus.activeDocument).toBe(name);
    expect(o.focus.activeTabRawText).toBe(name);
    expect(o.activeTabs[0].dirty).toBe(false);
    expect(o.inputFocused).toBe(true);
    receipts.push({ case: "clean", observed: o });
  });
  it("keeps exact filename and dirty flag when real markup adds its accessibility sibling", () => {
    const { observation: o } = observeRendered(dirty);
    expect(o.focus.activeDocument).toBe(name);
    expect(o.focus.activeTabRawText).toBe(name + i18next.t("shell:tabBar.unsavedA11y"));
    expect(o.focus.activeTabRawText).toBe(name + ", unsaved changes");
    expect(o.focus.activeTabRawText).not.toBe(name); // Old whole-tab comparison fails.
    expect(o.activeTabs[0].dirty).toBe(true);
    expect(o.inputFocused).toBe(true);
    receipts.push({ case: "real-unsaved-sibling", observed: o });
  });
  it("returns clean using the actual reducer without changing filename", () => {
    const { observation: o } = observeRendered(restored);
    expect(o.focus.activeDocument).toBe(name);
    expect(o.focus.activeTabRawText).toBe(name);
    expect(o.activeTabs[0].dirty).toBe(false);
    expect(o.inputFocused).toBe(true);
    receipts.push({ case: "restored", observed: o });
  });
  it("refuses an actual rendered different document even if the expected name stays unchanged", () => {
    const other = tabbladReducer(state, { type: "werkBij", id: state.actief!, wijziging: { naam: "other.docx", gewijzigd: true } });
    const { observation: o } = observeRendered(render(other));
    expect(o.focus.activeDocument).toBe("other.docx");
    expect(o.inputFocused).toBe(false);
    receipts.push({ case: "wrong-rendered-filename", observed: o });
  });
  it("does not strip a real filename containing the same accessibility words", () => {
    const literal = tabbladReducer(state, { type: "werkBij", id: state.actief!, wijziging: { naam: name + ", unsaved changes", gewijzigd: true } });
    const { observation: o } = observeRendered(render(literal));
    expect(o.focus.activeDocument).toBe(name + ", unsaved changes");
    expect(o.inputFocused).toBe(false);
    receipts.push({ case: "suffix-is-actual-name-not-normalized", observed: o });
  });
  it("refuses dirty markup with its real filename span removed", () => {
    const broken = dirty.replace(/<span class="office-tabnaam">[^<]*<\/span>/g, "");
    const { observation: o } = observeRendered(broken);
    expect(o.focus.filenameCount).toBe(0);
    expect(o.inputFocused).toBe(false);
    receipts.push({ case: "missing-filename-mutant", observed: o });
  });
});
