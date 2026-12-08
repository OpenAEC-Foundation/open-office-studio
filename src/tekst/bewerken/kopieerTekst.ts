import type { YrsSession, YrsStoryRange } from "@betteroffice/docx/yrs";
import {
  tekstvakNaarKlembord,
  type TekstvakAlinea,
} from "../../presentatie/klembord";
import { leesTekens } from "../opmaak";

/** Vul alleen ontbrekende HTML aan als de selectie exact de gekopieerde tekst oplevert. */
export function kopieerTekstHtml(
  sessie: YrsSession,
  bereik: YrsStoryRange,
  tekst: string,
): string | null {
  const { story, start, end } = bereik;
  const spans = sessie.paragraphSpans(story);
  const eerste = spans.findIndex((s) => s.paraId === start.paraId);
  const laatste = spans.findIndex((s) => s.paraId === end.paraId);
  if (eerste < 0 || laatste < eerste) return null;
  const indices = Array.from(
    { length: laatste - eerste + 1 },
    (_, i) => eerste + i,
  );
  const alineas: TekstvakAlinea[] = [];
  for (const [i, delen] of sessie.storySegmentUnits(story, indices).entries()) {
    const einde = delen.at(-1);
    if (einde?.kind !== "pilcrow" || einde.paraId !== spans[indices[i]].paraId)
      return null;
    const runs: TekstvakAlinea["runs"][number][] = [];
    let offset = 0;
    for (const deel of delen.slice(0, -1)) {
      if (deel.kind !== "text") return null;
      const van = i === 0 ? Math.max(0, start.offset - offset) : 0;
      const tot =
        i === indices.length - 1
          ? Math.min(deel.text.length, end.offset - offset)
          : deel.text.length;
      offset += deel.text.length;
      if (tot <= van || deel.attributes.del) continue;
      const opmaak = leesTekens(deel.attributes);
      runs.push({
        text: deel.text.slice(van, tot),
        bold: opmaak.bold,
        italic: opmaak.italic,
        underline: !!opmaak.underline,
        fontFamily: opmaak.fontFamily ?? undefined,
        fontSizePt: opmaak.fontSize ?? undefined,
        color: opmaak.color ?? undefined,
      });
    }
    const align = einde.properties.alignment;
    alineas.push({
      runs,
      align:
        align === "both"
          ? "justify"
          : typeof align === "string"
            ? align
            : undefined,
    });
  }
  const kopie = tekstvakNaarKlembord(alineas);
  return kopie.tekst === tekst.replace(/\r\n/g, "\n") ? kopie.html : null;
}
