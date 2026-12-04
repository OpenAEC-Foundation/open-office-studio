import { describe, expect, it } from "vitest";
import { leesTijd, voorkomens, type Afspraak } from "./model";
import type { Kalender } from "./opslag";
import { alsBezet, bezetVanAnderen, exportLijst, kalendersoort, losseKeer, weggehaaldeDeelnemers, metZichtbaarheid, verplaatsVanaf, zoekAfspraken, zoekresultaten } from "./overzicht";

const afspraak = (id: string, begin: string, meer: Partial<Afspraak> = {}): Afspraak => ({
  id,
  titel: id,
  heleDag: false,
  begin,
  eind: begin.replace("T10:", "T11:"),
  gewijzigd: "2026-12-01T08:00:00.000Z",
  ...meer,
});

const thuis: Kalender = { id: "thuis", naam: "Thuis" };
const werk: Kalender = { id: "werk", naam: "Werk", caldav: { account: "a", href: "https://dav.test/werk/" } };
const feest = { id: "feest", naam: "Feestdagen", adres: "https://agenda.test/feest.ics" };

describe("soorten agenda's in het zijpaneel (#99)", () => {
  it("herkent lokaal, abonnement en server", () => {
    expect([thuis, feest, werk].map(kalendersoort)).toEqual(["lokaal", "abonnement", "server"]);
  });

  it("toont of verbergt alle agenda's van één soort en laat de andere met rust", () => {
    const tweede: Kalender = { id: "sport", naam: "Sport", verborgen: true };
    const verborgen = metZichtbaarheid([thuis, tweede, werk], "lokaal", false);
    expect(verborgen.map((k) => !!k.verborgen)).toEqual([true, true, false]);
    // Wat al goed staat, blijft hetzelfde object.
    expect(verborgen[1]).toBe(tweede);
    expect(verborgen[2]).toBe(werk);
    expect(metZichtbaarheid(verborgen, "lokaal", true).map((k) => !!k.verborgen)).toEqual([false, false, false]);
  });
});

describe("zoeken in de getoonde afspraken (#99)", () => {
  const lijst = [
    afspraak("a", "2026-12-03T10:00", { titel: "Bouwvergadering", locatie: "Keet Noord" }),
    afspraak("b", "2026-12-20T10:00", { titel: "Oplevering", notitie: "Sleutels meenemen\nnaar de keet" }),
    afspraak("c", "2026-11-02T10:00", { titel: "Tandarts" }),
    afspraak("d", "2026-10-06T10:00", { titel: "Keetcontrole", herhaling: { freq: "week", interval: 1 } }),
  ];

  it("zoekt zonder hoofdletters in titel, locatie en beschrijving; alle woorden moeten voorkomen", () => {
    expect(zoekAfspraken(lijst, "KEET").map((a) => a.id)).toEqual(["a", "b", "d"]);
    expect(zoekAfspraken(lijst, " keet  sleutels ").map((a) => a.id)).toEqual(["b"]);
    expect(zoekAfspraken(lijst, "zwembad")).toEqual([]);
    expect(zoekAfspraken(lijst, "  ")).toBe(lijst);
  });

  it("geeft per afspraak één keer: komende eerst, daarna voorbije met de recentste bovenaan", () => {
    const rond = leesTijd("2026-12-10T00:00");
    const uit = zoekresultaten(lijst, rond);
    expect(uit.map((v) => [v.afspraak.id, v.sleutel])).toEqual([
      ["d", "2026-12-15T10:00"],
      ["b", "2026-12-20T10:00"],
      ["a", "2026-12-03T10:00"],
      ["c", "2026-11-02T10:00"],
    ]);
    expect(zoekresultaten(lijst, rond, 2)).toHaveLength(2);
  });
});

