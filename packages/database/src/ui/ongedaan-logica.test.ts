import { describe, expect, it } from "vitest";
import {
  LEGE_STAPEL,
  laatVallen,
  legVast,
  omgekeerde,
  omgekeerdeStap,
  ontwerpSleutel,
  rondAf,
  volgende,
  voerUit,
  type Actie,
  type Doel,
  type Richting,
  type Stap,
  type Stapel,
  type Waarden,
} from "./ongedaan-logica.ts";

/** Kleine tabel in het geheugen met dezelfde aanroepen als de werkkopie. */
function tabel(begin: [number, Waarden][] = []) {
  const rijen = new Map<number, Waarden>(begin.map(([id, w]) => [id, { ...w }]));
  let volgendeId = 100;
  const doel: Doel = {
    async wijzig(rowid, waarden) {
      const r = rijen.get(rowid);
      if (!r) throw new Error(`rij ${rowid} ontbreekt`);
      rijen.set(rowid, { ...r, ...waarden });
    },
    async voegToe(waarden) {
      rijen.set(volgendeId, { ...waarden });
      return volgendeId++;
    },
    async verwijder(rowid) {
      if (!rijen.delete(rowid)) throw new Error(`rij ${rowid} ontbreekt`);
    },
  };
  return { rijen, doel, inhoud: () => [...rijen.values()].map((r) => JSON.stringify(r)).sort() };
}

async function stapTerug(stapel: Stapel, richting: Richting, doel: Doel): Promise<Stapel> {
  const stap = volgende(stapel, richting);
  if (!stap) return stapel;
  return rondAf(stapel, richting, await voerUit(stap, doel));
}

describe("omgekeerde", () => {
  it("wisselt voor en na bij een celwijziging", () => {
    const a: Actie = { soort: "wijzig", rowid: 3, voor: { naam: "oud" }, na: { naam: "nieuw" } };
    expect(omgekeerde(a)).toEqual({ soort: "wijzig", rowid: 3, voor: { naam: "nieuw" }, na: { naam: "oud" } });
  });

  it("maakt van toevoegen verwijderen en andersom, met dezelfde waarden", () => {
    const a: Actie = { soort: "voegToe", rowid: 7, waarden: { id: 7, naam: "x" } };
    expect(omgekeerde(a)).toEqual({ soort: "verwijder", rowid: 7, waarden: { id: 7, naam: "x" } });
    expect(omgekeerde(omgekeerde(a))).toEqual(a);
  });

  it("keert bij een stap ook de volgorde om", () => {
    const stap: Stap = [
      { soort: "wijzig", rowid: 1, voor: { a: 1 }, na: { a: 2 } },
      { soort: "voegToe", rowid: 2, waarden: { a: 9 } },
    ];
    expect(omgekeerdeStap(stap).map((a) => a.soort)).toEqual(["verwijder", "wijzig"]);
  });
});

describe("stapel", () => {
  const stap = (n: number): Stap => [{ soort: "wijzig", rowid: 1, voor: { a: n - 1 }, na: { a: n } }];

  it("legt vast en wist wat opnieuw kon", () => {
    let s = legVast(LEGE_STAPEL, stap(1));
    s = rondAf(s, "ongedaan");
    expect(s.opnieuw).toHaveLength(1);
    s = legVast(s, stap(2));
    expect(s.ongedaan).toHaveLength(1);
    expect(s.opnieuw).toHaveLength(0);
  });

  it("slaat een lege stap over en houdt hooguit het maximum vast", () => {
    expect(legVast(LEGE_STAPEL, [])).toBe(LEGE_STAPEL);
    let s = LEGE_STAPEL;
    for (let i = 1; i <= 5; i++) s = legVast(s, stap(i), 3);
    expect(s.ongedaan.map((x) => (x[0] as { na: Waarden }).na.a)).toEqual([3, 4, 5]);
  });

  it("geeft niets terug als er niets te doen is", () => {
    expect(volgende(LEGE_STAPEL, "ongedaan")).toBeNull();
    expect(volgende(LEGE_STAPEL, "opnieuw")).toBeNull();
    expect(rondAf(LEGE_STAPEL, "ongedaan")).toBe(LEGE_STAPEL);
  });

  it("laat na een mislukte poging alleen de bovenste stap vallen", () => {
    const s = legVast(legVast(LEGE_STAPEL, stap(1)), stap(2));
    expect(laatVallen(s, "ongedaan").ongedaan).toEqual([stap(1)]);
  });
});

