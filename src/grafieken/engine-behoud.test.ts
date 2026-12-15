import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { openWorkbook } from "@betteroffice/xlsx";
import "../rekenblad/kern-testopzet";
import { leesGrafiek, lijstGrafieken, voegGrafiekToeXlsx } from "./documenten";
import { gegevensUitRaster, herkenKoppen, standaardModel } from "./model";
import { Pakket } from "./pakket";

describe("bestaande grafiekmetadata na gewone celbewerking (#66)", () => {
  it("behoudt tweede as, trendlijn en onbekende XML via save en een verse engine", () => {
    const seed = openWorkbook(new Uint8Array(readFileSync("public/templates/nieuw.xlsx")));
    const raster = [["", "Aantal", "Prijs"], ["Jan", "12", "1200"], ["Feb", "14", "1400"], ["Mar", "16", "1600"]];
    let bytes: Uint8Array, naam: string;
    try {
      naam = seed.sheetInfo().sheetNames[0];
      seed.editCells(0, raster.flatMap((row, r) => row.map((input, col) => ({ row: r, col, input }))));
      bytes = seed.save();
    } finally { seed.dispose(); }
    const model = standaardModel({
      soort: "lijn", titel: "Aantal en prijs", asTitelY: "Aantal", asTitelY2: "Euro",
      asY: { min: 0, max: 20, stap: 5 }, asY2: { min: 0, max: 2000, stap: 500 },
      ...gegevensUitRaster(raster, herkenKoppen(raster), { blad: naam, top: 0, left: 0 }),
    });
    model.reeksen[0].trendlijnen = [{ soort: "linear", naam: "Aantal trend", toonVergelijking: true, toonR2: true }];
    model.reeksen[1].tweedeAs = true;
    const ingevoegd = voegGrafiekToeXlsx(bytes, model, { blad: 0, col: 5, row: 1 });
    const pakket = new Pakket(ingevoegd.bytes);
    const onbekend = '<keep xmlns="urn:chart66:preserve" token="do-not-drop"/>';
    pakket.schrijf(ingevoegd.chartPad, pakket.lees(ingevoegd.chartPad).replace("</c:chartSpace>", `<c:extLst><c:ext uri="chart66-preserve">${onbekend}</c:ext></c:extLst></c:chartSpace>`));
    const bron = pakket.inpakken(), tekening = lijstGrafieken(bron, "xlsx")[0].houderPad;
    // Optional evidence output is local-only; originals are written before any oracle.
    const bewijs = process.env.OOS_CHART66_PROOF;
    if (bewijs) { mkdirSync(resolve(bewijs), { recursive: true }); writeFileSync(resolve(bewijs, "source.xlsx"), bron); }
    const controleer = (uit: Uint8Array) => {
      const p = new Pakket(uit), gelezen = leesGrafiek(uit, ingevoegd.chartPad);
      expect(gelezen.bewerkbaar).toBe(true);
      expect(gelezen.model).toMatchObject({ titel: model.titel, soort: "lijn", asTitelY: "Aantal", asTitelY2: "Euro", asY: model.asY, asY2: model.asY2 });
      expect(gelezen.model.reeksen.map(r => [r.naam, r.waarden, !!r.tweedeAs])).toEqual([["Aantal", [12, 14, 16], false], ["Prijs", [1200, 1400, 1600], true]]);
      expect(gelezen.model.reeksen[0].trendlijnen?.[0]).toMatchObject({ soort: "linear", naam: "Aantal trend", toonVergelijking: true, toonR2: true });
      expect(gelezen.model.reeksen.map(r => r.waardenRef)).toEqual(model.reeksen.map(r => r.waardenRef));
      expect(p.lees(ingevoegd.chartPad)).toContain(onbekend);
      expect(p.bytes(ingevoegd.chartPad)).toEqual(pakket.bytes(ingevoegd.chartPad));
      expect(p.bytes(tekening)).toEqual(pakket.bytes(tekening));
    };
    controleer(bron);
    const eerste = openWorkbook(bron);
    let opgeslagen: Uint8Array;
    try { eerste.editCell(0, 30, 25, "Buiten grafiekbereik"); opgeslagen = eerste.save(); }
    finally { eerste.dispose(); }
    if (bewijs) writeFileSync(resolve(bewijs, "saved.xlsx"), opgeslagen);
    controleer(opgeslagen);
    const vers = openWorkbook(opgeslagen);
    let opnieuw: Uint8Array;
    try {
      const cel = vers.readCells({ ranges: [{ sheetId: vers.sheetInfo().sheetIds[0], range: { kind: "a1", a1: "Z31" } }] });
      expect(cel.ok && cel.ranges[0].cells[0][0].displayText).toBe("Buiten grafiekbereik");
      opnieuw = vers.save();
    }
    finally { vers.dispose(); }
    if (bewijs) writeFileSync(resolve(bewijs, "fresh-resaved.xlsx"), opnieuw);
    controleer(opnieuw);
  });
});
