import { mkdtempSync, readFileSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strToU8, zipSync } from "fflate";
import initSqlJs, { type SqlJsStatic } from "sql.js";
import { beforeAll, describe, expect, it } from "vitest";
import type { BestandKoppeling } from "../werkkopie/contract";
import { laadWerkkopie, nieuweWerkkopie } from "../werkkopie/werkkopie";
import { koppelingSoort, laadInWerkkopie, leesGekoppeld, xlsxNaarTabel } from "./koppeling-logica";
import { xlsxUitWaarden } from "./xlsx";
import { datumUitNummer, leesXlsx } from "./xlsx-lezen";

const HOOFD = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

/** Rekenblad met gedeelde teksten, een datumstijl en twee bladen. */
function werkboek(): Uint8Array {
  const delen: Record<string, string> = {
    "xl/workbook.xml":
      `<workbook xmlns="${HOOFD}" xmlns:r="${REL}"><sheets>` +
      `<sheet name="Klanten" sheetId="1" r:id="rId1"/><sheet name="Prijzen &amp; korting" sheetId="2" r:id="rId2"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels":
      `<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/></Relationships>`,
    "xl/sharedStrings.xml":
      `<sst xmlns="${HOOFD}"><si><t>Naam</t></si><si><t>Sinds</t></si><si><t>Omzet</t></si>` +
      `<si><r><t>Jansen </t></r><r><t xml:space="preserve">&amp; Zn</t></r></si><si><t>Actief</t></si></sst>`,
    "xl/styles.xml":
      `<styleSheet xmlns="${HOOFD}"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd\\-mm\\-yyyy"/></numFmts>` +
      `<cellXfs count="3"><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="4"/></cellXfs></styleSheet>`,
    "xl/worksheets/sheet1.xml":
      `<worksheet xmlns="${HOOFD}"><cols><col min="1" max="1"/></cols><sheetData>` +
      `<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>4</v></c></row>` +
      `<row r="2"><c r="A2" t="s"><v>3</v></c><c r="B2" s="1"><v>46321</v></c><c r="C2" s="2"><v>1.234</v></c><c r="D2" t="b"><v>1</v></c></row>` +
      `<row r="3"/>` +
      `<row r="4"><c r="A4" t="str"><f>"Pie"&amp;"t"</f><v>Piet</v></c><c r="C4"><v>20</v></c><c r="D4" t="b"><v>0</v></c></row>` +
      `</sheetData></worksheet>`,
    "xl/worksheets/sheet2.xml": `<worksheet xmlns="${HOOFD}"><sheetData><row><c><v>1</v></c><c t="inlineStr"><is><t>stuk</t></is></c></row></sheetData></worksheet>`,
  };
  return zipSync(Object.fromEntries(Object.entries(delen).map(([pad, xml]) => [pad, strToU8(xml)])));
}

describe("rekenblad lezen", () => {
  it("leest bladnamen, gedeelde teksten, datums en lege cellen", () => {
    const blad = leesXlsx(werkboek());
    expect(blad.bladen).toEqual(["Klanten", "Prijzen & korting"]);
    expect(blad.rijen()).toEqual([
      ["Naam", "Sinds", "Omzet", "Actief"],
      ["Jansen & Zn", { datum: "2026-10-26" }, 1.234, true],
      ["Piet", null, 20, false],
    ]);
    expect(() => blad.rijen("Verwijderd")).toThrow();
    expect(blad.rijen("Prijzen & korting")).toEqual([[1, "stuk"]]);
  });

  it("zet datumnummers om, ook met een tijd", () => {
    expect(datumUitNummer(46321)).toBe("2026-10-26");
    expect(datumUitNummer(46321.75)).toBe("2026-10-26T18:00:00");
    expect(datumUitNummer(0, true)).toBe("1904-01-01");
  });

  it("leest een rekenblad terug dat de app zelf schrijft", () => {
    const bytes = xlsxUitWaarden("Klanten", ["Naam", "Omzet"], [["Jansen & Zn <bv>", 1250.5], [null, 0]]);
    expect(leesXlsx(bytes).rijen("Klanten")).toEqual([["Naam", "Omzet"], ["Jansen & Zn <bv>", 1250.5], [null, 0]]);
  });
});

