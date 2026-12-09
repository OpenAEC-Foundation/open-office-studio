/**
 * Een gekozen aantal rijen of kolommen in één keer invoegen (#376).
 * Eén engine-op, dus één ongedaan-maakstap; formules en bereiken schuiven mee.
 */
import type { XlsxEditorApi } from "@betteroffice/xlsx-react";
import { MAX_KOLOMMEN, MAX_RIJEN, type Bereik } from "../lint/rekenblad-logica";
import i18next from "../i18n/config";
import { leesSelectie, Melding, voerOpsUit, type RuweOp } from "../lint/rekenblad-opdrachten";

export type InvoegAs = "rij" | "kolom";
/** `voor`: boven of links van de selectie; `na`: eronder of rechts ervan. */
export type InvoegPlek = "voor" | "na";

function invoegPunt(bereik: Bereik, as: InvoegAs, plek: InvoegPlek) {
  return as === "rij"
    ? plek === "na" ? bereik.bottom + 1 : bereik.top
    : plek === "na" ? bereik.right + 1 : bereik.left;
}

export function maxInvoegen(as: InvoegAs, bereik?: Bereik, plek: InvoegPlek = "voor") {
  const grens = as === "rij" ? MAX_RIJEN : MAX_KOLOMMEN;
  const vanaf = bereik ? invoegPunt(bereik, as, plek) : 0;
  return grens - Math.max(1, vanaf);
}

/** Een heel aantal van 1 tot het maximum bij het invoegpunt; anders null. */
export function leesAantal(tekst: string, maximum: number): number | null {
  const schoon = tekst.trim();
  if (!/^\d{1,7}$/.test(schoon)) return null;
  const n = Number(schoon);
  return n >= 1 && n <= maximum ? n : null;
}

/** De engine-op die `aantal` rijen of kolommen bij de selectie invoegt. */
export function invoegOp(blad: number, bereik: Bereik, as: InvoegAs, plek: InvoegPlek, aantal: number): RuweOp {
  const at = invoegPunt(bereik, as, plek);
  return { type: as === "rij" ? "insertRows" : "insertCols", sheet: blad, at, count: aantal };
}

export async function voegAantalIn(api: XlsxEditorApi, as: InvoegAs, plek: InvoegPlek, aantal: number) {
  const versie = api.handle.version();
  const { blad, bereik } = leesSelectie(api);
  if (!Number.isInteger(aantal) || aantal < 1 || aantal > maxInvoegen(as, bereik, plek))
    throw new Melding(i18next.t("ribbon:spreadsheet.messages.outOfRange"));
  await voerOpsUit(api, [invoegOp(blad, bereik, as, plek, aantal)], versie);
}
