import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Afspraak } from "./model";
import { leesIcs, schrijfIcs } from "./ics";
import { bewaarKalenders, importVoorbeeld, inKalender, kalenderVan, leesKalenders, zichtbareAfspraken, zonderKalender, type Kalender } from "./opslag";

const afspraak = (id: string, kalender?: string): Afspraak => ({
  id,
  titel: id,
  heleDag: false,
  begin: "2026-12-03T10:00",
  eind: "2026-12-03T11:00",
  gewijzigd: "2026-12-01T08:00:00.000Z",
  ...(kalender ? { kalender } : {}),
});

const werk: Kalender = { id: "werk", naam: "Werk", kleur: "seagreen" };
const thuis: Kalender = { id: "thuis", naam: "Thuis" };

describe("meerdere agenda's (#99)", () => {
  beforeEach(() => {
    const opslag = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => opslag.get(k) ?? null,
      setItem: (k: string, v: string) => void opslag.set(k, v),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("begint met één agenda en onthoudt naam, kleur en zichtbaarheid", () => {
    expect(leesKalenders()).toEqual([{ id: "lokaal", naam: "" }]);
    bewaarKalenders([werk, { ...thuis, verborgen: true }]);
    expect(leesKalenders()).toEqual([werk, { ...thuis, verborgen: true }]);
  });

  it("laat alleen een kleurnaam door en slaat onleesbare regels over", () => {
    localStorage.setItem("openaec-agenda-kalenders", JSON.stringify([{ id: "a", naam: 3, kleur: "red;x" }, null, { naam: "zonder id" }]));
    expect(leesKalenders()).toEqual([{ id: "a", naam: "" }]);
    localStorage.setItem("openaec-agenda-kalenders", "geen json");
    expect(leesKalenders()).toEqual([{ id: "lokaal", naam: "" }]);
  });

  it("rekent bestaande afspraken zonder agenda tot de eerste", () => {
    expect(kalenderVan(afspraak("oud"), [werk, thuis])).toBe(werk);
    expect(kalenderVan(afspraak("weg", "bestaat-niet"), [werk, thuis])).toBe(werk);
    expect(kalenderVan(afspraak("t", "thuis"), [werk, thuis])).toBe(thuis);
  });

  it("toont alleen afspraken van aangevinkte agenda's", () => {
    const lijst = [afspraak("oud"), afspraak("w", "werk"), afspraak("t", "thuis")];
    expect(zichtbareAfspraken(lijst, [werk, thuis])).toBe(lijst);
    expect(zichtbareAfspraken(lijst, [{ ...werk, verborgen: true }, thuis]).map((a) => a.id)).toEqual(["t"]);
    expect(zichtbareAfspraken(lijst, [{ ...werk, verborgen: true }, { ...thuis, verborgen: true }])).toEqual([]);
  });

  it("verhuist de afspraken van een verwijderde agenda naar de eerste die overblijft", () => {
    const lijst = [afspraak("oud"), afspraak("w", "werk"), afspraak("t", "thuis")];
    const na = zonderKalender(lijst, [werk, thuis], "werk");
    expect(na.kalenders).toEqual([thuis]);
    expect(na.verhuisd).toBe(2);
    expect(na.afspraken.map((a) => a.kalender)).toEqual(["thuis", "thuis", "thuis"]);
  });

  it("laat de laatste agenda en een onbekende staan", () => {
    const lijst = [afspraak("w", "werk")];
    expect(zonderKalender(lijst, [werk], "werk")).toEqual({ afspraken: lijst, kalenders: [werk], verhuisd: 0 });
    expect(zonderKalender(lijst, [werk, thuis], "anders").kalenders).toEqual([werk, thuis]);
  });

  it("zet nieuwe geïmporteerde afspraken in de gekozen agenda en laat bekende waar ze staan", () => {
    const huidig = [afspraak("bekend", "werk"), afspraak("oud")];
    const erbij = [afspraak("bekend"), afspraak("oud"), afspraak("nieuw")];
    const gezet = inKalender(huidig, erbij, "thuis");
    expect(gezet.map((a) => a.kalender)).toEqual(["werk", undefined, "thuis"]);
    // Een herhaalde import van hetzelfde bestand verandert dan niets aan wat er al stond.
    const s = importVoorbeeld(huidig, [{ afspraken: gezet }]);
    expect([s.nieuw, s.bijgewerkt, s.ongewijzigd]).toEqual([1, 0, 2]);
  });

  it("schrijft de agenda niet in een .ics-bestand", () => {
    const ics = schrijfIcs([afspraak("a@test", "werk")], { zone: "UTC", nu: new Date(Date.UTC(2026, 11, 1)) });
    expect(ics).not.toMatch(/werk|kalender/i);
    expect(leesIcs(ics).afspraken[0].kalender).toBeUndefined();
  });
});