describe("gekoppeld bestand als tabel", () => {
  it("herkent de soort aan de bestandsnaam", () => {
    expect(["klanten.XLSX", "a.xlsm", "a.csv", "a.txt"].map(koppelingSoort)).toEqual(["xlsx", "xlsx", "csv", "csv"]);
  });

  it("leidt veldsoorten af uit de celsoorten van een blad", () => {
    const tabel = leesGekoppeld(werkboek(), { soort: "xlsx", scheiding: "", kop: true, blad: "Klanten" });
    expect(tabel?.velden).toEqual([
      { naam: "Naam", soort: "tekst", lengte: 255 },
      { naam: "Sinds", soort: "datum" },
      { naam: "Omzet", soort: "getal" },
      { naam: "Actief", soort: "jaNee" },
    ]);
    expect(tabel?.rijen).toEqual([
      ["Jansen & Zn", "2026-10-26", 1.234, true],
      ["Piet", null, 20, false],
    ]);
    expect(xlsxNaarTabel([[1, "a"], [2.5, { datum: "2026-01-01" }]], false, (n) => `K${n}`)).toEqual({
      velden: [{ naam: "K1", soort: "getal" }, { naam: "K2", soort: "tekst", lengte: 255 }],
      rijen: [[1, "a"], [2.5, "2026-01-01"]],
    });
    expect(xlsxNaarTabel([])).toBeNull();
  });

  it("leest CSV met een vast scheidingsteken en zonder kopregel", () => {
    const bytes = strToU8("1|Jansen; Zn\n2|Piet\n");
    expect(leesGekoppeld(bytes, { soort: "csv", scheiding: "|", kop: false }, (n) => `Kolom${n}`)).toEqual({
      velden: [{ naam: "Kolom1", soort: "geheel" }, { naam: "Kolom2", soort: "tekst", lengte: 255 }],
      rijen: [[1, "Jansen; Zn"], [2, "Piet"]],
    });
    expect(leesGekoppeld(strToU8("Nr;Naam\n1;Jansen"), { soort: "csv", scheiding: "", kop: true })?.rijen).toEqual([[1, "Jansen"]]);
    expect(leesGekoppeld(strToU8(""), { soort: "csv", scheiding: "", kop: true })).toBeNull();
  });
});

