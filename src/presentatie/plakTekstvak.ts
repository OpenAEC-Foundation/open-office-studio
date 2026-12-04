import type { PresentationHandle } from "@betteroffice/pptx";
import { heeftHtmlOpmaak, koppelAlineas, koppelOpmaak, leesHtml, platteTekst, stukken } from "../tekst/bewerken/plakopties";

type Alineas = Parameters<PresentationHandle["setStoryParagraphs"]>[1];

export function platteAlineas(tekst: string): Alineas {
  return platteTekst(tekst).split("\n").map(regel => ({
    runs: [{ text: regel, style: {} }],
  }));
}

/** Behoud verschillen tussen runs en alinea's uit HTML en uit als HTML gelezen RTF. */
export function tekstvakAlineas(tekst: string, html: string): Alineas | null {
  if (!html || !tekst.trim()) return null;
  const bron = leesHtml(html);
  if (!heeftHtmlOpmaak(bron)) return null;
  const schoon = platteTekst(tekst);
  const opmaak = schoon === bron.tekst ? bron.opmaak : koppelOpmaak(schoon, bron);
  const regels = schoon.split("\n");
  const alineas = koppelAlineas(regels, bron);
  const uitlijning = { left: "l", right: "r", both: "just", center: "ctr" } as const;
  let start = 0;
  return regels.map((regel, index) => {
    const delen = stukken(opmaak.slice(start, start + regel.length), (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b));
    start += regel.length + 1;
    const alinea = alineas[index];
    return {
      alignment: alinea?.uitlijning ? uitlijning[alinea.uitlijning] : null,
      bullet: alinea?.lijst === "bullet",
      runs: delen.map(({ begin, eind, waarde }) => ({
        text: regel.slice(begin, eind),
        style: {
          bold: waarde?.bold, italic: waarde?.italic, fontFamily: waarde?.fontFamily,
          fontSizePt: waarde?.fontSize, color: waarde?.color && "#" + waarde.color,
          underline: waarde?.underline ? "sng" : undefined,
          baselinePct: waarde?.superscript ? 30 : waarde?.subscript ? -25 : undefined,
        },
      })),
    };
  });
}

/** Een opgemaakt tekstvak op het canvas als één ongedaan-maakstap. */
export function plakTekstvak(handle: PresentationHandle, index: number, naam: string, alineas: Alineas) {
  const deck = handle.snapshot();
  const dia = deck.slides[index];
  if (!dia) return false;
  handle.addUndoBoundary();
  try {
    const { shapeId } = handle.addTextBox(dia.id, {
      name: naam, text: "", style: {},
      rect: { x: Math.round(deck.widthEmu / 8), y: Math.round(deck.heightEmu / 4),
        width: Math.round(deck.widthEmu * 0.75), height: Math.round(deck.heightEmu / 2) },
    });
    try {
      const verhaal = handle.snapshot().slides[index].shapes.find(s => s.id === shapeId)?.textStories[0];
      if (!verhaal) throw new Error(naam);
      handle.setStoryParagraphs(verhaal.id, alineas);
    } catch (e) {
      handle.undo();
      throw e;
    }
  } finally {
    handle.addUndoBoundary();
  }
  return true;
}