describe("kiezen wat er geëxporteerd wordt (#100)", () => {
  const lijst = [
    afspraak("a", "2026-12-03T10:00"),
    afspraak("b", "2026-12-04T10:00", { kalender: "werk" }),
    afspraak("b#2026-12-11T10:00", "2026-12-11T10:00", { kalender: "werk" }),
    afspraak("c", "2026-12-05T10:00", { kalender: "weg" }),
  ];

  it("geeft alles, één agenda of één afspraak met haar losgemaakte keren", () => {
    expect(exportLijst(lijst, [thuis, werk], { soort: "alles" })).toBe(lijst);
    expect(exportLijst(lijst, [thuis, werk], { soort: "kalender", id: "werk" }).map((a) => a.id)).toEqual(["b", "b#2026-12-11T10:00"]);
    // Zonder (bekende) agenda hoort een afspraak bij de eerste.
    expect(exportLijst(lijst, [thuis, werk], { soort: "kalender", id: "thuis" }).map((a) => a.id)).toEqual(["a", "c"]);
    expect(exportLijst(lijst, [thuis, werk], { soort: "afspraak", id: "b#2026-12-11T10:00" }).map((a) => a.id)).toEqual(["b", "b#2026-12-11T10:00"]);
  });
});

describe("deze en volgende keren verslepen (#96)", () => {
  const tijden = (begin: string, eind: string) => ({ heleDag: false, begin, eind, gewijzigd: "2026-12-02T09:00:00.000Z" });
  const keer = (reeks: Afspraak, sleutel: string) => voorkomens([reeks], leesTijd("2026-11-01T00:00"), leesTijd("2027-02-01T00:00")).find((v) => v.sleutel === sleutel)!;
  const sleutels = (lijst: Afspraak[]) =>
    voorkomens(lijst, leesTijd("2026-11-01T00:00"), leesTijd("2026-12-31T00:00"))
      .map((v) => v.sleutel)
      .sort();

  it("kapt de reeks af en begint een nieuwe op de nieuwe tijd", () => {
    // Elke dinsdag, vanaf 3 november.
    const reeks = afspraak("r", "2026-11-03T10:00", { herhaling: { freq: "week", interval: 1, dagen: [2] }, uitzonderingen: ["2026-11-10T10:00"] });
    const uit = verplaatsVanaf([reeks], keer(reeks, "2026-11-17T10:00"), tijden("2026-11-19T14:00", "2026-11-19T15:00"), "nieuw")!;
    expect(uit.lijst.map((a) => a.id)).toEqual(["r", "nieuw"]);
    expect(uit.lijst[0].herhaling).toEqual({ freq: "week", interval: 1, dagen: [2], tot: "2026-11-16" });
    expect(uit.lijst[0].uitzonderingen).toEqual(["2026-11-10T10:00"]);
    // De nieuwe reeks valt voortaan op donderdag en heeft geen oude uitzonderingen.
    expect(uit.nieuw).toMatchObject({ id: "nieuw", begin: "2026-11-19T14:00", eind: "2026-11-19T15:00", herhaling: { freq: "week", interval: 1, dagen: [4] } });
    expect(uit.nieuw.uitzonderingen).toBeUndefined();
    expect(sleutels(uit.lijst).slice(0, 4)).toEqual(["2026-11-03T10:00", "2026-11-19T14:00", "2026-11-26T14:00", "2026-12-03T14:00"]);
  });

  it("laat van een reeks met een aantal alleen de resterende keren over", () => {
    const reeks = afspraak("r", "2026-11-03T10:00", { herhaling: { freq: "dag", interval: 1, aantal: 5 }, uitzonderingen: ["2026-11-04T10:00"] });
    const uit = verplaatsVanaf([reeks], keer(reeks, "2026-11-05T10:00"), tijden("2026-11-05T12:00", "2026-11-05T13:00"), "nieuw")!;
    expect(uit.nieuw.herhaling).toEqual({ freq: "dag", interval: 1, aantal: 3 });
    expect(sleutels(uit.lijst)).toEqual(["2026-11-03T10:00", "2026-11-05T12:00", "2026-11-06T12:00", "2026-11-07T12:00"]);
  });

  it("verzet de n-de weekdag van een maandelijkse reeks naar de nieuwe dag", () => {
    // Eerste dinsdag van de maand; de keer van december gaat naar de tweede woensdag.
    const reeks = afspraak("r", "2026-11-03T10:00", { herhaling: { freq: "maand", interval: 1, ndeWeekdag: { nde: 1, dag: 2 } } });
    const uit = verplaatsVanaf([reeks], keer(reeks, "2026-12-01T10:00"), tijden("2026-12-09T10:00", "2026-12-09T11:00"), "nieuw")!;
    expect(uit.nieuw.herhaling).toEqual({ freq: "maand", interval: 1, ndeWeekdag: { nde: 2, dag: 3 } });
  });

  it("doet niets bij de eerste keer van de reeks: dan verschuift de hele reeks", () => {
    const reeks = afspraak("r", "2026-11-03T10:00", { herhaling: { freq: "week", interval: 1 } });
    expect(verplaatsVanaf([reeks], keer(reeks, "2026-11-03T10:00"), tijden("2026-11-04T10:00", "2026-11-04T11:00"))).toBeNull();
  });
});

