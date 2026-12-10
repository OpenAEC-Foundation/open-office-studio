import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openWorkbook, type WorkbookHandle } from "@betteroffice/xlsx";
import type { XlsxEditorApi } from "@betteroffice/xlsx-react";
import { maxInvoegen, voegAantalIn } from "./aantalInvoegen";

// Test the production selection reader/caller with an explicit DOM-read fixture.
// This models selection state; it is not evidence of browser input/focus.
const selection = vi.hoisted(() => ({ address: "A1", rows: 1, columns: 1, readOnly: false }));
vi.mock("../lint/editorApi", () => ({
  zichtbaarElement: () => ({ querySelector: () => ({ value: selection.address }), querySelectorAll: () => [] }),
  meldWijziging: vi.fn(),
}));

const template = readFileSync("public/templates/nieuw.xlsx");
const handles: WorkbookHandle[] = [];
function setup() {
  const h = openWorkbook(template);
  handles.push(h);
  const apply = vi.spyOn(h, "applyOps");
  const api = {
    handle: h,
    version: vi.fn(async () => h.version()),
    commands: { getState: (id: string) => id === "merge"
      ? { value: { rows: selection.rows, columns: selection.columns } }
      : { disabledReason: selection.readOnly ? { code: "read-only" } : undefined } },
  } as unknown as XlsxEditorApi;
  return { h, apply, api };
}
afterEach(() => {
  for (const h of handles.splice(0)) h.dispose();
  Object.assign(selection, { address: "A1", rows: 1, columns: 1, readOnly: false });
  vi.restoreAllMocks();
});

describe("independent #376 production-caller guard regressions", () => {
  it.each([NaN, Infinity, -Infinity, -1, 0, 1.5, 1048576])("rejects invalid row count %s before engine/version await", async (count) => {
    const { api, apply, h } = setup();
    const version = h.version();
    await expect(voegAantalIn(api, "rij", "voor", count)).rejects.toThrow();
    expect(api.version).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
    expect(h.version()).toBe(version);
  });
  it.each(["rij", "kolom"] as const)("rejects after-last %s and count beyond the exact remaining edge", async (axis) => {
    const { api, apply } = setup();
    selection.address = "XFD1048576";
    await expect(voegAantalIn(api, axis, "na", 1)).rejects.toThrow();
    await expect(voegAantalIn(api, axis, "voor", 2)).rejects.toThrow();
    expect(apply).not.toHaveBeenCalled();
    await voegAantalIn(api, axis, "voor", 1);
    expect(apply).toHaveBeenCalledExactlyOnceWith([{ type: axis === "rij" ? "insertRows" : "insertCols", sheet: 0,
      at: axis === "rij" ? 1048575 : 16383, count: 1 }]);
  });
  it("uses current selection when submitted, rather than a previously computed dialog limit", async () => {
    const { api, apply } = setup();
    expect(maxInvoegen("rij", { top: 0, bottom: 0, left: 0, right: 0 }, "na")).toBe(1048575);
    selection.address = "A1048576";
    await expect(voegAantalIn(api, "rij", "na", 1)).rejects.toThrow();
    expect(apply).not.toHaveBeenCalled();
  });
  it("rejects a document version changed during the asynchronous version read", async () => {
    const { api, apply, h } = setup();
    const original = h.version();
    api.version = vi.fn(async () => { h.editCell(0, 0, 0, "concurrent edit"); return original; });
    await expect(voegAantalIn(api, "rij", "voor", 1)).rejects.toThrow();
    expect(apply).not.toHaveBeenCalled();
    expect(h.cell(0, 0, 0).input).toBe("concurrent edit");
  });
  it("rejects read-only state entered during the version await", async () => {
    const { api, apply, h } = setup();
    api.version = vi.fn(async () => { selection.readOnly = true; return h.version(); });
    await expect(voegAantalIn(api, "rij", "voor", 1)).rejects.toThrow();
    expect(apply).not.toHaveBeenCalled();
  });
  it("executes one bulk operation and retains shifted formula/value after save/reopen and Undo", async () => {
    const { api, apply, h } = setup();
    h.editCells(0, [{ row: 1, col: 0, input: "7" }, { row: 1, col: 1, input: "=A2*6" }]);
    selection.address = "A2";
    await voegAantalIn(api, "rij", "voor", 3);
    expect(apply).toHaveBeenCalledExactlyOnceWith([{ type: "insertRows", sheet: 0, at: 1, count: 3 }]);
    const reopened = openWorkbook(h.save());
    handles.push(reopened);
    expect(reopened.cell(0, 4, 0).input).toBe("7");
    expect(reopened.cell(0, 4, 1).input).toBe("=A5*6");
    h.undo();
    expect(h.cell(0, 1, 0).input).toBe("7");
    expect(h.cell(0, 1, 1).input).toBe("=A2*6");
  });
});
