import { afterEach, describe, expect, it, vi } from "vitest";
import { useSneltoetsen, type Sneltoets } from "./sneltoetsen";

const h = vi.hoisted(() => ({
  ref: null as { current: unknown } | null,
  effecten: [] as (() => void | (() => void))[],
  zichtbaar: true,
}));
vi.mock("react", () => ({
  useRef: (waarde: unknown) => h.ref ??= { current: waarde },
  useEffect: (fn: () => void | (() => void)) => h.effecten.push(fn),
}));
vi.mock("./editorApi", () => ({ useEditorZichtbaar: () => h.zichtbaar }));
vi.mock("./sneltoetsenlijst", () => ({ registreerSneltoetsen: () => () => {} }));
afterEach(() => vi.unstubAllGlobals());

/** Voert de echte hook en zijn vensterluisteraar uit, met zichtbare focusgrenzen. */
function proef() {
  h.ref = null; h.effecten = []; h.zichtbaar = true;
  class Doel {
    dialoog = false;
    closest() { return this.dialoog ? this : null; }
  }
  const body = new Doel(), invoer = new Doel(), ander = new Doel();
  let actief: Doel = invoer, luisteraar: ((e: KeyboardEvent) => void) | null = null;
  const actiefLezen = vi.fn(() => actief);
  vi.stubGlobal("Element", Doel);
  vi.stubGlobal("document", { body, get activeElement() { return actiefLezen(); } });
  const los = vi.fn();
  vi.stubGlobal("window", {
    addEventListener: (_: string, fn: (e: KeyboardEvent) => void) => { luisteraar = fn; },
    removeEventListener: (_: string, fn: (e: KeyboardEvent) => void) => { expect(fn).toBe(luisteraar); luisteraar = null; los(); },
  });
  const uitvoeren = vi.fn(), beschikbaar = vi.fn(() => true);
  const bevat = vi.fn((el: Doel) => el === invoer);
  const vlak = vi.fn(() => ({ contains: bevat }) as unknown as HTMLElement);
  let lijst: Sneltoets[] = [{ toets: "F5", uitvoeren, beschikbaar }];
  const toon = () => useSneltoetsen(vlak, lijst, "tekst");
  toon();
  const opruimen = h.effecten.map(fn => fn());
  const druk = (key = "F5", extra: Partial<KeyboardEvent> = {}) => {
    const e = { key, code: key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false,
      defaultPrevented: false, repeat: false, target: actief, preventDefault: vi.fn(), stopPropagation: vi.fn(), ...extra };
    luisteraar?.(e as unknown as KeyboardEvent);
    return e;
  };
  return { druk, uitvoeren, beschikbaar, vlak, bevat, actiefLezen, invoer, ander, body, los,
    focus: (el: Doel) => { actief = el; },
    vernieuw: (nieuw: Sneltoets[], zichtbaar = true) => { lijst = nieuw; h.zichtbaar = zichtbaar; toon(); },
    stop: () => opruimen.forEach(fn => fn?.()),
  };
}

describe("focusafbakening van eigen sneltoetsen", () => {
  it("leest geen documentfocus of editorvlak voor gewone invoer en selectie", () => {
    const p = proef();
    for (const [key, code] of [["a", "KeyA"], ["ArrowLeft", "ArrowLeft"], ["Shift", "ShiftLeft"], [" ", "Space"]]) p.druk(key, { code });
    expect(p.actiefLezen).not.toHaveBeenCalled();
    expect(p.vlak).not.toHaveBeenCalled();
    expect(p.uitvoeren).not.toHaveBeenCalled();
    p.stop();
  });
  it("voert een passende sneltoets uitsluitend binnen het editorvlak uit", () => {
    const p = proef(), e = p.druk();
    expect(p.vlak).toHaveBeenCalledOnce(); expect(p.beschikbaar).toHaveBeenCalledOnce();
    expect(p.uitvoeren).toHaveBeenCalledOnce(); expect(e.preventDefault).toHaveBeenCalledOnce();
    expect(e.stopPropagation).toHaveBeenCalledOnce(); p.stop();
  });
  it("laat een dialoog of bestandsmenu met rust", () => {
    const p = proef(); p.invoer.dialoog = true;
    const e = p.druk();
    expect(p.vlak).not.toHaveBeenCalled(); expect(p.beschikbaar).not.toHaveBeenCalled();
    expect(e.preventDefault).not.toHaveBeenCalled(); expect(p.uitvoeren).not.toHaveBeenCalled(); p.stop();
  });
  it("weigert focus buiten de editor, maar behoudt de bestaande body-terugval", () => {
    const p = proef(); p.focus(p.ander); p.druk(); expect(p.uitvoeren).not.toHaveBeenCalled();
    p.focus(p.body); p.druk(); expect(p.uitvoeren).toHaveBeenCalledOnce(); p.stop();
  });
  it("behoudt de beschikbaarheidscontrole en de actuele opdrachtenlijst", () => {
    const p = proef(); p.beschikbaar.mockReturnValue(false); const e = p.druk();
    expect(e.preventDefault).not.toHaveBeenCalled(); expect(p.uitvoeren).not.toHaveBeenCalled();
    const nieuw = vi.fn(); p.vernieuw([{ toets: "F6", uitvoeren: nieuw }]);
    p.vlak.mockClear(); p.druk(); expect(p.vlak).not.toHaveBeenCalled(); p.druk("F6"); expect(nieuw).toHaveBeenCalledOnce(); p.stop();
  });
  it("negeert verborgen, herhaalde en al verwerkte toetsen en ruimt de luisteraar op", () => {
    const p = proef(); p.druk("F5", { repeat: true }); p.druk("F5", { defaultPrevented: true });
    p.vernieuw([{ toets: "F5", uitvoeren: p.uitvoeren }], false); p.druk();
    expect(p.vlak).not.toHaveBeenCalled(); expect(p.uitvoeren).not.toHaveBeenCalled();
    p.stop(); expect(p.los).toHaveBeenCalledOnce(); p.druk(); expect(p.uitvoeren).not.toHaveBeenCalled();
  });
});
