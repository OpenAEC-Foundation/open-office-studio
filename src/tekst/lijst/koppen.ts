/**
 * Koppen automatisch nummeren (1 / 1.1 / 1.1.1 …): één lijst met meerdere
 * niveaus waarvan elk niveau aan een kopstijl hangt (`w:pStyle` in
 * numbering.xml) en waar de kopstijl naar terugwijst (`w:numPr` in
 * styles.xml). Zo krijgt elke bestaande en nieuwe kop vanzelf een nummer.
 * Dat gaat via de pakketroute.
 */
import { Pakket } from "../../grafieken/pakket.ts";
import { attr, attrTekst, kind, kinderen, leesXml, vervang, zoekAlle } from "../../grafieken/xml.ts";
import { leesStijlen, wijzigStijl } from "../stijlen/stijlenxml.ts";
import { vertaal } from "../stijlen/vertaling.ts";
import { LEGE_NUMMERING, leesNummering, numXml, nummeringPad, voegToe, vrijeIds } from "./nummering.ts";

const STIJLEN_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles";

/** De kopstijlen van het document: niveau (0–8) naar styleId. */
export function kopStijlen(stijlenXml: string): Map<number, string> {
  const uit = new Map<number, string>();
  const stijlen = leesStijlen(stijlenXml).filter((s) => s.soort === "paragraph");
  for (const s of stijlen) {
    const m = /^heading ([1-9])$/i.exec(s.naam.trim());
    if (m && !uit.has(Number(m[1]) - 1)) uit.set(Number(m[1]) - 1, s.styleId);
  }
  // Gelokaliseerde stijlnamen kunnen een ingebouwde ID of een expliciet
  // overzichtsniveau hebben. Voorkom dat een afgeleide stijl Heading1 verdringt.
  for (const s of stijlen) {
    const id = /^Heading([1-9])$/i.exec(s.styleId);
    if (id && !uit.has(Number(id[1]) - 1) && ![...uit.values()].includes(s.styleId)) uit.set(Number(id[1]) - 1, s.styleId);
  }
  for (const s of stijlen) {
    const niveau = s.eigenschappen.overzichtsniveau;
    if (niveau != null && niveau >= 0 && niveau < 9 && !uit.has(niveau) && ![...uit.values()].includes(s.styleId))
      uit.set(niveau, s.styleId);
  }
  return uit;
}

/** De lijstdefinitie voor koppen; `stijlen` koppelt een niveau aan een kopstijl. */
export function kopAbstractNumXml(abstractNumId: number, stijlen: ReadonlyMap<number, string>) {
  const nsid = ((abstractNumId * 2654435761) >>> 0).toString(16).toUpperCase().padStart(8, "0");
  const niveaus = Array.from({ length: 9 }, (_, i) => {
    const stijl = stijlen.get(i);
    // Het nummer hangt uit, breder naarmate het meer delen heeft.
    const breedte = 432 + 144 * i;
    return (
      `<w:lvl${attrTekst({ "w:ilvl": i })}>` +
      `<w:start w:val="1"/><w:numFmt w:val="decimal"/>` +
      (stijl ? `<w:pStyle${attrTekst({ "w:val": stijl })}/>` : "") +
      `<w:lvlText${attrTekst({ "w:val": Array.from({ length: i + 1 }, (_, j) => `%${j + 1}`).join(".") })}/>` +
      `<w:lvlJc w:val="left"/>` +
      `<w:pPr><w:ind${attrTekst({ "w:left": breedte, "w:hanging": breedte })}/></w:pPr>` +
      `</w:lvl>`
    );
  });
  return (
    `<w:abstractNum${attrTekst({ "w:abstractNumId": abstractNumId })}>` +
    `<w:nsid${attrTekst({ "w:val": nsid })}/><w:multiLevelType w:val="multilevel"/>` +
    niveaus.join("") +
    `</w:abstractNum>`
  );
}

