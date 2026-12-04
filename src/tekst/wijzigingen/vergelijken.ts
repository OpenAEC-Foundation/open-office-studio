/**
 * Versies vergelijken (#57) met `compareDocx` van de engine: het origineel
 * met de verschillen in de lopende tekst als bijgehouden wijzigingen van één
 * auteur. De engine weigert documenten die al wijzigingen bevatten; die kunnen
 * we voor de vergelijking eerst laten accepteren (in een kopie).
 */
import type { DocxCompareDiagnostic, DocxComparedChange } from "@betteroffice/docx";
import { strFromU8, unzipSync } from "fflate";
import i18next from "../../i18n/config";
import { Pakket, REL } from "../../grafieken/pakket";
import { elementen, leesXml, namespaceVan, type XmlElement } from "../../grafieken/xml";
import { voorbeeld } from "./opdrachten.ts";
import { vergelijkTekenopmaak, zonderLegeSlotSectie, type OpmaakWijziging } from "./tekenopmaak";

import { koppelVerplaatsing } from "./verplaatsing";
import { vergelijkTabelrijen, zonderLegeRijEigenschappen, type RijWijziging } from "./tabelrijen";

export interface VergelijkOpties {
  auteur: string;
  korrel: "word" | "char";
  /** Bestaande wijzigingen in beide documenten eerst accepteren (alleen in de kopie). */
  eerstAccepteren: boolean;
  datum?: Date;
}

export type Vergelijking =
  | { ok: true; bytes: Uint8Array; wijzigingen: (DocxComparedChange | OpmaakWijziging | RijWijziging)[]; meldingen: DocxCompareDiagnostic[]; verschillen: number }
  | { ok: false; meldingen: DocxCompareDiagnostic[] };

const WORD_NAMESPACES = new Set([
  "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
  "http://purl.oclc.org/ooxml/wordprocessingml/main",
]);
const REVISIEMARKERINGEN = new Set([
  "ins", "del", "moveFrom", "moveTo",
  "rPrChange", "pPrChange", "tblPrChange", "trPrChange", "tcPrChange",
  "tblGridChange", "sectPrChange", "tblPrExChange", "numberingChange",
  "cellIns", "cellDel", "cellMerge", "moveFromRangeStart", "moveToRangeStart",
  "customXmlInsRangeStart", "customXmlDelRangeStart",
  "customXmlMoveFromRangeStart", "customXmlMoveToRangeStart",
]);

/** Of dit element zelf een revisiemarkering is. */
export const isRevisie = (el: XmlElement) =>
  REVISIEMARKERINGEN.has(el.lokaal) && WORD_NAMESPACES.has(namespaceVan(el, el.voorvoegsel) ?? "");
export function bevatRevisie(el: XmlElement): boolean {
  return isRevisie(el) || elementen(el).some(bevatRevisie);
}

/** Of het hoofddocument van een DOCX bijgehouden wijzigingen bevat, ongeacht XML-prefix. */
export function heeftWijzigingen(bytes: Uint8Array) {
  try {
    // Alleen de pakketrelaties en het hoofddocument uitpakken, geen afbeeldingen.
    const relaties = unzipSync(bytes, { filter: (f) => f.name === "_rels/.rels" })["_rels/.rels"];
    let pad = "word/document.xml";
    if (relaties) {
      const relatie = elementen(leesXml(strFromU8(relaties))).find((el) =>
        el.lokaal === "Relationship" &&
        namespaceVan(el, el.voorvoegsel) === "http://schemas.openxmlformats.org/package/2006/relationships" &&
        (el.attrs.Type === REL.officeDocument || el.attrs.Type === "http://purl.oclc.org/ooxml/officeDocument/relationships/officeDocument") &&
        el.attrs.TargetMode !== "External",
      );
      if (relatie?.attrs.Target) pad = decodeURIComponent(Pakket.doelPad("", relatie.attrs.Target));
    }
    const xml = unzipSync(bytes, { filter: (f) => f.name === pad })[pad];
    return !!xml && bevatRevisie(leesXml(strFromU8(xml)));
  } catch {
    return false;
  }
}

