import type { DocxEditorRef } from "@betteroffice/docx-react";

/** Wis de selectie pas wanneer de kopieergebeurtenis inhoud heeft geschreven. */
export function knipTekst(ref: DocxEditorRef): boolean {
  const invoer = ref.getEditorRef();
  if (!invoer) return false;
  let geschreven = false;
  const controleer = (e: ClipboardEvent) => {
    const data = e.clipboardData;
    if (e.target instanceof HTMLElement && e.target.classList.contains("paged-editor__yrs-input")) {
      geschreven = e.defaultPrevented && !!(data?.getData("text/plain") || data?.getData("text/html"));
    }
  };
  ref.focus();
  window.addEventListener("copy", controleer);
  try {
    if (!document.execCommand("copy") || !geschreven) return false;
    invoer.deleteSelection();
    return true;
  } finally {
    window.removeEventListener("copy", controleer);
  }
}
