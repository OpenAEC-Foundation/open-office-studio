import { describe, expect, it, vi } from "vitest";
import type { DocxPluginRect } from "@betteroffice/docx-react";
import { maakGreepProjectie } from "./greepProjectie";

function proef(schaalX = 1, schaalY = schaalX) {
  const staat = { x: 113.25, y: -76.5, schaalX, schaalY };
  const vakken = new Map([[0, { x: 4.5, y: 12.25, width: 800, height: 1000 }], [1, { x: 24.5, y: 1032.25, width: 800, height: 1000 }]]);
  const geometry = {
    dom: { getPageBounds: vi.fn((p: number) => vakken.get(p) ?? null) },
    toOverlayRect: vi.fn((r: DocxPluginRect): DocxPluginRect | null => ({ x: staat.x + r.x * staat.schaalX, y: staat.y + r.y * staat.schaalY, width: r.width * staat.schaalX, height: r.height * staat.schaalY })),
  };
  const oud = (pagina: number, x: number, y: number, width: number, height: number) => {
    const b = geometry.dom.getPageBounds(pagina);
    return b ? geometry.toOverlayRect({ x: b.x + x, y: b.y + y, width, height }) : null;
  };
  return { geometry, staat, vakken, oud };
}

function gelijk(a: DocxPluginRect | null, b: DocxPluginRect | null) {
  expect(!!a).toBe(!!b);
  if (a && b) for (const k of ["x", "y", "width", "height"] as const) expect(a[k]).toBeCloseTo(b[k], 8);
}

describe("tabelgreepgeometrie binnen één render", () => {
  it("deelt de metingen van 27 grepen op twee pagina's", () => {
    const p = proef(1.25), rects = Array.from({ length: 27 }, (_, i) => [i % 2, i * 3.5, i + 0.25, 7, 200] as const);
    const verwacht = rects.map(r => p.oud(...r));
    p.geometry.dom.getPageBounds.mockClear(); p.geometry.toOverlayRect.mockClear();
    const projecteer = maakGreepProjectie(p.geometry);
    rects.forEach((r, i) => gelijk(projecteer(...r), verwacht[i]));
    expect(p.geometry.dom.getPageBounds.mock.calls).toEqual([[0], [1]]);
    expect(p.geometry.toOverlayRect).toHaveBeenCalledTimes(2);
  });
  it.each([0.8, 1, 1.25, 2])("behoudt kolommen, rijen en nulbrede hulplijnen bij schaal %s", schaal => {
    const p = proef(schaal), projecteer = maakGreepProjectie(p.geometry);
    for (const [x, y, w, h] of [[6.25, 2.4, 7, 400], [125.33, 300.125, 7, 10], [0, 0, 0, 500], [0, 500, 700, 0], [-10, 20, 7, 11]])
      gelijk(projecteer(1, x, y, w, h), p.oud(1, x, y, w, h));
  });
  it("houdt de twee schalen afzonderlijk", () => {
    const p = proef(0.8, 1.25), projecteer = maakGreepProjectie(p.geometry);
    gelijk(projecteer(1, -12.25, 3.5, 0, 400), p.oud(1, -12.25, 3.5, 0, 400));
  });
  it("meet bij een nieuwe render opnieuw na scrollen, zoom of verplaatsing", () => {
    const p = proef(), eerste = maakGreepProjectie(p.geometry), oudVak = eerste(0, 5, 6, 7, 8);
    p.staat.x = -20; p.staat.y = 331; p.staat.schaalX = p.staat.schaalY = 1.5;
    p.vakken.set(0, { x: 30, y: 200, width: 800, height: 1000 });
    const volgende = maakGreepProjectie(p.geometry);
    gelijk(volgende(0, 5, 6, 7, 8), p.oud(0, 5, 6, 7, 8));
    gelijk(eerste(0, 5, 6, 7, 8), oudVak);
    expect(volgende(0, 5, 6, 7, 8)).not.toEqual(oudVak);
  });
  it("houdt een ontbrekende pagina alleen voor de huidige render leeg", () => {
    const p = proef(), eerste = maakGreepProjectie(p.geometry);
    expect(eerste(3, 0, 0, 7, 20)).toBeNull(); expect(eerste(3, 4, 5, 7, 20)).toBeNull();
    expect(p.geometry.dom.getPageBounds).toHaveBeenCalledTimes(1); expect(p.geometry.toOverlayRect).not.toHaveBeenCalled();
    p.vakken.set(3, { x: 0, y: 3000, width: 800, height: 1000 });
    expect(maakGreepProjectie(p.geometry)(3, 0, 0, 7, 20)).not.toBeNull();
  });
  it("herprobeert een nog niet gereed overlayvak pas in een volgende render", () => {
    const p = proef(); p.geometry.toOverlayRect.mockReturnValueOnce(null);
    const eerste = maakGreepProjectie(p.geometry);
    expect(eerste(0, 0, 0, 7, 20)).toBeNull(); expect(eerste(0, 1, 2, 7, 20)).toBeNull();
    expect(p.geometry.toOverlayRect).toHaveBeenCalledTimes(1);
    expect(maakGreepProjectie(p.geometry)(0, 0, 0, 7, 20)).not.toBeNull();
  });
  it("leest geen overlay als de DOM-functie ontbreekt", () => {
    const toOverlayRect = vi.fn();
    expect(maakGreepProjectie({ dom: {}, toOverlayRect })(0, 0, 0, 7, 20)).toBeNull();
    expect(toOverlayRect).not.toHaveBeenCalled();
  });
  it("kopieert waarden als de geometrie hetzelfde antwoordobject opnieuw gebruikt", () => {
    const p = proef(), antwoord = { x: 4, y: 7, width: 1, height: 1 };
    p.geometry.toOverlayRect.mockImplementation(() => antwoord);
    const projecteer = maakGreepProjectie(p.geometry), eerst = projecteer(0, 0, 0, 7, 20);
    antwoord.x = 900; projecteer(1, 0, 0, 7, 20);
    gelijk(projecteer(0, 0, 0, 7, 20), eerst);
  });
});
