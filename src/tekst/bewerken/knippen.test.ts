import { afterEach, describe, expect, it, vi } from "vitest";
import type { DocxEditorRef } from "@betteroffice/docx-react";
import { knipTekst } from "./knippen";

// Only the event boundary is simulated; the real helper runs unchanged.
// No system clipboard, browser, document or native app is touched.
class Input {
  constructor(private readonly editor = true) {}
  classList = { contains: (name: string) => this.editor && name === "paged-editor__yrs-input" };
}
afterEach(() => vi.unstubAllGlobals());
function fixture(options: { plain?: string; html?: string; prevented?: boolean; editor?: boolean; returned?: boolean; emit?: boolean } = {}) {
  const listeners = new Set<(e: ClipboardEvent) => void>(), order: string[] = [];
  const remove = vi.fn((_name: string, fn: (e: ClipboardEvent) => void) => listeners.delete(fn));
  vi.stubGlobal("HTMLElement", Input);
  vi.stubGlobal("window", { addEventListener: (_: string, fn: (e: ClipboardEvent) => void) => listeners.add(fn), removeEventListener: remove });
  const exec = vi.fn(() => {
    order.push("copy");
    if (options.emit !== false) for (const fn of listeners) fn({ target: new Input(options.editor ?? true), defaultPrevented: options.prevented ?? true, clipboardData: { getData: (mime: string) => mime === "text/plain" ? options.plain ?? "Selected" : mime === "text/html" ? options.html ?? "" : "" } } as unknown as ClipboardEvent);
    return options.returned ?? true;
  });
  vi.stubGlobal("document", { execCommand: exec });
  const deleteSelection = vi.fn(() => { order.push("delete"); });
  const focus = vi.fn(() => { order.push("focus"); });
  const ref = { focus, getEditorRef: () => ({ deleteSelection }) } as unknown as DocxEditorRef;
  return { ref, exec, focus, deleteSelection, remove, listeners, order };
}
describe("Writer cut preserves the selection until the copy event supplies data", () => {
  it.each([{ plain: "Selected" }, { plain: "", html: "<b>Selected</b>" }])("copies before deletion for an acknowledged MIME payload (%j)", options => {
    const f = fixture(options); expect(knipTekst(f.ref)).toBe(true);
    expect(f.order).toEqual(["focus", "copy", "delete"]); expect(f.deleteSelection).toHaveBeenCalledOnce();
    expect(f.listeners.size).toBe(0); expect(f.remove).toHaveBeenCalledOnce();
  });
  it.each([
    { returned: false }, { prevented: false }, { plain: "", html: "" }, { editor: false }, { emit: false },
  ])("does not delete when copy was not confirmed (%j)", options => {
    const f = fixture(options); expect(knipTekst(f.ref)).toBe(false); expect(f.deleteSelection).not.toHaveBeenCalled(); expect(f.listeners.size).toBe(0);
  });
  it("does not copy or delete without an editor input", () => {
    const f = fixture(); f.ref.getEditorRef = () => null;
    expect(knipTekst(f.ref)).toBe(false); expect(f.focus).not.toHaveBeenCalled(); expect(f.exec).not.toHaveBeenCalled(); expect(f.deleteSelection).not.toHaveBeenCalled();
  });
  it("propagates a copy exception and releases its listener without deleting", () => {
    const f = fixture(); f.exec.mockImplementation(() => { throw Error("clipboard denied"); });
    expect(() => knipTekst(f.ref)).toThrow("clipboard denied"); expect(f.deleteSelection).not.toHaveBeenCalled(); expect(f.listeners.size).toBe(0);
  });
  it("releases its listener if deletion throws, preserving the actual error", () => {
    const f = fixture(); f.deleteSelection.mockImplementation(() => { throw Error("read-only selection"); });
    expect(() => knipTekst(f.ref)).toThrow("read-only selection"); expect(f.listeners.size).toBe(0);
  });
});
