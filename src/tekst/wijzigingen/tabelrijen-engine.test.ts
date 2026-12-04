import { readFileSync } from "node:fs";
import { it, expect } from "vitest";
import {
  Pakket,
  openDocument,
  zoekAlle,
  attr,
  tekstVan,
} from "../pagina/ooxml";
import { vergelijk } from "./vergelijken";
import { voorbeeld } from "./opdrachten";

function metRijen(namen: string[]) {
  const z = new Pakket(readFileSync("public/templates/nieuw.docx"));
  const doc = openDocument(z);
  const rij = (naam: string) =>
    `<w:tr><w:trPr/><w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>${naam}</w:t></w:r></w:p></w:tc></w:tr>`;
  z.schrijf(
    doc.pad,
    doc.xml.slice(0, doc.body.inhoudStart) +
      '<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="3000"/></w:tblGrid>' +
      namen.map(rij).join("") +
      "</w:tbl>" +
      doc.xml.slice(doc.body.inhoudStart),
  );
  return z.inpakken();
}
const rijen = (bytes: Uint8Array) =>
  zoekAlle(openDocument(new Pakket(bytes)).body, "tr").map((t) =>
    zoekAlle(t, "t").map(tekstVan).join(""),
  );

it.each([true, false])(
  "returns an authored row change with independently accepted and rejected results (insertion %s)",
  async (invoegen) => {
    const kort = ["First", "Last"],
      lang = ["First", "Middle", "Last"];
    const a = invoegen ? kort : lang,
      b = invoegen ? lang : kort;
    const result = await vergelijk(metRijen(a), metRijen(b), {
      auteur: "Reviewer",
      korrel: "word",
      eerstAccepteren: false,
    });
    expect(result.ok, JSON.stringify(result.ok ? [] : result.meldingen)).toBe(
      true,
    );
    if (!result.ok) return;
    expect(result.verschillen).toBe(1);
    const doc = openDocument(new Pakket(result.bytes));
    const tag = zoekAlle(doc.body, invoegen ? "ins" : "del").find(
      (e) => e.ouder?.lokaal === "trPr",
    );
    expect(attr(tag, "author")).toBe("Reviewer");
    expect(rijen((await voorbeeld(result.bytes, "accepteren")).bytes)).toEqual(
      b,
    );
    expect(rijen((await voorbeeld(result.bytes, "weigeren")).bytes)).toEqual(a);
  },
);
