/**
 * Afbeeldingen comprimeren bij Opslaan als: grote PNG- en JPEG-afbeeldingen
 * in word/media worden verkleind tot hooguit `MAX_ZIJDE` pixels op de lange
 * zijde. Het onderdeel houdt zijn naam en zijn formaat, zodat relaties en
 * inhoudstypen geldig blijven. Welke afbeeldingen in aanmerking komen en hoe
 * groot ze worden, is zonder canvas te bepalen (en te testen).
 */
import { Pakket } from "../../grafieken/pakket";

/** Grootste lange zijde na comprimeren, in pixels. */
export const MAX_ZIJDE = 2000;
const JPEG_KWALITEIT = 0.85;

export interface Afmetingen {
  mime: "image/png" | "image/jpeg";
  breedte: number;
  hoogte: number;
}

/** Verkleint één afbeelding; null als dat niet lukt. */
export type Herschaal = (
  bytes: Uint8Array,
  mime: Afmetingen["mime"],
  breedte: number,
  hoogte: number,
) => Promise<Uint8Array | null>;

const u16 = (b: Uint8Array, p: number, klein = false) =>
  klein ? b[p] | (b[p + 1] << 8) : (b[p] << 8) | b[p + 1];
const u32 = (b: Uint8Array, p: number, klein = false) =>
  klein ? u16(b, p, true) + u16(b, p + 2, true) * 65536 : u16(b, p) * 65536 + u16(b, p + 2);

/** Staat er in een Exif-segment een andere oriëntatie dan "normaal"? */
function gedraaid(b: Uint8Array, start: number, eind: number) {
  // "Exif\0\0", dan een TIFF-kop met de bytevolgorde en de eerste map.
  if (eind - start < 14 || u32(b, start) !== 0x45786966) return false;
  const tiff = start + 6;
  const klein = b[tiff] === 0x49;
  const map = tiff + u32(b, tiff + 4, klein);
  if (map + 2 > eind) return false;
  const aantal = u16(b, map, klein);
  for (let i = 0; i < aantal; i++) {
    const p = map + 2 + i * 12;
    if (p + 12 > eind) return false;
    if (u16(b, p, klein) === 0x0112) return u16(b, p + 8, klein) > 1;
  }
  return false;
}

/**
 * Pixelmaten uit de kop van een PNG of JPEG; null voor al het andere en
 * voor een JPEG die via Exif gedraaid wordt getoond (opnieuw coderen zou
 * die draaiing verliezen).
 */
export function leesAfmetingen(b: Uint8Array): Afmetingen | null {
  if (b.length >= 24 && u32(b, 0) === 0x89504e47 && u32(b, 4) === 0x0d0a1a0a && u32(b, 12) === 0x49484452)
    return { mime: "image/png", breedte: u32(b, 16), hoogte: u32(b, 20) };
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let p = 2;
  while (p + 9 < b.length && b[p] === 0xff) {
    const soort = b[p + 1];
    const lengte = u16(b, p + 2);
    if (soort === 0xe1 && gedraaid(b, p + 4, Math.min(b.length, p + 2 + lengte))) return null;
    // SOF0…SOF15, zonder de tabellen DHT (C4), JPG (C8) en DAC (CC).
    if (soort >= 0xc0 && soort <= 0xcf && soort !== 0xc4 && soort !== 0xc8 && soort !== 0xcc)
      return { mime: "image/jpeg", breedte: u16(b, p + 7), hoogte: u16(b, p + 5) };
    if (soort === 0xda || lengte < 2) return null;
    p += 2 + lengte;
  }
  return null;
}

/** De maat na comprimeren, of null als de afbeelding al klein genoeg is. */
export function doelmaat(breedte: number, hoogte: number, max = MAX_ZIJDE) {
  const lang = Math.max(breedte, hoogte);
  if (!(breedte > 0 && hoogte > 0) || lang <= max) return null;
  const schaal = max / lang;
  return {
    breedte: Math.max(1, Math.round(breedte * schaal)),
    hoogte: Math.max(1, Math.round(hoogte * schaal)),
  };
}

/** Is dit onderdeel een rasterafbeelding van het tekstdocument, met een passende extensie? */
function mimeVanPad(pad: string): Afmetingen["mime"] | null {
  const m = /^word\/media\/[^/]+\.(png|jpe?g)$/i.exec(pad);
  return m ? (m[1].toLowerCase() === "png" ? "image/png" : "image/jpeg") : null;
}

async function herschaalMetCanvas(
  bytes: Uint8Array,
  mime: Afmetingen["mime"],
  breedte: number,
  hoogte: number,
): Promise<Uint8Array | null> {
  const bitmap = await createImageBitmap(new Blob([bytes as BlobPart], { type: mime }), {
    resizeWidth: breedte,
    resizeHeight: hoogte,
    resizeQuality: "high",
  });
  try {
    let blob: Blob | null;
    if (typeof OffscreenCanvas !== "undefined") {
      const canvas = new OffscreenCanvas(breedte, hoogte);
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
      blob = await canvas.convertToBlob({ type: mime, quality: JPEG_KWALITEIT });
    } else {
      const canvas = Object.assign(document.createElement("canvas"), { width: breedte, height: hoogte });
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
      blob = await new Promise<Blob | null>((klaar) => canvas.toBlob(klaar, mime, JPEG_KWALITEIT));
    }
    // Een browser die het formaat niet kan schrijven, valt terug op PNG.
    return blob && blob.type === mime ? new Uint8Array(await blob.arrayBuffer()) : null;
  } finally {
    bitmap.close();
  }
}

/**
 * Verkleint de grote afbeeldingen in een tekstdocument. Een afbeelding die
 * niet te lezen is of er niet kleiner van wordt, blijft zoals ze was; een
 * fout hier mag opslaan nooit tegenhouden.
 */
export async function comprimeerAfbeeldingen(
  bytes: Uint8Array,
  herschaal: Herschaal = herschaalMetCanvas,
): Promise<{ bytes: Uint8Array; aantal: number }> {
  try {
    const pakket = new Pakket(bytes);
    // Lezen via een tweede pakket: wat alleen bekeken is, blijft byte-gelijk.
    const bron = new Pakket(bytes);
    let aantal = 0;
    for (const pad of bron.namen()) {
      const mime = mimeVanPad(pad);
      const oud = mime && bron.bytes(pad);
      if (!oud) continue;
      const maat = leesAfmetingen(oud);
      const doel = maat?.mime === mime ? doelmaat(maat.breedte, maat.hoogte) : null;
      if (!doel) continue;
      const nieuw = await herschaal(oud, mime, doel.breedte, doel.hoogte).catch(() => null);
      if (!nieuw || nieuw.length >= oud.length) continue;
      pakket.schrijf(pad, nieuw);
      aantal++;
    }
    return aantal ? { bytes: pakket.inpakken(), aantal } : { bytes, aantal };
  } catch (fout) {
    console.warn("Afbeeldingen niet gecomprimeerd:", fout);
    return { bytes, aantal: 0 };
  }
}
