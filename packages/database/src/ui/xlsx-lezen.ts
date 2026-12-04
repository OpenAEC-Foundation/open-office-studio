/**
 * Leest de waarden uit een rekenblad (XLSX): bladnamen en per blad de cellen.
 * Bewust klein: gedeelde teksten, tekst in de cel, getallen, ja/nee en datums
 * (herkend aan de getalnotatie). Formules leveren hun bewaarde uitkomst.
 */
import i18next from "i18next";
import { strFromU8, unzipSync } from "fflate";

/** Celwaarde; een datum komt als ISO-tekst in een eigen vorm, zodat hij van gewone tekst te onderscheiden is. */
export type XlsxCel = null | string | number | boolean | { datum: string };

export interface Rekenblad {
  bladen: string[];
  /** Rijen van het blad met deze naam (zonder naam: het eerste blad); lege rijen vervallen. */
  rijen(blad?: string): XlsxCel[][];
}

const TEKENS: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const tekst = (xml: string) =>
  xml.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, c: string) =>
    c[0] !== "#" ? TEKENS[c] : String.fromCodePoint(c[1] === "x" ? parseInt(c.slice(2), 16) : Number(c.slice(1))),
  );
const attr = (tag: string, naam: string) => {
  const m = new RegExp(`\\s${naam}="([^"]*)"`).exec(tag);
  return m ? tekst(m[1]) : undefined;
};
/** Alle tekstdelen (<t>) achter elkaar; fonetische aanduidingen tellen niet mee. */
const tekstdelen = (xml: string) =>
  [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((m) => tekst(m[1])).join("");

/** Kolomindex uit een celverwijzing: A1 → 0, AB7 → 27. */
function kolomIndex(ref: string): number {
  let n = 0;
  for (const c of ref) {
    if (c < "A" || c > "Z") break;
    n = n * 26 + c.charCodeAt(0) - 64;
  }
  return n - 1;
}

/** Datumnummer van een rekenblad naar ISO-tekst; een heel getal levert alleen de datum. */
export function datumUitNummer(nummer: number, vanaf1904 = false): string {
  const iso = new Date(Math.round((nummer - 25569 + (vanaf1904 ? 1462 : 0)) * 86400) * 1000).toISOString();
  return Number.isInteger(nummer) ? iso.slice(0, 10) : iso.slice(0, 19);
}

/** Per celstijl: is de getalnotatie een datum of tijd? */
function datumstijlen(xml: string): boolean[] {
  const eigen = new Map<number, string>();
  for (const m of xml.matchAll(/<numFmt\b[^>]*>/g)) eigen.set(Number(attr(m[0], "numFmtId")), attr(m[0], "formatCode") ?? "");
  const xfs = /<cellXfs\b[\s\S]*?<\/cellXfs>/.exec(xml)?.[0] ?? "";
  return [...xfs.matchAll(/<xf\b[^>]*>/g)].map((m) => {
    const id = Number(attr(m[0], "numFmtId") ?? 0);
    const code = eigen.get(id);
    if (code === undefined) return (id >= 14 && id <= 22) || (id >= 27 && id <= 36) || (id >= 45 && id <= 47) || (id >= 50 && id <= 58);
    return /[dmyhs]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, ""));
  });
}

export function leesXlsx(bytes: Uint8Array): Rekenblad {
  const delen = unzipSync(bytes, {
    filter: f => f.name === "xl/workbook.xml" || f.name === "xl/_rels/workbook.xml.rels",
  });
  const leesDeel = (pad: string): string => {
    const data = delen[pad];
    return data ? strFromU8(data) : "";
  };
  const werkboek = leesDeel("xl/workbook.xml");
  if (!werkboek) throw new Error("xl/workbook.xml");
  const doelen = new Map<string, string>();
  for (const m of leesDeel("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\b[^>]*>/g)) {
    const doel = attr(m[0], "Target") ?? "";
    doelen.set(attr(m[0], "Id") ?? "", doel.startsWith("/") ? doel.slice(1) : `xl/${doel}`);
  }
  const bladen = [...werkboek.matchAll(/<sheet\b[^>]*>/g)].map((m) => ({ naam: attr(m[0], "name") ?? "", pad: doelen.get(attr(m[0], "r:id") ?? "") ?? "" }));
  const vanaf1904 = /<workbookPr\b[^>]*\sdate1904="(1|true)"/.test(werkboek);
  let gedeeld: string[] | undefined;
  let isDatum: boolean[] = [];


  function waarde(kenmerken: string, inhoud: string): XlsxCel {
    const soort = attr(kenmerken, "t");
    if (soort === "inlineStr") return tekstdelen(inhoud);
    const v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(inhoud)?.[1];
    if (v === undefined || v === "" || soort === "e") return null;
    if (soort === "s") return gedeeld?.[Number(v)] ?? "";
    if (soort === "str") return tekst(v);
    if (soort === "b") return v === "1";
    const n = Number(v);
    if (!Number.isFinite(n)) return tekst(v);
    return isDatum[Number(attr(kenmerken, "s") ?? -1)] ? { datum: datumUitNummer(n, vanaf1904) } : n;
  }

  return {
    bladen: bladen.map((b) => b.naam),
    rijen(naam) {
      const blad = naam ? bladen.find((b) => b.naam === naam) : bladen[0];
      if (naam && !blad) throw new Error(i18next.t("ribbon:spreadsheet.messages.sheetNotFound", { name: naam }));
      if (!blad?.pad) return [];
      const leesGedeeld = !gedeeld;
      const nodig = unzipSync(bytes, { filter: f => f.name === blad.pad ||
        (leesGedeeld && (f.name === "xl/sharedStrings.xml" || f.name === "xl/styles.xml")) });
      if (leesGedeeld) {
        const strings = nodig["xl/sharedStrings.xml"];
        gedeeld = strings ? [...strFromU8(strings).matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map(m => tekstdelen(m[1])) : [];
        const stijl = nodig["xl/styles.xml"];
        isDatum = stijl ? datumstijlen(strFromU8(stijl)) : [];
      }
      const xml = nodig[blad.pad] ? strFromU8(nodig[blad.pad]) : "";
      const rijen: XlsxCel[][] = [];
      for (const r of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
        const rij: XlsxCel[] = [];
        let volgende = 0;
        for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
          const ref = attr(c[1], "r");
          const k = ref ? kolomIndex(ref) : volgende;
          volgende = k + 1;
          const w = waarde(c[1], c[2] ?? "");
          if (w === null || w === "") continue;
          while (rij.length < k) rij.push(null);
          rij[k] = w;
        }
        if (rij.length) rijen.push(rij);
      }
      return rijen;
    },
  };
}
