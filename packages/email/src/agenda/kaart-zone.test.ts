import { afterEach, describe, expect, it, vi } from "vitest";
import { agendaZone, leesIcs, lokaleZone, schrijfIcs, tijdzones } from "./ics";
import { eersteRegels, kaartPlek, type Afspraak } from "./model";
import { begrensZijbreedte, bewaarStand, leesStand } from "./opslag";
import { andereZone } from "./AfspraakDialoog";

const afspraak: Afspraak = { id: "z@test", titel: "Overleg", heleDag: false, begin: "2026-12-01T10:00", eind: "2026-12-01T11:00", gewijzigd: "2026-12-01T00:00:00.000Z" };

describe("snelle kaart bij een afspraak", () => {
  it("toont de eerste regels van de beschrijving en slaat lege regels over", () => {
    expect(eersteRegels("een\n\n  twee  \r\ndrie")).toBe("een\ntwee\ndrie");
    expect(eersteRegels("1\n2\n3\n4\n5\n6")).toBe("1\n2\n3\n4 …");
    expect(eersteRegels("")).toBe("");
  });

  it("staat rechtsonder de aanwijzer en wijkt uit aan de rand van het venster", () => {
    const venster = { breedte: 1000, hoogte: 800 };
    expect(kaartPlek(100, 100, 320, 200, venster)).toEqual({ links: 112, boven: 112 });
    // Rechts en onder is geen ruimte: de kaart komt links boven de aanwijzer.
    expect(kaartPlek(900, 700, 320, 200, venster)).toEqual({ links: 568, boven: 488 });
    // In een venster dat te klein is blijft de kaart binnen de rand beginnen.
    expect(kaartPlek(100, 100, 320, 200, { breedte: 300, hoogte: 250 })).toEqual({ links: 8, boven: 8 });
    expect(kaartPlek(5, 5, 320, 200, { breedte: 330, hoogte: 800 })).toEqual({ links: 8, boven: 17 });
  });
});

describe("standaardtijdzone van de agenda", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("neemt de ingestelde zone en valt terug op die van het systeem", () => {
    expect(agendaZone("Asia/Tokyo")).toBe("Asia/Tokyo");
    expect(agendaZone("")).toBe(lokaleZone());
    expect(agendaZone(undefined)).toBe(lokaleZone());
    expect(agendaZone("Nergens/Onbekend")).toBe(lokaleZone());
  });

  it("geeft een lijst met zones als de omgeving die heeft", () => {
    const lijst = tijdzones();
    if (lijst.length) expect(lijst).toContain("Europe/Amsterdam");
    vi.stubGlobal("Intl", { ...Intl, supportedValuesOf: undefined });
    expect(tijdzones()).toEqual([]);
  });

  it("schrijft tijden bij het exporteren in de ingestelde zone en leest ze gelijk terug", () => {
    const tekst = schrijfIcs([afspraak], { zone: agendaZone("Asia/Tokyo") });
    expect(tekst).toContain("BEGIN:VTIMEZONE\r\nTZID:Asia/Tokyo");
    expect(tekst).toMatch(/DTSTART;TZID=Asia\/Tokyo:\d{8}T\d{6}\r\n/);
    const [terug] = leesIcs(tekst).afspraken;
    expect(terug.begin).toBe(afspraak.begin);
    expect(terug.eind).toBe(afspraak.eind);
    expect(terug.tijdzone).toBe("Asia/Tokyo");
  });

  it("onthoudt de zone bij de stand van de agenda", () => {
    const opslag = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => opslag.get(k) ?? null, setItem: (k: string, v: string) => void opslag.set(k, v) });
    bewaarStand({ weergave: "week", datum: "2026-12-01", zone: "Asia/Tokyo" });
    expect(leesStand()).toEqual({ weergave: "week", datum: "2026-12-01", zone: "Asia/Tokyo" });
    bewaarStand({ weergave: "maand", datum: "2026-12-01" });
    expect(leesStand()).toEqual({ weergave: "maand", datum: "2026-12-01" });
    // Een stand van vóór deze instelling, of met een onbruikbare waarde, blijft leesbaar.
    opslag.set("openaec-agenda-weergave", JSON.stringify({ weergave: "dag", datum: "2026-12-02", zone: 5 }));
    expect(leesStand()).toEqual({ weergave: "dag", datum: "2026-12-02" });
  });
});

describe("zonehint in het afspraakvenster (#101)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("vergelijkt met de standaardzone van de agenda en pas zonder keuze met die van het systeem", () => {
    vi.stubGlobal("Intl", { ...Intl, DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: "Europe/Amsterdam" }) }) });
    expect(andereZone("Asia/Tokyo", "Asia/Tokyo")).toBe(false);
    expect(andereZone("Europe/Amsterdam", "Asia/Tokyo")).toBe(true);
    expect(andereZone("Europe/Amsterdam", null)).toBe(false);
    expect(andereZone("Asia/Tokyo")).toBe(true);
    expect(andereZone(undefined, "Asia/Tokyo")).toBe(false);
  });
});

describe("breedte van het zijpaneel (#99)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("wordt met de stand onthouden en blijft binnen de grenzen", () => {
    const opslag = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => opslag.get(k) ?? null, setItem: (k: string, v: string) => void opslag.set(k, v) });
    bewaarStand({ weergave: "week", datum: "2026-12-03", zijbreedte: 300 });
    expect(leesStand()).toEqual({ weergave: "week", datum: "2026-12-03", zijbreedte: 300 });
    bewaarStand({ weergave: "week", datum: "2026-12-03", zijbreedte: 9000 });
    expect(leesStand()?.zijbreedte).toBe(480);
    expect([begrensZijbreedte(20), begrensZijbreedte(9000), begrensZijbreedte(250.4)]).toEqual([180, 480, 250]);
  });
});
