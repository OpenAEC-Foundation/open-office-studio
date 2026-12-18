import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { openTekstkernProef } from "../../scripts/tekstkern-proef";
import { bereidOpenen } from "../import/openen";
import { InhoudsbesturingTeDiep } from "../pakketcontrole";
import { Pakket, leesXml, zoekAlle, tekstVan } from "./pagina/ooxml";

const hoofd = "word/document.xml";
function documentMet(tekst: string, diepte = 0) {
  const pakket = new Pakket(readFileSync("public/templates/nieuw.docx"));
  const begin = Array.from({ length: diepte }, (_, i) =>
    `<w:sdt><w:sdtPr><w:id w:val="${i + 1}"/></w:sdtPr><w:sdtContent>`,
  ).join("");
  const alinea = `<w:p><w:r><w:t>${tekst}</w:t></w:r></w:p>`;
  pakket.schrijf(hoofd, pakket.lees(hoofd).replace(
    /<w:body>[\s\S]*?<w:sectPr/,
    `<w:body>${begin}${alinea}${"</w:sdtContent></w:sdt>".repeat(diepte)}<w:sectPr`,
  ));
  return pakket.inpakken();
}

it("behoudt onopgeslagen tekst en eigen geschiedenis bij weigering en een volgende DOCX (#400)", async () => {
  const hulp = { converteer: vi.fn(async () => { throw Error("Onverwachte conversie"); }) };
  const kern = await openTekstkernProef();
  type Sessie = Awaited<ReturnType<typeof kern.sdk.createYrsSession>>;
  const sessies: Sessie[] = [];
  async function open(naam: string, bytes: Uint8Array) {
    const bron = await bereidOpenen(naam, bytes, hulp);
    if (bron?.soort !== "docx") throw Error("DOCX verwacht");
    const sessie = await kern.sdk.createYrsSession();
    sessies.push(sessie);
    sessie.openDocx(bron.bytes, true);
    sessie.beginUndoCapture();
    return sessie;
  }
  function voegVoor(sessie: Sessie, tekst: string) {
    const { paraId } = sessie.paragraphs("body")[0];
    sessie.insertText({ story: "body", paraId, offset: 0 }, tekst);
  }
  const inhoud = (s: Sessie) => s.paragraphs("body").map(p => p.text);
  try {
    const eerste = await open("Eerste.docx", documentMet("concept"));
    voegVoor(eerste, "Eigen ");
    expect(inhoud(eerste)).toEqual(["Eigen concept"]);

    // Alleen de app beoordeelt het te diepe pakket. Het gaat nooit naar openDocx.
    await expect(bereidOpenen("Diep.docx", documentMet("Geweigerd", 28), hulp))
      .rejects.toMatchObject({ cause: expect.any(InhoudsbesturingTeDiep) });

    const tweede = await open("Tweede.docx", documentMet("tekst"));
    voegVoor(tweede, "Nieuwe ");
    expect(inhoud(tweede)).toEqual(["Nieuwe tekst"]);
    expect(inhoud(eerste)).toEqual(["Eigen concept"]);
    expect(eerste.undo()).toBe(true);
    expect(inhoud(eerste)).toEqual(["concept"]);
    expect(inhoud(tweede)).toEqual(["Nieuwe tekst"]);
    expect(eerste.redo()).toBe(true);
    expect(inhoud(eerste)).toEqual(["Eigen concept"]);

    for (const [sessie, verwacht] of [[tweede, "Nieuwe tekst"], [eerste, "Eigen concept"]] as const) {
      const { bytes } = await kern.sdk.saveYrsDocx(sessie);
      const xml = new Pakket(bytes).lees(hoofd);
      expect(zoekAlle(leesXml(xml), "t").map(tekstVan).join("")).toBe(verwacht);
      const terug = await open(`${verwacht}.docx`, bytes);
      expect(inhoud(terug)).toEqual([verwacht]);
    }
    expect(hulp.converteer).not.toHaveBeenCalled();
  } finally {
    for (const sessie of sessies.reverse()) sessie.destroy();
    kern.sluit();
  }
}, 15_000);
