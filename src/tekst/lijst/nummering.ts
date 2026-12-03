/**
 * Lijstdefinities in `word/numbering.xml`. De engine kan alleen bestaande
 * nummeringen aan alinea's hangen (`numPr`); een nieuwe notatie, een eigen
 * opsommingsteken of opnieuw beginnen vraagt een nieuwe `w:abstractNum` of
 * `w:num`. Dat gaat via de pakketroute.
 */
import { Pakket } from "../../grafieken/pakket.ts";
import { beeldmaat } from "../afbeelding/logica.ts";
import { vertaal } from "../stijlen/vertaling.ts";
import { attr, attrTekst, elementen, kind, kinderen, leesXml, ontsnap, vervang, type XmlElement } from "../../grafieken/xml.ts";

export type NummerNotatie = "decimal" | "lowerLetter" | "upperLetter" | "lowerRoman" | "upperRoman" | "bullet";

export interface Niveau {
  numFmt: NummerNotatie;
  /** Bijvoorbeeld `%1.` of `%1.%2.` of een opsommingsteken. */
  lvlText: string;
  /** Lettertype voor het teken (opsommingen). */
  font?: string;
  /** `w:numPicBulletId` van een afbeelding als opsommingsteken; `lvlText` blijft het teken voor wie geen afbeelding toont. */
  plaatje?: number;
}

export interface LijstSjabloon {
  id: string;
  naam: string;
  soort: "opsomming" | "nummering" | "niveaus";
  niveaus: Niveau[];
  /** Inspringing per niveau in twips; standaard `INSPRINGING`. */
  inspringing?: number;
  /** Eigen maten per niveau (index 0–8); een niveau zonder maat volgt `inspringing`. */
  maten?: readonly NiveauMaat[];
}

/** Waar een niveau staat, in twips vanaf de linkermarge. */
export interface NiveauMaat {
  /** Waar de tekst begint (`w:left` en de tabstop na het nummer). */
  tekst: number;
  /** Waar het nummer of opsommingsteken begint (`w:left` min `w:hanging`). */
  nummer: number;
}

/** Standaardinspringing per niveau in twips (1,27 cm). */
export const INSPRINGING = 720;
/** Ruimte voor het nummer of teken, links van de tekst (0,63 cm). */
export const NUMMERRUIMTE = 360;

/** De maten van de negen niveaus bij één inspringing per niveau. */
export function standaardMaten(inspringing = INSPRINGING): NiveauMaat[] {
  return Array.from({ length: 9 }, (_, i) => {
    const tekst = inspringing * (i + 1);
    return { tekst, nummer: tekst - NUMMERRUIMTE };
  });
}

const ROTATIE: NummerNotatie[] = ["decimal", "lowerLetter", "lowerRoman"];

function nummering(eerste: NummerNotatie, scheiding: "." | ")"): Niveau[] {
  const begin = ROTATIE.indexOf(eerste);
  return Array.from({ length: 9 }, (_, i) => {
    const numFmt = i === 0 ? eerste : ROTATIE[((begin < 0 ? 0 : begin) + i) % ROTATIE.length];
    return { numFmt, lvlText: `%${i + 1}${scheiding}` };
  });
}

const TEKENS: Record<string, string> = {
  "•": "Arial",
  "○": "Arial",
  "▪": "Arial",
  "–": "Arial",
  "➢": "Segoe UI Symbol",
  "✓": "Segoe UI Symbol",
  "♦": "Segoe UI Symbol",
  "★": "Segoe UI Symbol",
};
const CYCLUS = ["•", "○", "▪"];

function opsomming(teken: string): Niveau[] {
  return Array.from({ length: 9 }, (_, i) => {
    const t = i === 0 ? teken : CYCLUS[i % CYCLUS.length];
    return { numFmt: "bullet", lvlText: t, font: TEKENS[t] ?? "Arial" };
  });
}

export const opsommingstekens = Object.keys(TEKENS);

