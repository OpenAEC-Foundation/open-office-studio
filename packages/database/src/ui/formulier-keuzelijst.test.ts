import { describe, expect, it } from "vitest";
import { bewerkTekst } from "./invoer.ts";
import {
  automatischFormulier,
  controleerDefinitie,
  keuzelijstQuery,
  keuzes,
  leesFormulierDefinitie,
  metHuidige,
  optiesUitTekst,
} from "./formulier-logica.ts";

describe("Keuzelijst in een formulier", () => {
  const basis = automatischFormulier("Orders", [{ naam: "Status", soort: "tekst" }, { naam: "KlantId", soort: "getal" }]);

  it("leest een vaste lijst uit de tekst van de ontwerper", () => {
    expect(optiesUitTekst("Nieuw\r\n  Bezig \n\nKlaar\nNieuw")).toEqual(["Nieuw", "Bezig", "Klaar"]);
    expect(keuzes({ opties: ["Nieuw", "Klaar"] }, [], String)).toEqual([
      { waarde: "Nieuw", label: "Nieuw" },
      { waarde: "Klaar", label: "Klaar" },
    ]);
  });

  it("bouwt de query voor een lijst uit een tabel", () => {
    expect(keuzelijstQuery({ tabel: "Klanten", waardeVeld: "Id", weergaveVeld: "Naam" })).toBe(
      "SELECT DISTINCT [Id], [Naam] FROM [Klanten] ORDER BY [Naam]",
    );
    expect(keuzelijstQuery({ tabel: "Kla]nten", waardeVeld: "Id", weergaveVeld: "" })).toBe(
      "SELECT DISTINCT [Id], [Id] FROM [Klanten] ORDER BY [Id]",
    );
    expect(keuzelijstQuery({ tabel: "Klanten", waardeVeld: "" })).toBeNull();
    expect(keuzelijstQuery({ opties: ["a"] })).toBeNull();
  });

  it("maakt opties van tabelrijen met de waarde als invoertekst van het veld", () => {
    const k = { tabel: "Klanten", waardeVeld: "Id", weergaveVeld: "Naam" };
    const lijst = keuzes(k, [[1.5, "Jansen"], [2, null], [null, "Leeg"], [2, "Dubbel"]], (w) => bewerkTekst(w, "getal"));
    expect(lijst).toEqual([
      { waarde: "1,5", label: "Jansen" },
      { waarde: "2", label: "2" },
    ]);
  });

  it("toont een lege keuze en een huidige waarde buiten de lijst", () => {
    const lijst = [{ waarde: "1", label: "Jansen" }];
    expect(metHuidige(lijst, "1").map((o) => o.waarde)).toEqual(["", "1"]);
    expect(metHuidige(lijst, "7").map((o) => o.waarde)).toEqual(["", "1", "7"]);
    expect(metHuidige([], "").map((o) => o.waarde)).toEqual([""]);
  });

  it("bewaart de keuzelijst met het formulier en leest hem terug", () => {
    const def = {
      ...basis,
      velden: [
        { ...basis.velden[0], keuzelijst: { opties: ["Nieuw", "Klaar"] } },
        { ...basis.velden[1], keuzelijst: { tabel: "Klanten", waardeVeld: "Id", weergaveVeld: "Naam" } },
      ],
    };
    const terug = leesFormulierDefinitie(JSON.parse(JSON.stringify(def)), "Orders");
    expect(terug.velden).toEqual(def.velden);
    expect(leesFormulierDefinitie(JSON.parse(JSON.stringify(basis)), "Orders").velden[0]).not.toHaveProperty("keuzelijst");
    expect(leesFormulierDefinitie({ velden: [{ veld: "Status", keuzelijst: { opties: ["a", 3] } }] }, "x").velden[0].keuzelijst).toEqual({ opties: ["a"] });
  });

  it("keurt een onvolledige keuzelijst af", () => {
    const met = (keuzelijst: object) => ({ ...basis, velden: [{ ...basis.velden[0], keuzelijst }] });
    expect(controleerDefinitie(met({ opties: ["Nieuw"] }))).toEqual([]);
    expect(controleerDefinitie(met({ tabel: "Klanten", waardeVeld: "Id", weergaveVeld: "" }))).toEqual([]);
    expect(controleerDefinitie(met({ opties: [] }))).toHaveLength(1);
    expect(controleerDefinitie(met({ tabel: "Klanten", waardeVeld: "" }))).toHaveLength(1);
  });
});
