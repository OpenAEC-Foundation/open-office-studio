import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { herstelPresentatieSnapshots } from "./presentatieengine-compatibiliteit";
import { isPresentatieWoordWissen, vorigPresentatieWoord } from "./presentatie-woordwissen";
const bron = readFileSync(
  "node_modules/@betteroffice/pptx-react/dist/chunk-MCMFIO5A.js",
  "utf8",
);

describe("versiegebonden presentatie-snapshots", () => {
  afterEach(() => vi.unstubAllGlobals());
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
  it("behoudt de echte dispatchercontracten met de native Linux WebKit-grens", () => {
    vi.stubGlobal("window", { __TAURI_INTERNALS__: {} });
    vi.stubGlobal("navigator", { platform: "Linux x86_64", userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 Version/60.5 Safari/605.1.15" });
    const uit = herstelPresentatieSnapshots(bron);
    const dispatcher = uit.slice(uit.indexOf("mo=(") + 3, uit.indexOf(",Zn=()=>"));
    const calls: number[][] = [];
    let text = "";
    const handle = { story: () => text, deleteText: (_: string, start: number, end: number) => {
      calls.push([start, end]); text = text.slice(0, start) + text.slice(end);
    } };
    const readOnly = { current: false }, composing = { current: false };
    const key = new Function("k$2", "yt", "Me", "E", "Js", "Ys", "L$1", "openaecTekstBeurt", "openaecWoordToets", "openaecVorigWoord", "Tt", "Bl", "K$1", `return (${dispatcher});`)(
      { current: handle }, readOnly, composing, false, () => null, (s: unknown) => s, { current: null }, () => null,
      isPresentatieWoordWissen, vorigPresentatieWoord,
      (s: string) => s, (_: string, n: number) => n - 1, (error: unknown) => { throw error; },
    );
    const selection = (anchor: number, focus = anchor) => ({ storyId: "title", shapeId: "shape", anchor, focus });
    const ctrl = { key: "Backspace", ctrlKey: true, altKey: false, metaKey: false };
    for (const [voor, positie, begin, na] of [
      ["woord!!!", 8, 0, ""],
      ["Hoi 👩‍👩‍👧‍👦", 15, 0, ""],
      ["Een mooi woord", 12, 9, "Een mooi rd"],
      ["cafe\u0301", 5, 0, ""],
    ] as const) {
      text = voor; calls.length = 0;
      expect(key(ctrl, selection(positie)).selection.focus).toBe(begin);
      expect(text).toBe(na); expect(calls).toEqual([[begin, positie]]);
    }
    for (const [anchor, focus] of [[12, 14], [14, 12]]) {
      text = "Een mooi woord"; calls.length = 0;
      expect(key(ctrl, selection(anchor, focus)).selection.focus).toBe(12);
      expect(text).toBe("Een mooi woo"); expect(calls).toEqual([[12, 14]]);
    }
    calls.length = 0; key(ctrl, selection(0)); expect(calls).toEqual([]);
    for (const event of [{ ...ctrl, ctrlKey: false }, { ...ctrl, altKey: true }]) {
      text = "woord!!!"; calls.length = 0; key(event, selection(8));
      expect(text).toBe("woord!!"); expect(calls).toEqual([[7, 8]]);
    }
    for (const flag of [readOnly, composing]) {
      text = "woord!!!"; calls.length = 0; flag.current = true;
      expect(key(ctrl, selection(8)).handled).toBe(false); expect(text).toBe("woord!!!"); expect(calls).toEqual([]);
      flag.current = false;
    }
  });
});
