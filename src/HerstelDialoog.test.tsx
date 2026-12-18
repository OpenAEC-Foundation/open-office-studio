import { afterEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { HerstelDialoog } from "./HerstelDialoog";
import type { HerstelItem } from "./herstel";
import i18next, { huidigeTaal, zetTaal } from "./i18n/config";
import { INTERFACETALEN } from "./i18n/talen";

const tekst = (waarde: string) =>
  renderToStaticMarkup(<span>{waarde}</span>).replace(/^<span>|<\/span>$/g, "");

const oorspronkelijkeTaal = huidigeTaal();
afterEach(() => zetTaal(oorspronkelijkeTaal));

const items: HerstelItem[] = ["Plan & budget.docx", "Overzicht.xlsx"].map(
  (naam, index) => ({
    naam,
    soort: index === 0 ? "docx" : "xlsx",
    exportFormaat: "",
    datum: 1700000000000,
    sessie: "proef",
    sleutel: String(index),
    grootte: 100,
  }),
);

it.each(INTERFACETALEN)(
  "noemt bij elke herstelactie het juiste bestand (%s, #24)",
  async (taal) => {
    await zetTaal(taal);
    const html = renderToStaticMarkup(
      <HerstelDialoog
        items={items}
        bezig={false}
        herstel={vi.fn()}
        gooiWeg={vi.fn()}
        later={vi.fn()}
      />,
    );
    const rijen = [...html.matchAll(/<li>(.*?)<\/li>/gs)];
    expect(rijen).toHaveLength(items.length);
    for (const [index, { naam }] of items.entries()) {
      const knoppen = [
        ...rijen[index][1].matchAll(/<button([^>]*)>(.*?)<\/button>/gs),
      ];
      expect(knoppen).toHaveLength(3);
      const herstellen = i18next.t("backstage:recovery.restore");
      const opslaan = i18next.t("backstage:recovery.saveAs");
      const weggooien = i18next.t("backstage:recovery.discard");
      const namen = [
        `${herstellen} ${naam}`,
        `${opslaan} ${naam}`,
        i18next.t("backstage:recovery.discardLabel", { name: naam }),
      ];
      for (const [i, zichtbaar] of [herstellen, opslaan, weggooien].entries()) {
        expect(knoppen[i][2]).toBe(tekst(zichtbaar));
        expect(knoppen[i][1]).toContain(`aria-label="${tekst(namen[i])}"`);
      }
    }
  },
);