/** Haalt de koppeling van lijstniveaus aan deze stijlen weg (`w:pStyle` in een `w:lvl`). */
export function ontkoppelStijlen(nummeringXml: string, styleIds: ReadonlySet<string>) {
  const weg = zoekAlle(leesXml(nummeringXml), "lvl")
    .map((l) => kind(l, "pStyle"))
    .filter((p) => p && styleIds.has(attr(p, "val") ?? ""))
    .map((p) => ({ start: p!.start, eind: p!.eind, tekst: "" }));
  return weg.length ? vervang(nummeringXml, weg) : nummeringXml;
}

function stijlenPad(pakket: Pakket) {
  const rel = pakket.relaties("word/document.xml").find((r) => r.type === STIJLEN_REL && !r.extern);
  const pad = rel ? Pakket.doelPad("word/document.xml", rel.target) : "word/styles.xml";
  return pakket.heeft(pad) ? pad : null;
}

/** Of de koppen al via hun stijl genummerd worden. */
export function koppenGenummerd(stijlenXml: string) {
  const koppen = new Set(kopStijlen(stijlenXml).values());
  return leesStijlen(stijlenXml).some((s) => koppen.has(s.styleId) && (s.eigenschappen.lijst?.numId ?? 0) > 0);
}

/**
 * Zet de kopnummering aan of uit in DOCX-bytes. Aanzetten vervangt een
 * eerdere kopnummering; uitzetten laat andere lijsten ongemoeid.
 */
export function nummerKoppen(bytes: Uint8Array, aan: boolean): Uint8Array {
  const pakket = new Pakket(bytes);
  const sPad = stijlenPad(pakket);
  let stijlen = sPad ? pakket.lees(sPad) : "";
  const koppen = kopStijlen(stijlen);
  if (!sPad || !koppen.size)
    throw new Error(vertaal("writer:lists.errors.noHeadingStyles", "Dit document heeft geen kopstijlen om te nummeren."));
  if (!aan && !koppenGenummerd(stijlen)) return bytes;

  const nPad = nummeringPad(pakket, aan);
  let nummering = nPad && pakket.heeft(nPad) ? pakket.lees(nPad) : aan ? LEGE_NUMMERING : null;
  if (nummering !== null) nummering = ontkoppelStijlen(nummering, new Set(koppen.values()));
  let numId: number | null = null;
  if (aan && nummering !== null) {
    const ids = vrijeIds(leesNummering(nummering));
    numId = ids.numId;
    nummering = voegToe(nummering, {
      abstractNum: kopAbstractNumXml(ids.abstractNumId, koppen),
      num: numXml(ids.numId, ids.abstractNumId),
    });
  }
  for (const [ilvl, styleId] of koppen)
    stijlen = wijzigStijl(stijlen, styleId, { eigenschappen: { lijst: numId === null ? null : { numId, ilvl } } });

  pakket.schrijf(sPad, stijlen);
  if (nPad && nummering !== null) pakket.schrijf(nPad, nummering);
  return pakket.inpakken();
}

/** De kopstijlen met hun lijstverwijzing en het gekoppelde niveau, zoals ze in het pakket staan. */
export function leesKopnummering(bytes: Uint8Array) {
  const pakket = new Pakket(bytes);
  const sPad = stijlenPad(pakket);
  const stijlen = sPad ? pakket.lees(sPad) : "";
  const nPad = nummeringPad(pakket, false);
  const wortel = nPad && pakket.heeft(nPad) ? leesXml(pakket.lees(nPad)) : null;
  const alle = leesStijlen(stijlen);
  return [...kopStijlen(stijlen)].map(([ilvl, styleId]) => {
    const lijst = alle.find((s) => s.styleId === styleId)?.eigenschappen.lijst ?? null;
    const num = lijst ? kinderen(wortel, "num").find((n) => attr(n, "numId") === String(lijst.numId)) : undefined;
    const abstractId = attr(kind(num, "abstractNumId"), "val");
    const abstract = num ? kinderen(wortel, "abstractNum").find((a) => attr(a, "abstractNumId") === abstractId) : undefined;
    const lvl = kinderen(abstract, "lvl").find((l) => attr(l, "ilvl") === String(ilvl));
    return { ilvl, styleId, lijst, pStyle: attr(kind(lvl, "pStyle"), "val") ?? null, lvlText: attr(kind(lvl, "lvlText"), "val") ?? null };
  });
}
