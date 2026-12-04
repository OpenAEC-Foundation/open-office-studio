/**
 * Afbeeldingen die op een open tekstdocument worden gesleept (#17): het beeld
 * komt op de plek van loslaten, of bij de cursor als daar geen tekst ligt.
 * Invoegen loopt via dezelfde engine-opdracht als Invoegen › Afbeelding.
 */
import type { DocxEditorRef } from "@betteroffice/docx-react";
import i18next from "../../i18n/config";
import { engine } from "../gedeeld/engine.ts";
import { ONDERSTEUNDE_BEELDEN, passendeMaat } from "./logica.ts";
import { SVG_SOORT } from "./svgNaarPng.ts";

export interface NeergezetBeeld {
  src: string;
  naam: string;
  natuurlijk: { breedte: number; hoogte: number };
}

/** De bestanden als ze allemaal een ondersteunde afbeelding zijn (SVG wordt PNG); anders opent de app ze zelf. */
export function neergezetteBeelden<T extends { type: string }>(bestanden: readonly T[]): T[] | null {
  return bestanden.length && bestanden.every((b) => ONDERSTEUNDE_BEELDEN.includes(b.type) || b.type === SVG_SOORT) ? [...bestanden] : null;
}

/** Eigenschappen van een nieuw beeld in lijn met de tekst, hooguit zo breed als de tekst. */
export function beeldInvoer(beeld: NeergezetBeeld, tekstbreedte: number) {
  const maat = passendeMaat(beeld.natuurlijk, tekstbreedte);
  return {
    src: beeld.src,
    alt: beeld.naam,
    width: Math.round(maat.breedte),
    height: Math.round(maat.hoogte),
    wrapType: "inline",
    displayMode: "inline",
    distTop: 0,
    distBottom: 0,
    distLeft: 0,
    distRight: 0,
  };
}

/** Breedte van de tekstkolom in pixels, uit de laatste sectie van het document. */
export function tekstbreedte(ref: DocxEditorRef) {
  const sectie = ref.getDocument()?.package.document.finalSectionProperties as
    | { pageWidth?: number; marginLeft?: number; marginRight?: number }
    | undefined;
  return sectie?.pageWidth ? (sectie.pageWidth - (sectie.marginLeft ?? 1440) - (sectie.marginRight ?? 1440)) / 15 : 600;
}

/** Voegt de beelden in op het schermpunt; buiten de hoofdtekst blijft de cursor waar hij stond. */
export async function zetBeeldenNeer(ref: DocxEditorRef | null, punt: { x: number; y: number }, beelden: readonly NeergezetBeeld[]) {
  const e = engine(ref);
  // Tijdens lopende invoer geeft de engine geen plek terug.
  await e.ref.flushPendingInput();
  const plek = e.ref.getPositionAtPoint(punt.x, punt.y);
  if (plek?.region === "body") e.weergave.setSelection(plek.position);
  const breedte = tekstbreedte(e.ref);
  for (const beeld of beelden) {
    // De opdracht zet de cursor achter het beeld, dus de volgorde blijft behouden.
    if (!e.weergave.applyYrsCommand({ type: "insertImage", image: beeldInvoer(beeld, breedte) }))
      throw new Error(i18next.t("writer:general.placeCursorFirst"));
  }
}

/** Voegt geplakte beelden in bij de cursor (#20), via dezelfde engine-opdracht. */
export async function voegBeeldenInBijCursor(ref: DocxEditorRef | null, beelden: readonly NeergezetBeeld[]) {
  const e = engine(ref);
  await e.ref.flushPendingInput();
  const breedte = tekstbreedte(e.ref);
  for (const beeld of beelden)
    if (!e.weergave.applyYrsCommand({ type: "insertImage", image: beeldInvoer(beeld, breedte) }))
      throw new Error(i18next.t("writer:general.placeCursorFirst"));
}
