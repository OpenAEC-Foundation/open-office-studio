import { describe, expect, it } from "vitest";
import type { RelatieSchema, TabelSchema, VeldSchema } from "../werkkopie/contract.ts";
import {
  BLOK_BREEDTE,
  KOP_HOOGTE,
  RIJ_HOOGTE,
  TUSSENRUIMTE,
  UITLOOP,
  blokHoogte,
  kardinaliteit,
  leesPosities,
  lijnEinden,
  omvang,
  positieSleutel,
  rasterPlaatsing,
} from "./relatie-diagram-logica.ts";

const tabel = (naam: string, velden: VeldSchema[]): TabelSchema => ({ naam, velden, aantal: 0, herkomst: "werkkopie" });
const klant = tabel("Klant", [
  { naam: "Id", soort: "autonummer", primair: true },
  { naam: "Naam", soort: "tekst" },
]);
const order = tabel("Order", [
  { naam: "Id", soort: "autonummer", primair: true },
  { naam: "KlantId", soort: "geheel" },
  { naam: "Datum", soort: "datum" },
]);
const pas = tabel("Pas", [
  { naam: "Nummer", soort: "tekst", primair: true },
  { naam: "KlantId", soort: "geheel", index: { naam: "KlantUniek", uniek: true } },
]);
const relatie = (deel: Partial<RelatieSchema> = {}): RelatieSchema => ({
  naam: "KlantOrder",
  tabel: "Order",
  velden: ["KlantId"],
  naarTabel: "Klant",
  naarVelden: ["Id"],
  integriteit: true,
  ...deel,
});

describe("rasterPlaatsing", () => {
  it("zet de tabellen in een vierkant raster met de hoogste tabel als rijmaat", () => {
    const p = rasterPlaatsing([klant, order, pas]);
    expect(p.Klant).toEqual({ x: 0, y: 0 });
    expect(p.Order).toEqual({ x: BLOK_BREEDTE + TUSSENRUIMTE, y: 0 });
    expect(p.Pas).toEqual({ x: 0, y: blokHoogte(order) + TUSSENRUIMTE });
  });

  it("laat een bewaarde positie staan en plaatst alleen nieuwe tabellen", () => {
    const p = rasterPlaatsing([klant, order], { Order: { x: 500, y: 40 }, Weg: { x: 1, y: 1 } });
    expect(p).toEqual({ Klant: { x: 0, y: 0 }, Order: { x: 500, y: 40 } });
  });

  it("geeft niets terug zonder tabellen", () => {
    expect(rasterPlaatsing([])).toEqual({});
  });
});

describe("kardinaliteit", () => {
  it("is één-op-veel bij een gewone verwijzing naar de sleutel", () => {
    expect(kardinaliteit(relatie(), [klant, order])).toEqual({ van: "∞", naar: "1" });
  });

  it("is één-op-één als het verwijzende veld uniek of zelf de sleutel is", () => {
    expect(kardinaliteit(relatie({ tabel: "Pas" }), [klant, pas])).toEqual({ van: "1", naar: "1" });
    expect(kardinaliteit(relatie({ velden: ["Id"] }), [klant, order])).toEqual({ van: "1", naar: "1" });
  });

  it("toont veel aan de verwezen kant als dat veld niet uniek is en niets wordt afgedwongen", () => {
    expect(kardinaliteit(relatie({ naarVelden: ["Naam"], integriteit: false }), [klant, order])).toEqual({ van: "∞", naar: "∞" });
    expect(kardinaliteit(relatie({ integriteit: false }), [klant, order]).naar).toBe("1");
  });

  it("ziet één veld van een samengestelde sleutel niet als uniek", () => {
    const regel = tabel("Regel", [
      { naam: "OrderId", soort: "geheel", primair: true },
      { naam: "Nr", soort: "geheel", primair: true },
    ]);
    expect(kardinaliteit(relatie({ tabel: "Regel", velden: ["OrderId"], naarTabel: "Order" }), [order, regel]).van).toBe("∞");
  });
});

