import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { auteurUitBestand, combineer } from "./combineren";
import { vergelijk } from "./vergelijken";
import { voorbeeld } from "./opdrachten";

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const BASIS = ["De snelle bruine vos springt over de luie hond.", "Tweede alinea blijft staan.", "Slot."];

function pakket(alineas: string[]) {
  const z = unzipSync(readFileSync("public/templates/nieuw.docx"));
  z["word/document.xml"] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="${W}"><w:body>${alineas
      .map((a) => `<w:p><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">${a}</w:t></w:r></w:p>`)
      .join("")}<w:sectPr/></w:body></w:document>`,
  );
  return zipSync(z);
}
const exemplaar = (naam: string, alineas: string[]) => ({ naam: `${naam}.docx`, auteur: "", bytes: pakket(alineas) });
const xmlVan = (bytes: Uint8Array) => strFromU8(unzipSync(bytes)["word/document.xml"]);
const opties = { korrel: "word" as const, eerstAccepteren: true, datum: new Date("2026-01-02T03:04:05Z") };
const ids = (xml: string) => [...xml.matchAll(/<w:(?:ins|del) w:id="(\d+)"/g)].map((m) => m[1]);

/** Alles weigeren moet het origineel teruggeven. */
async function verwachtOrigineelNaWeigeren(bytes: Uint8Array) {
  const terug = await voorbeeld(bytes, "weigeren");
  const uit = await vergelijk(pakket(BASIS), terug.bytes, { ...opties, auteur: "x" });
  expect(uit.ok && uit.verschillen).toBe(0);
}

describe("documenten van meerdere reviewers combineren (#57)", { timeout: 60000 }, () => {
  it("stelt de bestandsnaam zonder extensie voor als reviewer", () => {
    expect(auteurUitBestand("C:\\Review\\Reviewer.docx")).toBe("Reviewer");
    expect(auteurUitBestand("/tmp/review/Reviewer.docx")).toBe("Reviewer");
    expect(auteurUitBestand("Rapport Anna.v2.docx")).toBe("Rapport Anna.v2");
  });

  it("neemt wijzigingen in verschillende alinea's over op naam van elke reviewer", async () => {
    const uit = await combineer(
      pakket(BASIS),
      [
        exemplaar("Anna", [BASIS[0].replace("bruine", "rode"), BASIS[1], BASIS[2]]),
        { ...exemplaar("kopie", [BASIS[0], "Tweede alinea blijft hier staan.", BASIS[2]]), auteur: "Bram" },
      ],
      opties,
    );
    expect(uit.exemplaren.map((e) => [e.verschillen, e.overgeslagen, e.botsingen])).toEqual([
      [1, false, 0],
      [1, false, 0],
    ]);
    const xml = xmlVan(uit.bytes!);
    expect(xml).toMatch(/<w:del w:id="\d+" w:author="Anna"[^>]*><w:r><w:rPr><w:b\/><\/w:rPr><w:delText>bruine</);
    expect(xml).toMatch(/<w:ins w:id="\d+" w:author="Bram"[^>]*><w:r><w:rPr><w:b\/><\/w:rPr><w:t xml:space="preserve">hier </);
    expect(new Set(ids(xml)).size).toBe(3);
    await verwachtOrigineelNaWeigeren(uit.bytes!);
  });

  it("keeps both ends of each move paired when two reviewers move different words", async () => {
    const origineel = ["Blue North ridge end", "Gold South coast end"];
    const gewijzigd = ["North ridge Blue end", "South coast Gold end"];
    const result = await combineer(pakket(origineel), [
      exemplaar("A", [gewijzigd[0], origineel[1]]), exemplaar("B", [origineel[0], gewijzigd[1]]),
    ], opties);
    const xml = xmlVan(result.bytes!);
    const starts = (tag: string) => [...xml.matchAll(new RegExp("<w:" + tag + "RangeStart\\b[^>]*>", "g"))]
      .map(m => ({ id: /w:id="([^"]+)"/.exec(m[0])![1], name: /w:name="([^"]+)"/.exec(m[0])![1] }));
    const van = starts("moveFrom"), naar = starts("moveTo");
    expect(van).toHaveLength(2);
    expect(new Set(van.map(k => k.name)).size).toBe(2);
    expect(naar.map(k => k.name)).toEqual(van.map(k => k.name));
    for (const [tag, lijst] of [["moveFrom", van], ["moveTo", naar]] as const) {
      const eind = [...xml.matchAll(new RegExp("<w:" + tag + 'RangeEnd\\b[^>]*w:id="([^"]+)"', "g"))].map(m => m[1]);
      expect(eind).toEqual(lijst.map(k => k.id));
    }
    for (const [besluit, tekst] of [["accepteren", gewijzigd], ["weigeren", origineel]] as const) {
      const doc = xmlVan((await voorbeeld(result.bytes!, besluit)).bytes).replace(/<[^>]+>/g, "");
      for (const alinea of tekst) expect(doc).toContain(alinea);
    }
  });

  it("houdt overlappende wijzigingen van twee reviewers allebei, los van elkaar", async () => {
    const uit = await combineer(
      pakket(BASIS),
      [
        exemplaar("Anna", [BASIS[0].replace("bruine", "rode"), BASIS[1], BASIS[2]]),
        exemplaar("Bram", ["De snelle grijze vos springt over de luie hond.", BASIS[1], BASIS[2]]),
        exemplaar("Cato", ["De snelle bruine vos springt over de hond.", BASIS[1], BASIS[2]]),
      ],
      opties,
    );
    expect(uit.exemplaren.every((e) => !e.overgeslagen && !e.botsingen)).toBe(true);
    const xml = xmlVan(uit.bytes!);
    // Eén keer verwijderd (eerste reviewer), beide vervangingen ingevoegd.
    expect(xml.match(/<w:delText[^>]*>bruine</g)).toHaveLength(1);
    expect(xml).toMatch(/w:author="Anna"[^>]*><w:r><w:rPr><w:b\/><\/w:rPr><w:delText[^>]*>bruine</);
    expect(xml).toMatch(/w:author="Anna"[^>]*><w:r><w:rPr><w:b\/><\/w:rPr><w:t[^>]*>rode</);
    expect(xml).toMatch(/w:author="Bram"[^>]*><w:r><w:rPr><w:b\/><\/w:rPr><w:t[^>]*>grijze</);
    expect(xml).toMatch(/<w:del w:id="\d+" w:author="Cato"[^>]*><w:r><w:rPr><w:b\/><\/w:rPr><w:delText[^>]*>luie /);
    const nummers = ids(xml);
    expect(new Set(nummers).size).toBe(nummers.length);
    await verwachtOrigineelNaWeigeren(uit.bytes!);
    // Alles accepteren geeft de tekst met alle invoegingen en zonder het verwijderde.
    const klaar = xmlVan((await voorbeeld(uit.bytes!, "accepteren")).bytes).replace(/<[^>]+>/g, "");
    expect(klaar).toContain("De snelle rodegrijze vos springt over de hond.");
  });

  it("meldt per bestand wat de vergelijking weigert en combineert de rest", async () => {
    const uit = await combineer(
      pakket(BASIS),
      [
        exemplaar("Anna", [BASIS[0], BASIS[1], BASIS[2], "Een extra alinea."]),
        exemplaar("Bram", [BASIS[0], BASIS[1], "Einde."]),
        exemplaar("Cato", BASIS),
      ],
      opties,
    );
    const [anna, bram, cato] = uit.exemplaren;
    expect(anna.overgeslagen).toBe(true);
    expect(anna.meldingen.some((m) => m.severity === "error")).toBe(true);
    expect([bram.overgeslagen, bram.verschillen]).toEqual([false, 1]);
    expect([cato.overgeslagen, cato.verschillen]).toEqual([false, 0]);
    const xml = xmlVan(uit.bytes!);
    expect(xml).toContain('w:author="Bram"');
    expect(xml).not.toContain('w:author="Anna"');
  });

  it("geeft geen document als er niets over te nemen is", async () => {
    const uit = await combineer(pakket(BASIS), [exemplaar("Anna", BASIS), exemplaar("Bram", BASIS)], opties);
    expect(uit.bytes).toBeNull();
  });
});
