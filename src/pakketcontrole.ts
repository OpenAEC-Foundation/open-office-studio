import { strFromU8, unzipSync } from "fflate";
import { xmlTags } from "./pakket/xmlTags.ts";
import type { Soort } from "./editors";
import {
  alleenLegeAppBibliografie,
  leesLegeBibliografieDeel,
} from "./import/legeBibliografie.ts";
// Deze preflight wordt ook rechtstreeks in Node gebruikt. Houd de XML-
// entiteitsdecoder onafhankelijk van de browserconfiguratie van grafieken.
function ontcijfer(tekst: string) {
  if (!tekst.includes("&")) return tekst;
  return tekst.replace(
    /&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g,
    (_, e) => {
      if (e === "amp") return "&";
      if (e === "lt") return "<";
      if (e === "gt") return ">";
      if (e === "quot") return '"';
      if (e === "apos") return "'";
      const code =
        e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      try {
        return String.fromCodePoint(code);
      } catch {
        return "";
      }
    },
  );
}

/** Kenmerken waarvan behoud per route in de testmatrix is gemeten. */
export type Risico =
  | "revisies"
  | "opmerkingen"
  | "voetnoten"
  | "kop_voettekst"
  | "custom_xml"
  | "onbekende_onderdelen"
  | "onbekende_extensies"
  | "notities"
  | "animaties"
  | "overgangen"
  | "ingebedde_objecten"
  | "grafieken"
  | "besturingselementen"
  | "handtekening"
  | "draaitabellen"
  | "slicers"
  | "externe_koppelingen"
  | "gegevensverbindingen"
  | "beveiliging"
  | "werkmapstructuur";

/** Route waarlangs de app een bestand wegschrijft. */
export type Opslagroute = "engine" | "conversie";

/**
 * Kenmerken die volgens de testmatrix (docs/tests/2026-10-26-documenten.md en
 * 2026-10-26-presentaties.md) per formaat en route verloren gingen. De eigen
 * engines (@betteroffice/docx 0.4.3, @betteroffice/pptx 0.2.0) behielden in
 * D1–D3 en P1–P3 alle gemeten kenmerken; de conversieroute via LibreOffice
 * 24.2 verwijderde onbekende onderdelen en onbekende extensie-elementen.
 * XLSX (R1–R3) is hier niet gemeten en krijgt daarom nog geen regel.
 * Gaat in een nieuwe engineversie iets verloren, dan hoort het hier en
 * blokkeert opslaan in het oorspronkelijke formaat.
 */
export const MATRIXVERLIES: Record<
  Soort,
  Record<Opslagroute, readonly Risico[]>
> = {
  docx: {
    engine: [],
    conversie: ["onbekende_onderdelen", "onbekende_extensies"],
  },
  pptx: {
    engine: [],
    conversie: ["onbekende_onderdelen", "onbekende_extensies"],
  },
  // Native-proef #72/#32: actieve SHA512-werkmapstructuurbeveiliging wordt
  // door de converter niet ingelezen en verdwijnt bij opnieuw bewaren.
  xlsx: { engine: [], conversie: ["werkmapstructuur"] },
};

const RISICONAMEN: Record<Risico, string> = {
  revisies: "revisies",
  opmerkingen: "opmerkingen",
  voetnoten: "voet- of eindnoten",
  kop_voettekst: "kop- en voetteksten",
  custom_xml: "aangepaste XML-gegevens",
  onbekende_onderdelen: "onbekende pakketonderdelen",
  onbekende_extensies: "onbekende extensie-elementen",
  notities: "sprekersnotities",
  animaties: "animaties",
  overgangen: "overgangen",
  ingebedde_objecten: "ingebedde objecten",
  grafieken: "grafieken",
  besturingselementen: "formulier- of ActiveX-besturingselementen",
  handtekening: "een digitale handtekening",
  draaitabellen: "draaitabellen",
  slicers: "slicers of tijdlijnen",
  externe_koppelingen: "koppelingen naar externe werkmappen",
  gegevensverbindingen: "gegevensverbindingen of query's",
  beveiliging: "schrijf-, document- of werkmapbeveiliging",
  werkmapstructuur: "werkmapstructuurbeveiliging",
};

