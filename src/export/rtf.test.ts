import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { rtfNaarModel } from "../import/rtfbestand";
import { tekst, type Blok, type Tekstdocument } from "../import/tekstmodel";
import { maakExport } from "./index";
import { modelNaarRtf, rtfTekst } from "./rtf";

const alinea = (...inhoud: Extract<Blok, { soort: "alinea" }>["inhoud"]): Blok => ({
  soort: "alinea",
  inhoud,
});
const png = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  ),
  (c) => c.charCodeAt(0),
);
const platteTekst = (blokken: Blok[]): string =>
  blokken
    .map((blok) =>
      blok.soort === "alinea" || blok.soort === "kop"
        ? blok.inhoud.map((i) => (i.soort === "tekst" ? i.tekst : "")).join("")
        : blok.soort === "tabel"
          ? blok.rijen
              .map((rij) => rij.map(platteTekst).join("|"))
              .join("\n")
          : "",
    )
    .join("\n");

describe("RTF-export", () => {
  it("ontsnapt besturingstekens en alles buiten ASCII", () => {
    expect(rtfTekst("a\\b{c}")).toBe("a\\\\b\\{c\\}");
    expect(rtfTekst("café €")).toBe("caf\\u233? \\u8364?");
    // Boven 32767 als negatief getal; buiten het basisvlak als surrogaatpaar.
    expect(rtfTekst("ﬁ")).toBe("\\u-1279?");
    expect(rtfTekst("😀")).toBe("\\u-10179?\\u-8704?");
    expect(rtfTekst("a\tb\nc\u0001\r")).toBe("a\\tab b\\line c");
  });

  it("schrijft het model zo dat de eigen lezer het terugleest", () => {
    const document: Tekstdocument = {
      titel: "Proef {1}",
      blokken: [
        { soort: "kop", niveau: 2, inhoud: [tekst("Kop café")] },
        {
          soort: "alinea",
          uitlijning: "midden",
          inhoud: [
            tekst("Gewoon \\ {accolade} "),
            tekst("vet", { vet: true }),
            tekst("cursief", { cursief: true }),
            tekst("streep", { onderstreept: true, doorgehaald: true }),
            tekst("rood", { kleur: "C00000", grootte: 14, lettertype: "Georgia" }),
            tekst("2", { superschrift: true }),
            { soort: "regeleinde" },
            tekst("日本語 😀 €"),
          ],
        },
        alinea({
          soort: "tekst",
          tekst: "Koppeling",
          link: "https://example.org/a?b=1",
        }),
        {
          soort: "lijst",
          geordend: true,
          start: 3,
          items: [[alinea(tekst("drie"))], [alinea(tekst("vier"))]],
        },
        { soort: "lijst", geordend: false, items: [[alinea(tekst("punt"))]] },
        {
          soort: "tabel",
          kop: true,
          rijen: [
            [[alinea(tekst("A1"))], [alinea(tekst("B1"))]],
            [[alinea(tekst("A2")), alinea(tekst("tweede"))], []],
          ],
        },
        alinea(
          { soort: "afbeelding", data: png, type: "png", breedte: 32, hoogte: 16 },
          { soort: "afbeelding", data: new Uint8Array([0x47, 0x49, 0x46]), type: "gif" },
        ),
        { soort: "pagina-einde" },
        alinea(tekst("Laatste")),
      ],
    };
    const { bytes, afbeeldingenOvergeslagen } = modelNaarRtf(document);
    expect(afbeeldingenOvergeslagen).toBe(1);
    // Zuiver ASCII, dus in elke codepagina hetzelfde.
    expect(bytes.every((b) => b < 0x80)).toBe(true);

    const { document: terug, overgeslagen } = rtfNaarModel(bytes);
    expect(overgeslagen).toEqual({});
    expect(terug.blokken.map((b) => b.soort)).toEqual([
      "kop",
      "alinea",
      "alinea",
      "alinea",
      "alinea",
      "alinea",
      "tabel",
      "alinea",
      "pagina-einde",
      "alinea",
    ]);
    expect(platteTekst(terug.blokken)).toBe(
      [
        "Kop café",
        "Gewoon \\ {accolade} vetcursiefstreeprood2日本語 😀 €",
        "Koppeling",
        "3.\tdrie",
        "4.\tvier",
        "•\tpunt",
        "A1|B1\nA2\ntweede|",
        "",
        "",
        "Laatste",
      ].join("\n"),
    );

    const [kop, opmaak, link, , , , tabel, beeld] = terug.blokken;
    expect(kop).toMatchObject({ soort: "kop", niveau: 2 });
    expect(opmaak).toMatchObject({ soort: "alinea", uitlijning: "midden" });
    if (opmaak.soort === "alinea") {
      expect(opmaak.inhoud).toContainEqual({ soort: "regeleinde" });
      for (const verwacht of [
        { tekst: "vet", vet: true },
        { tekst: "cursief", cursief: true },
        { tekst: "streep", onderstreept: true, doorgehaald: true },
        { tekst: "rood", kleur: "C00000", grootte: 14 },
        { tekst: "2", superschrift: true },
      ])
        expect(opmaak.inhoud).toContainEqual(expect.objectContaining(verwacht));
      const gewoon = opmaak.inhoud[0];
      expect(gewoon).toMatchObject({ tekst: "Gewoon \\ {accolade} " });
      if (gewoon.soort === "tekst") expect(gewoon.vet).toBeUndefined();
    }
    if (link.soort === "alinea")
      expect(link.inhoud[0]).toMatchObject({
        tekst: "Koppeling",
        link: "https://example.org/a?b=1",
      });
    if (tabel.soort === "tabel") {
      expect(tabel.rijen.map((rij) => rij.length)).toEqual([2, 2]);
      expect(tabel.rijen[0][0][0]).toMatchObject({
        inhoud: [{ tekst: "A1", vet: true }],
      });
    }
    if (beeld.soort === "alinea") {
      expect(beeld.inhoud).toHaveLength(1);
      expect(beeld.inhoud[0]).toMatchObject({
        soort: "afbeelding",
        type: "png",
        breedte: 32,
        hoogte: 16,
      });
      if (beeld.inhoud[0].soort === "afbeelding")
        expect([...beeld.inhoud[0].data]).toEqual([...png]);
    }
    const rtf = new TextDecoder().decode(bytes);
    expect(rtf).toContain("{\\info{\\title Proef \\{1\\}}}");
    expect(rtf).toContain("Georgia;}");
  });

  it("bewaart een tekstdocument als RTF zonder conversieprogramma", async () => {
    const bytes = readFileSync("docs/voorbeelden/Ontwerpnotitie.docx");
    const uit = await maakExport("docx", "rtf", bytes, "Ontwerpnotitie");
    expect(uit.mime).toBe("application/rtf");
    const { document } = rtfNaarModel(uit.bytes);
    const soorten = document.blokken.map((b) => b.soort);
    expect(soorten).toContain("kop");
    expect(soorten).toContain("tabel");
    expect(platteTekst(document.blokken)).toContain("Drie uitgangspunten");
  });
});
