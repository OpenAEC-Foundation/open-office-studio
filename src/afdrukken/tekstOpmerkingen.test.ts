import { afterEach, describe, expect, it, vi } from "vitest";
import { opmerkingAnnotaties, opmerkingPaginas } from "./tekstOpmerkingen";

const alinea = (tekst: string) => [
  { type: "paragraph", content: [{ type: "run", content: [{ type: "text", text: tekst }] }] },
];

afterEach(() => vi.unstubAllGlobals());

describe("opmerkingen bij PDF-export van tekst", () => {
  it("nummert opmerkingen en zet antwoorden onder hun opmerking", () => {
    const blokken = opmerkingAnnotaties([
      { id: 1, author: "Anna", content: alinea("Eerste") },
      { id: 2, author: "Bram", content: alinea("Tweede"), done: true },
      { id: 3, author: "Cas", content: alinea("Antwoord"), parentId: 1 },
    ]);
    expect(blokken.map((b) => b.cel)).toEqual(["1. Anna", "2. Bram"]);
    expect(blokken[0].regels.map((r) => r.tekst)).toEqual(["Eerste", "Cas", "Antwoord"]);
    expect(blokken[0].regels[1].vet).toBe(true);
    // Opgelost: een vette regel vóór de tekst.
    expect(blokken[1].regels).toHaveLength(2);
    expect(blokken[1].regels[0].vet).toBe(true);
    expect(blokken[1].regels[1].tekst).toBe("Tweede");
  });

  it("zet een geldige datum achter de auteur en slaat een ongeldige over", () => {
    const [met, zonder] = opmerkingAnnotaties([
      { id: 1, author: "Anna", date: "2026-03-04T10:00:00Z", content: alinea("a") },
      { id: 2, author: "Anna", date: "geen datum", content: alinea("b") },
    ]);
    expect(met.cel).toMatch(/^1\. Anna · .*2026/);
    expect(zonder.cel).toBe("2. Anna");
  });

  it("maakt geen pagina's zonder opmerkingen en volgt anders het papier van het document", () => {
    // Alleen meten is nodig om de regels af te breken.
    const ctx = { measureText: (t: string) => ({ width: [...t].length * 5 }) };
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => ctx }) });
    expect(opmerkingPaginas("Rapport", [])).toEqual([]);
    const [pagina] = opmerkingPaginas("Rapport", [{ id: 1, author: "Anna", content: alinea("a") }], {
      breedte: 792,
      hoogte: 612,
    });
    expect(Math.round(pagina.breedte)).toBe(792);
    expect(Math.round(pagina.hoogte)).toBe(612);
  });
});
