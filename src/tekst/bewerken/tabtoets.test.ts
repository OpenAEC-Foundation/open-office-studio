import { describe, expect, it } from "vitest";
import { tabKeuze, type TabStand } from "./tabtoets";

const stand = (s: Partial<TabStand>): TabStand => ({
  shift: false,
  lijst: false,
  meerdereAlineas: false,
  begin: false,
  ingesprongen: false,
  ...s,
});

describe("Tab-toets in de tekst", () => {
  it("voegt in gewone tekst een tab in", () => {
    expect(tabKeuze(stand({}))).toBe("tab");
    expect(tabKeuze(stand({ begin: true }))).toBe("tab");
  });

  it("zet een lijstalinea vanaf het begin een niveau dieper", () => {
    expect(tabKeuze(stand({ lijst: true, begin: true }))).toBe("inspringen");
    expect(tabKeuze(stand({ lijst: true }))).toBe("tab");
  });

  it("springt bij een selectie over meer alinea's in", () => {
    expect(tabKeuze(stand({ meerdereAlineas: true }))).toBe("inspringen");
    expect(tabKeuze(stand({ meerdereAlineas: true, shift: true }))).toBe("minderInspringen");
  });

  it("springt met Shift+Tab terug, en doet anders niets", () => {
    expect(tabKeuze(stand({ shift: true, lijst: true }))).toBe("minderInspringen");
    expect(tabKeuze(stand({ shift: true, ingesprongen: true }))).toBe("minderInspringen");
    expect(tabKeuze(stand({ shift: true }))).toBe("niets");
  });
});
