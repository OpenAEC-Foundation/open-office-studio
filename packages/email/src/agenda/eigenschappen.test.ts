import { describe, expect, it } from "vitest";
import { leesEigenschappen, triggerMinuten, triggerTekst, zetEigenschappen } from "./eigenschappen";
import { leesIcs, schrijfIcs } from "./ics";
import { herinneringenTussen } from "./Agenda";
import { kapReeksAf, type Afspraak } from "./model";

describe("privé, beschikbaarheid en herinnering", () => {
  it("leest en schrijft de trigger van een herinnering", () => {
    expect(triggerMinuten("-PT15M")).toBe(15);
    expect(triggerMinuten("-PT1H30M")).toBe(90);
    expect(triggerMinuten("-P1D")).toBe(1440);
    expect(triggerMinuten("PT0S")).toBe(0);
    expect(triggerMinuten("PT10M")).toBeNull();
    expect(triggerMinuten("20261203T090000Z")).toBeNull();
    expect([0, 15, 60, 120, 1440, 90].map(triggerTekst)).toEqual(["PT0S", "-PT15M", "-PT1H", "-PT2H", "-P1D", "-PT90M"]);
  });

  it("is zonder regels openbaar, bezet en zonder herinnering", () => {
    expect(leesEigenschappen({})).toEqual({ prive: false, vrij: false, herinnering: null });
    expect(zetEigenschappen(undefined, { prive: false, vrij: false, herinnering: null })).toBeUndefined();
  });

  it("leest en schrijft de kleur als COLOR-regel", () => {
    expect(leesEigenschappen({ extra: ["COLOR:SeaGreen"] }).kleur).toBe("seagreen");
    expect(leesEigenschappen({ extra: ["COLOR:#ff0000"] }).kleur).toBeUndefined();
    const basis = { prive: false, vrij: false, herinnering: null };
    expect(zetEigenschappen(["X-PROEF:1", "COLOR:teal"], { ...basis, kleur: "crimson" })).toEqual(["X-PROEF:1", "COLOR:crimson"]);
    expect(zetEigenschappen(["COLOR:teal"], basis)).toBeUndefined();
  });

  it("leest de regels uit een bestand", () => {
    const extra = ["CLASS:CONFIDENTIAL", "TRANSP:TRANSPARENT", "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER;RELATED=START:-PT30M", "END:VALARM"];
    expect(leesEigenschappen({ extra })).toEqual({ prive: true, vrij: true, herinnering: 30 });
    expect(leesEigenschappen({ extra: ["CLASS:PUBLIC", "TRANSP:OPAQUE"] })).toEqual({ prive: false, vrij: false, herinnering: null });
  });

  it("vervangt de eigen regels en laat de rest staan", () => {
    const extra = [
      "X-KLEUR:rood",
      "CLASS:PRIVATE",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "TRIGGER:-PT15M",
      "END:VALARM",
      "BEGIN:VALARM",
      "ACTION:EMAIL",
      "TRIGGER;VALUE=DATE-TIME:20261203T080000Z",
      "END:VALARM",
    ];
    expect(zetEigenschappen(extra, { prive: false, vrij: true, herinnering: 60 })).toEqual([
      "X-KLEUR:rood",
      "BEGIN:VALARM",
      "ACTION:EMAIL",
      "TRIGGER;VALUE=DATE-TIME:20261203T080000Z",
      "END:VALARM",
      "TRANSP:TRANSPARENT",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "DESCRIPTION:Reminder",
      "TRIGGER:-PT1H",
      "END:VALARM",
    ]);
  });

  it("blijft behouden bij exporteren en weer importeren", () => {
    const a: Afspraak = {
      id: "proef-1",
      titel: "Tandarts",
      heleDag: false,
      begin: "2026-12-03T10:00",
      eind: "2026-12-03T10:30",
      gewijzigd: "2026-12-01T00:00:00.000Z",
      extra: zetEigenschappen(undefined, { prive: true, vrij: false, herinnering: 15 }),
    };
    const terug = leesIcs(schrijfIcs([a])).afspraken[0];
    expect(leesEigenschappen(terug)).toEqual({ prive: true, vrij: false, herinnering: 15 });
  });
});

