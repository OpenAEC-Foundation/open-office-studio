/**
 * Afbeeldingen als tekenobject in Rekenblad: via Invoegen › Afbeelding en
 * via plakken uit een ander programma (#20). Een geplakt beeld komt met de
 * linkerbovenhoek op de actieve cel.
 */
import type { XlsxEditorApi } from "@betteroffice/xlsx-react";
import i18next from "../i18n/config";
import type { Herladen } from "../lint/editorApi";
import { alleenLezen, leesSelectie } from "../lint/rekenblad-opdrachten";
import { beeldAfmetingen } from "./beeldAfmetingen";
import { bewerkObjectPakket } from "./objectBewerking";
import { voegTekenobjectToe, type NieuwObject } from "./tekenobjecten";

/** Een nieuw beeld wordt hooguit zo groot (pixels), met behoud van verhouding. */
const MAX_BREEDTE = 480;
const MAX_HOOGTE = 320;

/** Beginmaat van een nieuw beeldobject. */
export function objectBeeldMaat(breedte: number, hoogte: number) {
  const schaal = Math.min(1, MAX_BREEDTE / breedte, MAX_HOOGTE / hoogte);
  return { breedte: breedte * schaal, hoogte: hoogte * schaal };
}

/** Het nieuwe beeldobject met de linkerbovenhoek op `cel`. */
export function beeldObject(
  naam: string,
  afbeelding: Uint8Array,
  cel: { row: number; col: number },
  natuurlijk: { breedte: number; hoogte: number },
): NieuwObject {
  return {
    naam,
    afbeelding,
    plek: { row: cel.row, col: cel.col, x: 0, y: 0, ...objectBeeldMaat(natuurlijk.breedte, natuurlijk.hoogte) },
  };
}

const ongeldig = () => new Error(i18next.t("spreadsheet:objects.invalidImage"));

/**
 * Leest een beeldbestand voor een tekenobject: PNG, JPEG, GIF en BMP blijven
 * zoals ze zijn, andere soorten (zoals WebP) worden PNG.
 */
export async function leesObjectBeeld(bestand: Blob) {
  if (bestand.size > 20 * 1024 * 1024) throw ongeldig();
  let bytes = new Uint8Array(await bestand.arrayBuffer());
  if (!beeldAfmetingen(bytes)) throw ongeldig();
  const bitmap = await createImageBitmap(bestand);
  try {
    if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 64 * 1024 * 1024) throw ongeldig();
    if (!/image\/(png|jpeg|gif|bmp)/.test(bestand.type)) {
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
      const blob = await new Promise<Blob>((klaar, fout) =>
        canvas.toBlob((b) => (b ? klaar(b) : fout(ongeldig())), "image/png"),
      );
      bytes = new Uint8Array(await blob.arrayBuffer());
    }
    return { bytes, breedte: bitmap.width, hoogte: bitmap.height };
  } finally {
    bitmap.close();
  }
}

/** Plakt een beeld als tekenobject op de actieve cel van het actieve blad. */
export async function plakBeeldInRekenblad(api: XlsxEditorApi, herlaad: Herladen, bestand: Blob) {
  if (alleenLezen(api)) throw new Error(i18next.t("spreadsheet:objects.readOnly"));
  const { blad, focus } = leesSelectie(api);
  const versie = api.handle.version();
  const beeld = await leesObjectBeeld(bestand);
  const naam = i18next.t("spreadsheet:objects.image");
  await bewerkObjectPakket(
    api,
    herlaad,
    versie,
    blad,
    (bytes) => voegTekenobjectToe(bytes, blad, beeldObject(naam, beeld.bytes, focus, beeld)),
    focus,
  );
}