export const lijstSjablonen: LijstSjabloon[] = [
  ...opsommingstekens.map((t) => ({ id: `teken:${t}`, naam: `Opsomming ${t}`, soort: "opsomming" as const, niveaus: opsomming(t) })),
  { id: "num:1.", naam: "1. 2. 3.", soort: "nummering", niveaus: nummering("decimal", ".") },
  { id: "num:1)", naam: "1) 2) 3)", soort: "nummering", niveaus: nummering("decimal", ")") },
  { id: "num:a.", naam: "a. b. c.", soort: "nummering", niveaus: nummering("lowerLetter", ".") },
  { id: "num:a)", naam: "a) b) c)", soort: "nummering", niveaus: nummering("lowerLetter", ")") },
  { id: "num:i.", naam: "i. ii. iii.", soort: "nummering", niveaus: nummering("lowerRoman", ".") },
  {
    id: "num:A.",
    naam: "A. B. C.",
    soort: "nummering",
    niveaus: [{ numFmt: "upperLetter", lvlText: "%1." }, ...nummering("decimal", ".").slice(1)],
  },
  {
    id: "num:I.",
    naam: "I. II. III.",
    soort: "nummering",
    niveaus: [{ numFmt: "upperRoman", lvlText: "%1." }, ...nummering("lowerLetter", ".").slice(1)],
  },
  { id: "niv:1.a.i.", naam: "1. a. i.", soort: "niveaus", niveaus: nummering("decimal", ".") },
  {
    id: "niv:1.1.1.",
    naam: "1. 1.1. 1.1.1.",
    soort: "niveaus",
    niveaus: Array.from({ length: 9 }, (_, i) => ({
      numFmt: "decimal" as const,
      lvlText: Array.from({ length: i + 1 }, (_, j) => `%${j + 1}.`).join(""),
    })),
  },
  {
    id: "niv:A.1.a.",
    naam: "A. 1. a.",
    soort: "niveaus",
    niveaus: [
      { numFmt: "upperLetter", lvlText: "%1." },
      { numFmt: "decimal", lvlText: "%2." },
      { numFmt: "lowerLetter", lvlText: "%3)" },
      ...nummering("lowerRoman", ")").slice(3),
    ],
  },
  { id: "niv:•○▪", naam: "• ○ ▪", soort: "niveaus", niveaus: opsomming("•") },
];

/** Een sjabloon uit de lijst, of een opsomming met een eigen teken (`teken:` plus één teken). */
export function sjabloon(id: string): LijstSjabloon | undefined {
  const vast = lijstSjablonen.find((s) => s.id === id);
  if (vast || !id.startsWith("teken:")) return vast;
  const teken = id.slice(6);
  if ([...teken].length !== 1 || !teken.trim()) return undefined;
  return { id, naam: `Opsomming ${teken}`, soort: "opsomming", niveaus: opsomming(teken) };
}

// --- Voorbeeld en weergave -------------------------------------------------

