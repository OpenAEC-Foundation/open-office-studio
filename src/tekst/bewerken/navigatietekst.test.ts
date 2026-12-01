import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const pad = "../../../node_modules/@betteroffice/docx-react/dist/";
const bron = readFileSync(new URL(pad + "openaec-navigatietekst.mjs", import.meta.url), "utf8");
type Sessie = {
  version?: () => unknown;
  storySegmentUnits?: (story: string, indices: number[]) => unknown;
  paragraphs: (story: string) => { text?: string | null }[];
};
const { leesBronAlinea: lees, navigatieTekst: nav } = new Function(
  bron.replace(/^export /gm, "") + "\nreturn {leesBronAlinea,navigatieTekst};",
)() as {
  leesBronAlinea: (s: Sessie, story: unknown, index: unknown, id: unknown, versie: unknown, lengte: unknown) => { ok: boolean; text?: string };
  navigatieTekst: (s: Sessie, story: string, index: number, id: string, lengte: number) => string;
};
const tekst = (text: string) => ({ kind: "text", text });
const slot = (paraId = "p") => ({ kind: "pilcrow", paraId });
function proef(delen: unknown[] = [tekst("abc"), slot()]) {
  const aanroepen: unknown[] = [];
  const s: Sessie = {
    version: () => "v1",
    storySegmentUnits: (story, indices) => { aanroepen.push([story, indices]); return [delen]; },
    paragraphs: () => { aanroepen.push("volledig"); return [{ text: "oude tekst" }]; },
  };
  return { s, aanroepen };
}

describe("navigatietekst uit één bewaakte bronunit", () => {
  it("sluit moduleprivaat aan op het vastgezette navigatiepad", () => {
    const sdk = readFileSync(new URL(pad + "index.mjs", import.meta.url), "utf8");
    expect(sdk.split('import { navigatieTekst as openaecNavigatieTekst } from "./openaec-navigatietekst.mjs";')).toHaveLength(2);
    expect(sdk.split("openaecNavigatieTekst(u,vn,Mn,Wt.paraId,Fn.length)")).toHaveLength(2);
    expect(sdk).not.toContain('u.paragraphs(vn)[Mn]?.text??""');
    expect(bron).not.toContain("globalThis");
  });

  const goed: [string, unknown[], number, string][] = [
    ["gewone tekst", [tekst("abc"), slot()], 3, "abc"],
    ["lege alinea", [slot()], 0, ""],
    ["UTF16 en combinatieteken", [tekst("A😀é"), slot()], 5, "A😀é"],
    ["tabelanker", [{ kind: "embed", embedKind: "table" }, tekst("abc"), slot()], 4, "abc"],
    ["control-break", [tekst("a"), { kind: "embed", embedKind: "break" }, tekst("b"), slot()], 3, "ab"],
    ["verwijderde revisietekst", [tekst("a"), { kind: "text", text: "o", attributes: { del: true } }, tekst("b"), slot()], 3, "aob"],
  ];
  it.each(goed)("behoudt %s zonder volledige alinealijst", (_naam, delen, lengte, verwacht) => {
    const p = proef(delen);
    expect(nav(p.s, "body", 0, "p", lengte)).toBe(verwacht);
    expect(p.aanroepen).toEqual([["body", [0]]]);
  });

  const onzeker: [string, (p: ReturnType<typeof proef>) => void][] = [
    ["verkeerde id", p => { p.s.storySegmentUnits = () => [[tekst("abc"), slot("ander")]]; }],
    ["interne alineagrens", p => { p.s.storySegmentUnits = () => [[slot(), tekst("abc"), slot()]]; }],
    ["ontbrekend slot", p => { p.s.storySegmentUnits = () => [[tekst("abc")]]; }],
    ["twee units", p => { p.s.storySegmentUnits = () => [[tekst("abc"), slot()], [slot()]]; }],
    ["lege lijst", p => { p.s.storySegmentUnits = () => []; }],
    ["lege unit", p => { p.s.storySegmentUnits = () => [[]]; }],
    ["ongeldig antwoord", p => { p.s.storySegmentUnits = () => null; }],
    ["onbekend segment", p => { p.s.storySegmentUnits = () => [[{ kind: "vreemd" }, slot()]]; }],
    ["onbekend embed", p => { p.s.storySegmentUnits = () => [[{ kind: "embed", embedKind: "image" }, tekst("ab"), slot()]]; }],
    ["ongeldige tekst", p => { p.s.storySegmentUnits = () => [[{ kind: "text", text: 4 }, slot()]]; }],
    ["te korte lengte", p => { p.s.storySegmentUnits = () => [[tekst("ab"), slot()]]; }],
    ["te lange lengte", p => { p.s.storySegmentUnits = () => [[tekst("abcd"), slot()]]; }],
    ["leesfout", p => { p.s.storySegmentUnits = () => { throw Error("leesfout"); }; }],
    ["ontbrekende capability", p => { delete p.s.storySegmentUnits; }],
    ["ontbrekende versie", p => { delete p.s.version; }],
    ["onbekende versie", p => { p.s.version = () => null; }],
    ["versiewissel", p => {
      let versie = "v1";
      p.s.version = () => versie;
      p.s.storySegmentUnits = () => { versie = "v2"; return [[tekst("abc"), slot()]]; };
    }],
  ];
  it.each(onzeker)("valt eenmaal volledig terug bij %s", (_naam, wijzig) => {
    const p = proef();
    wijzig(p);
    expect(nav(p.s, "body", 0, "p", 3)).toBe("oude tekst");
    expect(p.aanroepen.filter(a => a === "volledig")).toHaveLength(1);
  });

  it.each([
    ["oude versie", "body", 0, "p", "v0", 3],
    ["negatieve index", "body", -1, "p", "v1", 3],
    ["te grote index", "body", 4294967296, "p", "v1", 3],
    ["leeg verhaal", "", 0, "p", "v1", 3],
    ["lege id", "body", 0, "", "v1", 3],
    ["negatieve lengte", "body", 0, "p", "v1", -1],
    ["NaN-lengte", "body", 0, "p", "v1", NaN],
  ])("weigert %s vóór de unitlezing", (_naam, story, index, id, versie, lengte) => {
    const p = proef();
    expect(lees(p.s, story, index, id, versie, lengte).ok).toBe(false);
    expect(p.aanroepen).toHaveLength(0);
  });
  it("behoudt de oorspronkelijke foutidentiteit", () => {
    const p = proef(), fout = Error("bestaand");
    delete p.s.storySegmentUnits;
    p.s.paragraphs = () => { throw fout; };
    try { nav(p.s, "body", 0, "p", 3); expect.unreachable(); }
    catch (gevangen) { expect(gevangen).toBe(fout); }
  });
  it("behoudt de lege tekst bij een ontbrekende oude rij", () => {
    const p = proef();
    delete p.s.storySegmentUnits;
    p.s.paragraphs = () => [];
    expect(nav(p.s, "body", 0, "p", 3)).toBe("");
  });
});
