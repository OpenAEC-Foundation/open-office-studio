import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leesIcs, schrijfIcs } from "./ics";
import { ingrijpendGewijzigd, volgendeVersie, type Afspraak } from "./model";
import { componentenVoor, voegComponentenToe } from "./opslag";

describe("onbekende onderdelen per agenda (#100)", () => {
  beforeEach(() => {
    const opslag = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => opslag.get(k) ?? null,
      setItem: (k: string, v: string) => void opslag.set(k, v),
      removeItem: (k: string) => void opslag.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  const bestand = (uid: string, samenvatting: string) =>
    ["BEGIN:VCALENDAR", "VERSION:2.0", "BEGIN:VJOURNAL", `UID:${uid}`, `SUMMARY:${samenvatting}`, "END:VJOURNAL", "END:VCALENDAR"].join("\r\n");

  it("bewaart ze bij importeren en schrijft ze bij exporteren terug", () => {
    const uit = leesIcs(bestand("j1@test", "Notitie"));
    voegComponentenToe("werk", uit.componenten ?? []);
    const tekst = schrijfIcs([], { componenten: componentenVoor(["werk"]) });
    expect(tekst).toContain("BEGIN:VJOURNAL\r\nUID:j1@test\r\nSUMMARY:Notitie\r\nEND:VJOURNAL");
  });

  it("vervangt een onderdeel met dezelfde UID en houdt agenda's apart", () => {
    voegComponentenToe("werk", leesIcs(bestand("j1@test", "Oud")).componenten ?? []);
    voegComponentenToe("werk", leesIcs(bestand("j1@test", "Nieuw")).componenten ?? []);
    voegComponentenToe("thuis", leesIcs(bestand("j2@test", "Thuis")).componenten ?? []);
    expect(componentenVoor(["werk"])).toHaveLength(1);
    expect(componentenVoor(["werk"])[0]).toContain("SUMMARY:Nieuw");
    expect(componentenVoor()).toHaveLength(2);
    expect(componentenVoor(["onbekend"])).toEqual([]);
  });
});

describe("versie bij een ingrijpende wijziging (#104)", () => {
  const a: Afspraak = { id: "a@test", titel: "Overleg", heleDag: false, begin: "2026-12-10T10:00", eind: "2026-12-10T11:00", gewijzigd: "2026-12-01T00:00:00.000Z" };

  it("hoogt op bij andere tijd en niet bij alleen een notitie", () => {
    expect(ingrijpendGewijzigd(a, { ...a, begin: "2026-12-10T11:00" })).toBe(true);
    expect(ingrijpendGewijzigd(a, { ...a, notitie: "agenda volgt" })).toBe(false);
    const nieuw = volgendeVersie(volgendeVersie(a));
    expect(nieuw.versie).toBe(2);
    expect(schrijfIcs([nieuw], { methode: "REQUEST" })).toContain("SEQUENCE:2");
  });
});

describe("afzegging van één keer zonder de reeks erbij (#98)", () => {
  it("laat de reeks die keer overslaan en haalt de losgemaakte keer weg", async () => {
    const { voegSamen } = await import("./opslag");
    const reeks: Afspraak = { id: "r@test", titel: "Wekelijks", heleDag: false, begin: "2026-12-03T10:00", eind: "2026-12-03T11:00", gewijzigd: "x", herhaling: { freq: "week", interval: 1 } };
    const los: Afspraak = { ...reeks, id: "r@test#2026-12-10T10:00", herhaling: undefined, begin: "2026-12-10T12:00", eind: "2026-12-10T13:00" };
    const uit = voegSamen([reeks, los], [], ["r@test#2026-12-10T10:00"]);
    expect(uit.lijst).toHaveLength(1);
    expect(uit.lijst[0].uitzonderingen).toEqual(["2026-12-10T10:00"]);
    expect(uit.verwijderd).toBe(2);
    // Nog een keer dezelfde afzegging verandert niets.
    expect(voegSamen(uit.lijst, [], ["r@test#2026-12-10T10:00"]).verwijderd).toBe(0);
  });
});
