import type { DocxEditorRef } from "@betteroffice/docx-react";

interface DoelElement {
  parentElement: unknown;
  getAttribute: (naam: string) => string | null;
  classList: { contains: (naam: string) => boolean };
}

function isDoelElement(doel: unknown): doel is DoelElement {
  if (!doel || typeof doel !== "object") return false;
  const element = doel as Partial<DoelElement>;
  return typeof element.getAttribute === "function" && typeof element.classList?.contains === "function";
}

/** Save As edits export options, not the Writer selection. Other/nested dialogs stay guarded. */
export function inOpslaanAls(doel: unknown): boolean {
  while (isDoelElement(doel)) {
    if (doel.getAttribute("role") === "dialog")
      return doel.classList.contains("office-dialoog") && doel.classList.contains("opslaanals");
    doel = doel.parentElement;
  }
  return false;
}

const fouten = new WeakMap<object, number>();

function foutEigenaar(ref: DocxEditorRef): object {
  // Both outer and paged-editor handles can be replaced by a normal layout render.
  // The document session remains the same until the actual document is replaced.
  // Reporting an existing error must also keep working in a viewer/unmounted state.
  try { return ref.getEditorRef()?.getYrsSession() ?? ref; }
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

  veranderDoorGebeurtenis(event: { target: unknown }): void {
    if (!inOpslaanAls(event.target)) this.verander();
  }

  toets(event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey"> & { target?: unknown }): void {
    if (inOpslaanAls(event.target)) return;
    if (["Control", "Shift", "Alt", "Meta"].includes(event.key)) return;
    // Saving/copying does not move the document insertion point.
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey &&
      ["s", "c"].includes(event.key.toLowerCase())) return;
    this.verander();
  }

  invoer(event: Pick<InputEvent, "inputType"> & { target?: unknown }): void {
    if (inOpslaanAls(event.target)) return;
    if (event.inputType !== "insertFromPaste") this.verander();
  }

  samenstellen(actief: boolean, doel?: unknown): void {
    if (inOpslaanAls(doel) && (actief || !this.compositie)) return;
    if (this.compositie === actief) return;
    this.compositie = actief;
    this.verander();
  }

  sluit(): void {
    this.gesloten = true;
    this.verander();
  }
}
