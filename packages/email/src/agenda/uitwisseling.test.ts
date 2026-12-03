import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { aanDeBeurt, aanmeldingVan, bewaarAbonnementen, haalViaSchil, kluisId, leesAbonnementen, testAbonnement, type Abonnement } from "./abonnement";
import { zetEigenschappen, zonderPriveDetails } from "./eigenschappen";
import { ianaZone, leesIcs, schrijfIcs } from "./ics";
import { ingrijpendGewijzigd, type Afspraak } from "./model";
import { alsKeer, conflicten, opDeelnemerslijst } from "./uitnodiging";

const afspraak = (deel: Partial<Afspraak>): Afspraak => ({
  id: "a@test",
  titel: "Overleg",
  heleDag: false,
  begin: "2026-12-03T10:00",
  eind: "2026-12-03T11:00",
  gewijzigd: "2026-12-01T00:00:00.000Z",
  ...deel,
});
const ICS = ["BEGIN:VCALENDAR", "VERSION:2.0", "BEGIN:VEVENT", "UID:een@test", "DTSTART;VALUE=DATE:20261225", "SUMMARY:Een", "END:VEVENT", "BEGIN:VEVENT", "UID:twee@test", "DTSTART;VALUE=DATE:20261226", "SUMMARY:Twee", "END:VEVENT", "END:VCALENDAR"].join("\r\n");

