import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Pakket } from "../../grafieken/pakket";
import { attr, kind, leesXml, tekstVan, zoekAlle } from "./ooxml";
import { STANDAARD_INHOUD, heeftBijschriftLijst, leesInhoudsopgave, voegInhoudsopgaveIn, zetBijschriftLijst, type Kop } from "./inhoudsopgave";

const seq = (label: string, n: number) =>
  `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> SEQ "${label}" \\* ARABIC </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>${n}</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
const bijschrift = (label: string, n: number, tekst: string) =>
  `<w:p><w:pPr><w:pStyle w:val="Caption"/></w:pPr><w:r><w:t xml:space="preserve">${label} </w:t></w:r>${seq(label, n)}<w:r><w:t>: ${tekst}</w:t></w:r></w:p>`;

/** Document met twee figuren, één tabel en een losse zin met de markering. */
function document() {
  const p = new Pakket(readFileSync("public/templates/nieuw.docx"));
  const xml = p.lees("word/document.xml");
  const sectie = /<w:sectPr\b[\s\S]*<\/w:sectPr>/.exec(xml)![0];
  const inhoud = `<w:p><w:r><w:t>MERK</w:t></w:r></w:p>${bijschrift("Figuur", 1, "Plattegrond")}${bijschrift("Tabel", 1, "Maten")}${bijschrift("Figuur", 2, "Doorsnede")}`;
  p.schrijf("word/document.xml", xml.replace(/<w:body>[\s\S]*<\/w:body>/, `<w:body>${inhoud}${sectie}</w:body>`));
  return p.inpakken();
}

const alineas = (paginas: string[]): Kop[] => [
  { tekst: "Figuur 1: Plattegrond", niveau: 1, pagina: paginas[0] },
  { tekst: "Tabel 1: Maten", niveau: 1, pagina: paginas[1] },
  { tekst: "Figuur 2: Doorsnede", niveau: 1, pagina: paginas[2] },
];

function lijst(bytes: Uint8Array) {
  const wortel = leesXml(new Pakket(bytes).lees("word/document.xml"));
  const ps = zoekAlle(wortel, "p").filter(p => attr(kind(kind(p, "pPr"), "pStyle"), "val") === "TableofFigures");
  return {
    regels: ps.map(p => [...zoekAlle(p, "t"), ...zoekAlle(p, "tab").filter(t => t.ouder?.lokaal === "r")]
      .sort((a, b) => a.start - b.start).map(t => t.lokaal === "tab" ? "\t" : tekstVan(t)).join("")),
    instructie: ps.flatMap(p => zoekAlle(p, "instrText")).map(tekstVan).join("").trim(),
    ankers: ps.flatMap(p => zoekAlle(p, "hyperlink")).map(h => attr(h, "anchor")),
    leader: attr(zoekAlle(ps[0], "tab").find(t => t.ouder?.lokaal === "tabs"), "leader"),
    bladwijzers: zoekAlle(wortel, "bookmarkStart").map(b => attr(b, "name")),
  };
}

describe("lijst met figuren en tabellen (#50)", () => {
  it("zet per bijschrift van het label een regel met paginanummer, opvulpuntjes en koppeling", () => {
    const bron = document();
    expect(heeftBijschriftLijst(bron, "Figuur")).toBe(false);
    const uit = zetBijschriftLijst(bron, "MERK", "Figuur", alineas(["2", "3", "5"]));
    const l = lijst(uit.bytes);
    expect(l.regels).toEqual(["Figuur 1: Plattegrond\t2", "Figuur 2: Doorsnede\t5"]);
    expect(l.instructie).toBe('TOC \\h \\z \\c "Figuur"');
    expect(l.leader).toBe("dot");
    expect(l.ankers).toHaveLength(2);
    for (const a of l.ankers) expect(l.bladwijzers).toContain(a);
    expect(new Pakket(uit.bytes).lees("word/document.xml")).not.toContain("MERK");
    expect(heeftBijschriftLijst(uit.bytes, "Figuur")).toBe(true);
    expect(heeftBijschriftLijst(uit.bytes, "Tabel")).toBe(false);
    // De lijst is geen inhoudsopgave.
    expect(leesInhoudsopgave(uit.bytes)).toBeNull();
  });

  it("werkt een bestaande lijst op zijn plek bij en laat de andere lijst met rust", () => {
    const figuren = zetBijschriftLijst(document(), "MERK", "Figuur", alineas(["2", "3", "5"])).bytes;
    const beide = zetBijschriftLijst(figuren, null, "Tabel", alineas(["2", "3", "5"])).bytes;
    const bij = zetBijschriftLijst(beide, null, "Figuur", alineas(["4", "6", "9"]));
    expect(bij.gewijzigd).toBe(true);
    expect(lijst(bij.bytes).regels).toEqual(["Tabel 1: Maten\t3", "Figuur 1: Plattegrond\t4", "Figuur 2: Doorsnede\t9"]);
    expect(zetBijschriftLijst(bij.bytes, null, "Figuur", alineas(["4", "6", "9"])).gewijzigd).toBe(false);
  });

  it("meldt in de lijst dat er geen bijschriften zijn, en een inhoudsopgave kan ernaast", () => {
    const uit = zetBijschriftLijst(document(), "MERK", "Vergelijking", []).bytes;
    expect(lijst(uit).regels).toHaveLength(1);
    expect(lijst(uit).ankers).toEqual([]);
    const metInhoud = voegInhoudsopgaveIn(uit, null, [], { ...STANDAARD_INHOUD });
    expect(leesInhoudsopgave(metInhoud)).not.toBeNull();
    expect(heeftBijschriftLijst(metInhoud, "Vergelijking")).toBe(true);
  });
});


it("refuses an unclosed caption list before it can consume later paragraphs", () => {
  const uit = zetBijschriftLijst(document(), "MERK", "Figuur", alineas(["2","3","5"]));
  const p = new Pakket(uit.bytes);
  const xml = p.lees("word/document.xml");
  const index = xml.indexOf('w:fldCharType="end"', xml.indexOf('TOC '));
  expect(index).toBeGreaterThan(0);
  p.schrijf("word/document.xml", xml.slice(0, index) + xml.slice(index).replace('w:fldCharType="end"', 'w:fldCharType="separate"'));
  const beschadigd = p.inpakken();
  expect(() => zetBijschriftLijst(beschadigd, null, "Figuur", [])).toThrow();
  expect(p.lees("word/document.xml")).toContain("Doorsnede");
});