describe("uitvoeren op een tabel", () => {
  it("maakt een celwijziging ongedaan en voert haar opnieuw uit", async () => {
    const t = tabel([[1, { naam: "oud" }]]);
    await t.doel.wijzig(1, { naam: "nieuw" });
    let s = legVast(LEGE_STAPEL, [{ soort: "wijzig", rowid: 1, voor: { naam: "oud" }, na: { naam: "nieuw" } }]);
    s = await stapTerug(s, "ongedaan", t.doel);
    expect(t.rijen.get(1)).toEqual({ naam: "oud" });
    s = await stapTerug(s, "opnieuw", t.doel);
    expect(t.rijen.get(1)).toEqual({ naam: "nieuw" });
    expect(s.ongedaan).toHaveLength(1);
    expect(s.opnieuw).toHaveLength(0);
  });

  it("zet een verwijderde rij terug en volgt haar nieuwe rowid in oudere stappen", async () => {
    const t = tabel([[1, { naam: "a" }]]);
    let s = LEGE_STAPEL;
    await t.doel.wijzig(1, { naam: "b" });
    s = legVast(s, [{ soort: "wijzig", rowid: 1, voor: { naam: "a" }, na: { naam: "b" } }]);
    await t.doel.verwijder(1);
    s = legVast(s, [{ soort: "verwijder", rowid: 1, waarden: { naam: "b" } }]);

    s = await stapTerug(s, "ongedaan", t.doel); // rij terug, nu als rowid 100
    expect([...t.rijen.keys()]).toEqual([100]);
    s = await stapTerug(s, "ongedaan", t.doel); // de wijziging op de teruggezette rij
    expect(t.rijen.get(100)).toEqual({ naam: "a" });

    s = await stapTerug(s, "opnieuw", t.doel);
    s = await stapTerug(s, "opnieuw", t.doel);
    expect(t.rijen.size).toBe(0);
    expect(s.opnieuw).toHaveLength(0);
  });

  it("voert toevoegen opnieuw uit en volgt de nieuwe rowid in latere stappen", async () => {
    const t = tabel();
    let s = LEGE_STAPEL;
    const id = await t.doel.voegToe({ naam: "a" });
    s = legVast(s, [{ soort: "voegToe", rowid: id, waarden: { naam: "a" } }]);
    await t.doel.wijzig(id, { naam: "b" });
    s = legVast(s, [{ soort: "wijzig", rowid: id, voor: { naam: "a" }, na: { naam: "b" } }]);

    s = await stapTerug(s, "ongedaan", t.doel);
    s = await stapTerug(s, "ongedaan", t.doel);
    expect(t.rijen.size).toBe(0);
    s = await stapTerug(s, "opnieuw", t.doel);
    s = await stapTerug(s, "opnieuw", t.doel);
    expect(t.inhoud()).toEqual(['{"naam":"b"}']);
    s = await stapTerug(s, "ongedaan", t.doel);
    s = await stapTerug(s, "ongedaan", t.doel);
    expect(t.rijen.size).toBe(0);
  });

  it("behandelt plakken als één stap", async () => {
    const t = tabel([
      [1, { naam: "a" }],
      [2, { naam: "b" }],
    ]);
    await t.doel.wijzig(1, { naam: "x" });
    await t.doel.wijzig(2, { naam: "y" });
    const nieuw = await t.doel.voegToe({ naam: "z" });
    let s = legVast(LEGE_STAPEL, [
      { soort: "wijzig", rowid: 1, voor: { naam: "a" }, na: { naam: "x" } },
      { soort: "wijzig", rowid: 2, voor: { naam: "b" }, na: { naam: "y" } },
      { soort: "voegToe", rowid: nieuw, waarden: { naam: "z" } },
    ]);
    s = await stapTerug(s, "ongedaan", t.doel);
    expect(t.inhoud()).toEqual(['{"naam":"a"}', '{"naam":"b"}']);
    await stapTerug(s, "opnieuw", t.doel);
    expect(t.inhoud()).toEqual(['{"naam":"x"}', '{"naam":"y"}', '{"naam":"z"}']);
  });

  it("geeft de fout door als de rij er niet meer is", async () => {
    const t = tabel();
    const s = legVast(LEGE_STAPEL, [{ soort: "wijzig", rowid: 1, voor: { a: 1 }, na: { a: 2 } }]);
    await expect(voerUit(volgende(s, "ongedaan")!, t.doel)).rejects.toThrow("ontbreekt");
  });
});

describe("ontwerpSleutel", () => {
  const schema = {
    naam: "Klanten",
    velden: [
      { naam: "id", soort: "autonummer" },
      { naam: "naam", soort: "tekst" },
    ],
  };

  it("blijft gelijk bij hetzelfde ontwerp en verandert bij een ander veld, soort of tabel", () => {
    expect(ontwerpSleutel({ ...schema, velden: [...schema.velden] })).toBe(ontwerpSleutel(schema));
    expect(ontwerpSleutel({ ...schema, naam: "Orders" })).not.toBe(ontwerpSleutel(schema));
    expect(ontwerpSleutel({ ...schema, velden: [schema.velden[0], { naam: "naam", soort: "getal" }] })).not.toBe(ontwerpSleutel(schema));
    expect(ontwerpSleutel({ ...schema, velden: [schema.velden[0]] })).not.toBe(ontwerpSleutel(schema));
  });
});
