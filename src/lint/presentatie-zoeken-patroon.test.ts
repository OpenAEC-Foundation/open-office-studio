import { describe, expect, it } from "vitest";
import { maakPatroon, patroonTreffers, vervang, ZoekFout, zoekTreffers, type ZoekApi } from "./presentatie-zoeken";

function nepApi(verhalen: { slideId: string; shapeId: string; storyId: string; text: string }[]) {
  const bewerkingen: { steps: { text: string; target: { start: number; end: number } }[] }[] = [];
  const api: ZoekApi = {
    readContent: async () => ({
      ok: true as const,
      version: "v1",
      slides: [
        { id: "s1", sourcePartPath: null, layoutPartPath: null, name: null, shapes: [] },
        { id: "s2", sourcePartPath: null, layoutPartPath: null, name: null, shapes: [] },
      ],
      stories: verhalen.map((v) => ({ ...v, paragraphs: [] })),
    }),
    findText: async () => {
      throw new Error("zoeken met een patroon vraagt de engine niet om treffers");
    },
    applyEdits: async (verzoek) => {
      bewerkingen.push(verzoek as never);
      return { ok: true } as never;
    },
  };
  return { api, bewerkingen };
}

const verhalen = [
  { slideId: "s2", shapeId: "t", storyId: "b", text: "Fase 12 en fase 3" },
  { slideId: "s1", shapeId: "t", storyId: "a", text: "Start: fase 1, subfase 20" },
];

describe("zoeken met een reguliere expressie in Presentatie", () => {
  it("vindt treffers in de volgorde van de dia's", async () => {
    const { treffers } = await zoekTreffers(nepApi(verhalen).api, "fase (\\d+)", false, false, 3, true);
    expect(treffers.map((t) => `${t.dia}:${t.tekst}@${t.start}`)).toEqual(["1:fase 1@7", "1:fase 20@18", "2:Fase 12@0", "2:fase 3@11"]);
  });

  it("let op hoofdletters en op hele woorden als dat gevraagd is", async () => {
    const api = nepApi(verhalen).api;
    expect((await zoekTreffers(api, "fase \\d+", true, false, 3, true)).treffers).toHaveLength(3);
    expect((await zoekTreffers(api, "fase \\d+", false, true, 3, true)).treffers.map((t) => t.tekst)).toEqual(["fase 1", "Fase 12", "fase 3"]);
  });

  it("vult groepen in de vervangtekst in", async () => {
    const { api, bewerkingen } = nepApi(verhalen);
    const uitkomst = await zoekTreffers(api, "fase (\\d+)", false, false, 3, true);
    expect(await vervang(api, uitkomst, uitkomst.treffers, "stap $1")).toBe(4);
    expect(bewerkingen[0].steps.map((s) => s.text)).toEqual(["stap 1", "stap 20", "stap 12", "stap 3"]);
  });

  it("meldt een ongeldig patroon en slaat lege treffers over", async () => {
    expect(() => maakPatroon("(", false)).toThrow(ZoekFout);
    await expect(zoekTreffers(nepApi(verhalen).api, "[", false, false, 3, true)).rejects.toBeInstanceOf(ZoekFout);
    expect(patroonTreffers("abc", /x*/gu)).toEqual([]);
  });
});
