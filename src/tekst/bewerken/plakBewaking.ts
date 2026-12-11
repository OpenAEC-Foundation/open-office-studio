import type { DocxEditorRef } from "@betteroffice/docx-react";

const fouten = new WeakMap<object, number>();

function foutEigenaar(ref: DocxEditorRef): object {
  // The outer ref can be replaced while the same paged editor stays mounted.
  // Reporting an existing error must also keep working in a viewer/unmounted state.
  try { return ref.getEditorRef() ?? ref; }
  catch { return ref; }
}

/** Includes failures already reported before a later flush takes its checkpoint. */
export function tekstEditorFoutVersie(ref: DocxEditorRef): number {
  return fouten.get(foutEigenaar(ref)) ?? 0;
}

export function meldTekstEditorFout(ref: DocxEditorRef | null, error: Error, meld: (error: Error) => void): void {
  if (ref) {
    const eigenaar = foutEigenaar(ref);
    fouten.set(eigenaar, (fouten.get(eigenaar) ?? 0) + 1);
  }
  meld(error);
}

/** Event delivery is a necessary witness, not a receipt that a mutation committed. */
export class PlakBewaking {
  private beurt = 0;
  private compositie = false;
  private gesloten = false;
  private doorgegeven = new WeakSet<Event>();

  begin(event: Event): () => boolean {
    const beurt = ++this.beurt;
    return () => !this.gesloten && !this.compositie && this.beurt === beurt && this.doorgegeven.has(event);
  }

  /** Called in window's bubble phase, after the SDK's body/React paste handler. */
  geleverd(event: Event): void {
    if (event.defaultPrevented) this.doorgegeven.add(event);
  }

  verander(): void { this.beurt++; }

  toets(event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">): void {
    if (["Control", "Shift", "Alt", "Meta"].includes(event.key)) return;
    // Saving/copying does not move the document insertion point.
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey &&
      ["s", "c"].includes(event.key.toLowerCase())) return;
    this.verander();
  }

  invoer(event: Pick<InputEvent, "inputType">): void {
    if (event.inputType !== "insertFromPaste") this.verander();
  }

  samenstellen(actief: boolean): void {
    this.compositie = actief;
    this.verander();
  }

  sluit(): void {
    this.gesloten = true;
    this.verander();
  }
}
