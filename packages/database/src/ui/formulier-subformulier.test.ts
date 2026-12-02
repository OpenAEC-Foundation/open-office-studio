import { beforeAll, describe, expect, it } from "vitest";
import initSqlJs, { type SqlJsStatic } from "sql.js";
import { nieuweWerkkopie } from "../werkkopie/werkkopie.ts";
import type { RelatieSchema } from "../werkkopie/contract.ts";
import {
  automatischFormulier,
  controleerDefinitie,
  koppelWaarden,
  leesFormulierDefinitie,
  nieuwSubformulier,
  subformulierQuery,
  subformulierVoorstellen,
  type Subformulier,
} from "./formulier-logica.ts";

const klant = { naam: "Klant", velden: [{ naam: "ID", soort: "autonummer" as const, primair: true }, { naam: "Naam", soort: "tekst" as const }] };
const order = {
  naam: "Order",
  velden: [
    { naam: "ID", soort: "autonummer" as const, primair: true },
    { naam: "KlantID", soort: "geheel" as const },
    { naam: "Bedrag", soort: "valuta" as const },
    { naam: "Bon", soort: "binair" as const },
  ],
};
const relatie: RelatieSchema = { naam: "KlantOrder", tabel: "Order", velden: ["KlantID"], naarTabel: "Klant", naarVelden: ["ID"], integriteit: false };
const sub: Subformulier = { tabel: "Order", label: "Order", koppeling: [{ kind: "KlantID", ouder: "ID" }], velden: ["ID", "Bedrag"] };

describe("Subformulier in een formulier", () => {
  it("stelt subformulieren voor uit de relaties naar de bron", () => {
    expect(subformulierVoorstellen("klant", [relatie], [klant, order])).toEqual([sub]);
    // De andere kant van de relatie en een verdwenen tabel leveren niets op.
    expect(subformulierVoorstellen("Order", [relatie], [klant, order])).toEqual([]);
    expect(subformulierVoorstellen("Klant", [relatie], [klant])).toEqual([]);
    expect(nieuwSubformulier(order, [{ kind: "", ouder: "" }]).velden).toEqual(["ID", "KlantID", "Bedrag"]);
  });

  it("bouwt de query met één parameter per koppelveld", () => {
    expect(subformulierQuery(sub)).toBe("SELECT [ID], [Bedrag] FROM [Order] WHERE [KlantID] = ?");
    expect(subformulierQuery({ ...sub, koppeling: [...sub.koppeling, { kind: "Jaar", ouder: "Jaar" }] })).toBe(
      "SELECT [ID], [Bedrag] FROM [Order] WHERE [KlantID] = ? AND [Jaar] = ?",
    );
    expect(subformulierQuery({ ...sub, velden: [] })).toBeNull();
    expect(subformulierQuery({ ...sub, koppeling: [] })).toBeNull();
    expect(subformulierQuery({ ...sub, koppeling: [{ kind: "KlantID", ouder: "" }] })).toBeNull();
    expect(subformulierQuery({ ...sub, tabel: "" })).toBeNull();
  });

  it("leest de koppelwaarden van het huidige record", () => {
    expect(koppelWaarden(sub, { id: 7, Naam: "Anna" })).toEqual({ KlantID: 7 });
    // Een nieuw record heeft nog geen sleutel: geen rijen en niets toe te voegen.
    expect(koppelWaarden(sub, {})).toBeNull();
    expect(koppelWaarden(sub, { ID: null })).toBeNull();
  });

  it("bewaart het subformulier met het formulier en leest het terug", () => {
    const def = { ...automatischFormulier("Klanten", klant.velden), subformulieren: [sub] };
    expect(leesFormulierDefinitie(JSON.parse(JSON.stringify(def)), "Klanten").subformulieren).toEqual([sub]);
    expect(leesFormulierDefinitie({ velden: [] }, "x")).not.toHaveProperty("subformulieren");
    expect(leesFormulierDefinitie({ subformulieren: [{ tabel: "Order", koppeling: [{ kind: "KlantID" }, 3], velden: ["ID", 4] }, "x"] }, "x").subformulieren).toEqual([
      { tabel: "Order", label: "Order", koppeling: [{ kind: "KlantID", ouder: "" }], velden: ["ID"] },
    ]);
  });

  it("keurt een onvolledig subformulier af", () => {
    const basis = automatischFormulier("Klanten", klant.velden);
    expect(controleerDefinitie({ ...basis, subformulieren: [sub] })).toEqual([]);
    expect(controleerDefinitie({ ...basis, subformulieren: [{ ...sub, velden: [] }] })).toHaveLength(1);
    expect(controleerDefinitie({ ...basis, velden: [], subformulieren: [sub] })).toEqual([]);
  });

  describe("op de werkkopie", () => {
    let SQL: SqlJsStatic;
    beforeAll(async () => {
      SQL = await initSqlJs();
    });

    it("toont, wijzigt, voegt toe en verwijdert de rijen van het huidige record", async () => {
      const w = nieuweWerkkopie(SQL, "Voorbeeld", []);
      await w.maakTabel(klant);
      await w.maakTabel(order);
      await w.maakRelatie(relatie);
      const anna = await w.voegToe("Klant", { Naam: "Anna" });
      const bert = await w.voegToe("Klant", { Naam: "Bert" });
      await w.voegToe("Order", { KlantID: anna, Bedrag: 10 });
      await w.voegToe("Order", { KlantID: bert, Bedrag: 7.5 });

      const [voorstel] = subformulierVoorstellen("Klant", await w.relaties(), await w.tabellen());
      expect(voorstel).toEqual({ ...sub, velden: ["ID", "Bedrag"] });
      const sql = subformulierQuery(voorstel)!;
      const rijenVan = async (rowid: number) => {
        const koppel = koppelWaarden(voorstel, (await w.rij("Klant", rowid))!.waarden)!;
        return { koppel, r: await w.query(sql, { parameters: voorstel.koppeling.map((k) => koppel[k.kind]) }) };
      };

      const { koppel, r } = await rijenVan(anna);
      expect(r.rijen).toEqual([[1, 10]]);
      expect(r.bron).toEqual({ tabel: "Order", rowids: [1] });

      // Een nieuwe rij krijgt het koppelveld van het huidige record.
      const nieuw = await w.voegToe("Order", { Bedrag: 25, ...koppel });
      await w.wijzig("Order", r.bron!.rowids[0], { Bedrag: 12 });
      expect((await rijenVan(anna)).r.rijen).toEqual([[1, 12], [nieuw, 25]]);

      // Een ander record: het raster volgt.
      expect((await rijenVan(bert)).r.rijen).toEqual([[2, 7.5]]);

      await w.verwijder("Order", nieuw);
      expect((await rijenVan(anna)).r.rijen).toEqual([[1, 12]]);
      await w.sluit();
    });
  });
});