describe("abonnement: proef, interval en aanmelding (#102)", () => {
  beforeEach(() => {
    const opslag = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => opslag.get(k) ?? null,
      setItem: (k: string, v: string) => void opslag.set(k, v),
      removeItem: (k: string) => void opslag.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("de proef geeft het aantal items of de fout", async () => {
    const goed = async () => ({ ok: true, status: 200, url: "https://voorbeeld.test/a.ics", text: async () => ICS });
    expect(await testAbonnement("https://voorbeeld.test/a.ics", undefined, goed)).toBe(2);
    const geweigerd = async () => ({ ok: false, status: 401, url: "https://voorbeeld.test/a.ics", text: async () => "" });
    await expect(testAbonnement("https://voorbeeld.test/a.ics", undefined, geweigerd)).rejects.toBe("status:401");
    await expect(testAbonnement("https://voorbeeld.test/a.ics", undefined, async () => Promise.reject(new Error("weg")))).rejects.toBe("netwerk");
  });

  it("een abonnement is aan de beurt na zijn eigen interval; zonder keuze elk half uur", () => {
    const min = 60_000;
    expect(aanDeBeurt({}, undefined, 0)).toBe(true);
    expect(aanDeBeurt({}, 1000, 1000 + 29 * min)).toBe(false);
    expect(aanDeBeurt({}, 1000, 1000 + 30 * min)).toBe(true);
    expect(aanDeBeurt({ interval: 15 }, 1000, 1000 + 15 * min)).toBe(true);
    expect(aanDeBeurt({ interval: 1440 }, 1000, 1000 + 6 * 60 * min)).toBe(false);
    expect(aanDeBeurt({ interval: 1440 }, 1000, 1000 + 24 * 60 * min)).toBe(true);
  });

  it("bewaart interval en gebruikersnaam, nooit een wachtwoord, en weigert een onbekend interval", () => {
    const abo: Abonnement = { id: "abc-1@openaec-office", naam: "Besloten", adres: "https://voorbeeld.test/a.ics", interval: 360, gebruiker: "anna" };
    bewaarAbonnementen([abo, { ...abo, id: "abc-2@openaec-office", interval: 7, gebruiker: undefined }]);
    expect(leesAbonnementen()).toEqual([abo, { id: "abc-2@openaec-office", naam: "Besloten", adres: "https://voorbeeld.test/a.ics" }]);
    // Ook als iemand er een wachtwoord bij zet, komt het niet terug uit de opslag.
    localStorage.setItem("openaec-agenda-abonnementen", JSON.stringify([{ ...abo, wachtwoord: "geheim" }]));
    expect(JSON.stringify(leesAbonnementen())).not.toContain("geheim");
  });

  it("de schil krijgt bij een besloten agenda de sleutel en de gebruikersnaam, geen wachtwoord", async () => {
    const schil = vi.fn(async () => ({ status: 200, tekst: ICS, url: "https://voorbeeld.test/a.ics" }));
    const abo = { id: "0f8fad5b-d9cb-469f-a165-70867728950e@openaec-office", gebruiker: "anna" };
    expect(kluisId(abo.id)).toBe("0f8fad5b-d9cb-469f-a165-70867728950e");
    await haalViaSchil("https://voorbeeld.test/a.ics", schil as never, aanmeldingVan(abo));
    expect(schil).toHaveBeenCalledWith("agenda_haal_ics", { url: "https://voorbeeld.test/a.ics", account: "0f8fad5b-d9cb-469f-a165-70867728950e", gebruiker: "anna" });
    expect(aanmeldingVan({ id: abo.id })).toBeUndefined();
  });
});

describe("ontvangen uitnodiging: vrij of bezet, en op de lijst of niet (#104)", () => {
  const uitnodiging = afspraak({ id: "uit@test", deelnemers: ["Anna@Voorbeeld.nl"], organisator: "eva@voorbeeld.nl" });

  it("telt de eigen afspraken die overlappen", () => {
    const eigen = [
      afspraak({ id: "voor@test", begin: "2026-12-03T09:00", eind: "2026-12-03T10:00" }),
      afspraak({ id: "half@test", begin: "2026-12-03T10:30", eind: "2026-12-03T12:00" }),
      afspraak({ id: "reeks@test", begin: "2026-11-05T10:45", eind: "2026-11-05T11:15", herhaling: { freq: "week", interval: 1 } }),
      afspraak({ id: "andere-dag@test", begin: "2026-12-04T10:00", eind: "2026-12-04T11:00" }),
    ];
    expect(conflicten(uitnodiging, [eigen[0], eigen[3]])).toBe(0);
    expect(conflicten(uitnodiging, eigen)).toBe(2);
  });

  it("telt niet: de uitnodiging zelf, taken, vrij gelaten tijd en hele dagen bij een uitnodiging met tijd", () => {
    const eigen = [
      afspraak({ id: "uit@test" }),
      afspraak({ id: "taak@test", taak: true }),
      afspraak({ id: "vrij@test", extra: zetEigenschappen(undefined, { prive: false, vrij: true, herinnering: null }) }),
      afspraak({ id: "dag@test", heleDag: true, begin: "2026-12-03", eind: "2026-12-04" }),
    ];
    expect(conflicten(uitnodiging, eigen)).toBe(0);
    // Een uitnodiging voor de hele dag botst wel met een andere hele dag.
    expect(conflicten(afspraak({ id: "uit@test", heleDag: true, begin: "2026-12-03", eind: "2026-12-04" }), eigen)).toBe(1);
  });

  it("ziet of een eigen adres op de deelnemerslijst staat, ongeacht hoofdletters", () => {
    expect(opDeelnemerslijst(uitnodiging, ["anna@voorbeeld.nl"])).toBe(true);
    expect(opDeelnemerslijst(uitnodiging, ["tom@voorbeeld.nl", "ANNA@voorbeeld.nl"])).toBe(true);
    expect(opDeelnemerslijst(uitnodiging, ["tom@voorbeeld.nl"])).toBe(false);
    expect(opDeelnemerslijst(afspraak({}), ["tom@voorbeeld.nl"])).toBe(false);
  });

  it("alleen een andere tijd of plaats vraagt om een bijgewerkte uitnodiging", () => {
    const oud = afspraak({ locatie: "Zaal 1", notitie: "Agenda volgt" });
    expect(ingrijpendGewijzigd(oud, { ...oud, notitie: "Punt 1" })).toBe(false);
    expect(ingrijpendGewijzigd(oud, { ...oud, titel: "Ander" })).toBe(true);
    expect(ingrijpendGewijzigd(oud, { ...oud, uitzonderingen: ["2026-12-10T10:00"] })).toBe(true);
    expect(ingrijpendGewijzigd(oud, { ...oud, locatie: "Zaal 2" })).toBe(true);
    expect(ingrijpendGewijzigd(oud, { ...oud, eind: "2026-12-03T11:30" })).toBe(true);
    expect(ingrijpendGewijzigd(afspraak({}), afspraak({ locatie: "" }))).toBe(false);
    expect(alsKeer(oud)).toMatchObject({ afspraak: oud, sleutel: "2026-12-03T10:00" });
  });
});

describe("een privé-afspraak naar buiten: alleen titel en tijd (#97)", () => {
  const prive = afspraak({
    locatie: "Huisarts, Dorpsstraat 1",
    notitie: "Uitslag bespreken",
    deelnemers: ["tom@voorbeeld.nl"],
    extra: ["X-ALT-DESC;FMTTYPE=text/html:<p>Uitslag bespreken</p>", "URL:https://voorbeeld.test/dossier", "SEQUENCE:2", ...zetEigenschappen(undefined, { prive: true, vrij: false, herinnering: 15 })!],
  });

  it("laat locatie, notitie en alles wat daarover gaat weg; titel, tijd en deelnemers blijven", () => {
    const uit = zonderPriveDetails(prive);
    expect(uit).toEqual({ id: "a@test", titel: "Overleg", heleDag: false, begin: "2026-12-03T10:00", eind: "2026-12-03T11:00", gewijzigd: prive.gewijzigd, deelnemers: ["tom@voorbeeld.nl"], extra: ["SEQUENCE:2", "CLASS:PRIVATE"] });
    const open = afspraak({ locatie: "Zaal 1", notitie: "Agenda volgt" });
    expect(zonderPriveDetails(open)).toBe(open);
  });

  it("een export bevat van een privé-afspraak geen omschrijving of locatie; een gewone afspraak blijft heel", () => {
    const open = afspraak({ id: "open@test", titel: "Teamoverleg", locatie: "Zaal 1", notitie: "Agenda volgt" });
    const tekst = schrijfIcs([prive, open], { methode: "PUBLISH", zone: null });
    expect(tekst).not.toMatch(/Huisarts|Uitslag|dossier|VALARM/);
    expect(tekst).toContain("SUMMARY:Overleg");
    expect(tekst).toContain("CLASS:PRIVATE");
    const [a, b] = leesIcs(tekst).afspraken;
    expect([a.begin, a.eind, a.locatie, a.notitie]).toEqual(["2026-12-03T10:00", "2026-12-03T11:00", undefined, undefined]);
    expect([b.locatie, b.notitie]).toEqual(["Zaal 1", "Agenda volgt"]);
    // Naar de eigen server of als uitnodiging van de organisator gaat alles mee.
    expect(schrijfIcs([prive], { zone: null })).toContain("LOCATION:Huisarts\\, Dorpsstraat 1");
  });
});

it("opent een geprefixte zone met subregio en bewaart het tijdstip bij heropenen", () => {
  const tzid = "/mozilla.org/20050126_1/America/Argentina/Buenos_Aires";
  expect(ianaZone(tzid)).toBe("America/Argentina/Buenos_Aires");
  expect(ianaZone("/vendor/Unknown/City")).toBeNull();
  const bron = ICS.replace("DTSTART;VALUE=DATE:20261225", `DTSTART;TZID=${tzid}:20261225T090000`);
  const [afspraak] = leesIcs(bron).afspraken;
  expect(new Date(afspraak.begin).toISOString()).toBe("2026-12-25T12:00:00.000Z");
  expect(leesIcs(schrijfIcs([afspraak])).afspraken[0].begin).toBe(afspraak.begin);
});

it.each([
  ["20260405T014500", "2026-04-04T14:45:00.000Z"],
  ["20261004T021500", "2026-10-03T15:45:00.000Z"],
])("behoudt het tijdstip bij een halfuur-overgang in een geïmporteerde afspraak (%s)", (wandklok, verwacht) => {
  const bron = ICS.replace("DTSTART;VALUE=DATE:20261225", `DTSTART;TZID=Australia/Lord_Howe:${wandklok}`);
  const [afspraak] = leesIcs(bron).afspraken;
  expect(new Date(afspraak.begin).toISOString()).toBe(verwacht);
  expect(leesIcs(schrijfIcs([afspraak])).afspraken[0].begin).toBe(afspraak.begin);
});

it.each([
  ["Canberra, Melbourne, Sydney", "Australia/Sydney", "20090310T093000", "2009-03-09T22:30:00.000Z"],
  ["Kuala Lumpur, Singapore", "Asia/Singapore", "20081031T093000", "2008-10-31T01:30:00.000Z"],
])("behoudt tijdstip en zoneblok van een oude Outlook-stedenlijst (%s)", (naam, iana, klok, utc) => {
  const bronId = naam.replace(/,/g, "\\,");
  const zoneblok = ["BEGIN:VTIMEZONE", `TZID:${bronId}`, "X-BRON:zoneproef", "END:VTIMEZONE"];
  const bron = ["BEGIN:VCALENDAR", "VERSION:2.0", ...zoneblok, "BEGIN:VEVENT", "UID:zoneproef",
    `DTSTART;TZID="${naam}":${klok}`, "RRULE:FREQ=WEEKLY", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const [afspraak] = leesIcs(bron).afspraken;
  expect(afspraak.tijdzone).toBe(iana);
  expect(new Date(afspraak.begin).toISOString()).toBe(utc);
  const exportTekst = schrijfIcs([afspraak], { zone: "UTC" });
  expect(exportTekst).toContain(zoneblok.join("\r\n"));
  expect(exportTekst).toContain(`DTSTART;TZID="${naam}":${klok}`);
  expect(leesIcs(exportTekst).afspraken[0].begin).toBe(afspraak.begin);
});
