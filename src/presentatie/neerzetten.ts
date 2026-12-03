/**
 * Afbeeldingen die op een open presentatie worden gesleept (#17): elk beeld
 * komt met zijn midden op de plek van loslaten (of midden op de huidige dia
 * als die plek niet op de dia ligt), passend binnen de dia en met behoud van
 * verhouding. Invoegen loopt via dezelfde engine-bewerking als Invoegen ›
 * Afbeelding.
 */
import type { PresentationHandle } from "@betteroffice/pptx";

export type BeeldHandle = Pick<PresentationHandle, "snapshot" | "addUndoBoundary" | "addPicture">;

export interface NeergezetDiaBeeld {
  /** Data-URL van het bestand. */
  src: string;
  naam: string;
  natuurlijk: { breedte: number; hoogte: number };
}

/** EMU per pixel bij 96 dpi. */
const EMU_PER_PIXEL = 9525;
/** Een beeld vult hooguit dit deel van de dia. */
const VULLING = 0.8;
/** Elk volgend beeld schuift dit deel van de diabreedte op. */
const VERSPRINGING = 0.03;

export interface Vlak {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Schermpunt (CSS-pixels) als punt op de dia in EMU, via het getekende
 * dia-element; null als het punt naast de dia ligt.
 */
export function diaPunt(punt: { x: number; y: number }, vlak: Vlak, dia: { breedte: number; hoogte: number }) {
  if (!(vlak.width > 0 && vlak.height > 0)) return null;
  const rx = (punt.x - vlak.left) / vlak.width,
    ry = (punt.y - vlak.top) / vlak.height;
  if (rx < 0 || rx > 1 || ry < 0 || ry > 1) return null;
  return { x: Math.round(rx * dia.breedte), y: Math.round(ry * dia.hoogte) };
}

/**
 * Kader in EMU, hooguit 80% van de dia: met het midden op `midden` (EMU) of
 * anders midden op de dia; volgende beelden verspringen, alles blijft binnen de dia.
 */
export function beeldKader(
  natuurlijk: { breedte: number; hoogte: number },
  dia: { breedte: number; hoogte: number },
  volgnummer = 0,
  midden?: { x: number; y: number } | null,
) {
  const breedte = natuurlijk.breedte * EMU_PER_PIXEL,
    hoogte = natuurlijk.hoogte * EMU_PER_PIXEL;
  const schaal = Math.min(1, (dia.breedte * VULLING) / breedte, (dia.hoogte * VULLING) / hoogte);
  const width = Math.max(1, Math.round(breedte * schaal)),
    height = Math.max(1, Math.round(hoogte * schaal));
  const stap = Math.round(dia.breedte * VERSPRINGING) * volgnummer;
  const cx = midden?.x ?? dia.breedte / 2,
    cy = midden?.y ?? dia.hoogte / 2;
  return {
    x: Math.max(0, Math.min(Math.round(cx - width / 2) + stap, dia.breedte - width)),
    y: Math.max(0, Math.min(Math.round(cy - height / 2) + stap, dia.hoogte - height)),
    width,
    height,
  };
}

/** Zet de beelden op de dia als één ongedaan-maakstap; geeft het aantal geplaatste beelden. */
export function zetBeeldenOpDia(
  handle: BeeldHandle,
  index: number,
  beelden: readonly NeergezetDiaBeeld[],
  /** Schermpunt van loslaten en het getekende dia-element op dat moment. */
  plek?: { punt: { x: number; y: number }; vlak: Vlak } | null,
) {
  const deck = handle.snapshot(),
    dia = deck.slides[index];
  if (!dia) return 0;
  const maat = { breedte: deck.widthEmu, hoogte: deck.heightEmu };
  const midden = plek ? diaPunt(plek.punt, plek.vlak, maat) : null;
  handle.addUndoBoundary();
  try {
    beelden.forEach((beeld, volgnummer) => {
      const [, contentType = "", mediaBase64 = ""] = /^data:([^;,]+);base64,(.*)$/s.exec(beeld.src) ?? [];
      handle.addPicture(dia.id, {
        name: beeld.naam,
        rect: beeldKader(beeld.natuurlijk, maat, volgnummer, midden),
        contentType,
        mediaBase64,
      });
    });
  } finally {
    handle.addUndoBoundary();
  }
  return beelden.length;
}
