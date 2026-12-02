/**
 * Wat de Tab-toets in de tekst doet buiten een tabel (in een tabel springt de
 * engine zelf naar de volgende cel). Zoals in een tekstverwerker:
 *
 * - Tab op een selectie over meer alinea's, of aan het begin van een
 *   lijstalinea: een niveau dieper (meer inspringen).
 * - Tab elders: een tabteken invoegen.
 * - Shift+Tab in een lijst of ingesprongen alinea: minder inspringen.
 *
 * De toets verlaat de tekst nooit; anders springt de focus naar het lint.
 */
export type TabKeuze = "inspringen" | "minderInspringen" | "tab" | "niets";

export interface TabStand {
  shift: boolean;
  /** De (eerste) alinea hoort bij een lijst. */
  lijst: boolean;
  /** De selectie loopt over meer dan één alinea. */
  meerdereAlineas: boolean;
  /** De cursor staat zonder selectie aan het begin van de alinea. */
  begin: boolean;
  /** De alinea springt links in. */
  ingesprongen: boolean;
}

export function tabKeuze(s: TabStand): TabKeuze {
  if (s.shift) return s.lijst || s.ingesprongen || s.meerdereAlineas ? "minderInspringen" : "niets";
  if (s.meerdereAlineas || (s.lijst && s.begin)) return "inspringen";
  return "tab";
}
