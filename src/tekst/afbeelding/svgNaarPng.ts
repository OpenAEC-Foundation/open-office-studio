/**
 * SVG-afbeeldingen die op een document worden gesleept (#17): documenten nemen
 * alleen rasterbeelden op, dus het SVG wordt eerst via een canvas omgezet naar
 * PNG. De maat komt uit de breedte en hoogte van het SVG, anders uit de viewBox.
 */
import i18next from "../../i18n/config";

export const SVG_SOORT = "image/svg+xml";

/** Standaardmaat van een SVG zonder maat (zoals een browser die toont). */
const STANDAARD = { breedte: 300, hoogte: 150 };
/** Langste zijde van het omgezette beeld, in pixels. */
const GROOTSTE_ZIJDE = 4096;

/** CSS-pixels per eenheid. */
const EENHEDEN: Record<string, number> = { "": 1, px: 1, pt: 4 / 3, pc: 16, in: 96, cm: 96 / 2.54, mm: 96 / 25.4 };

/** Lengte in pixels; procenten en onbekende eenheden tellen niet. */
export function svgLengte(waarde: string | null | undefined): number | null {
  const [, getal, eenheid = ""] = /^\s*([0-9]*\.?[0-9]+(?:e[+-]?\d+)?)\s*([a-z]*)\s*$/i.exec(waarde ?? "") ?? [];
  const factor = EENHEDEN[eenheid.toLowerCase()];
  const px = Number(getal) * (factor ?? NaN);
  return Number.isFinite(px) && px > 0 ? px : null;
}

/** Waarde van een attribuut op het buitenste svg-element. */
function kenmerk(kop: string, naam: string) {
  return new RegExp(`\\s${naam}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(kop)?.slice(1).find((w) => w !== undefined) ?? null;
}

/** Maat van het beeld in pixels; null als het geen SVG is. Te grote beelden worden evenredig verkleind. */
export function svgMaat(tekst: string): { breedte: number; hoogte: number } | null {
  const kop = /<svg\b[^>]*>/i.exec(tekst)?.[0];
  if (!kop) return null;
  const vak = (kenmerk(kop, "viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
  const verhouding = vak.length === 4 && vak[2] > 0 && vak[3] > 0 ? vak[2] / vak[3] : null;
  let breedte = svgLengte(kenmerk(kop, "width")),
    hoogte = svgLengte(kenmerk(kop, "height"));
  if (breedte && !hoogte) hoogte = verhouding ? breedte / verhouding : STANDAARD.hoogte;
  else if (hoogte && !breedte) breedte = verhouding ? hoogte * verhouding : STANDAARD.breedte;
  else if (!breedte || !hoogte)
    [breedte, hoogte] = verhouding && vak[2] >= 1 && vak[3] >= 1 ? [vak[2], vak[3]] : [STANDAARD.breedte, STANDAARD.hoogte];
  const schaal = Math.min(1, GROOTSTE_ZIJDE / breedte!, GROOTSTE_ZIJDE / hoogte!);
  return { breedte: Math.max(1, Math.round(breedte! * schaal)), hoogte: Math.max(1, Math.round(hoogte! * schaal)) };
}

/** Bestandsnaam van het omgezette beeld. */
export const pngNaam = (naam: string) => naam.replace(/\.svgz?$/i, "") + ".png";

/** Zet een SVG-bestand om naar een PNG-bestand van dezelfde maat. */
export async function svgNaarPng(bestand: File): Promise<File> {
  const onleesbaar = () => new Error(i18next.t("writer:picture.errors.unreadable"));
  if (bestand.size > 25 * 1024 * 1024) throw new Error(i18next.t("writer:picture.errors.tooLarge", { size: "25 MB" }));
  const tekst = await bestand.text();
  const maat = svgMaat(tekst);
  if (!maat) throw onleesbaar();
  const adres = URL.createObjectURL(new Blob([tekst], { type: SVG_SOORT }));
  try {
    const beeld = new Image(maat.breedte, maat.hoogte);
    await new Promise<void>((klaar, fout) => {
      beeld.onload = () => klaar();
      beeld.onerror = () => fout(onleesbaar());
      beeld.src = adres;
    });
    const canvas = document.createElement("canvas");
    canvas.width = maat.breedte;
    canvas.height = maat.hoogte;
    const context = canvas.getContext("2d");
    if (!context) throw onleesbaar();
    context.drawImage(beeld, 0, 0, maat.breedte, maat.hoogte);
    const blob = await new Promise<Blob>((klaar, fout) => canvas.toBlob((b) => (b ? klaar(b) : fout(onleesbaar())), "image/png"));
    return new File([blob], pngNaam(bestand.name), { type: "image/png" });
  } finally {
    URL.revokeObjectURL(adres);
  }
}

/** Rasterbeelden blijven zoals ze zijn; een SVG wordt PNG. */
export const alsRasterbeeld = (bestand: File) => (bestand.type === SVG_SOORT ? svgNaarPng(bestand) : Promise.resolve(bestand));
