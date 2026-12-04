import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import type { WorkbookHandle } from "@betteroffice/xlsx";
import type { XlsxEditorApi } from "@betteroffice/xlsx-react";
import { filterTreffers, vervangTekst, zoekPatroon } from "./rekenblad-logica";
import { allesVervangen, Melding, zoekInCellen, ZOEK_CELGRENS } from "./rekenblad-opdrachten";

const lijst = [
  { sheet: 0, text: "Totaal" },
  { sheet: 0, text: "Subtotaal" },
  { sheet: 1, text: "totaal " },
  { sheet: 1, text: "Totaal 2026" },
];

describe("zoekopties in het rekenblad", () => {
  it("laat de lijst zonder opties ongemoeid", () => {
    expect(filterTreffers(lijst, "totaal", false, undefined, 0)).toHaveLength(4);
    expect(filterTreffers(lijst, "totaal", false, {}, 0)).toHaveLength(4);
  });

  it("beperkt tot het actieve blad", () => {
    expect(filterTreffers(lijst, "totaal", false, { ditBlad: true }, 1).map((t) => t.text)).toEqual(["totaal ", "Totaal 2026"]);
  });

  it("houdt alleen cellen met precies de zoektekst over", () => {
    expect(filterTreffers(lijst, "totaal", false, { heleCel: true }, 0).map((t) => t.sheet)).toEqual([0, 1]);
    expect(filterTreffers(lijst, "Totaal", true, { heleCel: true }, 0).map((t) => t.sheet)).toEqual([0]);
  });

  it("combineert beide opties", () => {
    expect(filterTreffers(lijst, "totaal", false, { heleCel: true, ditBlad: true }, 1)).toEqual([{ sheet: 1, text: "totaal " }]);
  });
});

describe("zoeken in formules en met een reguliere expressie", () => {
  let xlsx: typeof import("@betteroffice/xlsx");
  beforeAll(async () => {
    xlsx = await import("@betteroffice/xlsx");
    await xlsx.initWasm(readFileSync("node_modules/@betteroffice/xlsx/dist/generated/xlsx_wasm_bg.wasm"));
  });

  function maakApi(handle: WorkbookHandle) {
    return {
      handle,
      version: async () => handle.version(),
      applyEdits: async (r: Parameters<WorkbookHandle["applyEdits"]>[0]) => handle.applyEdits(r),
    } as unknown as XlsxEditorApi;
  }
  function werkmap() {
    const h = xlsx.openWorkbook(new Uint8Array(readFileSync("public/templates/nieuw.xlsx")));
    h.editCell(0, 0, 0, "10");
    h.editCell(0, 1, 0, "=A1*2");
    h.editCell(0, 2, 0, "post 2026-A");
    h.editCell(0, 3, 0, "post 2027-B");
    return h;
  }
  const invoer = (h: WorkbookHandle, a1: string) => h.rangeCells(0, a1).map((r) => r[0].input);

  it("bouwt het patroon en vervangt met groepen", () => {
    expect(zoekPatroon("a.b", false).test("AXB")).toBe(false);
    expect(zoekPatroon("a.b", false, { regex: true }).test("AXB")).toBe(true);
    expect(zoekPatroon("\\d+", true, { regex: true, heleCel: true }).test("12a")).toBe(false);
    expect(() => zoekPatroon("(", false, { regex: true })).toThrow(SyntaxError);
    expect(vervangTekst("post 2026-A", "(\\d{4})-(\\w)", "$2/$1", false, true)).toBe("post A/2026");
    expect(vervangTekst("a.b", ".", "$&", false)).toBe("a$&b");
  });

  it("zoekt in de formuletekst in plaats van de weergave", () => {
    const h = werkmap();
    const api = maakApi(h);
    expect(zoekInCellen(api, "a1", false, { inFormules: true }).map((t) => t.a1)).toEqual(["A2"]);
    // De weergave van A2 is 20; dat staat niet in de formuletekst.
    expect(zoekInCellen(api, "20", false, { inFormules: true }).map((t) => t.a1)).toEqual(["A3", "A4"]);
    expect(zoekInCellen(api, "^20$", false, { regex: true }).map((t) => t.a1)).toEqual(["A2"]);
    h.dispose();
  });

  it("vervangt met een reguliere expressie en ook in formules", async () => {
    const h = werkmap();
    const api = maakApi(h);
    expect(await allesVervangen(api, "(\\d{4})-(\\w)", "$2 $1", false, { regex: true })).toEqual({ vervangen: 2, overgeslagen: 0 });
    expect(invoer(h, "A3:A4")).toEqual(["post A 2026", "post B 2027"]);
    expect(await allesVervangen(api, "A1", "A1+1", false, { inFormules: true })).toEqual({ vervangen: 1, overgeslagen: 0 });
    expect(invoer(h, "A2:A2")).toEqual(["=A1+1*2"]);
    h.dispose();
  });

  it("vindt met hele woorden alleen losse woorden, ook naast leestekens en accenten (#29)", () => {
    const heel = (zoek: string, tekst: string, opties = {}) =>
      zoekPatroon(zoek, false, { heleWoorden: true, ...opties }).test(tekst);
    expect(heel("post", "Post 2026")).toBe(true);
    expect(heel("post", "(post)")).toBe(true);
    expect(heel("post", "postbus")).toBe(false);
    expect(heel("post", "pakketpost")).toBe(false);
    expect(heel("post", "post_1")).toBe(false);
    expect(heel("post", "post2")).toBe(false);
    // Een letter met accent hoort bij het woord.
    expect(heel("caf", "café")).toBe(false);
    expect(heel("café", "het café.")).toBe(true);
    // Tekens van de zoektekst blijven letterlijk; met een expressie gelden de grenzen om het geheel.
    expect(heel("1.5", "1x5")).toBe(false);
    expect(heel("a|b", "ab", { regex: true })).toBe(false);
    expect(heel("a|b", "a b", { regex: true })).toBe(true);
    expect(heel("post", "post bus", { heleCel: true })).toBe(false);
    expect(() => zoekPatroon(")(", false, { regex: true, heleWoorden: true })).toThrow(SyntaxError);
    expect(vervangTekst("post en postbus", "post", "brief", false, false, true)).toBe("brief en postbus");
    expect(vervangTekst("postbus", "post", "brief", false, false, true)).toBeNull();
  });

  it("zoekt en vervangt hele woorden in het rekenblad (#29)", async () => {
    const h = werkmap();
    h.editCell(0, 4, 0, "postbus 12");
    const api = maakApi(h);
    expect(zoekInCellen(api, "post", false, { heleWoorden: true }).map((t) => t.a1)).toEqual(["A3", "A4"]);
    expect(await allesVervangen(api, "post", "brief", false, { heleWoorden: true })).toEqual({ vervangen: 2, overgeslagen: 0 });
    expect(invoer(h, "A3:A5")).toEqual(["brief 2026-A", "brief 2027-B", "postbus 12"]);
    h.dispose();
  });

  it("meldt een ongeldige expressie en een te groot bereik", () => {
    const h = werkmap();
    const api = maakApi(h);
    expect(() => zoekInCellen(api, "(", false, { regex: true })).toThrow(Melding);
    h.editCell(0, ZOEK_CELGRENS, 0, "x");
    expect(() => zoekInCellen(api, "x", false, { inFormules: true })).toThrow(Melding);
    h.dispose();
  });
});
