import { describe, expect, it } from "vitest";
import { alsRasterbeeld, pngNaam, svgLengte, svgMaat } from "./svgNaarPng";

describe("SVG neerzetten als PNG (#17)", () => {
  it("rekent lengtes om naar pixels", () => {
    expect(svgLengte("120")).toBe(120);
    expect(svgLengte(" 64px ")).toBe(64);
    expect(svgLengte("1in")).toBe(96);
    expect(svgLengte("72pt")).toBe(96);
    expect(svgLengte("25.4mm")).toBeCloseTo(96);
    expect(svgLengte("100%")).toBeNull();
    expect(svgLengte("0")).toBeNull();
    expect(svgLengte(null)).toBeNull();
  });

  it("neemt de maat uit breedte en hoogte, anders uit de viewBox", () => {
    expect(svgMaat('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"/>')).toEqual({ breedte: 200, hoogte: 100 });
    expect(svgMaat("<svg viewBox='0 0 40 30'></svg>")).toEqual({ breedte: 40, hoogte: 30 });
    expect(svgMaat('<svg width="80" viewBox="0 0 40 30"></svg>')).toEqual({ breedte: 80, hoogte: 60 });
    expect(svgMaat('<svg height="50%" viewBox="0,0,10,20"></svg>')).toEqual({ breedte: 10, hoogte: 20 });
  });

  it("valt terug op 300 bij 150 en verkleint te grote beelden evenredig", () => {
    expect(svgMaat("<?xml version='1.0'?><svg></svg>")).toEqual({ breedte: 300, hoogte: 150 });
    expect(svgMaat('<svg width="10000" height="5000"></svg>')).toEqual({ breedte: 4096, hoogte: 2048 });
    expect(svgMaat("<html></html>")).toBeNull();
  });

  it("geeft het omgezette bestand een png-naam en laat rasterbeelden ongemoeid", async () => {
    expect(pngNaam("logo.svg")).toBe("logo.png");
    expect(pngNaam("Logo.SVG")).toBe("Logo.png");
    const png = new File([new Uint8Array([1])], "a.png", { type: "image/png" });
    expect(await alsRasterbeeld(png)).toBe(png);
  });
});
