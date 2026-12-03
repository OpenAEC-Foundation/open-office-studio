import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { pasThemaToe, THEMAS } from "./ontwerp";
import { leesThemakleuren, themakleuren } from "./themakleuren";

const bron = () =>
  new Uint8Array(readFileSync("docs/voorbeelden/Ontwerpvisie.pptx"));

describe("themakleuren", () => {
  it("geeft de donker/licht-paren en de accent- en koppelingkleuren in themavolgorde", () => {
    const kleuren = themakleuren({
      ...THEMAS[0],
      kleuren: [
        "#111111",
        "#FFFFFF",
        "#222222",
        "#EEEEEE",
        "#AA0001",
        "#AA0002",
        "#AA0003",
        "#AA0004",
        "#AA0005",
        "#AA0006",
        "#0000FF",
        "#800080",
      ],
    });
    expect(kleuren.map((k) => k.naam)).toEqual([
      "dk1",
      "lt1",
      "dk2",
      "lt2",
      "accent1",
      "accent2",
      "accent3",
      "accent4",
      "accent5",
      "accent6",
      "hlink",
      "folHlink",
    ]);
    expect(kleuren[4].kleur).toBe("#aa0001");
    expect(kleuren.slice(-2).map((k) => k.kleur)).toEqual(["#0000ff", "#800080"]);
  });
  it("is leeg zonder thema en slaat ongeldige kleuren over", () => {
    expect(themakleuren()).toEqual([]);
    const kapot = { ...THEMAS[0], kleuren: ["zwart", "#FFFFFF"] };
    expect(themakleuren(kapot)).toEqual([{ naam: "lt1", kleur: "#ffffff" }]);
  });
  it("leest de kleuren van het thema van de gekozen dia", () => {
    const bytes = pasThemaToe(bron(), [0], THEMAS[1]);
    expect(leesThemakleuren(bytes, 0).map((k) => k.kleur)).toEqual(
      THEMAS[1].kleuren.map((k) => k.toLowerCase()),
    );
    expect(leesThemakleuren(bytes, 99)).toEqual([]);
    expect(leesThemakleuren(bytes.slice(0, 20), 0)).toEqual([]);
  });
});
