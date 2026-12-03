import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { openWorkbook } from "@betteroffice/xlsx";
import "../rekenblad/kern-testopzet";
import {
  bladnamen,
  grafiekbladen,
  leesGrafiek,
  lijstGrafieken,
  verplaatsGrafiekNaarEigenBlad,
  voegGrafiekToeXlsx,
} from "./documenten.ts";
import { GrafiekFout } from "./fouten.ts";
import { kiesGrafiekblad } from "./grafiekblad.ts";
import { gegevensUitRaster, herkenKoppen, standaardModel } from "./model.ts";
import { REL, TYPE } from "./pakket.ts";

const delen = (bytes: Uint8Array) =>
  Object.fromEntries(Object.entries(unzipSync(bytes)).map(([n, b]) => [n, strFromU8(b)]));

function metGrafiek() {
  const raster = [
    ["", "Beton", "Staal"],
    ["2024", "12", "8"],
    ["2025", "14", "9"],
  ];
  const model = standaardModel({
    titel: "Materiaal",
    ...gegevensUitRaster(raster, herkenKoppen(raster), { blad: "Blad 1", top: 0, left: 0 }),
  });
  const bron = new Uint8Array(readFileSync("public/templates/nieuw.xlsx"));
  return voegGrafiekToeXlsx(bron, model, { blad: 0, col: 4, row: 1 }).bytes;
}

describe("grafiek op een eigen blad (#66)", () => {
  it("verplaatst de grafiek naar een grafiekblad en registreert dat in het werkboek", () => {
    const voor = metGrafiek();
    const g = lijstGrafieken(voor, "xlsx")[0];
    const r = verplaatsGrafiekNaarEigenBlad(voor, g, " Grafiek 1 ");
    const z = delen(r.bytes);

    expect(r).toMatchObject({ blad: 1, naam: "Grafiek 1", bladPad: "xl/chartsheets/sheet1.xml" });
    expect(bladnamen(r.bytes)).toEqual([...bladnamen(voor), "Grafiek 1"]);
    expect(z[r.bladPad]).toMatch(/<chartsheet\b[^>]*>.*<drawing r:id="rId1"\/><\/chartsheet>$/s);
    expect(z[r.tekening]).toContain("<xdr:absoluteAnchor>");
    expect(z["xl/_rels/workbook.xml.rels"]).toContain(`Type="${REL.chartsheet}" Target="chartsheets/sheet1.xml"`);
    expect(z["[Content_Types].xml"]).toContain(`PartName="/${r.bladPad}" ContentType="${TYPE.chartsheet}"`);
    expect(z["[Content_Types].xml"]).toContain(`PartName="/${r.tekening}" ContentType="${TYPE.drawing}"`);

    // Het anker is van het werkblad af; de grafiek zelf is byte-gelijk gebleven.
    expect(z[g.houderPad]).not.toContain("twoCellAnchor");
    expect(z[`xl/drawings/_rels/${g.houderPad.split("/").pop()}.rels`]).not.toContain("chart1.xml");
    expect(z[g.chartPad]).toBe(delen(voor)[g.chartPad]);

    const na = lijstGrafieken(r.bytes, "xlsx");
    expect(na).toHaveLength(1);
    expect(na[0]).toMatchObject({ chartPad: g.chartPad, houderPad: r.tekening, blad: 1, bladNaam: "Grafiek 1", bewerkbaar: true });
    expect(grafiekbladen(r.bytes)).toEqual([{ blad: 1, naam: "Grafiek 1", chartPad: g.chartPad }]);
    expect(leesGrafiek(r.bytes, g.chartPad).model.titel).toBe("Materiaal");
  });

  it("weigert een bestaande bladnaam, een onbekende grafiek en een grafiek die al op een eigen blad staat", () => {
    const voor = metGrafiek();
    const g = lijstGrafieken(voor, "xlsx")[0];
    expect(() => verplaatsGrafiekNaarEigenBlad(voor, g, bladnamen(voor)[0])).toThrow(GrafiekFout);
    expect(() => verplaatsGrafiekNaarEigenBlad(voor, { ...g, rid: "rId99" }, "Grafiek 1")).toThrow(GrafiekFout);
    const na = verplaatsGrafiekNaarEigenBlad(voor, g, "Grafiek 1").bytes;
    expect(() => verplaatsGrafiekNaarEigenBlad(na, lijstGrafieken(na, "xlsx")[0], "Grafiek 2")).toThrow(GrafiekFout);
  });

  it("behoudt een grafiekblad wanneer de rekenkern het werkboek opslaat", () => {
    const voor = metGrafiek();
    const metBlad = verplaatsGrafiekNaarEigenBlad(voor, lijstGrafieken(voor, "xlsx")[0], "Grafiek 1").bytes;
    const h = openWorkbook(metBlad);
    try {
      expect(h.sheetInfo().sheetNames).toEqual(["Blad 1", "Grafiek 1"]);
      const catalogus = h.readCells({ ranges: [] });
      expect(catalogus.ok && catalogus.sheets.map((b) => b.editable)).toEqual([true, false]);
      h.editCell(0, 5, 0, "wijziging");
      // Ook na verplaatsen en hernoemen van het blad in de werkmap.
      h.applyOps([
        { type: "moveSheet", from: 1, to: 0 },
        { type: "renameSheet", sheet: 0, name: "Overzicht" },
      ]);
      const opgeslagen = h.save();
      const z = delen(opgeslagen);
      const bron = delen(metBlad);
      for (const pad of [
        "xl/chartsheets/sheet1.xml",
        "xl/chartsheets/_rels/sheet1.xml.rels",
        "xl/drawings/drawing2.xml",
        "xl/drawings/_rels/drawing2.xml.rels",
        "xl/charts/chart1.xml",
      ])
        expect(z[pad], pad).toBe(bron[pad]);
      expect(z["[Content_Types].xml"]).toContain(TYPE.chartsheet);
      expect(bladnamen(opgeslagen)).toEqual(["Overzicht", "Blad 1"]);
      expect(grafiekbladen(opgeslagen)).toEqual([{ blad: 0, naam: "Overzicht", chartPad: "xl/charts/chart1.xml" }]);
    } finally {
      h.dispose();
    }
  });

  it("koppelt een blad in de werkmap aan het geladen grafiekblad, ook na verplaatsen of hernoemen", () => {
    const geladen = [{ naam: "Grafiek 1" }, { naam: "Grafiek 2" }];
    const blad = (naam: string, bewerkbaar = true) => ({ naam, bewerkbaar });
    const bladen = [blad("grafiek 2", false), blad("Blad 1"), blad("Grafiek 1", false)];
    expect(kiesGrafiekblad(geladen, bladen, 0)).toBe(geladen[1]);
    expect(kiesGrafiekblad(geladen, bladen, 1)).toBeNull();
    expect(kiesGrafiekblad(geladen, bladen, 2)).toBe(geladen[0]);
    // Hernoemd: het enige niet-bewerkbare blad met een onbekende naam.
    const hernoemd = [blad("Blad 1"), blad("Beveiligd", true), blad("Omzet", false), blad("Grafiek 2", false)];
    expect(kiesGrafiekblad(geladen, hernoemd, 2)).toBe(geladen[0]);
    expect(kiesGrafiekblad(geladen, hernoemd, 1)).toBeNull();
    expect(kiesGrafiekblad(geladen, hernoemd, 9)).toBeNull();
    expect(kiesGrafiekblad([], hernoemd, 2)).toBeNull();
  });
});
