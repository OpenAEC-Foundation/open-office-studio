/**
 * De gesplitste weergave (#60) in het xlsx-bestand: een `pane` met
 * `state="split"` in de `sheetView` van het actieve blad. `ySplit` is de
 * hoogte van het bovenste venster, `xSplit` de breedte van het linker, beide
 * in twintigsten van een punt. Een vastgezette titelrij (`state="frozen"`)
 * blijft altijd voorgaan; die raken we niet aan.
 */
import { Pakket } from "../grafieken/pakket";
import { attr, attrTekst, kind, kinderen, leesWerkbladXml, leesXml, vervang, type XmlElement } from "../grafieken/xml";
import { metInhoud, voorvoegsel, werkbladDeel, xmlAttribuut } from "./pakket";
import { eersteGrootte, splitsStand, zetSplitsing, type SplitsRichting } from "./splitsing";

/** Twintigsten van een punt per schermpixel (96 dpi: 1 px = 0,75 pt). */
const TWIPS_PER_PX = 15;

export interface BestandsSplitsing {
  /** Het blad waarvan de splitsing is (index in de werkmap). */
  blad: number;
  richting: SplitsRichting;
  /** Grootte van het eerste venster (boven of links) in pixels. */
  eerste: number;
}

const isSplitsing = (pane: XmlElement) => (attr(pane, "state") ?? "split") === "split";

function actiefBlad(p: Pakket): number {
  const { root } = werkbladDeel(p, 0);
  const tab = Number(attr(kind(kind(root, "bookViews"), "workbookView"), "activeTab") ?? 0);
  return Number.isInteger(tab) && tab >= 0 ? tab : 0;
}

function bladView(p: Pakket, blad: number) {
  const { pad } = werkbladDeel(p, blad);
  const xml = p.lees(pad);
  const root = leesWerkbladXml(xml);
  const views = kind(root, "sheetViews");
  const view = kinderen(views, "sheetView").find((v) => (attr(v, "workbookViewId") ?? "0") === "0");
  return { pad, xml, root, views, view };
}

/** De splitsing van het actieve blad, of null als het bestand er geen heeft. */
export function leesSplitsing(bytes: Uint8Array): BestandsSplitsing | null {
  try {
    const p = new Pakket(bytes);
    const blad = actiefBlad(p);
    const { view } = bladView(p, blad);
    const pane = kind(view, "pane");
    if (!pane || !isSplitsing(pane)) return null;
    const y = Number(attr(pane, "ySplit") ?? 0);
    const x = Number(attr(pane, "xSplit") ?? 0);
    // Het venster kent één scheiding; bij beide kiest het de horizontale.
    if (y > 0) return { blad, richting: "onder", eerste: Math.round(y / TWIPS_PER_PX) };
    if (x > 0) return { blad, richting: "rechts", eerste: Math.round(x / TWIPS_PER_PX) };
    return null;
  } catch {
    return null;
  }
}

/**
 * Schrijft de splitsing in de `sheetView` van `blad`, of haalt een bestaande
 * splitsing weg bij null. Een vastgezet deelvenster blijft staan; andere
 * bladen en onderdelen blijven ongewijzigd. Zonder verschil komen dezelfde
 * bytes terug.
 */
export function schrijfSplitsing(
  bytes: Uint8Array,
  blad: number,
  splitsing: Omit<BestandsSplitsing, "blad"> | null,
): Uint8Array {
  const p = new Pakket(bytes);
  const { pad, xml, root, views, view } = bladView(p, blad);
  const pane = kind(view, "pane");
  if (pane && !isSplitsing(pane)) return bytes;
  const prefix = voorvoegsel(views ?? root);
  let nieuw = splitsing
    ? `<${prefix}pane${attrTekst(
        splitsing.richting === "onder"
          ? { ySplit: Math.round(splitsing.eerste * TWIPS_PER_PX), topLeftCell: "A1", activePane: "bottomLeft", state: "split" }
          : { xSplit: Math.round(splitsing.eerste * TWIPS_PER_PX), topLeftCell: "A1", activePane: "topRight", state: "split" },
      )}/>`
    : "";
  if (pane) {
    const oud = xml.slice(pane.start, pane.eind);
    if (splitsing) {
      // A file can remember both axes and the scroll origin even though the UI displays one divider.
      const as = splitsing.richting === "rechts" ? "xSplit" : "ySplit";
      const twips = Number(attr(pane, as));
      if (twips > 0) {
        if (Math.round(twips / TWIPS_PER_PX) === splitsing.eerste) return bytes;
        nieuw = xmlAttribuut(oud, as, Math.round(splitsing.eerste * TWIPS_PER_PX));
      }
    }
    if (oud === nieuw) return bytes;
    p.schrijf(pad, vervang(xml, [{ start: pane.start, eind: pane.eind, tekst: nieuw }]));
    return p.inpakken();
  }
  if (!nieuw) return bytes;
  if (view) {
    const inhoud = view.leeg ? "" : xml.slice(view.inhoudStart, view.inhoudEind);
    p.schrijf(pad, vervang(xml, [{ start: view.start, eind: view.eind, tekst: metInhoud(xml, view, nieuw + inhoud) }]));
  } else {
    const blok = `<${prefix}sheetView workbookViewId="0">${nieuw}</${prefix}sheetView>`;
    if (views)
      p.schrijf(pad, vervang(xml, [{ start: views.start, eind: views.eind, tekst: metInhoud(xml, views, xml.slice(views.inhoudStart, views.inhoudEind) + blok) }]));
    else {
      const na = kind(root, "dimension") ?? kind(root, "sheetPr");
      const plek = na ? na.eind : leesXml(xml).inhoudStart;
      p.schrijf(pad, vervang(xml, [{ start: plek, eind: plek, tekst: `<${prefix}sheetViews>${blok}</${prefix}sheetViews>` }]));
    }
  }
  return p.inpakken();
}

// Per geopende werkmap: het document waarvan de splitsingsstand is.
const sleutels = new WeakMap<object, string>();

/** Bij openen: de splitsing uit het bestand wordt de stand van dit document. */
export function laadSplitsing(handle: object, sleutel: string, bytes: Uint8Array) {
  sleutels.set(handle, sleutel);
  const s = leesSplitsing(bytes);
  if (s) zetSplitsing(sleutel, { aan: true, richting: s.richting, eersteUitBestand: s.eerste });
}

/** Bij opslaan: de stand van dit document als splitsing van het actieve blad. */
export function bewaarSplitsing(handle: object & { sheetInfo(): object }, bytes: Uint8Array): Uint8Array {
  const sleutel = sleutels.get(handle);
  if (sleutel === undefined) return bytes;
  try {
    const eerste = eersteGrootte(sleutel);
    const blad = (handle.sheetInfo() as { activeSheet?: number }).activeSheet ?? 0;
    return schrijfSplitsing(bytes, blad, eerste === null ? null : { richting: splitsStand(sleutel).richting, eerste });
  } catch {
    // Liever opslaan zonder splitsing dan niet opslaan.
    return bytes;
  }
}
