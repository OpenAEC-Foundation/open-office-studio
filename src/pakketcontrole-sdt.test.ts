import { describe, expect, it } from "vitest";
import { MAX_SDT_DIEPTE, sdtDiepte } from "./pakketcontrole";

const xml = (s: string) => new TextEncoder().encode(s);
const genest = (n: number) =>
  "<w:body>" + "<w:sdt><w:sdtPr/><w:sdtContent>".repeat(n) + "<w:p/>" + "</w:sdtContent></w:sdt>".repeat(n) + "</w:body>";

describe("nestdiepte van inhoudsbesturingselementen", () => {
  it("telt alleen w:sdt zelf, niet sdtPr of sdtContent", () => {
    expect(sdtDiepte(xml("<w:body><w:p/></w:body>"))).toBe(0);
    expect(sdtDiepte(xml(genest(1)))).toBe(1);
    expect(sdtDiepte(xml(genest(27)))).toBe(27);
  });

  it("telt elementen naast elkaar niet op", () => {
    expect(sdtDiepte(xml(genest(2) + genest(3) + genest(1)))).toBe(3);
  });

  it("houdt de grens onder de diepte waarbij de kern vastloopt", () => {
    expect(MAX_SDT_DIEPTE).toBeLessThan(40);
    expect(sdtDiepte(xml(genest(40)))).toBeGreaterThan(MAX_SDT_DIEPTE);
  });
});

it("herkent andere voorvoegsels, regeleinden en losse lege elementen", () => {
  expect(sdtDiepte(xml("<doc><a:sdt /><a:sdt\n id='1'><a:sdt/></a:sdt ></doc>"))).toBe(2);
  expect(sdtDiepte(xml("<doc><!-- <w:sdt> --><![CDATA[<w:sdt>]]></doc>"))).toBe(0);
});

it("laat na een geweigerd bestand een normaal Writer-document bewerken, opslaan en heropenen", async () => {
  const { bereidOpenen } = await import("./import/openen");
  const { readFileSync } = await import("node:fs");
  const { unzipSync, zipSync, strFromU8, strToU8 } = await import("fflate");
  const { parseDocx, repackDocx } = await import("@betteroffice/docx/docx");
  const bron = readFileSync("public/templates/nieuw.docx");
  const delen = unzipSync(bron);
  const hoofdbestand = "word/document.xml";
  const xmlBron = strFromU8(delen[hoofdbestand]);
  const hulp = { converteer: async () => { throw new Error("Unexpected converter"); } };
  const doc = (n: number) => {
    const controles = Array.from({length: n}, (_, i) => '<w:sdt><w:sdtPr><w:id w:val="' + (i + 1) + '"/></w:sdtPr><w:sdtContent>').join("");
    return zipSync({...delen, [hoofdbestand]: strToU8(xmlBron.replace(/<w:body>[\s\S]*?<\/w:body>/, "<w:body>" + controles + "<w:p><w:r><w:t>Input</w:t></w:r></w:p>" + "</w:sdtContent></w:sdt>".repeat(n) + "</w:body>"))});
  };
  await expect(bereidOpenen("Document.docx", doc(MAX_SDT_DIEPTE + 1), hulp)).rejects.toThrow(/niveaus/);
  for (const n of [0, 26, 27]) {
    const geopend = await bereidOpenen("Document.docx", doc(n), hulp);
    const schrijver = await parseDocx(geopend!.bytes, {preloadFonts:false});
    const bewaard = strFromU8(unzipSync(new Uint8Array(await repackDocx(schrijver)))[hoofdbestand]);
    expect(bewaard).toContain("Input");
    expect([...bewaard.matchAll(/<w:id w:val="(\d+)"/g)].map(m => Number(m[1]))).toEqual(
      Array.from({ length: n }, (_, i) => i + 1),
    );
  }
  const gewoon = await bereidOpenen("New.docx", doc(0), hulp);
  const bewerkt = await parseDocx(gewoon!.bytes, {preloadFonts:false});
  const alinea = bewerkt.package.document.content[0];
  if (alinea.type !== "paragraph") throw Error("Paragraph expected");
  const run = alinea.content[0];
  if (run.type !== "run" || run.content[0].type !== "text") throw Error("Text expected");
  run.content[0].text = "Changed";
  const opnieuw = await bereidOpenen("Saved.docx", new Uint8Array(await repackDocx(bewerkt)), hulp);
  expect(strFromU8(unzipSync(opnieuw!.bytes)[hoofdbestand])).toContain("Changed");
});
