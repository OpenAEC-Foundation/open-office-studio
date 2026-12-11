import type { DocxEditorRef } from "@betteroffice/docx-react";
import type { YrsLoc, YrsSession, YrsStickyPosition } from "@betteroffice/docx/yrs";
import { tekstEditorFoutVersie } from "./plakBewaking";

type Editor = NonNullable<ReturnType<DocxEditorRef["getEditorRef"]>>;
export interface PlakBron {
  editor: Editor;
  sessie: YrsSession;
  versie: string;
  story: string;
  tekst: string;
  anker: YrsStickyPosition;
  foutVersie: number;
}
export interface PlakMeting { story: string; stukken: PlakStuk[]; nogGeldig: () => boolean }
export interface PlakStuk { paraId: string; begin: number; eind: number; tekst: string }
interface Alinea { paraId: string; text: string }

/** Record identity before native paste; numeric pre-flush offsets are deliberately excluded. */
export function onthoudPlakBron(ref: DocxEditorRef, story: string, tekst: string): PlakBron | null {
  const editor = ref.getEditorRef(), sessie = editor?.getYrsSession();
  const selectie = sessie?.selection();
  if (!editor || !sessie || !tekst || !selectie || selectie.anchor.story !== story || selectie.head.story !== story) return null;
  const spans = sessie.paragraphSpans(story);
  const a = spans.findIndex(p => p.paraId === selectie.anchor.paraId), h = spans.findIndex(p => p.paraId === selectie.head.paraId);
  if (a < 0 || h < 0 || !Number.isSafeInteger(selectie.anchor.offset) || !Number.isSafeInteger(selectie.head.offset) ||
    selectie.anchor.offset < 0 || selectie.head.offset < 0 || selectie.anchor.offset > spans[a].length || selectie.head.offset > spans[h].length) return null;
  const rechts = a > h || (a === h && selectie.anchor.offset > selectie.head.offset) ? selectie.anchor : selectie.head;
  try {
    return { editor, sessie, story, tekst, versie: sessie.version(),
      anker: sessie.encodeStickyPosition(rechts), foutVersie: tekstEditorFoutVersie(ref) };
  } catch { return null; }
}

/** Walk only backwards from the committed caret, never search for an identical string elsewhere. */
export function exactePlakStukken(alineas: readonly Alinea[], eind: YrsLoc, tekst: string): PlakStuk[] | null {
  if (!tekst || !Number.isSafeInteger(eind.offset) || eind.offset < 0) return null;
  let index = alineas.findIndex(p => p.paraId === eind.paraId);
  if (index < 0 || eind.offset > alineas[index].text.length) return null;
  let over = tekst.length, offset = eind.offset;
  const delen: PlakStuk[] = [];
  for (;;) {
    const p = alineas[index], begin = Math.max(0, offset - over);
    delen.push({ paraId: p.paraId, begin, eind: offset, tekst: p.text.slice(begin, offset) });
    over -= offset - begin;
    if (over === 0) break;
    if (index === 0) return null;
    over--; // The paragraph boundary represents one LF in the clipboard payload.
    index--;
    offset = alineas[index].text.length;
  }
  delen.reverse();
  return delen.map(p => p.tekst).join("\n") === tekst ? delen : null;
}

/** Same document, accepted version, collapsed caret and exact plaintext must all agree. */
export async function leesPlakStukken(ref: DocxEditorRef, bron: PlakBron, geldig: () => boolean): Promise<PlakMeting | null> {
  const zelfde = () => geldig() && ref.getEditorRef() === bron.editor && bron.editor.getYrsSession() === bron.sessie &&
    tekstEditorFoutVersie(ref) === bron.foutVersie;
  if (!zelfde()) return null;
  await ref.flushPendingInput();
  if (!zelfde()) return null;
  const selectie = bron.sessie.selection();
  const cursor = (loc: YrsLoc) => loc.story === bron.story &&
    loc.paraId === selectie?.head.paraId && loc.offset === selectie.head.offset;
  if (!selectie || !cursor(selectie.anchor) || !cursor(selectie.head)) return null;
  const eind = { ...selectie.head }, versie = bron.sessie.version();
  if (versie === bron.versie) return null;
  const gelezen = await ref.readParagraphs({ story: bron.story, view: "accepted" });
  if (!zelfde() || !gelezen.ok || gelezen.view !== "accepted" || gelezen.version !== versie || bron.sessie.version() !== versie) return null;
  const nu = bron.sessie.selection();
  const ongewijzigd = (loc: YrsLoc) => loc.story === eind.story && loc.paraId === eind.paraId && loc.offset === eind.offset;
  const ankersKloppend = () => {
    const plek = bron.sessie.resolveStickyPosition(bron.anker);
    return plek !== null && ongewijzigd(plek);
  };
  if (!nu || !ongewijzigd(nu.anchor) || !ongewijzigd(nu.head) || !ankersKloppend()) return null;
  const delen = exactePlakStukken(gelezen.paragraphs, eind, bron.tekst);
  if (!delen) return null;
  const spans = bron.sessie.paragraphSpans(bron.story);
  const posities = new Map(spans.map((p, index) => [p.paraId, { ...p, index }]));
  if (posities.size !== spans.length) return null;
  const teksten = new Map(gelezen.paragraphs.map(p => [p.paraId, p]));
  if (teksten.size !== gelezen.paragraphs.length) return null;
  let vorige: number | undefined;
  for (const deel of delen) {
    const raw = posities.get(deel.paraId), p = teksten.get(deel.paraId);
    // Hidden tracked deletions can make accepted text shorter than raw Yrs offsets.
    if (!raw || !p || p.story !== bron.story || raw.length !== p.text.length ||
      (vorige !== undefined && raw.index !== vorige + 1)) return null;
    if (p.atoms.some(atom => atom.offset >= deel.begin && atom.offset < deel.eind)) return null;
    vorige = raw.index;
  }
  const nogGeldig = () => {
    if (!zelfde() || bron.sessie.version() !== versie || !ankersKloppend()) return false;
    const s = bron.sessie.selection();
    return s !== null && ongewijzigd(s.anchor) && ongewijzigd(s.head);
  };
  return nogGeldig() ? { story: bron.story, stukken: delen, nogGeldig } : null;
}
