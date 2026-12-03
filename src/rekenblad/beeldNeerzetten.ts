/**
 * Afbeeldingen als zwevend object op een rekenblad (#17): via Invoegen ›
 * Afbeelding en door ze op een open rekenblad te slepen. Een gesleept beeld
 * komt op de cel onder de muis; meerdere beelden verspringen een stukje.
 */
import type { XlsxEditorApi } from "@betteroffice/xlsx-react";
import i18next from "../i18n/config";
import type { Herladen } from "../lint/editorApi";
import { alleenLezen } from "../lint/rekenblad-opdrachten";
import { alsRasterbeeld } from "../tekst/afbeelding/svgNaarPng";
import { beeldAfmetingen } from "./beeldAfmetingen";
import { bewerkObjectPakket } from "./objectBewerking";
import { voegTekenobjectToe, type NieuwObject } from "./tekenobjecten";

/** Een nieuw beeld past hierbinnen (pixels). */
const MAX_BREEDTE = 480,
  MAX_HOOGTE = 320;
/** Elk volgend gesleept beeld schuift zoveel pixels op. */
const VERSPRINGING = 16;

export interface RekenbladBeeld {
  naam: string;
  bytes: Uint8Array;
  breedte: number;
  hoogte: number;
}

/** Weergavemaat van een nieuw beeld: verkleind tot het past, met behoud van verhouding. */
export function rekenbladBeeldMaat(breedte: number, hoogte: number) {
  const schaal = Math.min(1, MAX_BREEDTE / breedte, MAX_HOOGTE / hoogte);
  return { breedte: breedte * schaal, hoogte: hoogte * schaal };
}

/** Leest en controleert een beeldbestand; wat het werkboek niet opneemt (WebP, SVG) wordt PNG. */
export async function leesRekenbladBeeld(bestand: File): Promise<RekenbladBeeld> {
  const ongeldig = () => new Error(i18next.t("spreadsheet:objects.invalidImage"));
  const raster = await alsRasterbeeld(bestand);
  if (raster.size > 20 * 1024 * 1024) throw ongeldig();
  let bytes = new Uint8Array(await raster.arrayBuffer());
  if (!beeldAfmetingen(bytes)) throw ongeldig();
  const bitmap = await createImageBitmap(raster);
  try {
    if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 64 * 1024 * 1024) throw ongeldig();
    if (!/image\/(png|jpeg|gif|bmp)/.test(raster.type)) {
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
      const blob = await new Promise<Blob>((klaar, fout) => canvas.toBlob((b) => (b ? klaar(b) : fout(ongeldig())), "image/png"));
      bytes = new Uint8Array(await blob.arrayBuffer());
    }
    return { naam: bestand.name, bytes, ...rekenbladBeeldMaat(bitmap.width, bitmap.height) };
  } finally {
    bitmap.close();
  }
}

/** De nieuwe objecten, verankerd aan de cel onder de muis; volgende beelden verspringen. */
export function neergezetteObjecten(beelden: readonly RekenbladBeeld[], cel: { row: number; col: number }): NieuwObject[] {
  return beelden.map((beeld, volgnummer) => ({
    naam: beeld.naam,
    vorm: "rect",
    tekst: "",
    afbeelding: beeld.bytes,
    plek: {
      row: cel.row,
      col: cel.col,
      x: volgnummer * VERSPRINGING,
      y: volgnummer * VERSPRINGING,
      breedte: beeld.breedte,
      hoogte: beeld.hoogte,
    },
  }));
}

/** De cel onder het schermpunt als die op het zichtbare blad ligt; anders null. */
export function celOnderPunt(api: Pick<XlsxEditorApi, "getPositionAtPoint">, punt: { x: number; y: number }) {
  const p = api.getPositionAtPoint(punt.x, punt.y);
  return p ? { blad: p.sheet, row: p.row, col: p.col } : null;
}

/** Voegt de beelden in één bewerking in op de cel onder het punt. */
export async function zetBeeldenOpRekenblad(
  api: XlsxEditorApi,
  herlaad: Herladen,
  punt: { x: number; y: number },
  bestanden: readonly File[],
) {
  if (alleenLezen(api)) throw new Error(i18next.t("spreadsheet:objects.readOnly"));
  const cel = celOnderPunt(api, punt);
  if (!cel) return;
  // Gemeten bij loslaten; wijzigt het werkboek tijdens het lezen, dan meldt de bewerking dat.
  const versie = api.handle.version();
  const beelden = await Promise.all(bestanden.map(leesRekenbladBeeld));
  const objecten = neergezetteObjecten(beelden, cel);
  await bewerkObjectPakket(
    api,
    herlaad,
    versie,
    cel.blad,
    (bytes) => objecten.reduce((pakket, object) => voegTekenobjectToe(pakket, cel.blad, object), bytes),
    cel,
  );
}
