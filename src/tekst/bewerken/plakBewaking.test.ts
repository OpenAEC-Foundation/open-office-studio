import { describe, expect, it, vi } from "vitest";
import type { DocxEditorRef } from "@betteroffice/docx-react";
import { inOpslaanAls, meldTekstEditorFout, PlakBewaking, tekstEditorFoutVersie } from "./plakBewaking";

const paste = () => new Event("paste", { cancelable: true });
const key = (key: string, ctrlKey = false, metaKey = false) => ({ key, ctrlKey, metaKey, shiftKey: false, altKey: false });
function delivered() {
  const guard = new PlakBewaking(), event = paste(), current = guard.begin(event);
  event.preventDefault(); guard.geleverd(event);
  return { guard, event, current };
}

function element(parentElement: unknown, role: string | null = null, classes: string[] = []) {
  return { parentElement, getAttribute: (naam: string) => naam === "role" ? role : null,
    classList: { contains: (naam: string) => classes.includes(naam) } };
}

describe("Save As owns filename/options input without changing the document cursor", () => {
  const dialog = element(null, "dialog", ["office-dialoog", "opslaanals"]);
  const filename = element(element(dialog)), saveIcon = element(element(dialog));
  it("keeps typing, filename paste, navigation and Save button interaction passive", () => {
    const { guard, current } = delivered();
    for (const event of [key("name"), key("a", true), key("v", true), key("Backspace"), key("Enter"), key("Tab")])
      guard.toets({ ...event, target: filename });
    guard.invoer({ inputType: "insertText", target: filename });
    guard.invoer({ inputType: "deleteContentBackward", target: filename });
    guard.veranderDoorGebeurtenis({ target: saveIcon });
    guard.samenstellen(true, filename); guard.samenstellen(false, filename);
    expect(inOpslaanAls(filename)).toBe(true); expect(current()).toBe(true);
  });
  it("requires the real dialog role and both application classes", () => {
    for (const target of [null, {}, element(null), element(null, "menu", ["office-dialoog", "opslaanals"]),
      element(null, "dialog", ["opslaanals"]), element(null, "dialog", ["office-dialoog"])])
      expect(inOpslaanAls(target)).toBe(false);
  });
  it("uses the nearest dialog, so a nested/other dialog still invalidates", () => {
    const other = element(dialog, "dialog", ["office-dialoog", "zoeken"]), input = element(other);
    expect(inOpslaanAls(input)).toBe(false);
    const { guard, current } = delivered();
    guard.toets({ ...key("X"), target: input }); expect(current()).toBe(false);
    const pointer = delivered(); pointer.guard.veranderDoorGebeurtenis({ target: input });
    expect(pointer.current()).toBe(false);
  });
  it("does not revive a document composition cancelled before opening Save As", () => {
    const { guard, current } = delivered();
    guard.samenstellen(true); guard.samenstellen(false, filename);
    expect(current()).toBe(false);
    const e = paste(), next = guard.begin(e); e.preventDefault(); guard.geleverd(e);
    expect(next()).toBe(true);
  });
});

describe("paste event delivery and later activity", () => {
  it("does not infer delivery from capture/defaultPrevented", () => {
    const guard = new PlakBewaking(), event = paste(), current = guard.begin(event);
    event.preventDefault(); expect(current()).toBe(false);
    const other = paste(); other.preventDefault(); guard.geleverd(other); expect(current()).toBe(false);
    guard.geleverd(event); expect(current()).toBe(true);
  });
  it("refuses an unhandled event and a superseded request", () => {
    const guard = new PlakBewaking(), e = paste(), current = guard.begin(e);
    guard.geleverd(e); expect(current()).toBe(false);
    e.preventDefault(); guard.geleverd(e); expect(current()).toBe(true);
    guard.begin(paste()); expect(current()).toBe(false);
  });
  it.each([key("ArrowLeft"), key("Home"), key("a", true), key("z", true), key("v", true), key("X")])(
    "invalidates on navigation/editing command %j", event => {
      const { guard, current } = delivered(); guard.toets(event); expect(current()).toBe(false);
    },
  );
  it.each([key("Control"), key("Meta"), key("Shift"), key("s", true), key("c", false, true)])(
    "preserves the pending paste while copying/saving/using modifiers %j", event => {
      const { guard, current } = delivered(); guard.toets(event); expect(current()).toBe(true);
    },
  );
  it("distinguishes the paste input event from later text, deletion and composition", () => {
    const { guard, current } = delivered();
    guard.invoer({ inputType: "insertFromPaste" }); expect(current()).toBe(true);
    guard.invoer({ inputType: "insertText" }); expect(current()).toBe(false);
    const next = delivered(); next.guard.invoer({ inputType: "deleteContentBackward" }); expect(next.current()).toBe(false);
    const composing = delivered(); composing.guard.samenstellen(true); expect(composing.current()).toBe(false);
    composing.guard.samenstellen(false); expect(composing.current()).toBe(false);
  });
  it("invalidates on pointer, mode, remote changes and disposal", () => {
    const a = delivered(); a.guard.verander(); expect(a.current()).toBe(false);
    const b = delivered(); b.guard.sluit(); expect(b.current()).toBe(false);
    const e = paste(); const afterClose = b.guard.begin(e); e.preventDefault(); b.guard.geleverd(e);
    expect(afterClose()).toBe(false);
  });
});

it("keeps SDK errors associated with the same editor and forwards the exact error once", () => {
  const sessionA = {}, sessionB = {};
  const editorA = { getYrsSession: () => sessionA }, editorB = { getYrsSession: () => sessionB };
  const a = { getEditorRef: () => editorA } as unknown as DocxEditorRef;
  const alias = { getEditorRef: () => ({ getYrsSession: () => sessionA }) } as unknown as DocxEditorRef;
  const b = { getEditorRef: () => editorB } as unknown as DocxEditorRef;
  const error = new Error("Synthetic rejected paste"), report = vi.fn();
  expect(tekstEditorFoutVersie(a)).toBe(0);
  meldTekstEditorFout(a, error, report);
  expect(tekstEditorFoutVersie(a)).toBe(1); expect(tekstEditorFoutVersie(b)).toBe(0);
  expect(tekstEditorFoutVersie(alias)).toBe(1);
  expect(report).toHaveBeenCalledExactlyOnceWith(error);
  meldTekstEditorFout(null, error, report);
  expect(tekstEditorFoutVersie(a)).toBe(1); expect(report).toHaveBeenCalledTimes(2);
});

it("does not replace the original error with a failing ref read", () => {
  const ref = { getEditorRef: () => { throw new Error("Viewer API unavailable"); } } as unknown as DocxEditorRef;
  const original = new Error("Original SDK error"), report = vi.fn();
  meldTekstEditorFout(ref, original, report);
  expect(report).toHaveBeenCalledExactlyOnceWith(original);
  expect(tekstEditorFoutVersie(ref)).toBe(1);
});
