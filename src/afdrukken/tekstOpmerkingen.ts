/**
 * Opmerkingen van een tekstdocument als extra pagina's achter het document
 * (keuze bij PDF-export). De editor tekent opmerkingen niet op de pagina's
 * zelf; daarom komen ze als genummerde lijst achteraan, met de antwoorden
 * onder de opmerking waar ze bij horen.
 */
import i18next from "../i18n/config";
import { formatDatumTijd } from "../i18n/opmaak";
import { opmerkingTekst } from "../tekst/zoeken/ganaar";
import { annotatiePaginas, type CelAnnotatie } from "./celAnnotaties";
import { PAPIER, papierMaat, type AfdrukPagina, type Papier } from "./model";
import { standaardBladInstellingen } from "./rekenbladInstellingen";

export interface TekstOpmerking {
  id: number;
  author?: string;
  date?: string;
  content: unknown;
  parentId?: number | null;
  done?: boolean;
  status?: string;
}

function kop(o: TekstOpmerking) {
  const auteur = o.author || i18next.t("common:unknown");
  return o.date && Number.isFinite(Date.parse(o.date))
    ? `${auteur} · ${formatDatumTijd(o.date)}`
    : auteur;
}

/** Eén blok per opmerking, in documentvolgorde; antwoorden volgen hun opmerking. */
export function opmerkingAnnotaties(opmerkingen: readonly TekstOpmerking[]): CelAnnotatie[] {
  const isAntwoord = (o: TekstOpmerking) => o.parentId !== undefined && o.parentId !== null;
  return opmerkingen
    .filter((o) => !isAntwoord(o))
    .map((o, i) => ({
      cel: `${i + 1}. ${kop(o)}`,
      zichtbaar: false,
      regels: [
        ...(o.done || o.status === "resolved"
          ? [{ tekst: i18next.t("spreadsheet:discussions.resolved"), vet: true }]
          : []),
        { tekst: opmerkingTekst(o.content) },
        ...opmerkingen
          .filter((a) => isAntwoord(a) && a.parentId === o.id)
          .flatMap((a) => [{ tekst: kop(a), vet: true }, { tekst: opmerkingTekst(a.content) }]),
      ].filter((r) => r.tekst),
    }));
}

/** Pagina's met de opmerkingen, op het papier van het document (anders A4). */
export function opmerkingPaginas(
  titel: string,
  opmerkingen: readonly TekstOpmerking[],
  maat?: { breedte: number; hoogte: number },
): AfdrukPagina[] {
  const inst = standaardBladInstellingen();
  if (maat) {
    inst.stand = maat.breedte > maat.hoogte ? "liggend" : "staand";
    const past = (Object.keys(PAPIER) as Papier[]).find((p) => {
      const m = papierMaat(p, inst.stand);
      return Math.abs(m.breedte - maat.breedte) < 2 && Math.abs(m.hoogte - maat.hoogte) < 2;
    });
    if (past) inst.papier = past;
  }
  return annotatiePaginas(titel, inst, opmerkingAnnotaties(opmerkingen));
}