describe("herinneringen die afgaan", () => {
  const basis = { heleDag: false, gewijzigd: "2026-12-01T00:00:00.000Z" };
  const afspraken: Afspraak[] = [
    { ...basis, id: "a", titel: "Overleg", begin: "2026-12-03T10:00", eind: "2026-12-03T11:00", extra: zetEigenschappen(undefined, { prive: false, vrij: false, herinnering: 15 }) },
    { ...basis, id: "b", titel: "Zonder", begin: "2026-12-03T10:00", eind: "2026-12-03T11:00" },
    {
      ...basis,
      id: "c",
      titel: "Wekelijks",
      begin: "2026-11-05T09:00",
      eind: "2026-11-05T09:30",
      herhaling: { freq: "week", interval: 1, dagen: [4] },
      extra: zetEigenschappen(undefined, { prive: false, vrij: false, herinnering: 0 }),
    },
  ];

  it("meldt een afspraak precies in het venster waarin de herinnering valt", () => {
    const om = (u: number, m: number) => new Date(2026, 11, 3, u, m);
    expect(herinneringenTussen(afspraken, om(9, 44), om(9, 45)).map((v) => v.afspraak.id)).toEqual(["a"]);
    expect(herinneringenTussen(afspraken, om(9, 45), om(9, 46))).toEqual([]);
    expect(herinneringenTussen(afspraken, om(8, 59), om(9, 0)).map((v) => v.afspraak.id)).toEqual(["c"]);
  });
});

describe("voorlopig en een reeks afkappen", () => {
  it("bewaart voorlopig als status en laat een andere status staan", () => {
    const e = { prive: false, vrij: false, herinnering: null };
    expect(zetEigenschappen(undefined, { ...e, voorlopig: true })).toEqual(["STATUS:TENTATIVE"]);
    expect(leesEigenschappen({ extra: ["STATUS:TENTATIVE"] }).voorlopig).toBe(true);
    expect(zetEigenschappen(["STATUS:TENTATIVE"], e)).toBeUndefined();
    expect(zetEigenschappen(["STATUS:CANCELLED"], e)).toEqual(["STATUS:CANCELLED"]);
  });

  it("stopt de oude reeks de dag voor de gekozen keer", () => {
    const reeks: Afspraak = {
      id: "r",
      titel: "Wekelijks",
      heleDag: false,
      begin: "2026-11-05T09:00",
      eind: "2026-11-05T09:30",
      gewijzigd: "2026-12-01T00:00:00.000Z",
      herhaling: { freq: "week", interval: 1, aantal: 10 },
    };
    expect(kapReeksAf(reeks, new Date(2026, 10, 19, 9, 0))?.herhaling).toEqual({ freq: "week", interval: 1, tot: "2026-11-18" });
    expect(kapReeksAf(reeks, new Date(2026, 10, 5, 9, 0))).toBeNull();
  });
});

describe("afwezig als beschikbaarheid (#97)", () => {
  it("schrijft afwezig als bezet met een eigen regel en leest die terug", () => {
    const extra = zetEigenschappen(["X-ANDERS:1", "TRANSP:TRANSPARENT"], { prive: false, vrij: false, herinnering: null, afwezig: true });
    expect(extra).toEqual(["X-ANDERS:1", "TRANSP:OPAQUE", "X-OPENAEC-AFWEZIG:TRUE"]);
    expect(leesEigenschappen({ extra })).toEqual({ prive: false, vrij: false, herinnering: null, afwezig: true });
  });

  it("haalt de regels weer weg bij bezet of vrij", () => {
    const afwezig = ["TRANSP:OPAQUE", "X-OPENAEC-AFWEZIG:TRUE"];
    expect(zetEigenschappen(afwezig, { prive: false, vrij: false, herinnering: null })).toBeUndefined();
    expect(zetEigenschappen(afwezig, { prive: false, vrij: true, herinnering: null, afwezig: true })).toEqual(["TRANSP:TRANSPARENT"]);
    // Een afspraak die vrij laat, is niet afwezig, wat de eigen regel ook zegt.
    expect(leesEigenschappen({ extra: ["TRANSP:TRANSPARENT", "X-OPENAEC-AFWEZIG:TRUE"] }).afwezig).toBeUndefined();
  });

  it("gaat mee door exporteren en importeren", () => {
    const bron: Afspraak = {
      id: "weg@test",
      titel: "Vakantie",
      heleDag: true,
      begin: "2026-12-21",
      eind: "2026-12-24",
      gewijzigd: "2026-12-01T08:00:00.000Z",
      extra: zetEigenschappen(undefined, { prive: false, vrij: false, herinnering: null, afwezig: true }),
    };
    const terug = leesIcs(schrijfIcs([bron])).afspraken[0];
    expect(terug.extra).toEqual(["TRANSP:OPAQUE", "X-OPENAEC-AFWEZIG:TRUE"]);
    expect(leesEigenschappen(terug).afwezig).toBe(true);
  });
});
