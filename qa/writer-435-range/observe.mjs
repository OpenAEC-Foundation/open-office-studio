/** Diagnostic-only: record values the product already reads; no additional reads or flushes. */
export function observeExistingPasteReads(code) {
  const stages = [
    ['const begin = huidigBereik(ref);', 'before', '{ begin }'],
    ['const eind = ref.getEditorRef()?.getYrsSession()?.selection()?.head;', 'afterFlush', '{ eind }'],
    ['if (!gelezen.ok) return;', 'afterRead', '{ gelezen }'],
  ];
  for (const [marker, point, value] of stages) {
    if (code.split(marker).length !== 2) throw Error(`Missing/ambiguous #435 observer marker: ${point}`);
    code = code.replace(marker, marker + `\n(globalThis as any).__writer435Stage?.(${JSON.stringify(point)}, ${value});`);
  }
  return code;
}