function romeins(n: number) {
  const tabel: [number, string][] = [
    [1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"],
    [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"],
  ];
  let uit = "";
  for (const [waarde, teken] of tabel) while (n >= waarde) (uit += teken), (n -= waarde);
  return uit;
}
function letters(n: number) {
  // Word: a..z, dan aa..zz, aaa..
  const herhaal = Math.floor((n - 1) / 26) + 1;
  return String.fromCharCode(97 + ((n - 1) % 26)).repeat(herhaal);
}

/** Een getal in een notatie, zoals Word het toont. */
export function getalIn(notatie: NummerNotatie, n: number): string {
  switch (notatie) {
    case "decimal":
      return String(n);
    case "lowerLetter":
      return letters(n);
    case "upperLetter":
      return letters(n).toUpperCase();
    case "lowerRoman":
      return romeins(n);
    case "upperRoman":
      return romeins(n).toUpperCase();
    case "bullet":
      return "";
  }
}

/** De markering van een lijstitem, gegeven de tellers per niveau. */
export function markering(niveaus: readonly Niveau[], ilvl: number, tellers: readonly number[]): string {
  const niveau = niveaus[ilvl];
  if (!niveau) return "";
  if (niveau.numFmt === "bullet") return niveau.lvlText;
  return niveau.lvlText.replace(/%(\d)/g, (_, d) => {
    const i = Number(d) - 1;
    return getalIn(niveaus[i]?.numFmt === "bullet" ? "decimal" : (niveaus[i]?.numFmt ?? "decimal"), tellers[i] ?? 1);
  });
}

// --- numbering.xml lezen ----------------------------------------------------

export interface GelezenNiveau {
  ilvl: number;
  numFmt: string;
  lvlText: string;
  start: number;
}
export interface GelezenNummering {
  nums: Map<number, { abstractNumId: number; startOverrides: Map<number, number> }>;
  abstracts: Map<number, GelezenNiveau[]>;
}

const getal = (w: string | undefined, standaard = 0) => {
  const n = Number(w);
  return Number.isFinite(n) ? n : standaard;
};

export function leesNummering(xml: string | null): GelezenNummering {
  const uit: GelezenNummering = { nums: new Map(), abstracts: new Map() };
  if (!xml) return uit;
  const wortel = leesXml(xml);
  for (const a of kinderen(wortel, "abstractNum")) {
    uit.abstracts.set(
      getal(attr(a, "abstractNumId")),
      kinderen(a, "lvl").map((l) => ({
        ilvl: getal(attr(l, "ilvl")),
        numFmt: attr(kind(l, "numFmt"), "val") ?? "decimal",
        lvlText: attr(kind(l, "lvlText"), "val") ?? "",
        start: getal(attr(kind(l, "start"), "val"), 1),
      })),
    );
  }
  for (const n of kinderen(wortel, "num")) {
    const overrides = new Map<number, number>();
    for (const o of kinderen(n, "lvlOverride")) {
      const s = kind(o, "startOverride");
      if (s) overrides.set(getal(attr(o, "ilvl")), getal(attr(s, "val"), 1));
    }
    uit.nums.set(getal(attr(n, "numId")), { abstractNumId: getal(attr(kind(n, "abstractNumId"), "val")), startOverrides: overrides });
  }
  return uit;
}

/** Vrije ids voor een nieuwe lijst. */
export function vrijeIds(n: GelezenNummering) {
  return {
    numId: Math.max(0, ...n.nums.keys()) + 1,
    abstractNumId: Math.max(-1, ...n.abstracts.keys()) + 1,
  };
}

// --- numbering.xml schrijven ------------------------------------------------

function lvlXml(niveau: Niveau, ilvl: number, start: number, inspringing: number, maat?: NiveauMaat) {
  // Een eigen maat krijgt ook een tabstop op de tekstpositie: de tekst begint
  // daar dan ook als het nummer breder is dan de ruimte ervoor.
  const tekst = maat ? Math.max(0, Math.round(maat.tekst)) : inspringing * (ilvl + 1);
  const verkeerd = maat ? Math.max(0, tekst - Math.max(0, Math.round(maat.nummer))) : NUMMERRUIMTE;
  const tabs = maat ? `<w:tabs><w:tab${attrTekst({ "w:val": "num", "w:pos": tekst })}/></w:tabs>` : "";
  const tekens = niveau.font
    ? `<w:rPr><w:rFonts${attrTekst({ "w:ascii": niveau.font, "w:hAnsi": niveau.font, "w:hint": "default" })}/></w:rPr>`
    : "";
  return (
    `<w:lvl${attrTekst({ "w:ilvl": ilvl })}>` +
    `<w:start${attrTekst({ "w:val": start })}/>` +
    `<w:numFmt${attrTekst({ "w:val": niveau.numFmt })}/>` +
    `<w:lvlText w:val="${ontsnap(niveau.lvlText)}"/>` +
    (niveau.plaatje === undefined ? "" : `<w:lvlPicBulletId${attrTekst({ "w:val": niveau.plaatje })}/>`) +
    `<w:lvlJc w:val="left"/>` +
    `<w:pPr>${tabs}<w:ind${attrTekst({ "w:left": tekst, "w:hanging": verkeerd })}/></w:pPr>` +
    tekens +
    `</w:lvl>`
  );
}

/** Een complete lijstdefinitie met negen niveaus. */
export function abstractNumXml(s: LijstSjabloon, abstractNumId: number, beginBij = 1) {
  const nsid = ((abstractNumId * 2654435761) >>> 0).toString(16).toUpperCase().padStart(8, "0");
  return (
    `<w:abstractNum${attrTekst({ "w:abstractNumId": abstractNumId })}>` +
    `<w:nsid${attrTekst({ "w:val": nsid })}/>` +
    `<w:multiLevelType w:val="${s.soort === "niveaus" ? "multilevel" : "hybridMultilevel"}"/>` +
    s.niveaus.map((n, i) => lvlXml(n, i, i === 0 ? beginBij : 1, s.inspringing ?? INSPRINGING, s.maten?.[i])).join("") +
    `</w:abstractNum>`
  );
}

export function numXml(numId: number, abstractNumId: number, startOverride?: { ilvl: number; start: number }) {
  return (
    `<w:num${attrTekst({ "w:numId": numId })}><w:abstractNumId${attrTekst({ "w:val": abstractNumId })}/>` +
    (startOverride
      ? `<w:lvlOverride${attrTekst({ "w:ilvl": startOverride.ilvl })}><w:startOverride${attrTekst({ "w:val": startOverride.start })}/></w:lvlOverride>`
      : "") +
    `</w:num>`
  );
}

export const LEGE_NUMMERING =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"></w:numbering>';

/**
 * Voegt een `w:abstractNum` (optioneel) en een `w:num` toe op de plaats die het
 * schema vraagt: lijstdefinities vóór de nummeringen, en beide vóór
 * `w:numIdMacAtCleanup`.
 */
export function voegToe(xml: string, toevoeging: { abstractNum?: string; num: string }) {
  const wortel = leesXml(xml);
  const kids = elementen(wortel);
  const laatsteAbstract = [...kids].reverse().find((k) => k.lokaal === "abstractNum");
  const eersteNum = kids.find((k) => k.lokaal === "num");
  const opruimen = kids.find((k) => k.lokaal === "numIdMacAtCleanup");
  const plek = (el: XmlElement | undefined, achter: boolean) => (el ? (achter ? el.eind : el.start) : null);
  const vervangingen = [];
  if (wortel.leeg) {
    return vervang(xml, [
      {
        start: wortel.inhoudStart - 2,
        eind: wortel.eind,
        tekst: `>${toevoeging.abstractNum ?? ""}${toevoeging.num}</${wortel.naam}>`,
      },
    ]);
  }
  const abstractPlek = plek(laatsteAbstract, true) ?? plek(eersteNum, false) ?? plek(opruimen, false) ?? wortel.inhoudEind;
  const numPlek = plek(opruimen, false) ?? wortel.inhoudEind;
  if (toevoeging.abstractNum) vervangingen.push({ start: abstractPlek, eind: abstractPlek, tekst: toevoeging.abstractNum });
  if (abstractPlek === numPlek && toevoeging.abstractNum)
    vervangingen[0].tekst += toevoeging.num;
  else vervangingen.push({ start: numPlek, eind: numPlek, tekst: toevoeging.num });
  return vervang(xml, vervangingen);
}

// --- Afbeelding als opsommingsteken -----------------------------------------

const BEELD_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image";

/** Bestandssoort van een afbeelding die als opsommingsteken mag: PNG, JPEG of GIF. */
export function plaatjeSoort(b: Uint8Array): { extensie: string; type: string } | null {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { extensie: "png", type: "image/png" };
  if (b[0] === 0xff && b[1] === 0xd8) return { extensie: "jpeg", type: "image/jpeg" };
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return { extensie: "gif", type: "image/gif" };
  return null;
}

/** Een `w:numPicBullet` van 9 punt hoog; de breedte volgt de verhouding van de afbeelding. */
export function numPicBulletXml(id: number, rid: string, maat: { breedte: number; hoogte: number } | null) {
  const breedte = maat && maat.hoogte > 0 ? Math.max(1, Math.round((90 * maat.breedte) / maat.hoogte) / 10) : 9;
  return (
    `<w:numPicBullet${attrTekst({ "w:numPicBulletId": id })}><w:pict>` +
    `<v:shape xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"` +
    `${attrTekst({ id: `_x0000_i${1025 + id}`, style: `width:${breedte}pt;height:9pt`, "o:bullet": "t" })}>` +
    `<v:imagedata xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"${attrTekst({ "r:id": rid, "o:title": "" })}/>` +
    `</v:shape></w:pict></w:numPicBullet>`
  );
}

/** Zet een `w:numPicBullet` op de plaats die het schema vraagt: vóór alle lijstdefinities. */
export function voegPlaatjeToe(xml: string, numPicBullet: string) {
  const wortel = leesXml(xml);
  const kids = elementen(wortel);
  const laatste = [...kids].reverse().find((k) => k.lokaal === "numPicBullet");
  const plek = laatste ? laatste.eind : (kids[0]?.start ?? wortel.inhoudEind);
  return vervang(xml, [{ start: plek, eind: plek, tekst: numPicBullet }]);
}

/** Het eerste vrije `w:numPicBulletId`. */
export function vrijPlaatjeId(xml: string) {
  return Math.max(-1, ...kinderen(leesXml(xml), "numPicBullet").map((p) => getal(attr(p, "numPicBulletId"), -1))) + 1;
}

const NUMMERING_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml";
const NUMMERING_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering";

/** Pad van numbering.xml via de relatie van document.xml; maakt het onderdeel aan als het ontbreekt. */
export function nummeringPad(pakket: Pakket, aanmaken: boolean) {
  const rel = pakket.relaties("word/document.xml").find((r) => r.type === NUMMERING_REL && !r.extern);
  if (rel) return Pakket.doelPad("word/document.xml", rel.target);
  if (!aanmaken) return null;
  const pad = "word/numbering.xml";
  pakket.schrijf(pad, LEGE_NUMMERING);
  pakket.voegRelatieToe("word/document.xml", NUMMERING_REL, pad);
  pakket.voegOverrideToe(pad, NUMMERING_TYPE);
  return pad;
}

export function leesNummeringUitPakket(bytes: Uint8Array): GelezenNummering {
  const pakket = new Pakket(bytes);
  const pad = nummeringPad(pakket, false);
  return leesNummering(pad && pakket.heeft(pad) ? pakket.lees(pad) : null);
}

export type NummeringWijziging =
  /** Nieuwe lijst volgens een sjabloon, met deze ids. */
  | {
      soort: "sjabloon";
      sjabloon: LijstSjabloon;
      numId: number;
      abstractNumId: number;
      beginBij?: number;
      /** Bytes van een PNG, JPEG of GIF als opsommingsteken van het eerste niveau. */
      plaatje?: Uint8Array;
    }
  /** Nieuwe nummering op een bestaande definitie, die opnieuw begint. */
  | { soort: "opnieuw"; numId: number; abstractNumId: number; ilvl: number; beginBij: number };

/** Voegt de definitie toe aan DOCX-bytes (de alinea's verwijzen er al naar). */
export function pasNummeringToe(bytes: Uint8Array, w: NummeringWijziging): Uint8Array {
  const pakket = new Pakket(bytes);
  const pad = nummeringPad(pakket, true)!;
  const xml = pakket.heeft(pad) ? pakket.lees(pad) : LEGE_NUMMERING;
  if (w.soort === "sjabloon" && w.plaatje) {
    const soort = plaatjeSoort(w.plaatje);
    if (!soort) throw new Error(vertaal("writer:lists.errors.pictureUnsupported", "Kies een PNG-, JPEG- of GIF-afbeelding."));
    // De afbeelding komt in word/media; numbering.xml verwijst ernaar met een eigen relatie.
    const media = pakket.vrijPad(`word/media/image#.${soort.extensie}`);
    pakket.schrijf(media, w.plaatje);
    pakket.voegDefaultToe(soort.extensie, soort.type);
    const rid = pakket.voegRelatieToe(pad, BEELD_REL, media);
    const id = vrijPlaatjeId(xml);
    const niveaus = w.sjabloon.niveaus.map((n, i) => (i === 0 ? { ...n, plaatje: id } : n));
    const metLijst = voegToe(xml, {
      abstractNum: abstractNumXml({ ...w.sjabloon, niveaus }, w.abstractNumId, w.beginBij ?? 1),
      num: numXml(w.numId, w.abstractNumId),
    });
    pakket.schrijf(pad, voegPlaatjeToe(metLijst, numPicBulletXml(id, rid, beeldmaat(w.plaatje))));
    return pakket.inpakken();
  }
  const nieuw =
    w.soort === "sjabloon"
      ? voegToe(xml, { abstractNum: abstractNumXml(w.sjabloon, w.abstractNumId, w.beginBij ?? 1), num: numXml(w.numId, w.abstractNumId) })
      : voegToe(xml, { num: numXml(w.numId, w.abstractNumId, { ilvl: w.ilvl, start: w.beginBij }) });
  pakket.schrijf(pad, nieuw);
  return pakket.inpakken();
}
