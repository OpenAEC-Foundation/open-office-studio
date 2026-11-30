import { afterEach, describe, expect, it, vi } from "vitest";
import { isPresentatieWoordWissen, vorigPresentatieWoord } from "./presentatie-woordwissen";

// Echte Windows Chromium 151-inputwaarnemingen, QA391009cb, 30 november 2026.
// Dit zijn geen macOS-native-uitkomsten.
const controls = [
  ["Een mooi woord", "Een mooi "],
  ["Een mooi woord  ", "Een mooi "],
  ["woord,", "woord"],
  ["woord!!!", "woord"],
  ["abc-def", "abc-"],
  ["abc_def", ""],
  ["één café", "één "],
  ["cafe\u0301", ""],
  ["Hoi 😀", "Hoi "],
  ["Hoi 👩‍👩‍👧‍👦", "Hoi "],
  ["Hoi…wereld", "Hoi…"],
  ["abc\u00a0def", "abc\u00a0"],
  ["Nederlandse ijstijd", "Nederlandse "],
  ["a.b/c", "a.b/"],
] as const;

describe("Presentation-woordwissen", () => {
  afterEach(() => vi.unstubAllGlobals());
  it.each(controls)("volgt native invoer: %s", (voor, na) => {
    expect(voor.slice(0, vorigPresentatieWoord(voor, voor.length))).toBe(na);
  });
  it("begrenst het wissen tot vóór de cursor, ook midden in een woord", () => {
    expect(vorigPresentatieWoord("Een mooi woord", 12)).toBe(9);
    expect(vorigPresentatieWoord("Een mooi woord", 0)).toBe(0);
    expect(vorigPresentatieWoord("   ", 3)).toBe(0);
    expect(vorigPresentatieWoord("", 0)).toBe(0);
  });
  it("onderscheidt Ctrl op Windows/Linux en Option op macOS", () => {
    const toets = (ctrlKey = false, altKey = false, metaKey = false) => ({ ctrlKey, altKey, metaKey });
    for (const platform of ["Win32", "Linux x86_64"]) {
      expect(isPresentatieWoordWissen(toets(true), platform)).toBe(true);
      for (const k of [toets(), toets(false, true), toets(true, true), toets(true, false, true)])
        expect(isPresentatieWoordWissen(k, platform)).toBe(false);
    }
    expect(isPresentatieWoordWissen(toets(false, true), "MacIntel")).toBe(true);
    for (const k of [toets(), toets(true), toets(true, true), toets(false, true, true)])
      expect(isPresentatieWoordWissen(k, "MacIntel")).toBe(false);
  });
  const webkit = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/60.5 Safari/605.1.15";
  const runtime = (native: boolean, platform = "Linux x86_64", userAgent = webkit) => {
    vi.stubGlobal("window", native ? { __TAURI_INTERNALS__: {} } : {});
    vi.stubGlobal("navigator", { platform, userAgent });
  };
  it.each([
    ["Een mooi woord", 14, "Een mooi "],
    ["Een mooi woord  ", 16, "Een mooi "],
    ["woord!!!", 8, ""],
    ["één café", 8, "één "],
    ["cafe\u0301", 5, ""],
    ["Hoi 👩‍👩‍👧‍👦", 15, ""],
    ["Een mooi woord", 12, "Een mooi rd"],
    ["Een mooi woord", 0, "Een mooi woord"],
  ])("volgt de sealed Linux WebKitGTK-cursorreferentie %s/%i", (tekst, positie, na) => {
    runtime(true);
    expect(tekst.slice(0, vorigPresentatieWoord(tekst, positie)) + tekst.slice(positie)).toBe(na);
  });
  it.each([
    [false, "Linux x86_64", webkit],
    [false, "Win32", webkit],
    [true, "Win32", webkit],
    [true, "MacIntel", webkit],
    [true, "Linux x86_64", webkit + " Chrome/151.0.0.0"],
    [true, "Linux x86_64", webkit + " Chromium/151.0.0.0"],
    [true, "Linux x86_64", webkit + " Edg/151.0.0.0"],
    [true, "Linux x86_64", webkit + " Firefox/145.0"],
    [true, "Linux x86_64", "Mozilla/5.0 Gecko/20100101 Firefox/145.0"],
  ])("wijzigt de bestaande grenzen niet buiten native Linux WebKit (%s/%s/%s)", (native, platform, userAgent) => {
    runtime(native, platform, userAgent);
    for (const [voor, na] of controls)
      expect(voor.slice(0, vorigPresentatieWoord(voor, voor.length))).toBe(na);
  });
  it("behoudt UTF-16/graphemegrenzen bij alle geldige cursorposities", () => {
    runtime(true);
    const tekst = "één cafe\u0301 👩‍👩‍👧‍👦 woord!!!";
    const grenzen = new Set([...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(tekst)].map(s => s.index));
    grenzen.add(tekst.length);
    for (const positie of grenzen) {
      const begin = vorigPresentatieWoord(tekst, positie);
      expect(grenzen.has(begin)).toBe(true);
      expect(begin).toBeGreaterThanOrEqual(0);
      expect(begin).toBeLessThanOrEqual(positie);
    }
    expect(vorigPresentatieWoord(tekst, -1)).toBe(0);
    expect(vorigPresentatieWoord(tekst, tekst.length + 99)).toBe(vorigPresentatieWoord(tekst, tekst.length));
  });
  it.each([
    ["Hoi _woord", ""],
    ["Hoi ١٢٣", "Hoi "],
    ["Hoi café", "Hoi "],
    ["Hoi 𐐀", ""],
  ])("volgt de bron-afgeleide alnum-code-eenheid, geen extra native meting: %s", (voor, na) => {
    runtime(true);
    expect(voor.slice(0, vorigPresentatieWoord(voor, voor.length))).toBe(na);
  });
});
