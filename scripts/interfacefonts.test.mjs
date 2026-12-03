import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { interfacefonts } from "./interfacefonts";

describe("lettertypen van de desktopinterface", () => {
  for (const familie of ["inter", "space-grotesk"]) {
    it(`behoudt alle WOFF2-bronnen en tekenbereiken van ${familie}`, () => {
      const pad = `node_modules/@fontsource/${familie}/600.css`;
      const css = readFileSync(pad, "utf8");
      const resultaat = interfacefonts().transform(css, pad);
      expect(css).toContain("format('woff')");
      expect(resultaat).not.toContain("format('woff')");
      for (const patroon of [/url\([^)]+\.woff2\)/g, /unicode-range:[^;]+;/g])
        expect(resultaat.match(patroon)).toEqual(css.match(patroon));
      const enkel = "src: url(./files/ander.woff) format('woff');";
      expect(interfacefonts().transform(enkel, pad)).toBe(enkel);
    });
  }
});
