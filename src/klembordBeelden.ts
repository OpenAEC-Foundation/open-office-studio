/**
 * Afbeeldingen op het klembord (#20): een schermafdruk of een gekopieerde
 * afbeelding uit een ander programma. Tekst, Presentatie en Rekenblad plakken
 * die als beeld; staat er ook tekst op het klembord (zoals bij een kopie uit
 * een tekstverwerker, die vaak een afbeelding van de tekst meegeeft), dan
 * gaat de tekst voor.
 */

/** Beeldsoorten die de onderdelen kunnen invoegen. */
export const PLAKBARE_BEELDEN = ["image/png", "image/jpeg", "image/gif", "image/bmp", "image/webp"];

type Bestandsbron = {
  files?: ArrayLike<File> | null;
  items?: ArrayLike<{ kind: string; type: string; getAsFile(): File | null }> | null;
};

/** De beeldbestanden van een plak- of sleepgebeurtenis: uit `files`, anders uit `items`. */
export function klembordBestanden(data: Bestandsbron | null | undefined): File[] {
  if (!data) return [];
  const bestanden = Array.from(data.files ?? []).filter((b) => b.type.startsWith("image/"));
  if (bestanden.length) return bestanden;
  const uit: File[] = [];
  for (const item of Array.from(data.items ?? [])) {
    if (item.kind !== "file" || !item.type.startsWith("image/")) continue;
    const bestand = item.getAsFile();
    if (bestand) uit.push(bestand);
  }
  return uit;
}

/** Zichtbare tekst in HTML, zonder opmaak, stijlen en commentaar. */
function htmlTekst(html: string) {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(style|script|head|title)[\s\S]*?<\/\1>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;|&#160;| /gi, " ")
    .trim();
}

/**
 * De beelden om te plakken, of null als het klembord iets anders is: geen
 * (ondersteund) beeld, of er staat ook tekst bij die dan voorgaat.
 */
export function plakbareBeelden<T extends { type: string }>(
  bestanden: readonly T[],
  tekst: string,
  html = "",
): T[] | null {
  if (tekst.trim() || htmlTekst(html)) return null;
  const beelden = bestanden.filter((b) => PLAKBARE_BEELDEN.includes(b.type));
  return beelden.length ? beelden : null;
}

/** Bestandsnaam voor een geplakt beeld zonder naam, zoals `afbeelding.png`. */
export function beeldNaam(bestand: { type: string; name?: string }, basis = "afbeelding") {
  if (bestand.name && bestand.name !== "image.png") return bestand.name;
  const extensie = bestand.type.replace(/^image\//, "").replace("jpeg", "jpg") || "png";
  return `${basis}.${extensie}`;
}

/**
 * Leest beelden en tekst met de asynchrone klembord-API (voor een plakknop).
 * Null als die API ontbreekt of geen toestemming heeft.
 */
export async function leesKlembordItems(): Promise<{ tekst: string; html: string; beelden: File[] } | null> {
  const klembord = typeof navigator !== "undefined" ? navigator.clipboard : undefined;
  if (!klembord?.read) return null;
  try {
    const items = await klembord.read();
    let tekst = "",
      html = "";
    const beelden: File[] = [];
    for (const item of items) {
      if (item.types.includes("text/plain")) tekst += await (await item.getType("text/plain")).text();
      if (item.types.includes("text/html")) html += await (await item.getType("text/html")).text();
      // Eén ClipboardItem kan hetzelfde beeld in meerdere coderingen aanbieden.
      for (const soort of PLAKBARE_BEELDEN) {
        if (!item.types.includes(soort)) continue;
        try {
          const blob = await item.getType(soort);
          beelden.push(new File([blob], beeldNaam({ type: soort }), { type: soort }));
          break;
        } catch {
          // Probeer de volgende aangeboden codering.
        }
      }
    }
    return { tekst, html, beelden };
  } catch {
    return null;
  }
}