/** Leesbare naam van een risico, voor rapporten. */
export function risiconaam(risico: Risico) {
  return RISICONAMEN[risico];
}

/** Bekende naamruimten en relatietypen; al het andere telt als onbekend. */
export const BEKEND =
  /^(https?:\/\/schemas\.openxmlformats\.org\/|https?:\/\/schemas\.microsoft\.com\/|urn:schemas-microsoft-com:|https?:\/\/purl\.oclc\.org\/ooxml\/|https?:\/\/purl\.org\/dc\/|https?:\/\/www\.w3\.org\/)/;
export const BEKEND_INHOUDSTYPE =
  /^(application\/vnd\.openxmlformats-|application\/vnd\.ms-|image\/|video\/|audio\/|application\/xml$|text\/xml$|application\/x-font|application\/x-fontdata$|application\/octet-stream$|application\/x-emf$|application\/x-wmf$|application\/pdf$)/;

/**
 * Lees alleen begintags, zonder een documentboom voor de hoofdtekst te bouwen.
 * Quotes begrenzen attribuutwaarden; commentaar, CDATA en instructies zijn
 * geen metadata. De pakketcontrole wijzigt of voert XML nooit uit.
 */
function* begintags(xml: string, alleenNaamruimten = false) {
  const tags =
    /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<([^\s/!?<>"']+)(?=[\s/>])((?:[^<>"']|"[^"]*"|'[^']*')*)>/g;
  for (const tag of xml.matchAll(tags)) {
    if (!tag[1] || (alleenNaamruimten && !tag[2].includes("xmlns"))) continue;
    const attrs: Record<string, string> = {};
    for (const [, naam, , waarde] of tag[2].matchAll(
      /(?:^|\s)([^\s=/<>"']+)\s*=\s*(["'])([\s\S]*?)\2/g,
    ))
      attrs[naam] = ontcijfer(waarde);
    yield { lokaal: tag[1].split(":").at(-1), attrs };
  }
}

function risicosVan(
  soort: Soort,
  namen: Set<string>,
  delen: Record<string, Uint8Array>,
) {
  const risicos = new Set<Risico>();
  const tekst = (naam: string) => (delen[naam] ? strFromU8(delen[naam]) : "");
  for (const [naam, inhoud] of Object.entries(delen)) {
    if (!naam.endsWith(".rels")) continue;
    for (const { lokaal, attrs } of begintags(strFromU8(inhoud)))
      if (
        lokaal === "Relationship" &&
        attrs.Type !== undefined &&
        !BEKEND.test(attrs.Type)
      )
        risicos.add("onbekende_onderdelen");
  }
  for (const { lokaal, attrs } of begintags(tekst("[Content_Types].xml")))
    if (
      (lokaal === "Override" || lokaal === "Default") &&
      attrs.ContentType !== undefined &&
      !BEKEND_INHOUDSTYPE.test(attrs.ContentType)
    )
      risicos.add("onbekende_onderdelen");
  // Extensies kunnen ook in kopteksten, stijlen, werkbladen en diamodellen
  // staan. Alleen de hoofdtekst inspecteren laat die inhoud ongemeld.
  const hoofdtekst =
    soort === "docx"
      ? [tekst("word/document.xml")]
      : soort === "pptx"
        ? Object.keys(delen)
            .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
            .map(tekst)
        : [];
  const map = { docx: "word/", xlsx: "xl/", pptx: "ppt/" }[soort];
  const documentdelen = Object.keys(delen).filter(
    (naam) => naam.startsWith(map) && naam.endsWith(".xml"),
  );
  for (const naam of documentdelen) {
    const xml = tekst(naam);
    for (const { attrs } of begintags(xml, true))
      for (const [naam, ns] of Object.entries(attrs))
        if (
          (naam === "xmlns" || naam.startsWith("xmlns:")) &&
          ns &&
          !BEKEND.test(ns)
        )
          risicos.add("onbekende_extensies");
  }
  const heeft = (patroon: RegExp) => [...namen].some((n) => patroon.test(n));
  if (
    heeft(/^customXml\//) &&
    !(soort === "docx" && alleenLegeAppBibliografie(namen, delen))
  )
    risicos.add("custom_xml");
  if (heeft(/^(word|ppt|xl)\/embeddings\//)) risicos.add("ingebedde_objecten");
  if (heeft(/^(word|ppt|xl)\/charts\//)) risicos.add("grafieken");
  if (heeft(/^(word|ppt|xl)\/(activeX|ctrlProps)\//))
    risicos.add("besturingselementen");
  if (
    heeft(/^_xmlsignatures\//) ||
    heeft(/(^|\/)vbaProjectSignature\w*\.bin$/i)
  )
    risicos.add("handtekening");
  // Beveiliging zonder versleuteling (alleen-lezen aanbevolen, bewerken beperkt).
  if (
    /<(?:\w+:)?(?:writeProtection|documentProtection)\b/.test(
      tekst("word/settings.xml"),
    ) ||
    /<(?:\w+:)?(?:workbookProtection|fileSharing)\b/.test(
      tekst("xl/workbook.xml"),
    ) ||
    /<(?:\w+:)?modifyVerifier\b/.test(tekst("ppt/presentation.xml"))
  )
    risicos.add("beveiliging");
  if (soort === "xlsx") {
    const wb = tekst("xl/workbook.xml");
    if (wb.includes("workbookProtection")) {
      // Houd deze preflight ook rechtstreeks in Node bruikbaar: de volledige
      // grafiek-XML-lezer trekt de browser-i18n-configuratie mee.
      const protection = wb
        .replace(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>/g, "")
        .match(/<(?:\w+:)?workbookProtection\b([^>]*?)\/?\s*>/)?.[1];
      if (protection) {
        const attr = (naam: string) =>
          protection.match(
            new RegExp(`(?:^|\\s)${naam}\\s*=\\s*(["'])(.*?)\\1`),
          )?.[2];
        const actief = ["1", "true"].includes(
          (attr("lockStructure") ?? "").toLowerCase(),
        );
        const algoritme = (attr("workbookAlgorithmName") ?? "")
          .replace(/-/g, "")
          .toUpperCase();
        if (actief && algoritme === "SHA512" && attr("workbookHashValue"))
          risicos.add("werkmapstructuur");
      }
    }
    if (heeft(/^xl\/(pivotTables|pivotCache)\//)) risicos.add("draaitabellen");
    if (heeft(/^xl\/(slicers|slicerCaches|timelines|timelineCaches)\//))
      risicos.add("slicers");
    if (heeft(/^xl\/externalLinks\//)) risicos.add("externe_koppelingen");
    if (heeft(/^xl\/(connections\.xml$|queryTables\/)/))
      risicos.add("gegevensverbindingen");
  }
  if (soort === "docx") {
    const doc = hoofdtekst[0];
    if (/<(?:\w+:)?(?:ins|del|moveFrom|moveTo)[\s/>]/.test(doc))
      risicos.add("revisies");
    if (namen.has("word/comments.xml")) risicos.add("opmerkingen");
    if (/<(?:\w+:)?(?:footnote|endnote)Reference[\s/>]/.test(doc))
      risicos.add("voetnoten");
    if (heeft(/^word\/(header|footer)\d*\.xml$/)) risicos.add("kop_voettekst");
  }
  if (soort === "pptx") {
    if (heeft(/^ppt\/notesSlides\//)) risicos.add("notities");
    if (hoofdtekst.some((x) => /<(?:\w+:)?timing[\s/>]/.test(x)))
      risicos.add("animaties");
    if (hoofdtekst.some((x) => /<(?:\w+:)?transition[\s/>]/.test(x)))
      risicos.add("overgangen");
    if (heeft(/^ppt\/comments\//)) risicos.add("opmerkingen");
  }
  return [...risicos].sort();
}

/** Snelle pakketcontrole vóór een engine geheugen voor documentinhoud reserveert. */
/** Zo diep mogen inhoudsbesturingselementen (`w:sdt`) in elkaar zitten. */
export const MAX_SDT_DIEPTE = 27;

export class InhoudsbesturingTeDiep extends Error {
  constructor() {
    super(`Dit document bevat inhoudsbesturingselementen die meer dan ${MAX_SDT_DIEPTE} niveaus diep in elkaar zitten. Maak in het bronprogramma een kopie met minder geneste inhoudsbesturingselementen en open die kopie.`);
  }
}


/**
 * De grootste nestdiepte van `w:sdt` in een XML-onderdeel. De tekstkern loopt
 * bij zeer diepe nesting vast en is daarna ook voor volgende documenten
 * onbruikbaar (#400); zo'n bestand weigeren we daarom vóór het openen.
 */
export function sdtDiepte(xml: Uint8Array, stopBoven = Infinity): number {
  // OOXML kan ook UTF-16 gebruiken. Vermijd het ontleden van gewone onderdelen.
  const utf16 = xml[0] === 0xff || xml[0] === 0xfe || xml[0] === 0 || xml[1] === 0;
  if (!utf16 && xml.indexOf(0x73) === -1) return 0;
  const tekst = utf16
    ? new TextDecoder(xml[0] === 0xfe || xml[0] === 0 ? "utf-16be" : "utf-16le").decode(xml)
    : strFromU8(xml);
  if (!tekst.includes("sdt")) return 0;
  let diepte = 0, diepst = 0;
  for (const tag of xmlTags(tekst)) {
    if (tag.lokaal !== "sdt") continue;
    if (tag.sluit) diepte = Math.max(0, diepte - 1);
    else {
      diepst = Math.max(diepst, diepte + 1);
      if (diepst > stopBoven) return diepst;
      if (!tag.leeg) diepte++;
    }
  }
  return diepst;
}

const PAKKET_TE_GROOT = "Dit pakket is te groot om veilig te openen: maximaal 256 MB uitgepakt, 64 MB per onderdeel en 10.000 onderdelen.";
export const MAX_ONDERDEEL_MIB = 64;

/** Alleen de openroute vertaalt deze fout. Bewaar geen vrij gekozen ZIP-paden. */
export class WerkmapOnderdeelTeGroot extends Error {
  readonly bladbestand: string | undefined;
  readonly nummer: number;
  readonly bytes: number;

  constructor(naam: string, nummer: number, bytes: number) {
    super(PAKKET_TE_GROOT);
    this.bladbestand = /^xl\/worksheets\/(sheet[1-9]\d{0,6}\.xml)$/.exec(naam)?.[1];
    this.nummer = nummer;
    this.bytes = bytes;
  }
}

export function controleerPakket(bytes: Uint8Array, soort: Soort) {
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b)
    throw new Error(
      "Dit is geen leesbaar OOXML-pakket. Het bestand kan versleuteld zijn of een andere extensie nodig hebben.",
    );
  const namen = new Set<string>();
  let totaal = 0;
  const bestanden = unzipSync(bytes, {
    filter: (bestand) => {
      const naam = bestand.name;
      if (namen.has(naam))
        throw new Error("Het pakket bevat dubbele onderdelen.");
      if (
        naam.startsWith("/") ||
        naam.includes("\\") ||
        naam.split("/").includes("..")
      )
        throw new Error("Het pakket bevat een ongeldig onderdeelpad.");
      namen.add(naam);
      totaal += bestand.originalSize;
      if (namen.size > 10000 || totaal > 256 * 1024 * 1024)
        throw new Error(PAKKET_TE_GROOT);
      if (bestand.originalSize > MAX_ONDERDEEL_MIB * 1024 * 1024) {
        if (soort === "xlsx")
          throw new WerkmapOnderdeelTeGroot(naam, namen.size, bestand.originalSize);
        throw new Error(PAKKET_TE_GROOT);
      }
      // Lees document-XML ook buiten de hoofdtekst voor onbekende extensies.
      // Binaire inhoud en media blijven ongeopend; de pakketlimieten gelden
      // zoals voorheen voor alle onderdelen, ook voor niet uitgepakte inhoud.
      const map = { docx: "word/", xlsx: "xl/", pptx: "ppt/" }[soort];
      return (
        naam === "[Content_Types].xml" ||
        naam.endsWith(".rels") ||
        (naam.startsWith(map) && naam.endsWith(".xml")) ||
        (soort === "docx" &&
          leesLegeBibliografieDeel(naam, bestand.originalSize))
      );
    },
  });
  if (soort === "docx")
    for (const [naam, inhoud] of Object.entries(bestanden))
      if (naam.startsWith("word/") && naam.endsWith(".xml") && sdtDiepte(inhoud, MAX_SDT_DIEPTE) > MAX_SDT_DIEPTE)
        throw new InhoudsbesturingTeDiep();
  const hoofd = {
    docx: "word/document.xml",
    xlsx: "xl/workbook.xml",
    pptx: "ppt/presentation.xml",
  }[soort];
  if (!namen.has(hoofd))
    throw new Error(
      "Het hoofdonderdeel ontbreekt of het bestandstype past niet bij de extensie.",
    );
  return {
    strict:
      soort === "xlsx" &&
      strFromU8(bestanden["xl/workbook.xml"]).includes("purl.oclc.org/ooxml"),
    macros: [...namen].some((naam) => /(^|\/)vbaProject\.bin$/i.test(naam)),
    /** Werkboek met het datumsysteem 1904 (Mac-Excel). */
    datum1904:
      soort === "xlsx" &&
      /<(?:\w+:)?workbookPr\b[^>]*\bdate1904="(?:1|true)"/.test(
        strFromU8(bestanden["xl/workbook.xml"]),
      ),
    diamodellen: soort === "pptx" && [...namen].some(
      (naam) => /^ppt\/(slideMasters|slideLayouts)\/[^/]+\.xml$/.test(naam),
    ),
    onderdelen: namen.size,
    uitgepakt: totaal,
    risicos: risicosVan(soort, namen, bestanden),
  };
}

/**
 * Wat de app met gedetecteerde kenmerken doet, op basis van wat de testmatrix
 * op die route als verlies heeft aangetoond. Verlies via de eigen engine
 * blokkeert opslaan in het oorspronkelijke formaat; verlies bij een conversie
 * (een afzonderlijke kopie; het origineel blijft ongewijzigd) wordt expliciet
 * gemeld en nooit als verliesvrij gepresenteerd.
 */
export function risicoBeleid(
  risicos: readonly Risico[],
  soort: Soort,
  route: Opslagroute = "engine",
  matrix: typeof MATRIXVERLIES = MATRIXVERLIES,
) {
  const verlies = risicos.filter((r) => matrix[soort][route].includes(r));
  const lijst = verlies.map((r) => RISICONAMEN[r]).join(", ");
  return {
    verlies,
    opslaanGeblokkeerd: route === "engine" && verlies.length > 0,
    waarschuwing: !verlies.length
      ? null
      : route === "engine"
        ? `Opslaan geweigerd: dit bestand bevat ${lijst}, die de editor bij opslaan niet behoudt. Het origineel is niet gewijzigd.`
        : `Let op: dit bestand bevat ${lijst}. Die gaan bij omzetten verloren; de omgezette kopie is daarom niet verliesvrij. Het origineel blijft ongewijzigd.`,
  };
}
