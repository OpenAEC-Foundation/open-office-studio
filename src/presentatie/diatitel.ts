import type { SlideSnapshot } from "@betteroffice/pptx";

/** Gebruik de titelplaatshouder voordat we terugvallen op de eerste tekst. */
export function diaTitel(dia: SlideSnapshot | undefined): string {
  const vormen = dia?.shapes ?? [];
  const isTitel = (vorm: (typeof vormen)[number]) => {
    const type = (vorm.placeholder as { placeholderType?: unknown } | null)?.placeholderType;
    return type === "title" || type === "ctrTitle";
  };
  const eersteTekst = (lijst: typeof vormen) => {
    for (const vorm of lijst)
      for (const verhaal of vorm.textStories)
        for (const alinea of verhaal.paragraphs) {
          const tekst = alinea.runs.map((r) => r.text).join("").trim();
          if (tekst) return tekst;
        }
    return "";
  };
  return (dia?.title?.trim() || eersteTekst(vormen.filter(isTitel)) || eersteTekst(vormen)).slice(0, 80);
}
