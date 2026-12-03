import { describe, expect, it } from "vitest";
import { notitieTekst, type NotitieDocument } from "../presentatie/notitiesModel";
import {
  metNotities,
  vervangInNotitie,
  volgendeIndex,
  zoekInNotities,
  type Treffer,
} from "./presentatie-zoeken";

const notities = [
  { dia: 1, id: "n1", tekst: "Planning toelichten\nplanningen niet" },
  { dia: 3, id: "n3", tekst: "Geen PLANNING." },
];

const doc = (...alineas: { text: string; field?: boolean }[][]): NotitieDocument => ({
  paragraphs: alineas.map((runs, i) => ({
    id: `p${i}`,
    align: "left",
    list: "none",
    runs: runs.map((r, j) => ({ id: `r${i}-${j}`, style: {}, ...r })),
  })),
});

describe("zoeken in de sprekernotities", () => {
  it("vindt treffers per dia, gemarkeerd als notitie", () => {
    const treffers = zoekInNotities(notities, "planning", false);
    expect(treffers.map((t) => [t.dia, t.slideId, t.start, t.tekst, t.notitie])).toEqual([
      [1, "n1", 0, "Planning", true],
      [1, "n1", 20, "planning", true],
      [3, "n3", 5, "PLANNING", true],
    ]);
    expect(zoekInNotities(notities, "", false)).toEqual([]);
  });

  it("let op hoofdletters en hele woorden", () => {
    expect(zoekInNotities(notities, "planning", true).map((t) => t.start)).toEqual([20]);
    expect(zoekInNotities(notities, "planning", false, true).map((t) => [t.dia, t.start])).toEqual([
      [1, 0],
      [3, 5],
    ]);
    // Een punt in de zoektekst is letterlijk.
    expect(zoekInNotities(notities, "PLANNING.", true)).toHaveLength(1);
    expect(zoekInNotities(notities, "P.ANNING", false)).toEqual([]);
  });

  it("zet notitietreffers per dia achter de treffers op de dia", () => {
    const opDia: Treffer[] = [
      { dia: 1, slideId: "s1", shapeId: "t", storyId: "a", start: 4, end: 12, tekst: "planning" },
      { dia: 2, slideId: "s2", shapeId: "t", storyId: "b", start: 0, end: 8, tekst: "Planning" },
    ];
    const alle = metNotities(opDia, zoekInNotities(notities, "planning", false));
    expect(alle.map((t) => `${t.dia}${t.notitie ? "n" : "d"}${t.start}`)).toEqual(["1d4", "1n0", "1n20", "2d0", "3n5"]);
    // Volgende vanaf de laatste treffer op dia 1 is de eerste in de notities van dia 1.
    expect(volgendeIndex(alle, alle[0], false)).toBe(1);
    expect(volgendeIndex(alle, alle[2], false)).toBe(3);
  });

  it("vervangt alle treffers in één notitie en behoudt de alinea's", () => {
    const bron = doc([{ text: "Planning toelichten" }], [{ text: "de planning, " }, { text: "planning" }]);
    const treffers = zoekInNotities([{ dia: 1, id: "n1", tekst: notitieTekst(bron) }], "planning", false);
    const { doc: nieuw, aantal } = vervangInNotitie(bron, treffers, "agenda");
    expect(aantal).toBe(3);
    expect(notitieTekst(nieuw)).toBe("agenda toelichten\nde agenda, agenda");
    expect(notitieTekst(bron)).toBe("Planning toelichten\nde planning, planning");
  });

  it("slaat een treffer in een veld of een verouderde treffer over", () => {
    const bron = doc([{ text: "dia 12", field: true }, { text: " van 12" }]);
    const treffers = zoekInNotities([{ dia: 1, id: "n1", tekst: notitieTekst(bron) }], "12", true);
    const uit = vervangInNotitie(bron, treffers, "13");
    expect(uit.aantal).toBe(1);
    expect(notitieTekst(uit.doc)).toBe("dia 12 van 13");
    expect(vervangInNotitie(bron, [{ ...treffers[1], tekst: "99" }], "13")).toEqual({ doc: bron, aantal: 0 });
  });
});
