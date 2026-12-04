/**
 * Afbeeldingen als opsommingsteken tonen (#46).
 *
 * De documentengine leest `w:numPicBullet` en `w:lvlPicBulletId` niet: haar
 * lijstmodel kent per niveau alleen een tekstteken (`lvlText`). Ze bewaart
 * numbering.xml wel ongewijzigd, dus de afbeelding gaat mee bij opslaan. Deze
 * module zoekt per lijst en niveau de afbeelding op, zodat de editor haar in
 * een eigen laag over het teken kan leggen.
 */
import { Pakket } from "../../grafieken/pakket.ts";
import { attr, kind, kinderen, leesXml, rid, zoekAlle } from "../../grafieken/xml.ts";
import { nummeringPad, plaatjeSoort } from "./nummering.ts";

export interface Opsommingsplaatje {
  bytes: Uint8Array;
  type: string;
  /** Maat uit de `v:shape`-stijl, in punten. */
  breedte: number;
  hoogte: number;
  /** Ruimte vóór de tekst (`w:hanging` van het niveau), in twips; 0 als het niveau die niet geeft. */
  hangend: number;
}

const getal = (w: string | undefined, standaard: number) => {
  const n = Number(w);
  return w !== undefined && w !== "" && Number.isFinite(n) ? n : standaard;
};

/** "width:18pt;height:9pt" → punten; zonder maat 9 bij 9. */
export function vormmaat(stijl: string | undefined): { breedte: number; hoogte: number } {
  const lees = (naam: string) => {
    const m = new RegExp(`(?:^|;)\\s*${naam}\\s*:\\s*([\\d.]+)\\s*(pt|px|in|cm|mm)?`, "i").exec(stijl ?? "");
    if (!m) return null;
    const n = Number(m[1]);
    const factor = { pt: 1, px: 0.75, in: 72, cm: 72 / 2.54, mm: 72 / 25.4 }[(m[2] ?? "pt").toLowerCase() as "pt"] ?? 1;
    return Number.isFinite(n) && n > 0 ? n * factor : null;
  };
  const hoogte = lees("height") ?? 9;
  const breedte = lees("width") ?? hoogte;
  return { breedte, hoogte };
}

/** Sleutel voor een lijst en niveau. */
export const plaatjeSleutel = (numId: number, ilvl: number) => `${numId}:${ilvl}`;

/**
 * Alle afbeeldingen als opsommingsteken in een document, per `numId:ilvl`.
 * Een niveauoverschrijving in `w:num` met een eigen `w:lvl` gaat voor.
 */
export function opsommingsplaatjes(bytes: Uint8Array): Map<string, Opsommingsplaatje> {
  const uit = new Map<string, Opsommingsplaatje>();
  let pakket: Pakket;
  try {
    pakket = new Pakket(bytes);
  } catch {
    return uit;
  }
  const pad = nummeringPad(pakket, false);
  if (!pad || !pakket.heeft(pad)) return uit;
  const wortel = leesXml(pakket.lees(pad));
  const relaties = new Map(pakket.relaties(pad).filter((r) => !r.extern).map((r) => [r.id, Pakket.doelPad(pad, r.target)]));

  // numPicBulletId → afbeelding.
  const beelden = new Map<number, Omit<Opsommingsplaatje, "hangend">>();
  for (const p of kinderen(wortel, "numPicBullet")) {
    const vorm = zoekAlle(p, "shape")[0];
    const data = zoekAlle(p, "imagedata")[0] ?? zoekAlle(p, "blip")[0];
    const doel = relaties.get(rid(data) ?? attr(data, "embed") ?? "");
    if (!doel || !pakket.heeft(doel)) continue;
    const b = pakket.bytes(doel);
    const soort = b && plaatjeSoort(b);
    if (!b || !soort) continue;
    beelden.set(getal(attr(p, "numPicBulletId"), -1), { bytes: b, type: soort.type, ...vormmaat(attr(vorm, "style")) });
  }
  if (!beelden.size) return uit;

  type Niveau = { plaatje: Omit<Opsommingsplaatje, "hangend">; hangend: number } | null;
  const niveauVan = (lvl: ReturnType<typeof kind>): Niveau => {
    const id = attr(kind(lvl, "lvlPicBulletId"), "val");
    const plaatje = id === undefined ? undefined : beelden.get(getal(id, -1));
    if (!plaatje) return null;
    return { plaatje, hangend: getal(attr(kind(kind(lvl, "pPr"), "ind"), "hanging"), 0) };
  };
  const abstracts = new Map<number, Map<number, Niveau>>();
  for (const a of kinderen(wortel, "abstractNum"))
    abstracts.set(getal(attr(a, "abstractNumId"), -1), new Map(kinderen(a, "lvl").map((l) => [getal(attr(l, "ilvl"), 0), niveauVan(l)])));

  for (const n of kinderen(wortel, "num")) {
    const numId = getal(attr(n, "numId"), 0);
    const niveaus = new Map(abstracts.get(getal(attr(kind(n, "abstractNumId"), "val"), -1)) ?? []);
    for (const o of kinderen(n, "lvlOverride")) {
      const lvl = kind(o, "lvl");
      if (lvl) niveaus.set(getal(attr(o, "ilvl"), 0), niveauVan(lvl));
    }
    for (const [ilvl, niveau] of niveaus) if (niveau) uit.set(plaatjeSleutel(numId, ilvl), { ...niveau.plaatje, hangend: niveau.hangend });
  }
  return uit;
}

/**
 * Waar de afbeelding komt, in pixels van de laag: links van het tekstbegin
 * van de eerste regel, verticaal gecentreerd op die regel. `tekst` is de
 * caretplek aan het begin van de alinea.
 */
export function plaatjePlek(
  tekst: { x: number; y: number; height: number },
  p: Pick<Opsommingsplaatje, "breedte" | "hoogte" | "hangend">,
  zoom: number,
) {
  const pxPerPt = (96 / 72) * zoom;
  const hoogte = Math.min(p.hoogte * pxPerPt, Math.max(1, tekst.height));
  const breedte = (p.breedte / p.hoogte) * hoogte;
  // Het teken staat aan het begin van de hangende ruimte; zonder hangend ruim één beeldbreedte ervoor.
  const ruimte = p.hangend > 0 ? (p.hangend / 20) * pxPerPt : breedte * 1.5;
  return { x: tekst.x - ruimte, y: tekst.y + (tekst.height - hoogte) / 2, breedte, hoogte, dekking: Math.min(ruimte, Math.max(breedte, tekst.height * 0.6)) };
}