describe("privé is voor anderen alleen bezet (#97, #103)", () => {
  const prive = afspraak("p", "2026-12-03T10:00", { titel: "Tandarts", locatie: "Kerkstraat 1", notitie: "Wortelkanaal", extra: ["CLASS:PRIVATE"], organisator: "a@test", deelnemers: ["b@test"] });

  it("geeft anderen van een privé-afspraak alleen 'bezet' met de tijd", () => {
    const uit = alsBezet(prive, "Bezet");
    expect([uit.titel, uit.locatie, uit.notitie, uit.begin, uit.eind]).toEqual(["Bezet", undefined, undefined, prive.begin, prive.eind]);
    // De deelnemers blijven: een uitnodiging moet hen bereiken.
    expect(uit.deelnemers).toEqual(["b@test"]);
    const gewoon = afspraak("g", "2026-12-03T10:00");
    expect(alsBezet(gewoon, "Bezet")).toBe(gewoon);
  });

  it("toont een privé-afspraak van iemand anders zonder details, een eigen afspraak gewoon", () => {
    const vanAnderen = bezetVanAnderen({ ...prive, alleenLezen: true }, "Bezet");
    expect([vanAnderen.titel, vanAnderen.locatie, vanAnderen.organisator, vanAnderen.deelnemers]).toEqual(["Bezet", undefined, undefined, undefined]);
    expect(bezetVanAnderen(prive, "Bezet")).toBe(prive);
    const openbaar = { ...afspraak("o", "2026-12-03T10:00"), alleenLezen: true };
    expect(bezetVanAnderen(openbaar, "Bezet")).toBe(openbaar);
  });
});

describe("afzeggingen voor één keer of één deelnemer (#104)", () => {
  it("maakt van één keer uit een reeks een losse afspraak met RECURRENCE-ID", () => {
    const reeks = afspraak("r@test", "2026-12-03T10:00", { herhaling: { freq: "week", interval: 1 }, uitzonderingen: ["2026-12-17T10:00"] });
    const keer = voorkomens([reeks], leesTijd("2026-12-10T00:00"), leesTijd("2026-12-11T00:00"))[0];
    const los = losseKeer(keer);
    expect([los.id, los.begin, los.eind, los.herhaling, los.uitzonderingen]).toEqual(["r@test#2026-12-10T10:00", "2026-12-10T10:00", "2026-12-10T11:00", undefined, undefined]);
  });

  it("vindt de deelnemers die eraf zijn gehaald", () => {
    const oud = afspraak("a", "2026-12-03T10:00", { deelnemers: ["Piet@test", "kees@test", "an@test"] });
    expect(weggehaaldeDeelnemers(oud, { ...oud, deelnemers: ["piet@test"] })).toEqual(["kees@test", "an@test"]);
    expect(weggehaaldeDeelnemers(oud, oud)).toEqual([]);
    expect(weggehaaldeDeelnemers(oud, { ...oud, deelnemers: undefined })).toHaveLength(3);
  });
});
