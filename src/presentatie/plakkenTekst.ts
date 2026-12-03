/**
 * Plakken als alleen tekst (Ctrl+Shift+V) in de tekst van een dia (#20).
 *
 * De engine leest van een plakgebeurtenis op zijn tekstinvoer alleen
 * `text/plain` en zet die bij de cursor (of over de selectie). De toets
 * zelf bereikt die invoer niet in elke webview; daarom leest de app het
 * klembord en biedt de tekst als plakgebeurtenis aan.
 */

type Invoer = Pick<HTMLElement, "tagName" | "dataset" | "style" | "closest">;

/**
 * De tekstinvoer van de dia als die de focus heeft: het onzichtbare, niet
 * aanklikbare tekstvak van de engine. Het notitieveld en eigen invoervelden
 * plakken zelf al zonder opmaak.
 */
export function diaTekstInvoer<T extends Invoer>(actief: T | null | undefined): T | null {
  if (!actief || actief.tagName !== "TEXTAREA" || actief.dataset.testid) return null;
  if (actief.style.pointerEvents !== "none") return null;
  return actief.closest(".office-presentatie") ? actief : null;
}

/** Klembordtekst zoals de dia hem krijgt: regeleinden als één teken, geen NUL-tekens. */
export function schoneTekst(tekst: string) {
  return tekst.replace(/\r\n?/g, "\n").replace(/\u0000/g, "");
}

/** Biedt de tekst als plakgebeurtenis aan de tekstinvoer van de dia aan. */
export function plakTekst(invoer: EventTarget, tekst: string) {
  const schoon = schoneTekst(tekst);
  if (!schoon) return false;
  const data = new DataTransfer();
  data.setData("text/plain", schoon);
  invoer.dispatchEvent(
    new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
  );
  return true;
}
