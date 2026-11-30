import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { herstelPresentatieSnapshots } from "./presentatieengine-compatibiliteit";
import { isPresentatieWoordWissen, vorigPresentatieWoord } from "./presentatie-woordwissen";
const bron = readFileSync(
  "node_modules/@betteroffice/pptx-react/dist/chunk-MCMFIO5A.js",
  "utf8",
);

describe("versiegebonden presentatie-snapshots", () => {
  it("past alleen de lokale tekstverversing aan en bewaart de workerterugval", () => {
    const uit = herstelPresentatieSnapshots(bron);
    expect(uit).toContain(
      "E?c.snapshot():openaecSnapshot(c,L$1.current,openaecEdit)",
    );
    expect(uit).toContain(
      "openaecEdit=E?null:openaecTekstBeurt(l,L$1.current,o,t.key)",
    );
    expect(uit).toContain("selection:Ys(F,openaecEdit)");
    expect(uit).toContain(
      "let $$1=useCallback((t,o=false,a=false,l,openaecEdit)=>",
    );
    expect(uit).toContain(
      "$$1(void 0,true,false,openaecEdit?.slideId,openaecEdit),o},Vs=",
    );
    expect(uit).toContain(
      "let we={openaecOwner:c,snapshot:v,version:c.version(),",
    );
  });
  it("weigert andere of dubbel aangepaste bron", () => {
    expect(() => herstelPresentatieSnapshots(bron + "\n")).toThrow(
      "presentatie-engine is gewijzigd",
    );
    expect(() =>
      herstelPresentatieSnapshots(herstelPresentatieSnapshots(bron)),
    ).toThrow("presentatie-engine is gewijzigd");
  });
  it("wist de bestaande selectie eenmaal, houdt invoerisolatie en gewone Backspace intact", () => {
    // Voer de echte, vastgepinde SDK-toetsdispatcher uit met alleen de handlegrens
    // geadapteerd. De browserproef toetst daarnaast de echte engine en PPTX-opslag.
    const uit = herstelPresentatieSnapshots(bron);
    const dispatcher = uit.slice(uit.indexOf("mo=(") + 3, uit.indexOf(",Zn=()=>"));
    const calls: number[][] = [];
    let text = "Een mooi woord";
    const handle = { story: () => text, deleteText: (_: string, start: number, end: number) => {
      calls.push([start, end]); text = text.slice(0, start) + text.slice(end);
    } };
    const readOnly = { current: false }, composing = { current: false };
    const key = new Function("k$2", "yt", "Me", "E", "Js", "Ys", "L$1", "openaecTekstBeurt", "openaecWoordToets", "openaecVorigWoord", "Tt", "Bl", "K$1", `return (${dispatcher});`)(
      { current: handle }, readOnly, composing, false, () => null, (s: unknown) => s, { current: null }, () => null,
      (t: KeyboardEvent) => isPresentatieWoordWissen(t, "Win32"), vorigPresentatieWoord,
      (s: string) => s, (_: string, n: number) => n - 1, (error: unknown) => { throw error; },
    );
    const selection = (anchor: number, focus = anchor) => ({ storyId: "title", shapeId: "shape", anchor, focus });
    const ctrl = { key: "Backspace", ctrlKey: true, altKey: false, metaKey: false };
    expect(key(ctrl, selection(14)).selection.focus).toBe(9);
    expect(text).toBe("Een mooi ");
    expect(calls).toEqual([[9, 14]]);
    text = "Een mooi woord"; calls.length = 0;
    key(ctrl, selection(12, 10));
    expect(calls).toEqual([[10, 12]]);
    calls.length = 0;
    key(ctrl, selection(0));
    expect(calls).toEqual([]);
    text = "Een mooi woord";
    key({ ...ctrl, ctrlKey: false }, selection(14));
    expect(calls).toEqual([[13, 14]]);
    expect(text).toBe("Een mooi woor");
    calls.length = 0; readOnly.current = true;
    expect(key(ctrl, selection(13)).handled).toBe(false);
    expect(calls).toEqual([]);
    readOnly.current = false; composing.current = true;
    expect(key(ctrl, selection(13)).handled).toBe(false);
    expect(calls).toEqual([]);
  });
});
