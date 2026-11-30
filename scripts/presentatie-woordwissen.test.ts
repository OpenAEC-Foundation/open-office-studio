import { describe, expect, it } from "vitest";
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
});