describe("lijnEinden", () => {
  const yVan = KOP_HOOGTE + 1 * RIJ_HOOGTE + RIJ_HOOGTE / 2;
  const yNaar = KOP_HOOGTE + RIJ_HOOGTE / 2;

  it("verbindt de veldrijen aan de naar elkaar gekeerde zijden", () => {
    const lijn = lijnEinden(relatie(), [klant, order], { Klant: { x: 0, y: 0 }, Order: { x: 300, y: 100 } });
    expect(lijn).toEqual({
      van: { x: 300, y: 100 + yVan },
      vanUit: { x: 300 - UITLOOP, y: 100 + yVan },
      naar: { x: BLOK_BREEDTE, y: yNaar },
      naarUit: { x: BLOK_BREEDTE + UITLOOP, y: yNaar },
    });
  });

  it("draait de zijden om als de verwijzende tabel links staat", () => {
    const lijn = lijnEinden(relatie(), [klant, order], { Klant: { x: 400, y: 0 }, Order: { x: 0, y: 0 } });
    expect(lijn?.van.x).toBe(BLOK_BREEDTE);
    expect(lijn?.naar.x).toBe(400);
    expect(lijn?.naarUit.x).toBe(400 - UITLOOP);
  });

  it("gebruikt bij overlap en bij een relatie binnen één tabel beide keren de rechterzijde", () => {
    const boven = lijnEinden(relatie(), [klant, order], { Klant: { x: 0, y: 0 }, Order: { x: 50, y: 300 } });
    expect(boven?.van.x).toBe(50 + BLOK_BREEDTE);
    expect(boven?.naar.x).toBe(BLOK_BREEDTE);
    const zelf = lijnEinden(relatie({ naarTabel: "Order" }), [order], { Order: { x: 0, y: 0 } });
    expect(zelf?.van).toEqual({ x: BLOK_BREEDTE, y: yVan });
    expect(zelf?.naar).toEqual({ x: BLOK_BREEDTE, y: yNaar });
  });

  it("wijst naar de kop bij een onbekend veld en geeft niets zonder tabel of positie", () => {
    const lijn = lijnEinden(relatie({ velden: ["Weg"] }), [klant, order], { Klant: { x: 0, y: 0 }, Order: { x: 300, y: 0 } });
    expect(lijn?.van.y).toBe(KOP_HOOGTE / 2);
    expect(lijnEinden(relatie(), [klant], { Klant: { x: 0, y: 0 } })).toBeNull();
    expect(lijnEinden(relatie(), [klant, order], { Klant: { x: 0, y: 0 } })).toBeNull();
  });
});

describe("omvang", () => {
  it("omvat alle blokken met marge", () => {
    const o = omvang([klant, order], { Klant: { x: -20, y: 10 }, Order: { x: 300, y: 100 } }, 10);
    expect(o).toEqual({ x: -30, y: 0, breedte: 320 + BLOK_BREEDTE + 20, hoogte: 100 + blokHoogte(order) - 10 + 20 });
  });

  it("is een leeg vlak zonder blokken", () => {
    expect(omvang([], {}, 10)).toEqual({ x: 0, y: 0, breedte: 20, hoogte: 20 });
  });
});

describe("bewaarde posities", () => {
  it("leest geldige punten en laat de rest vallen", () => {
    expect(leesPosities('{"Klant":{"x":3,"y":4},"Fout":{"x":"a","y":1},"Leeg":null}')).toEqual({ Klant: { x: 3, y: 4 } });
    expect(leesPosities("geen json")).toEqual({});
    expect(leesPosities(null)).toEqual({});
    expect(leesPosities("[1]")).toEqual({});
  });

  it("maakt een sleutel per database", () => {
    expect(positieSleutel({ naam: "a.accdb", sha256: "abc" })).toBe("openaec-database-relatiediagram:abc");
    expect(positieSleutel({ naam: "a.accdb", sha256: "" })).toBe("openaec-database-relatiediagram:a.accdb");
  });
});
