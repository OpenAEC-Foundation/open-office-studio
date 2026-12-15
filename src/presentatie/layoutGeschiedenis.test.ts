import { readFileSync } from "node:fs";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  initWasm,
  openPresentation,
  type PresentationHandle,
} from "@betteroffice/pptx";
import type { PptxEditorApi } from "@betteroffice/pptx-react";
import { unzipSync } from "fflate";
import { Pakket } from "../grafieken/pakket";
import { attr, kind, leesXml, zoekAlle } from "../grafieken/xml";
import {
  enkeleLayoutMetGeschiedenis,
  leesOntwerp,
  OntwerpFout,
  pasLayoutToe,
  wijzigEnkeleLayout,
  type EnkeleLayoutWijziging,
} from "./ontwerp";

beforeAll(() =>
  initWasm(
    readFileSync(
      "node_modules/@betteroffice/pptx/dist/generated/pptx_wasm_bg.wasm",
    ),
  ),
);
const handles: PresentationHandle[] = [];
afterEach(() => {
  handles.splice(0).forEach((h) => h.dispose());
  vi.restoreAllMocks();
});
const open = (bytes: Uint8Array) => {
  const h = openPresentation(bytes);
  handles.push(h);
  return h;
};
function fixture() {
  const p = new Pakket(
    new Uint8Array(readFileSync("docs/voorbeelden/Ontwerpvisie.pptx")),
  );
  const pad = leesOntwerp(p.inpakken()).dias[0].pad,
    xml = p.lees(pad);
  const tree = kind(kind(leesXml(xml), "cSld"), "spTree")!;
  const sp = `<p:sp xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:nvSpPr><p:cNvPr id="999" name="Layout history title"/><p:cNvSpPr/><p:nvPr><p:ph type="title" idx="0"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="700000" y="800000"/><a:ext cx="4000000" cy="1000000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>Layout history title</a:t></a:r></a:p></p:txBody></p:sp>`;
  p.schrijf(
    pad,
    xml.slice(0, tree.inhoudEind) + sp + xml.slice(tree.inhoudEind),
  );
  p.schrijf(
    "customXml/layout-history.xml",
    '<preserve xmlns="urn:oos:history">unknown Ω</preserve>',
  );
  return p.inpakken();
}
function equalParts(a: Uint8Array, b: Uint8Array) {
  const x = unzipSync(a),
    y = unzipSync(b);
  expect(Object.keys(y).sort()).toEqual(Object.keys(x).sort());
  for (const k of Object.keys(x)) expect(y[k], k).toEqual(x[k]);
}
function setup() {
  const h = open(fixture());
  const flush = vi.fn(async () => {}),
    enabled = { value: true };
  const api = {
    handle: h,
    flushPendingInput: flush,
    commands: {
      getState: () => ({ enabled: enabled.value }),
    } as PptxEditorApi["commands"],
  };
  const bytes = h.save(),
    info = leesOntwerp(bytes);
  const request: EnkeleLayoutWijziging = {
    selectie: [0],
    reset: false,
    versie: h.version(),
    dias: info.dias,
    layout: h.layouts().find((l) => l.id !== info.dias[0].layout)!.id,
  };
  return { h, api, request, flush, enabled, bytes };
}