export async function vergelijk(origineel: Uint8Array, gewijzigd: Uint8Array, opties: VergelijkOpties): Promise<Vergelijking> {
  let a = origineel,
    b = gewijzigd;
  if (opties.eerstAccepteren) {
    if (heeftWijzigingen(a)) a = (await voorbeeld(a, "accepteren")).bytes;
    if (heeftWijzigingen(b)) b = (await voorbeeld(b, "accepteren")).bytes;
  }
  const auteur = opties.auteur.trim().replace(/[\u0000-\u001f]/g, "") || i18next.t("writer:changes.compare.defaultAuthor");
  // Pas bij gebruik laden: de vergelijking hoort niet in de opstartbundel.
  const { compareDocx } = await import("@betteroffice/docx");
  const instellingen = {
    author: auteur,
    date: (opties.datum ?? new Date()).toISOString(),
    granularity: opties.korrel,
    unsupported: "report" as const,
  };
  const uit = await compareDocx(a, b, instellingen);
  if (!uit.ok && uit.diagnostics.some(d => d.code === "formatting-change" || d.code === "table-change") &&
    uit.diagnostics.every(d => d.code === "formatting-change" || d.code === "table-change" || d.code === "metadata-difference")) {
    const kandidaat = await vergelijkTekenopmaak(a,b,auteur,instellingen.date)
      ?? (uit.diagnostics.some(d => d.code === "table-change") ? vergelijkTabelrijen(a,b,auteur,instellingen.date) : null);
    if (kandidaat) {
      // Beide review-uitkomsten moeten de onafhankelijke native vergelijking
      // doorstaan voordat de gebruiker een resultaat krijgt.
      const geaccepteerd = await voorbeeld(kandidaat.bytes,"accepteren");
      const geweigerd = await voorbeeld(kandidaat.bytes,"weigeren");
      const rij = "tabelrijen" in kandidaat;
      const verificatie = (bytes: Uint8Array) => zonderLegeSlotSectie(rij ? zonderLegeRijEigenschappen(bytes) : bytes);
      const nieuw = await compareDocx(verificatie(geaccepteerd.bytes),verificatie(b),instellingen);
      const oud = await compareDocx(verificatie(geweigerd.bytes),verificatie(a),instellingen);
      if (nieuw.ok && !nieuw.changes.length && oud.ok && !oud.changes.length)
        return {ok:true,bytes:kandidaat.bytes,wijzigingen:kandidaat.wijzigingen,verschillen:kandidaat.wijzigingen.length,
          meldingen:uit.diagnostics.filter(d=>d.code==="metadata-difference")};
    }
  }
  if (uit.ok && uit.docx) {
    const verplaatst = koppelVerplaatsing(uit.docx, uit.changes);
    if (verplaatst) {
      const beide = await Promise.all(([["accepteren", b], ["weigeren", a]] as const).map(async ([besluit, doel]) => {
        const gekozen = await voorbeeld(verplaatst, besluit);
        const controle = await compareDocx(zonderLegeSlotSectie(gekozen.bytes), zonderLegeSlotSectie(doel), instellingen);
        return controle.ok && controle.changes.length === 0;
      }));
      if (beide.every(Boolean))
        return {ok:true, bytes:verplaatst, wijzigingen:uit.changes, meldingen:uit.diagnostics, verschillen:uit.changes.length - 1};
    }
  }
  if (!uit.ok) return { ok: false, meldingen: uit.diagnostics };
  return { ok: true, bytes: uit.docx, wijzigingen: uit.changes, meldingen: uit.diagnostics, verschillen: uit.changes.length };
}

/** Engine-meldingen met een eigen uitleg (`writer:changes.compare.diagnostics.<sleutel>`). */
const UITLEG: Partial<Record<DocxCompareDiagnostic["code"], string>> = {
  "invalid-options": "invalidOptions",
  "invalid-docx": "invalidDocx",
  "existing-revisions": "existingRevisions",
  "paragraph-insertion": "paragraphInsertion",
  "paragraph-deletion": "paragraphDeletion",
  "paragraph-move": "paragraphMove",
  "ambiguous-alignment": "ambiguousAlignment",
  "table-change": "tableChange",
  "structure-change": "structureChange",
  "field-change": "fieldChange",
  "object-change": "objectChange",
  "content-control-change": "contentControlChange",
  "formatting-change": "formattingChange",
  "unsupported-content": "unsupportedContent",
  "unsupported-formatting": "unsupportedFormatting",
  "out-of-scope-change": "outOfScopeChange",
  "opaque-part-change": "opaquePartChange",
  "metadata-difference": "metadataDifference",
  "limit-exceeded": "limitExceeded",
  "diagnostics-truncated": "diagnosticsTruncated",
  "batch-refused": "batchRefused",
  "serialization-failed": "serializationFailed",
  "roundtrip-mismatch": "roundtripMismatch",
};

/** Uitleg in de interfacetaal bij een melding van de engine, met het aantal keer. */
export function meldingen(lijst: readonly DocxCompareDiagnostic[]) {
  const per = new Map<string, { tekst: string; ernst: DocxCompareDiagnostic["severity"]; aantal: number }>();
  for (const d of lijst) {
    const sleutel = UITLEG[d.code];
    const tekst = sleutel ? i18next.t(`writer:changes.compare.diagnostics.${sleutel}`) : d.message;
    const oud = per.get(d.code);
    if (oud) oud.aantal++;
    else per.set(d.code, { tekst, ernst: d.severity, aantal: 1 });
  }
  const volgorde = { error: 0, warning: 1, info: 2 };
  return [...per.values()].sort((a, b) => volgorde[a.ernst] - volgorde[b.ernst]);
}

/** Korte omschrijving van één verschil: ‘oud’ → ‘nieuw’. */
export function verschilTekst(w: DocxComparedChange | OpmaakWijziging | RijWijziging) {
  if ("opmaak" in w && w.opmaak) return {soort:i18next.t("writer:changes.compare.kinds.formatted"),oud:w.original.text,nieuw:w.revised.text};
  const soort = (s: "inserted" | "deleted" | "replaced") => i18next.t(`writer:changes.compare.kinds.${s}`);
  if (w.kind === "insertion") return { soort: soort("inserted"), oud: "", nieuw: w.revised.text };
  if (w.kind === "deletion") return { soort: soort("deleted"), oud: w.original.text, nieuw: "" };
  return { soort: soort("replaced"), oud: w.original.text, nieuw: w.revised.text };
}

/** Naam voor het resultaattabblad. */
export function resultaatNaam(origineel: string, gewijzigd: string) {
  const kaal = (n: string) => n.replace(/\.(docx|docm|dotx)$/i, "");
  const naam = i18next.t("writer:changes.compare.resultName", { original: kaal(origineel), revised: kaal(gewijzigd) });
  return `${naam}.docx`.replace(/[\\/:*?"<>|]/g, "-");
}
