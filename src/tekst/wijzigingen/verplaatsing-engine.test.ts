import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import {
  attr,
  openDocument,
  Pakket,
  tekstVan,
  zoekAlle,
} from "../pagina/ooxml";
import { voorbeeld } from "./opdrachten";
import { vergelijk } from "./vergelijken";

function metTekst(tekst: string) {
  const z = new Pakket(readFileSync("public/templates/nieuw.docx"));
  const d = openDocument(z);
  z.schrijf(
    d.pad,
    d.xml.slice(0, d.body.inhoudStart) +
      `<w:p><w:r><w:t>${tekst}</w:t></w:r></w:p><w:sectPr/>` +
      d.xml.slice(d.body.inhoudEind),
  );
  return z.inpakken();
}

const opties = {
  auteur: "Office",
  datum: new Date("2026-01-08T11:00:00Z"),
  korrel: "word" as const,
  eerstAccepteren: false,
};

it("links the two ends of an authored word move and preserves either review result", async () => {
  const oud = "Blue North ridge end",
    nieuw = "North ridge Blue end";
  const result = await vergelijk(metTekst(oud), metTekst(nieuw), opties);
  if (!result.ok) throw new Error(JSON.stringify(result.meldingen));
  const d = openDocument(new Pakket(result.bytes));
  const van = zoekAlle(d.body, "moveFromRangeStart"),
    naar = zoekAlle(d.body, "moveToRangeStart");
  expect(van).toHaveLength(1);
  expect(naar).toHaveLength(1);
  expect(attr(van[0], "name")).toBe(attr(naar[0], "name"));
  expect(attr(van[0], "author")).toBe(opties.auteur);
  expect(new Date(attr(naar[0], "date")!).getTime()).toBe(
    opties.datum.getTime(),
  );
  for (const [besluit, tekst] of [
    ["accepteren", nieuw],
    ["weigeren", oud],
  ] as const) {
    const gekozen = await voorbeeld(result.bytes, besluit);
    const opgeslagen = openDocument(new Pakket(gekozen.bytes));
    expect(zoekAlle(opgeslagen.body, "t").map(tekstVan).join("")).toBe(tekst);
    expect(zoekAlle(opgeslagen.body, "moveFrom")).toHaveLength(0);
    expect(zoekAlle(opgeslagen.body, "moveTo")).toHaveLength(0);
  }
});
it("tracks a move alongside a separate replacement and reviews the complete document either way", async () => {
  const origineel = "Blue North ridge end with old fruit";
  const nieuw = "North ridge Blue end with fresh fruit";
  const result = await vergelijk(metTekst(origineel), metTekst(nieuw), opties);
  if (!result.ok) throw new Error(JSON.stringify(result.meldingen));
  const d = openDocument(new Pakket(result.bytes));
  expect(zoekAlle(d.body, "moveFrom")).toHaveLength(1);
  expect(zoekAlle(d.body, "ins")).toHaveLength(1);
  expect(result.verschillen).toBe(result.wijzigingen.length - 1);
  for (const [besluit, tekst] of [["accepteren", nieuw], ["weigeren", origineel]] as const) {
    const gekozen = await voorbeeld(result.bytes, besluit);
    const opgeslagen = openDocument(new Pakket(gekozen.bytes));
    expect(zoekAlle(opgeslagen.body, "t").map(tekstVan).join("")).toBe(tekst);
  }
});

it("keeps an unrelated deletion and insertion as ordinary review changes", async () => {
  const result = await vergelijk(
    metTekst("Blue North ridge end"),
    metTekst("North ridge Red end"),
    opties,
  );
  if (!result.ok) throw new Error(JSON.stringify(result.meldingen));
  const d = openDocument(new Pakket(result.bytes));
  expect(zoekAlle(d.body, "moveFrom")).toHaveLength(0);
  expect(zoekAlle(d.body, "ins")).toHaveLength(1);
});
