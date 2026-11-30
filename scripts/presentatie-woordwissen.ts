// ICU-woordsegmenten; UTF-16-offsets blijven gelijk aan het PPTX-storycontract.
const woorden = new Intl.Segmenter(undefined, { granularity: "word" });

export function vorigPresentatieWoord(tekst: string, positie: number): number {
  const eind = Math.max(0, Math.min(tekst.length, positie));
  const delen = [...woorden.segment(tekst.slice(0, eind))];
  while (delen.length && /^\s+$/u.test(delen.at(-1)!.segment)) delen.pop();
  const laatste = delen.pop();
  if (!laatste) return 0;
  let begin = laatste.index;
  // Native invoer wist een aaneengesloten leesteken-/symboolgroep apart.
  if (!laatste.isWordLike) {
    while (delen.length && !delen.at(-1)!.isWordLike && !/\s/u.test(delen.at(-1)!.segment))
      begin = delen.pop()!.index;
  }
  return begin;
}

export function isPresentatieWoordWissen(
  toets: Pick<KeyboardEvent, "ctrlKey" | "altKey" | "metaKey">,
  platform = globalThis.navigator?.platform ?? "",
): boolean {
  return /Mac|iPhone|iPad|iPod/.test(platform)
    ? toets.altKey && !toets.ctrlKey && !toets.metaKey
    : toets.ctrlKey && !toets.altKey && !toets.metaKey;
}