describe("gekoppeld bestand in de werkkopie", () => {
  let SQL: SqlJsStatic;
  beforeAll(async () => {
    SQL = await initSqlJs();
  });
  const csv = (tekst: string) => leesGekoppeld(strToU8(tekst), { soort: "csv", scheiding: "", kop: true })!;

  it("houdt CSV-codes en opeenvolgende lange ID’s exact na SQLite-export en heropenen", async () => {
    const w = nieuweWerkkopie(SQL, "Codes");
    const tabel = csv([
      "Code;ArtikelID;Gemengd;Aantal;Prijs",
      "00123;9007199254740992;42;2;1,25",
      "456;9007199254740993;A7;3;2,50",
      "9;-9007199254740993;B8;-4;0,25",
      "7;42;C;5;1,75",
    ].join("\n"));
    await laadInWerkkopie(w, "Artikelen", tabel);
    const bytes = await w.exporteer();
    await w.sluit();
    const map = mkdtempSync(join(tmpdir(), "csv-import-"));
    const pad = join(map, "codes.sqlite");
    let gelezen: Uint8Array;
    try {
      writeFileSync(pad, bytes);
      gelezen = readFileSync(pad);
    } finally {
      rmSync(pad, { force: true });
      rmdirSync(map);
    }
    const terug = laadWerkkopie(SQL, gelezen);
    try {
      expect((await terug.query("SELECT Code, ArtikelID, Gemengd, Aantal, Prijs FROM Artikelen ORDER BY Aantal")).rijen).toEqual([
        ["9", "-9007199254740993", "B8", -4, 0.25],
        ["00123", "9007199254740992", "42", 2, 1.25],
        ["456", "9007199254740993", "A7", 3, 2.5],
        ["7", "42", "C", 5, 1.75],
      ]);
      expect((await terug.tabellen())[0].velden.map((v) => v.soort)).toEqual(["tekst", "tekst", "tekst", "geheel", "getal"]);
    } finally {
      await terug.sluit();
    }
  });

  const gekoppeld: BestandKoppeling = {
    id: "codes", naam: "Artikelen", bestand: "codes.csv", soort: "csv", scheiding: ";", kop: true, ververst: "2026-12-17",
  };
  const vernieuwd = { ...gekoppeld, ververst: "2026-12-18" };
  const langeCode = csv("Code;Groep\n1234567890123456;1");

  it.each(["index", "samengestelde index", "relatie", "inkomende relatie", "index en vreemde sleutel"])(
    "behoudt %s, rijen en koppeling als een lange CSV-code tekst vereist",
    async (geval) => {
      const w = nieuweWerkkopie(SQL, "Codes");
      const oud = geval === "samengestelde index" ? "42,5" : "42";
      await laadInWerkkopie(w, "Artikelen", csv(`Code;Groep\n${oud};1`), gekoppeld);
      await w.maakTabel({ naam: "Groepen", velden: [{ naam: "ID", soort: "geheel", primair: true }] });
      await w.voegToe("Groepen", { ID: 1 });
      if (geval.includes("index")) {
        const velden = geval === "samengestelde index" ? "Code, Groep" : "Code";
        await w.query(`CREATE INDEX idxCode ON Artikelen (${velden})`, { dialect: "sqlite" });
      }
      if (geval === "inkomende relatie") {
        await w.maakRelatie({ tabel: "Groepen", velden: ["ID"], naarTabel: "Artikelen", naarVelden: ["Groep"], integriteit: false });
      } else if (geval === "relatie" || geval === "index en vreemde sleutel") {
        await w.maakRelatie({
          tabel: "Artikelen", velden: ["Groep"], naarTabel: "Groepen", naarVelden: ["ID"], integriteit: geval !== "relatie",
        });
      }
      const schema = async (db: typeof w) => (await db.query(
        "SELECT type, name, sql FROM sqlite_master WHERE tbl_name = 'Artikelen' ORDER BY name", { dialect: "sqlite" },
      )).rijen;
      const origineel = await schema(w);
      const relaties = await w.relaties();
      await expect(laadInWerkkopie(w, "Artikelen", langeCode, vernieuwd)).rejects.toMatchObject({
        code: "beperking", message: expect.stringMatching(/Artikelen.*Code.*tekst/),
      });
      const terug = laadWerkkopie(SQL, await w.exporteer());
      await w.sluit();
      try {
        expect(await schema(terug)).toEqual(origineel);
        expect(await terug.relaties()).toEqual(relaties);
        expect(await terug.koppelingen()).toEqual([gekoppeld]);
        expect((await terug.query("SELECT Code, Groep FROM Artikelen")).rijen).toEqual([[oud === "42" ? 42 : 42.5, 1]]);
        expect((await terug.query("SELECT ID FROM Groepen")).rijen).toEqual([[1]]);
      } finally {
        await terug.sluit();
      }
    },
  );

  it("beschermt ook een SQLite-verwijzing zonder afzonderlijke relatiemetadata", async () => {
    const w = nieuweWerkkopie(SQL, "Codes");
    await w.query("CREATE TABLE Groepen (ID INTEGER PRIMARY KEY)", { dialect: "sqlite" });
    await w.query("CREATE TABLE Artikelen (Code INT, Groep INT REFERENCES Groepen (ID))", { dialect: "sqlite" });
    await w.bewaarKoppelingen([gekoppeld]);
    expect(await w.relaties()).toEqual([]);
    await expect(laadInWerkkopie(w, "Artikelen", langeCode, vernieuwd)).rejects.toMatchObject({ code: "beperking" });
    await w.sluit();
  });

  it("ververst naar tekst zonder afhankelijkheden en daarna met een index bij gelijk schema", async () => {
    const w = nieuweWerkkopie(SQL, "Codes");
    await laadInWerkkopie(w, "Artikelen", csv("Code;Groep\n42;1"), gekoppeld);
    await laadInWerkkopie(w, "Artikelen", langeCode, vernieuwd);
    expect((await w.query("SELECT Code FROM Artikelen")).rijen).toEqual([["1234567890123456"]]);
    await w.query("CREATE INDEX idxCode ON Artikelen (Code)", { dialect: "sqlite" });
    await laadInWerkkopie(w, "Artikelen", csv("Code;Groep\n9007199254740993;1"), vernieuwd);
    expect((await w.query("SELECT Code FROM Artikelen")).rijen).toEqual([["9007199254740993"]]);
    expect(await w.koppelingen()).toEqual([vernieuwd]);
    await w.sluit();
  });

  it("behoudt de samengestelde unieke index en draait een dubbele CSV-sleutel volledig terug", async () => {
    const sqlite = { dialect: "sqlite" } as const;
    let db = nieuweWerkkopie(SQL, "Codes");
    const heropen = async () => {
      const bytes = await db.exporteer();
      await db.sluit();
      db = laadWerkkopie(SQL, bytes);
    };
    const controleerIndex = async () => {
      const index = await db.query(
        `SELECT name, "unique", origin, partial FROM pragma_index_list('Artikelen') WHERE name = 'idxGroepCode'`, sqlite,
      );
      expect(index.rijen).toEqual([["idxGroepCode", 1, "c", 0]]);
      const sleutel = await db.query(
        `SELECT cid, name, "desc", coll FROM pragma_index_xinfo('idxGroepCode') WHERE key = 1 ORDER BY seqno`, sqlite,
      );
      expect(sleutel.rijen).toEqual([[1, "Groep", 1, "BINARY"], [0, "Code", 0, "NOCASE"]]);
    };
    const controleerInhoud = async () => {
      await controleerIndex();
      expect((await db.query("SELECT Code, Groep FROM Artikelen ORDER BY Groep, Code")).rijen).toEqual([
        ["9007199254740992", 1],
        ["9007199254740993", 1],
        ["9007199254740993", 2],
      ]);
      expect(await db.koppelingen()).toEqual([vernieuwd]);
    };

    try {
      await laadInWerkkopie(db, "Artikelen", langeCode, gekoppeld);
      await db.query("CREATE UNIQUE INDEX idxGroepCode ON Artikelen (Groep DESC, Code COLLATE NOCASE ASC)", sqlite);
      await heropen();
      await controleerIndex();

      // Beide velden mogen afzonderlijk herhaald worden. Alleen de combinatie moet uniek zijn.
      const geldig = csv("Code;Groep\n9007199254740992;1\n9007199254740993;1\n9007199254740993;2");
      await laadInWerkkopie(db, "Artikelen", geldig, vernieuwd);
      await controleerInhoud();
      await heropen();
      await controleerInhoud();

      const dubbel = csv("Code;Groep\n9007199254740994;3\n9007199254740994;3");
      await expect(laadInWerkkopie(db, "Artikelen", dubbel, { ...vernieuwd, bestand: "dubbel.csv" })).rejects.toMatchObject({
        code: "beperking",
        message: expect.stringContaining("UNIQUE constraint failed: Artikelen.Groep, Artikelen.Code"),
      });
      await controleerInhoud();
      await heropen();
      await controleerInhoud();
    } finally {
      await db.sluit();
    }
  });

  it("laadt de rijen, vervangt ze bij vernieuwen en bouwt de tabel opnieuw bij andere velden", async () => {
    const w = nieuweWerkkopie(SQL, "Koppeltest");
    await laadInWerkkopie(w, "Prijslijst", csv("Artikel;Prijs\nBout;0,25\nMoer;0,10"));
    expect((await w.query("SELECT Artikel, Prijs FROM Prijslijst ORDER BY Artikel")).rijen).toEqual([["Bout", 0.25], ["Moer", 0.1]]);

    // Zelfde velden: alleen de rijen wisselen, een query op de tabel blijft werken.
    await w.bewaarQuery({ naam: "Duur", sql: "SELECT Artikel FROM Prijslijst WHERE Prijs > 0.2", soort: "select" });
    await laadInWerkkopie(w, "prijslijst", csv("Artikel;Prijs\nRing;0,50"));
    expect((await w.voerQueryUit("Duur")).rijen).toEqual([["Ring"]]);
    expect((await w.tabellen()).map((t) => t.naam)).toEqual(["Prijslijst"]);

    // Andere velden: de tabel wordt opnieuw gemaakt.
    await laadInWerkkopie(w, "Prijslijst", csv("Artikel;Prijs;Eenheid\nRing;0,50;stuk"));
    expect((await w.tabellen())[0].velden.map((v) => v.naam)).toEqual(["Artikel", "Prijs", "Eenheid"]);
    expect((await w.rijen("Prijslijst")).totaal).toBe(1);
  });

  it("laat vernieuwen geen afhankelijke records verwijderen", async () => {
    const w = nieuweWerkkopie(SQL, "Koppeltest");
    await w.maakTabel({naam: "Artikelen", velden: [{naam: "ID", soort: "geheel", primair: true}]});
    await w.maakTabel({naam: "Voorraad", velden: [{naam: "Artikel", soort: "geheel"}]});
    await w.voegToe("Artikelen", {ID: 1});
    await w.voegToe("Voorraad", {Artikel: 1});
    const relatie = await w.maakRelatie({
      tabel: "Voorraad", velden: ["Artikel"], naarTabel: "Artikelen", naarVelden: ["ID"],
      integriteit: true, trapsVerwijderen: true,
    });
    expect(relatie).toBeTruthy();
    await expect(laadInWerkkopie(w, "Artikelen", csv("ID\n1"))).rejects.toMatchObject({code: "beperking"});
    expect((await w.query("SELECT Artikel FROM Voorraad")).rijen).toEqual([[1]]);
    expect((await w.query("SELECT ID FROM Artikelen")).rijen).toEqual([[1]]);
  });

  it("draait een mislukte vernieuwing terug", async () => {
    const w = nieuweWerkkopie(SQL, "Koppeltest");
    await laadInWerkkopie(w, "Prijslijst", csv("Artikel;Prijs\nBout;0,25"));
    // De tweede rij is niet toe te voegen: ook het wissen en de eerste rij moeten vervallen.
    let nr = 0;
    const hapert: typeof w = Object.create(w);
    hapert.voegToe = (tabel, waarden) => (++nr === 2 ? Promise.reject(new Error("vol")) : w.voegToe(tabel, waarden));
    await expect(laadInWerkkopie(hapert, "Prijslijst", csv("Artikel;Prijs\nMoer;0,10\nRing;0,50"))).rejects.toThrow("vol");
    expect((await w.query("SELECT Artikel FROM Prijslijst")).rijen).toEqual([["Bout"]]);
  });

  it("behoudt de oorspronkelijke tabel en bron als het opslaan van de nieuwe koppeling mislukt", async () => {
    const w = nieuweWerkkopie(SQL, "Koppeltest");
    const bron: BestandKoppeling = { id: "bron", naam: "Artikelen", bestand: "oud.csv", soort: "csv", scheiding: ";", kop: true, ververst: "2026-01-01" };
    await laadInWerkkopie(w, bron.naam, csv("Artikel;Prijs\nBout;0,25"), bron);
    const hapert: typeof w = Object.create(w);
    hapert.bewaarKoppelingen = () => Promise.reject(new Error("vol"));
    await expect(laadInWerkkopie(hapert, bron.naam, csv("Artikel;Prijs\nMoer;0,50"), { ...bron, bestand: "nieuw.csv" })).rejects.toThrow("vol");
    const heropend = laadWerkkopie(SQL, await w.exporteer());
    expect((await heropend.query("SELECT Artikel FROM Artikelen")).rijen).toEqual([["Bout"]]);
    expect(await heropend.koppelingen()).toEqual([bron]);
  });

  it("bewaart de koppelingen in de werkkopie zelf", async () => {
    const w = nieuweWerkkopie(SQL, "Koppeltest");
    expect(await w.koppelingen()).toEqual([]);
    const koppeling: BestandKoppeling = { id: "k1", naam: "Prijslijst", bestand: "prijzen.xlsx", soort: "xlsx", scheiding: "", kop: true, blad: "Blad1", ververst: "2026-12-03T10:00:00.000Z" };
    await w.bewaarKoppelingen([koppeling]);
    expect(await w.gewijzigd()).toBe(true);
    const terug = laadWerkkopie(SQL, await w.exporteer());
    expect(await terug.koppelingen()).toEqual([koppeling]);
    expect((await terug.tabellen()).some((t) => t.naam.startsWith("_openaec"))).toBe(false);
  });
});
