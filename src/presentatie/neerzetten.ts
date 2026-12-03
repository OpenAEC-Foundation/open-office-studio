/**
 * Afbeeldingen die op een open presentatie worden gesleept (#17): elk beeld
 * komt midden op de huidige dia, passend binnen de dia en met behoud van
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

/** Kader in EMU: gecentreerd, hooguit 80% van de dia; volgende beelden verspringen binnen de dia. */
export function beeldKader(natuurlijk: { breedte: number; hoogte: number }, dia: { breedte: number; hoogte: number }, volgnummer = 0) {
  const breedte = natuurlijk.breedte * EMU_PER_PIXEL,
    hoogte = natuurlijk.hoogte * EMU_PER_PIXEL;
  const schaal = Math.min(1, (dia.breedte * VULLING) / breedte, (dia.hoogte * VULLING) / hoogte);
  const width = Math.max(1, Math.round(breedte * schaal)),
    height = Math.max(1, Math.round(hoogte * schaal));
  const stap = Math.round(dia.breedte * VERSPRINGING) * volgnummer;
  return {
    x: Math.max(0, Math.min(Math.round((dia.breedte - width) / 2) + stap, dia.breedte - width)),
    y: Math.max(0, Math.min(Math.round((dia.hoogte - height) / 2) + stap, dia.hoogte - height)),
    width,
    height,
  };
}

/** Zet de beelden op de dia als één ongedaan-maakstap; geeft het aantal geplaatste beelden. */
export function zetBeeldenOpDia(handle: BeeldHandle, index: number, beelden: readonly NeergezetDiaBeeld[]) {
  const deck = handle.snapshot(),
    dia = deck.slides[index];
  if (!dia) return 0;
  handle.addUndoBoundary();
  try {
    beelden.forEach((beeld, volgnummer) => {
      const [, contentType = "", mediaBase64 = ""] = /^data:([^;,]+);base64,(.*)$/s.exec(beeld.src) ?? [];
      handle.addPicture(dia.id, {
        name: beeld.naam,
        rect: beeldKader(beeld.natuurlijk, { breedte: deck.widthEmu, hoogte: deck.heightEmu }, volgnummer),
        contentType,
        mediaBase64,
      });
    });
  } finally {
    handle.addUndoBoundary();
  }
  return beelden.length;
}