describe("één bestaande dia-indeling met behoud van geschiedenis", () => {
  it("behoudt voorafgaande titelbewerking, echte Undo/Undo/Redo/Redo, alle pakketdelen en fresh engine", async () => {
    const { h, api, request } = setup();
    const original = h.save(),
      slide = h.snapshot().slides[0];
    const shape = slide.shapes.find((s) => s.sourceId === 999)!;
    const content = h.readContent();
    expect(content.ok).toBe(true);
    if (!content.ok) throw Error("read refused");
    const story = content.stories.find((s) => s.shapeId === shape.id)!;
    h.addUndoBoundary();
    h.insertText(story.storyId, 0, "Edited ");
    h.addUndoBoundary();
    const edited = h.save();
    request.versie = h.version();
    request.dias = leesOntwerp(edited).dias;
    const legacy = pasLayoutToe(edited, [0], request.layout, false);
    expect(await wijzigEnkeleLayout(api, request, () => true)).toBe(true);
    const applied = h.save();
    const parts = unzipSync(edited),
      changed = unzipSync(applied);
    const rel = Pakket.relsPad(request.dias[0].pad);
    expect(Object.keys(changed).sort()).toEqual(Object.keys(parts).sort());
    for (const k of Object.keys(parts).filter((k) => k !== rel))
      expect(changed[k], k).toEqual(parts[k]);
    expect(new Pakket(applied).relaties(request.dias[0].pad)).toEqual(
      new Pakket(legacy).relaties(request.dias[0].pad),
    );
    const xml = new Pakket(applied).lees(request.dias[0].pad);
    const ph = zoekAlle(leesXml(xml), "sp").find(
      (s) => attr(kind(kind(s, "nvSpPr"), "cNvPr"), "id") === "999",
    )!;
    expect(attr(kind(kind(kind(ph, "nvSpPr"), "nvPr"), "ph"), "type")).toBe(
      "title",
    );
    expect(xml).toContain("Edited Layout history title");
    expect(h.snapshot().slides[0].layoutPartPath).toBe(request.layout);
    h.undo();
    equalParts(edited, h.save());
    h.undo();
    equalParts(original, h.save());
    h.redo();
    equalParts(edited, h.save());
    h.redo();
    equalParts(applied, h.save());
    const fresh = open(h.save());
    equalParts(applied, fresh.save());
    expect(fresh.snapshot().slides[0].layoutPartPath).toBe(request.layout);
    expect(
      new Pakket(fresh.save()).lees("customXml/layout-history.xml"),
    ).toContain("unknown Ω");
  });

  it("laat dezelfde indeling een echte no-op zonder nieuwe history-entry", async () => {
    const { h, api, request, bytes } = setup();
    request.layout = request.dias[0].layout;
    const op = vi.spyOn(h, "setSlideLayout"),
      boundary = vi.spyOn(h, "addUndoBoundary");
    const version = h.version();
    expect(await wijzigEnkeleLayout(api, request, () => true)).toBe(false);
    expect(op).not.toHaveBeenCalled();
    expect(boundary).not.toHaveBeenCalled();
    expect(h.canUndo()).toBe(false);
    expect(h.version()).toBe(version);
    equalParts(bytes, h.save());
  });

  it.each([
    { selectie: [-1] },
    { selectie: [999] },
    { selectie: [NaN] },
    { selectie: [Infinity] },
    { selectie: [0.5] },
    { selectie: [] },
  ])(
    "weigert ongeldige selectie $selectie vóór flush/input",
    async ({ selectie }) => {
      const { h, api, request, flush, bytes } = setup();
      request.selectie = selectie;
      await expect(
        wijzigEnkeleLayout(api, request, () => true),
      ).rejects.toBeInstanceOf(OntwerpFout);
      expect(flush).not.toHaveBeenCalled();
      expect(h.canUndo()).toBe(false);
      equalParts(bytes, h.save());
    },
  );

  it("weigert meerdere dia's en reset; die blijven uitsluitend op hun bestaande herlaadroute", async () => {
    const { api, request, h, bytes, flush } = setup();
    expect(enkeleLayoutMetGeschiedenis([0, 0], false)).toBe(true);
    expect(enkeleLayoutMetGeschiedenis([0, 1], false)).toBe(false);
    expect(enkeleLayoutMetGeschiedenis([0], true)).toBe(false);
    for (const r of [
      { ...request, selectie: [0, 1] },
      { ...request, reset: true },
    ])
      await expect(
        wijzigEnkeleLayout(api, r, () => true),
      ).rejects.toBeInstanceOf(OntwerpFout);
    expect(flush).not.toHaveBeenCalled();
    equalParts(bytes, h.save());
    expect(
      leesOntwerp(pasLayoutToe(bytes, [0, 1], request.layout, false))
        .dias.slice(0, 2)
        .every((d) => d.layout === request.layout),
    ).toBe(true);
    expect(
      leesOntwerp(pasLayoutToe(bytes, [0], request.layout, true)).dias[0]
        .layout,
    ).toBe(request.layout);
  });

  it("weigert ontbrekende layout/oud doel en read-only zonder mutatie", async () => {
    const { api, request, enabled, h, bytes, flush } = setup();
    await expect(
      wijzigEnkeleLayout(
        api,
        { ...request, layout: "ppt/slideLayouts/missing.xml" },
        () => true,
      ),
    ).rejects.toBeInstanceOf(OntwerpFout);
    const dias = request.dias.map((d, i) =>
      i ? d : { ...d, pad: "ppt/slides/missing.xml" },
    );
    await expect(
      wijzigEnkeleLayout(api, { ...request, dias }, () => true),
    ).rejects.toBeInstanceOf(OntwerpFout);
    enabled.value = false;
    await expect(
      wijzigEnkeleLayout(api, request, () => true),
    ).rejects.toBeInstanceOf(OntwerpFout);
    expect(flush).not.toHaveBeenCalled();
    equalParts(bytes, h.save());
  });

  it("weigert busy/verborgen/vervangen context en een verandering tijdens echte flush", async () => {
    const { api, request, h, bytes, flush } = setup();
    await expect(
      wijzigEnkeleLayout(api, request, () => false),
    ).rejects.toBeInstanceOf(OntwerpFout);
    expect(flush).not.toHaveBeenCalled();
    let active = true;
    flush.mockImplementation(async () => {
      active = false;
    });
    await expect(
      wijzigEnkeleLayout(api, request, () => active),
    ).rejects.toBeInstanceOf(OntwerpFout);
    equalParts(bytes, h.save());
    flush.mockImplementation(async () => {
      h.setSlideLayout(h.snapshot().slides[0].id, request.layout);
    });
    const op = vi.spyOn(h, "setSlideLayout");
    await expect(
      wijzigEnkeleLayout(api, request, () => true),
    ).rejects.toBeInstanceOf(OntwerpFout);
    expect(op).toHaveBeenCalledTimes(1); // Alleen de externe flush-wijziging; geen stale eigen bewerking.
  });

  it("bindt ook handle-identiteit, niet alleen een mogelijk gelijke documentversie", async () => {
    const { api, request, h, bytes, flush } = setup();
    const other = open(bytes);
    flush.mockImplementation(async () => {
      api.handle = other;
    });
    await expect(
      wijzigEnkeleLayout(api, request, () => true),
    ).rejects.toBeInstanceOf(OntwerpFout);
    equalParts(bytes, h.save());
    equalParts(bytes, other.save());
    expect(other.canUndo()).toBe(false);
  });

  it("geeft een SDK-fout door zonder herladen, tweede mutatie of replay", async () => {
    const { api, request, h, bytes } = setup();
    const error = Error("SDK refused");
    const op = vi.spyOn(h, "setSlideLayout").mockImplementation(() => {
      throw error;
    });
    await expect(wijzigEnkeleLayout(api, request, () => true)).rejects.toBe(
      error,
    );
    expect(op).toHaveBeenCalledTimes(1);
    equalParts(bytes, h.save());
  });
});
