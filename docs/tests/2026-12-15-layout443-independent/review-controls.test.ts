import { readFileSync } from "node:fs";
import { beforeAll, afterEach, expect, it, vi } from "vitest";
import { initWasm, openPresentation, type PresentationHandle } from "@betteroffice/pptx";
import type { PptxEditorApi } from "@betteroffice/pptx-react";
import { unzipSync } from "fflate";
import { leesOntwerp, wijzigEnkeleLayout } from "../../../src/presentatie/ontwerp";
import { metRijkeNotities } from "../../../src/presentatie/notitiesSessie";

beforeAll(() => initWasm(readFileSync("node_modules/@betteroffice/pptx/dist/generated/pptx_wasm_bg.wasm")));
const opened: PresentationHandle[] = [];
afterEach(() => { opened.splice(0).forEach(h => h.dispose()); vi.restoreAllMocks(); });
function setup() {
  const h = openPresentation(new Uint8Array(readFileSync("docs/voorbeelden/Ontwerpvisie.pptx")));
  opened.push(h);
  const bytes = h.save(), dias = leesOntwerp(bytes).dias;
  const enabled = { value: true };
  const api = { handle: h, flushPendingInput: vi.fn(async () => {}), commands: { getState: () => ({ enabled: enabled.value }) }, save: () => h.save(), refresh: vi.fn() };
  const request = { selectie: [0], reset: false, layout: h.layouts().find(l => l.id !== dias[0].layout)!.id, versie: h.version(), dias };
  return { h, bytes, api, enabled, request };
}
function parts(a: Uint8Array, b: Uint8Array) { expect(unzipSync(a)).toEqual(unzipSync(b)); }
function edit(h: PresentationHandle) {
  const content = h.readContent();
  if (!content.ok) throw Error("read refused");
  const story = content.stories.find(s => s.text.length > 0)!;
  h.addUndoBoundary(); h.insertText(story.storyId, 0, "Independent edit "); h.addUndoBoundary();
}

it("keeps the actual rich-notes facade handle stable across settled flush, refresh and layout mutation", async () => {
  const { h, bytes, api, request } = setup();
  // Only the unused wider editor surface is omitted; the actual facade and WASM handle are exercised.
  const facade = metRijkeNotities(api as unknown as PptxEditorApi, bytes, vi.fn());
  const before = facade.handle;
  expect(before).toBe(facade.handle);
  await facade.flushPendingInput(); facade.refresh();
  expect(facade.handle).toBe(before);
  expect(await wijzigEnkeleLayout(facade, request, () => true)).toBe(true);
  expect(facade.handle).toBe(before);
  expect(h.snapshot().slides[0].layoutPartPath).toBe(request.layout);
  h.undo(); parts(bytes, h.save());
});

it("same-layout no-op preserves an already existing text edit and its exact Undo/Redo step", async () => {
  const { h, bytes, api, request } = setup();
  edit(h); const edited = h.save(); request.versie = h.version(); request.layout = request.dias[0].layout;
  expect(await wijzigEnkeleLayout(api, request, () => true)).toBe(false);
  parts(edited, h.save()); h.undo(); parts(bytes, h.save()); expect(h.canUndo()).toBe(false);
  h.redo(); parts(edited, h.save());
});

it.each(["readOnly", "dialogClosed", "versionChanged"])("rechecks %s after the actual async flush boundary without invoking the layout operation", async mode => {
  const { h, bytes, api, enabled, request } = setup(); let active = true;
  const op = vi.spyOn(h, "setSlideLayout"), boundary = vi.spyOn(h, "addUndoBoundary");
  api.flushPendingInput.mockImplementation(async () => {
    await Promise.resolve();
    if (mode === "readOnly") enabled.value = false;
    else if (mode === "dialogClosed") active = false;
    else edit(h);
  });
  await expect(wijzigEnkeleLayout(api, request, () => active)).rejects.toThrow();
  expect(op).not.toHaveBeenCalled();
  if (mode !== "versionChanged") { expect(boundary).not.toHaveBeenCalled(); parts(bytes, h.save()); }
  else { expect(h.snapshot().slides[0].layoutPartPath).toBe(request.dias[0].layout); h.undo(); parts(bytes, h.save()); }
});

it("propagates the first flush error without layout call, history boundary, reload or replay", async () => {
  const { h, bytes, api, request } = setup(); const error = Error("flush refused");
  api.flushPendingInput.mockRejectedValue(error);
  const op = vi.spyOn(h, "setSlideLayout"), boundary = vi.spyOn(h, "addUndoBoundary");
  await expect(wijzigEnkeleLayout(api, request, () => true)).rejects.toBe(error);
  expect(api.flushPendingInput).toHaveBeenCalledTimes(1); expect(op).not.toHaveBeenCalled(); expect(boundary).not.toHaveBeenCalled(); parts(bytes, h.save());
});
