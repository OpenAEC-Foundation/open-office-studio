import { describe, expect, it } from "vitest";
import type { StyleDefinitions } from "@betteroffice/docx/types/document";
import { lettertypeVoorLint } from "./model";

const stijlen = {
  docDefaults: { rPr: { fontFamily: { asciiTheme: "minorHAnsi" } } },
  styles: [
    { styleId: "Normal", type: "paragraph", default: true, name: "Normal" },
    { styleId: "Heading1", type: "paragraph", basedOn: "Normal", name: "heading 1", rPr: { fontFamily: { asciiTheme: "majorHAnsi" } } },
  ],
} as unknown as StyleDefinitions;
const thema = { fontScheme: { majorFont: { latin: "Calibri Light" }, minorFont: { latin: "Cambria" } } } as never;
const cursor = (styleId: string | null, textFormatting = {}) => ({ hasSelection: false, styleId, textFormatting });

describe("lettertype in het lint", () => {
  it("neemt de waarde van de engine als die er is", () => {
    expect(lettertypeVoorLint("Arial", { selectie: cursor("Normal"), stijlen, thema })).toBe("Arial");
  });

  it("toont in een lege alinea het lettertype van de alineastijl", () => {
    expect(lettertypeVoorLint(undefined, { selectie: cursor("Normal"), stijlen, thema })).toBe("Cambria");
    expect(lettertypeVoorLint("", { selectie: cursor("Heading1"), stijlen, thema })).toBe("Calibri Light");
    expect(lettertypeVoorLint(undefined, { selectie: cursor(null), stijlen, thema })).toBe("Cambria");
  });

  it("geeft de opmaak op de cursor voorrang boven de stijl", () => {
    const selectie = cursor("Normal", { fontFamily: { ascii: "Georgia" } });
    expect(lettertypeVoorLint(undefined, { selectie, stijlen, thema })).toBe("Georgia");
  });

  it("laat het vak leeg bij een selectie met verschillende lettertypen", () => {
    const selectie = { hasSelection: true, styleId: "Normal", textFormatting: {} };
    expect(lettertypeVoorLint(undefined, { selectie, stijlen, thema })).toBe("");
  });

  it("toont direct na openen de standaard alineastijl", () => {
    expect(lettertypeVoorLint(undefined, { selectie: null, stijlen, thema })).toBe("Cambria");
  });
});
