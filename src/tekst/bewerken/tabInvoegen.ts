import type { DocxEditorRef } from "@betteroffice/docx-react";
import { begin, engine, klaar, voorstel } from "../gedeeld/engine";

/**
 * Voegt een tabteken in op de cursor. De engine bewaart een tab (`<w:tab/>`)
 * als het teken `\t` in het verhaal, maar de invoer van de editor
 * (`insertText`) laat dat teken weg; daarom rechtstreeks in de sessie.
 * Een selectie binnen één alinea wordt eerst vervangen, zoals bij typen.
 */
export function voegTabIn(ref: DocxEditorRef) {
  const e = engine(ref);
  const sel = e.sessie.selection();
  if (!sel || sel.anchor.story !== sel.head.story) return false;
  const story = sel.anchor.story;
  begin(e);
  try {
    let plek = sel.anchor;
    if (sel.anchor.paraId !== sel.head.paraId || sel.anchor.offset !== sel.head.offset) {
      if (sel.anchor.paraId !== sel.head.paraId) return false;
      const [van, tot] = sel.anchor.offset <= sel.head.offset ? [sel.anchor, sel.head] : [sel.head, sel.anchor];
      e.sessie.deleteRange({ story, start: { paraId: van.paraId, offset: van.offset }, end: { paraId: tot.paraId, offset: tot.offset } }, voorstel(ref));
      plek = van;
    }
    e.sessie.insertText({ story, paraId: plek.paraId, offset: plek.offset }, "\t", voorstel(ref));
    e.sessie.setSelection({ ...plek, offset: plek.offset + 1 });
    return true;
  } finally {
    klaar(e, [story]);
  }
}
