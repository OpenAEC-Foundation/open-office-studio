import { afterEach, describe, expect, it, vi } from "vitest";
import { vasteSneltoetsen } from "../lint/sneltoetsenlijst";
import { diaTekstInvoer, plakTekst, schoneTekst } from "./plakkenTekst";

function veld(over: { tagName?: string; testid?: string; pointerEvents?: string; inPresentatie?: boolean } = {}) {
  return {
    tagName: over.tagName ?? "TEXTAREA",
    dataset: over.testid ? { testid: over.testid } : {},
    style: { pointerEvents: over.pointerEvents ?? "none" },
    closest: (selector: string) =>
      selector === ".office-presentatie" && over.inPresentatie !== false ? {} : null,
  } as unknown as HTMLElement;
}

describe("plakken als alleen tekst in een dia (#20)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("herkent alleen de tekstinvoer van de dia", () => {
    const invoer = veld();
    expect(diaTekstInvoer(invoer)).toBe(invoer);
    expect(diaTekstInvoer(null)).toBeNull();
    expect(diaTekstInvoer(veld({ tagName: "INPUT" }))).toBeNull();
    expect(diaTekstInvoer(veld({ testid: "pptx-notes-textarea" }))).toBeNull();
    expect(diaTekstInvoer(veld({ pointerEvents: "" }))).toBeNull();
    expect(diaTekstInvoer(veld({ inPresentatie: false }))).toBeNull();
  });

  it("maakt regeleinden gelijk en haalt NUL-tekens weg", () => {
    expect(schoneTekst("a\r\nb\rc\nd\u0000")).toBe("a\nb\nc\nd");
  });

  it("biedt alleen text/plain aan als plakgebeurtenis", () => {
    class Overdracht {
      waarden = new Map<string, string>();
      setData(soort: string, tekst: string) {
        this.waarden.set(soort, tekst);
      }
    }
    class Gebeurtenis {
      constructor(
        public type: string,
        public init: { clipboardData: Overdracht; bubbles: boolean; cancelable: boolean },
      ) {}
    }
    vi.stubGlobal("DataTransfer", Overdracht);
    vi.stubGlobal("ClipboardEvent", Gebeurtenis);
    const verstuurd: Gebeurtenis[] = [];
    const invoer = { dispatchEvent: (e: Gebeurtenis) => verstuurd.push(e) > 0 } as unknown as EventTarget;

    expect(plakTekst(invoer, "")).toBe(false);
    expect(verstuurd).toHaveLength(0);
    expect(plakTekst(invoer, "kop\r\nregel")).toBe(true);
    expect(verstuurd).toHaveLength(1);
    expect(verstuurd[0].type).toBe("paste");
    expect(verstuurd[0].init.bubbles).toBe(true);
    expect([...verstuurd[0].init.clipboardData.waarden]).toEqual([["text/plain", "kop\nregel"]]);
  });

  it("staat in het sneltoetsenoverzicht van de presentatie", () => {
    expect(
      vasteSneltoetsen.some(
        (s) => s.module === "presentatie" && s.toets === "Ctrl+Shift+V" && s.id === "pasteTextOnly",
      ),
    ).toBe(true);
  });
});
