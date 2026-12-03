import { describe, expect, it } from "vitest";
import { MAX_SDT_DIEPTE, sdtDiepte } from "./pakketcontrole";

const xml = (s: string) => new TextEncoder().encode(s);
const genest = (n: number) =>
  "<w:body>" + "<w:sdt><w:sdtPr/><w:sdtContent>".repeat(n) + "<w:p/>" + "</w:sdtContent></w:sdt>".repeat(n) + "</w:body>";

describe("nestdiepte van inhoudsbesturingselementen", () => {
  it("telt alleen w:sdt zelf, niet sdtPr of sdtContent", () => {
    expect(sdtDiepte(xml("<w:body><w:p/></w:body>"))).toBe(0);
    expect(sdtDiepte(xml(genest(1)))).toBe(1);
    expect(sdtDiepte(xml(genest(27)))).toBe(27);
  });

  it("telt elementen naast elkaar niet op", () => {
    expect(sdtDiepte(xml(genest(2) + genest(3) + genest(1)))).toBe(3);
  });

  it("houdt de grens onder de diepte waarbij de kern vastloopt", () => {
    expect(MAX_SDT_DIEPTE).toBeLessThan(40);
    expect(sdtDiepte(xml(genest(40)))).toBeGreaterThan(MAX_SDT_DIEPTE);
  });
});
