import { strFromU8, unzipSync } from "fflate";

/** Thema- en plaatshoudernamen die geen echt lettertype zijn. */
const GEEN_LETTERTYPE = /^(\+m[jn]-(lt|ea|cs)|\+[a-z]{2}-|minor|major)/i;

function voegToe(set: Map<string, string>, naam: string | undefined | null) {
  const n = (naam ?? "").trim();
  if (!n || n.length > 100 || GEEN_LETTERTYPE.test(n)) return;
  const sleutel = n.toLowerCase();
  if (!set.has(sleutel)) set.set(sleutel, n);
}

const ATTRIBUUT = (naam: string) =>
  new RegExp(`\\b${naam}="([^"]{1,100})"`, "g");

/** Alle lettertypenamen die een DOCX-, XLSX- of PPTX-pakket noemt. */
export function lettertypenInDocument(bytes: Uint8Array): string[] {
  const namen = new Map<string, string>();
  let delen: Record<string, Uint8Array>;
  try {
    delen = unzipSync(bytes, {
      filter: (f) =>
        /^(word\/(document|styles|fontTable|footnotes|endnotes|comments|header\d*|footer\d*)\.xml|xl\/styles\.xml|ppt\/(slides\/slide|slideLayouts\/slideLayout|slideMasters\/slideMaster|notesSlides\/notesSlide|notesMasters\/notesMaster)\d+\.xml|(word|xl|ppt)\/theme\/theme\d+\.xml)$/.test(
          f.name,
        ) && f.originalSize < 32 * 1024 * 1024,
    });
  } catch {
    return [];
  }
  for (const [pad, inhoud] of Object.entries(delen)) {
    const xml = strFromU8(inhoud);
    if (pad === "word/fontTable.xml") continue; // noemt ook ongebruikte lettertypen
    if (pad.startsWith("word/")) {
      for (const attr of ["w:ascii", "w:hAnsi"])
        for (const m of xml.matchAll(ATTRIBUUT(attr))) voegToe(namen, m[1]);
    }
    if (pad === "xl/styles.xml")
      for (const m of xml.matchAll(/<(?:\w+:)?name\s+val="([^"]{1,100})"/g)) voegToe(namen, m[1]);
    if (pad.includes("/theme/")) {
      // Alleen de Latijnse hoofd- en tekstlettertypen van het thema.
      for (const m of xml.matchAll(/<a:(?:major|minor)Font>\s*<a:latin\s+typeface="([^"]{1,100})"/g))
        voegToe(namen, m[1]);
    }
    if (pad.startsWith("ppt/"))
      for (const m of xml.matchAll(/<a:latin\s+typeface="([^"]{1,100})"/g)) voegToe(namen, m[1]);
  }
  return [...namen.values()].sort((a, b) => a.localeCompare(b));
}
