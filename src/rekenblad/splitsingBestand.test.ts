import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Pakket } from "../grafieken/pakket";
import { werkbladDeel } from "./pakket";
import { eersteGrootte, meetRuimte, splitsStand, zetSplitsing } from "./splitsing";
import { bewaarSplitsing, laadSplitsing, leesSplitsing, schrijfSplitsing } from "./splitsingBestand";

const leeg = () => new Uint8Array(readFileSync("public/templates/nieuw.xlsx"));
const blad = (bytes: Uint8Array) => {
  const p = new Pakket(bytes);
  return p.lees(werkbladDeel(p, 0).pad);
};

describe("gesplitste weergave in het bestand (#60)", () => {
  it("voegt een venster toe aan een zelfsluitende sheetViews", () => {
    const p = new Pakket(leeg());
    const { pad } = werkbladDeel(p, 0);
    p.schrijf(pad, p.lees(pad).replace(/<sheetViews>[\s\S]*?<\/sheetViews>/, "<sheetViews/>"));
    const uit = schrijfSplitsing(p.inpakken(), 0, { richting: "rechts", eerste: 320 });
    expect(leesSplitsing(uit)).toEqual({ blad: 0, richting: "rechts", eerste: 320 });
  });
  it("schrijft een horizontale splitsing als pane met state=split en leest haar terug", () => {
    const bytes = schrijfSplitsing(leeg(), 0, { richting: "onder", eerste: 200 });
    expect(blad(bytes)).toMatch(/<(\w+:)?pane ySplit="3000" topLeftCell="A1" activePane="bottomLeft" state="split"\/>/);
    expect(leesSplitsing(bytes)).toEqual({ blad: 0, richting: "onder", eerste: 200 });
  });
  it("schrijft een verticale splitsing met xSplit", () => {
    const bytes = schrijfSplitsing(leeg(), 0, { richting: "rechts", eerste: 400 });
    expect(blad(bytes)).toContain('xSplit="6000"');
    expect(leesSplitsing(bytes)).toEqual({ blad: 0, richting: "rechts", eerste: 400 });
  });
  it("vervangt een bestaande splitsing en haalt haar weg als de weergave uit staat", () => {
    const een = schrijfSplitsing(leeg(), 0, { richting: "onder", eerste: 200 });
    const twee = schrijfSplitsing(een, 0, { richting: "onder", eerste: 300 });
    expect(blad(twee).match(/pane /g)).toHaveLength(1);
    expect(leesSplitsing(twee)?.eerste).toBe(300);
    const uit = schrijfSplitsing(twee, 0, null);
    expect(blad(uit)).not.toMatch(/pane /);
    expect(leesSplitsing(uit)).toBeNull();
  });
  it("laat een bestand zonder splitsing en een vastgezette titelrij ongemoeid", () => {
    const bytes = leeg();
    expect(schrijfSplitsing(bytes, 0, null)).toBe(bytes);
    const p = new Pakket(bytes);
    const pad = werkbladDeel(p, 0).pad;
    const xml = p.lees(pad);
    const vast = '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>';
    p.schrijf(pad, xml.replace(/<sheetView\b([^>]*?)\/>/, `<sheetView$1>${vast}</sheetView>`).replace(/<sheetView\b([^>]*[^/])>(?!<pane)/, `<sheetView$1>${vast}`));
    const bevroren = p.inpakken();
    expect(blad(bevroren)).toContain(vast);
    expect(leesSplitsing(bevroren)).toBeNull();
    expect(schrijfSplitsing(bevroren, 0, { richting: "onder", eerste: 200 })).toBe(bevroren);
  });
  it("neemt de splitsing bij openen over en bewaart de stand bij opslaan", () => {
    const handle = { sheetInfo: () => ({ activeSheet: 0 }) };
    laadSplitsing(handle, "met.xlsx", schrijfSplitsing(leeg(), 0, { richting: "rechts", eerste: 250 }));
    expect(splitsStand("met.xlsx")).toMatchObject({ aan: true, richting: "rechts", eersteUitBestand: 250 });
    expect(eersteGrootte("met.xlsx")).toBe(250);
    // Het venster heeft gemeten en zelf een breedte gekozen.
    zetSplitsing("met.xlsx", { breedte: 300, eersteUitBestand: undefined });
    meetRuimte("met.xlsx", 1000);
    expect(leesSplitsing(bewaarSplitsing(handle, leeg()))).toEqual({ blad: 0, richting: "rechts", eerste: 700 });
    zetSplitsing("met.xlsx", { aan: false });
    const zonder = schrijfSplitsing(leeg(), 0, { richting: "onder", eerste: 100 });
    expect(leesSplitsing(bewaarSplitsing(handle, zonder))).toBeNull();
  });
  it("opent een bestand met splitsing in de rekenkern en bewaart haar na opslaan", async () => {
    const xlsx = await import("@betteroffice/xlsx");
    await xlsx.initWasm(readFileSync("node_modules/@betteroffice/xlsx/dist/generated/xlsx_wasm_bg.wasm"));
    const handle = xlsx.openWorkbook(schrijfSplitsing(leeg(), 0, { richting: "onder", eerste: 180 }));
    laadSplitsing(handle, "kern.xlsx", schrijfSplitsing(leeg(), 0, { richting: "onder", eerste: 180 }));
    expect(leesSplitsing(bewaarSplitsing(handle, handle.save()))).toEqual({ blad: 0, richting: "onder", eerste: 180 });
  });
  it("laat de bytes staan voor een werkmap zonder bekende stand", () => {
    const bytes = leeg();
    expect(bewaarSplitsing({ sheetInfo: () => ({ activeSheet: 0 }) }, bytes)).toBe(bytes);
  });
});

it("preserves both axes, the scroll origin and subpixel coordinates when saving a split", async () => {
  const p = new Pakket(schrijfSplitsing(leeg(), 0, { richting: "onder", eerste: 200 }));
  const { pad } = werkbladDeel(p, 0);
  p.schrijf(pad, p.lees(pad).replace('ySplit="3000" topLeftCell="A1"', 'xSplit="1600" ySplit="3002" topLeftCell="D5"'));
  const bytes = p.inpakken();
  expect(schrijfSplitsing(bytes, 0, { richting: "onder", eerste: 200 })).toBe(bytes);
  const xlsx = await import("@betteroffice/xlsx");
  await xlsx.initWasm(readFileSync("vendor/rekenbladengine/xlsx_wasm_bg.wasm"));
  const handle = xlsx.openWorkbook(bytes);
  laadSplitsing(handle, "dual-pane.xlsx", bytes);
  handle.editCell(0, 0, 0, "edited");
  const saved = bewaarSplitsing(handle, handle.save());
  for (const waarde of ['ySplit="3002"', 'xSplit="1600"', 'topLeftCell="D5"']) expect(blad(saved)).toContain(waarde);
  const uit = blad(schrijfSplitsing(saved, 0, { richting: "onder", eerste: 260 }));
  for (const waarde of ['ySplit="3900"', 'xSplit="1600"', 'topLeftCell="D5"']) expect(uit).toContain(waarde);
});
