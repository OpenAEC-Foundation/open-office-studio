import { describe, expect, it } from "vitest";
import { leesEigenschappen, zetEigenschappen } from "./eigenschappen";
import { leesIcs, schrijfIcs } from "./ics";
import { datumTekst, ingrijpendGewijzigd, kerenVan, tijdTekst, volgendeVersie, voorkomens, type Afspraak } from "./model";

const kalender = (...regels: string[]) => ["BEGIN:VCALENDAR", "VERSION:2.0", ...regels, "END:VCALENDAR"].join("\r\n");
const ontvouw = (tekst: string) => tekst.replace(/\r\n[ \t]/g, "");
/** Een zwevende reeks (geen zone), zodat de uitkomst op elk systeem gelijk is. */
const reeks = (start: string, regel: string, ...meer: string[]) =>
  leesIcs(kalender("BEGIN:VEVENT", "UID:r@test", `DTSTART:${start}`, "DURATION:PT1H", "SUMMARY:Reeks", `RRULE:${regel}`, ...meer, "END:VEVENT")).afspraken[0];
const tijden = (a: Afspraak, van: Date, tot: Date) => kerenVan(a, van, tot).map((v) => tijdTekst(v.begin));
const dagen = (a: Afspraak, van: Date, tot: Date) => kerenVan(a, van, tot).map((v) => datumTekst(v.begin));

describe("status voorlopig of bevestigd overleeft lezen (#97)", () => {
  it("leest STATUS:TENTATIVE als voorlopig, ook na export en opnieuw inlezen", () => {
    const [a] = leesIcs(kalender("BEGIN:VEVENT", "UID:v@test", "DTSTART:20270301T090000", "DTEND:20270301T100000", "SUMMARY:Misschien", "STATUS:TENTATIVE", "END:VEVENT")).afspraken;
    expect(leesEigenschappen(a).voorlopig).toBe(true);
    const tekst = schrijfIcs([a], { zone: null, methode: "PUBLISH" });
    expect(tekst).toContain("STATUS:TENTATIVE\r\n");
    const [terug] = leesIcs(tekst).afspraken;
    expect(leesEigenschappen(terug).voorlopig).toBe(true);
    expect(terug.extra).toEqual(["STATUS:TENTATIVE"]);
  });

  it("houdt STATUS:CONFIRMED en zet voorlopig er via het venster overheen", () => {
    const [a] = leesIcs(kalender("BEGIN:VEVENT", "UID:b@test", "DTSTART:20270301T090000", "SUMMARY:Zeker", "STATUS:CONFIRMED", "END:VEVENT")).afspraken;
    expect(leesEigenschappen(a).voorlopig).toBeUndefined();
    expect(schrijfIcs([a], { zone: null })).toContain("STATUS:CONFIRMED\r\n");
    const voorlopig = { ...a, extra: zetEigenschappen(a.extra, { ...leesEigenschappen(a), voorlopig: true }) };
    expect(schrijfIcs([voorlopig], { zone: null }).match(/^STATUS:.*$/gm)).toEqual(["STATUS:TENTATIVE"]);
  });

  it("een afzegging heeft alleen STATUS:CANCELLED", () => {
    const a: Afspraak = { id: "z@test", titel: "Weg", heleDag: false, begin: "2027-03-01T09:00", eind: "2027-03-01T10:00", gewijzigd: "2027-01-01T00:00:00.000Z", extra: ["STATUS:TENTATIVE"] };
    expect(schrijfIcs([a], { zone: null, methode: "CANCEL" }).match(/^STATUS:.*$/gm)).toEqual(["STATUS:CANCELLED"]);
  });

  it("een afgezegde afspraak zonder RECURRENCE-ID blijft afgezegd", () => {
    const u = leesIcs(kalender("BEGIN:VEVENT", "UID:x@test", "DTSTART:20270301T090000", "STATUS:CANCELLED", "END:VEVENT"));
    expect(u.afspraken).toEqual([]);
    expect(u.afgezegd).toEqual(["x@test"]);
  });
});

describe("parameters, agendaregels en onbekende onderdelen blijven bewaard (#100)", () => {
  const bron = kalender(
    "PRODID:-//Iemand//NL",
    "X-WR-CALNAME:Werk",
    "X-WR-TIMEZONE:Europe/Amsterdam",
    "BEGIN:VEVENT",
    "UID:p@test",
    "DTSTART:20270301T090000",
    "DTEND:20270301T100000",
    "SUMMARY:Overleg",
    'ORGANIZER;CN="de Vries, Eva";SENT-BY="mailto:sec@voorbeeld.nl":mailto:eva@voorbeeld.nl',
    "ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=OPT-PARTICIPANT;PARTSTAT=ACCEPTED;RSVP=FALSE;CN=Tom:mailto:tom@voorbeeld.nl",
    "ATTENDEE;CUTYPE=ROOM;ROLE=NON-PARTICIPANT;CN=Zaal 2:mailto:zaal2@voorbeeld.nl",
    "END:VEVENT",
    "BEGIN:VJOURNAL",
    "UID:j@test",
    "SUMMARY:Notitie",
    "END:VJOURNAL",
    "BEGIN:VFREEBUSY",
    "UID:f@test",
    "FREEBUSY:20270301T080000Z/PT1H",
    "END:VFREEBUSY",
  );

  it("schrijft CN, ROLE, CUTYPE en RSVP terug; PARTSTAT volgt het antwoord", () => {
    const u = leesIcs(bron);
    const [a] = u.afspraken;
    expect(a.organisatorparams).toBe('CN="de Vries, Eva";SENT-BY="mailto:sec@voorbeeld.nl"');
    expect(a.deelnemerparams).toEqual({ "tom@voorbeeld.nl": "CUTYPE=INDIVIDUAL;ROLE=OPT-PARTICIPANT;RSVP=FALSE;CN=Tom", "zaal2@voorbeeld.nl": "CUTYPE=ROOM;ROLE=NON-PARTICIPANT;CN=Zaal 2" });
    const tekst = ontvouw(schrijfIcs([a], { zone: null }));
    expect(tekst).toContain('ORGANIZER;CN="de Vries, Eva";SENT-BY="mailto:sec@voorbeeld.nl":mailto:eva@voorbeeld.nl\r\n');
    expect(tekst).toContain("ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=OPT-PARTICIPANT;RSVP=FALSE;CN=Tom;PARTSTAT=ACCEPTED:mailto:tom@voorbeeld.nl\r\n");
    expect(tekst).toContain("ATTENDEE;CUTYPE=ROOM;ROLE=NON-PARTICIPANT;CN=Zaal 2;PARTSTAT=NEEDS-ACTION:mailto:zaal2@voorbeeld.nl\r\n");
    const [terug] = leesIcs(tekst).afspraken;
    expect(terug.deelnemerparams).toEqual(a.deelnemerparams);
    expect(terug.deelnemerstatus).toEqual({ "tom@voorbeeld.nl": "ACCEPTED" });
    expect(terug.organisatorparams).toBe(a.organisatorparams);
  });

  it("bewaart regels op agendaniveau en schrijft ze terug", () => {
    const u = leesIcs(bron);
    expect(u.kalenderregels).toEqual(["X-WR-CALNAME:Werk", "X-WR-TIMEZONE:Europe/Amsterdam"]);
    expect(u.afspraken[0].kalenderregels).toEqual(u.kalenderregels);
    const tekst = schrijfIcs(u.afspraken, { zone: null });
    expect(tekst).toContain("CALSCALE:GREGORIAN\r\nX-WR-CALNAME:Werk\r\nX-WR-TIMEZONE:Europe/Amsterdam\r\n");
    // Afspraken uit verschillende bronnen: geen gedeelde agendanaam.
    const ander: Afspraak = { id: "o@test", titel: "Los", heleDag: true, begin: "2027-03-02", eind: "2027-03-03", gewijzigd: "2027-01-01T00:00:00.000Z" };
    expect(schrijfIcs([...u.afspraken, ander], { zone: null })).not.toContain("X-WR-CALNAME");
    expect(schrijfIcs([ander], { zone: null, kalenderregels: ["X-WR-CALNAME:Privé"] })).toContain("X-WR-CALNAME:Privé\r\n");
  });

  it("bewaart VJOURNAL en VFREEBUSY en schrijft ze ongewijzigd terug", () => {
    const u = leesIcs(bron);
    expect(u.afspraken).toHaveLength(1);
    expect(u.componenten).toEqual([
      ["BEGIN:VJOURNAL", "UID:j@test", "SUMMARY:Notitie", "END:VJOURNAL"],
      ["BEGIN:VFREEBUSY", "UID:f@test", "FREEBUSY:20270301T080000Z/PT1H", "END:VFREEBUSY"],
    ]);
    const tekst = schrijfIcs(u.afspraken, { zone: null, componenten: u.componenten });
    expect(tekst).toContain("END:VEVENT\r\nBEGIN:VJOURNAL\r\nUID:j@test\r\nSUMMARY:Notitie\r\nEND:VJOURNAL\r\nBEGIN:VFREEBUSY\r\n");
    expect(leesIcs(tekst).componenten).toEqual(u.componenten);
  });

  it("UNTIL is een DATE bij hele dagen en een UTC-tijd bij een begin met TZID", () => {
    const basis: Afspraak = { id: "u@test", titel: "Reeks", heleDag: true, begin: "2027-01-04", eind: "2027-01-05", gewijzigd: "2027-01-01T00:00:00.000Z", herhaling: { freq: "week", interval: 1, dagen: [1], tot: "2027-01-31" } };
    expect(schrijfIcs([basis], { zone: "Europe/Amsterdam" })).toContain("RRULE:FREQ=WEEKLY;BYDAY=MO;UNTIL=20270131\r\n");
    const metTijd: Afspraak = { ...basis, heleDag: false, begin: "2027-01-04T09:00", eind: "2027-01-04T10:00" };
    const eindeDag = new Date(2027, 0, 31, 23, 59, 59).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    expect(schrijfIcs([metTijd], { zone: "Europe/Amsterdam" })).toContain(`RRULE:FREQ=WEEKLY;BYDAY=MO;UNTIL=${eindeDag}\r\n`);
    expect(schrijfIcs([metTijd], { zone: null })).toContain("RRULE:FREQ=WEEKLY;BYDAY=MO;UNTIL=20270131T235959\r\n");
    // En het teruglezen kent dezelfde laatste dag.
    expect(leesIcs(schrijfIcs([basis], { zone: "Europe/Amsterdam" })).afspraken[0].herhaling?.tot).toBe("2027-01-31");
  });
});

describe("gewijzigde, afgezegde en extra keren; meer regeldelen (#98)", () => {
  const serie = (...meer: string[]) =>
    kalender(
      "BEGIN:VEVENT",
      "UID:s@test",
      "DTSTART:20270301T090000",
      "DTEND:20270301T100000",
      "SUMMARY:Wekelijks",
      "RRULE:FREQ=WEEKLY;COUNT=4",
      "END:VEVENT",
      ...meer,
    );

  it("schrijft een gewijzigde keer alleen als RECURRENCE-ID-item, niet ook als EXDATE", () => {
    const u = leesIcs(serie("BEGIN:VEVENT", "UID:s@test", "RECURRENCE-ID:20270308T090000", "DTSTART:20270308T110000", "DTEND:20270308T120000", "SUMMARY:Later", "END:VEVENT"));
    expect(u.afspraken.map((a) => a.id)).toEqual(["s@test", "s@test#2027-03-08T09:00"]);
    const keren = kerenVan(u.afspraken[0], new Date(2027, 2, 1), new Date(2027, 3, 1)).map((v) => v.sleutel);
    expect(keren).toEqual(["2027-03-01T09:00", "2027-03-15T09:00", "2027-03-22T09:00"]);
    const tekst = schrijfIcs(u.afspraken, { zone: null });
    expect(tekst).not.toContain("EXDATE");
    expect(tekst).toContain("RECURRENCE-ID:20270308T090000\r\n");
    // Teruglezen: dezelfde keren.
    const terug = leesIcs(tekst).afspraken;
    expect(kerenVan(terug[0], new Date(2027, 2, 1), new Date(2027, 3, 1)).map((v) => v.sleutel)).toEqual(keren);
    // Gaat de reeks zonder die keer weg, dan blijft het een EXDATE.
    expect(schrijfIcs([u.afspraken[0]], { zone: null })).toContain("EXDATE:20270308T090000\r\n");
  });

  it("een afgezegde losse keer valt weg in plaats van als afspraak te verschijnen", () => {
    const u = leesIcs(serie("BEGIN:VEVENT", "UID:s@test", "RECURRENCE-ID:20270315T090000", "DTSTART:20270315T090000", "DTEND:20270315T100000", "STATUS:CANCELLED", "SUMMARY:Wekelijks", "END:VEVENT"));
    expect(u.afspraken.map((a) => a.id)).toEqual(["s@test"]);
    expect(dagen(u.afspraken[0], new Date(2027, 2, 1), new Date(2027, 3, 1))).toEqual(["2027-03-01", "2027-03-08", "2027-03-22"]);
    expect(schrijfIcs(u.afspraken, { zone: null })).toContain("EXDATE:20270315T090000\r\n");
    // Zonder reeks in het bestand: de keer gaat als afgezegd terug.
    const los = leesIcs(kalender("BEGIN:VEVENT", "UID:s@test", "RECURRENCE-ID:20270315T090000", "DTSTART:20270315T090000", "STATUS:CANCELLED", "END:VEVENT"));
    expect(los.afspraken).toEqual([]);
    expect(los.afgezegd).toEqual(["s@test#2027-03-15T09:00"]);
  });

  it("BYDAY met meer rangnummers: de eerste en derde maandag", () => {
    const a = reeks("20270104T190000", "FREQ=MONTHLY;BYDAY=1MO,3MO");
    expect(a.herhaling?.delen).toEqual({ ndeDagen: [{ nde: 1, dag: 1 }, { nde: 3, dag: 1 }] });
    expect(dagen(a, new Date(2027, 0, 1), new Date(2027, 3, 1))).toEqual(["2027-01-04", "2027-01-18", "2027-02-01", "2027-02-15", "2027-03-01", "2027-03-15"]);
    expect(/RRULE:(.*)\r\n/.exec(schrijfIcs([a], { zone: null }))?.[1]).toBe("FREQ=MONTHLY;BYDAY=1MO,3MO");
  });

  it("BYDAY met rangnummer binnen het jaar en gemengd met een gewone weekdag", () => {
    expect(dagen(reeks("20270101T090000", "FREQ=YEARLY;BYDAY=1MO,-1FR"), new Date(2027, 0, 1), new Date(2029, 0, 1))).toEqual(["2027-01-04", "2027-12-31", "2028-01-03", "2028-12-29"]);
    expect(dagen(reeks("20270201T090000", "FREQ=MONTHLY;BYDAY=-1FR,MO;COUNT=6"), new Date(2027, 0, 1), new Date(2028, 0, 1))).toEqual(["2027-02-01", "2027-02-08", "2027-02-15", "2027-02-22", "2027-02-26", "2027-03-01"]);
  });

  it("RDATE: extra keren naast de reeks, ook bewaard bij het schrijven", () => {
    const a = reeks("20270301T090000", "FREQ=WEEKLY;COUNT=2", "RDATE:20270305T140000,20270320T090000");
    expect(a.losseKeren).toEqual(["2027-03-05T14:00", "2027-03-20T09:00"]);
    expect(tijden(a, new Date(2027, 2, 1), new Date(2027, 3, 1))).toEqual(["2027-03-01T09:00", "2027-03-05T14:00", "2027-03-08T09:00", "2027-03-20T09:00"]);
    const tekst = schrijfIcs([a], { zone: null });
    expect(tekst).toContain("RDATE:20270305T140000\r\nRDATE:20270320T090000\r\n");
    expect(leesIcs(tekst).afspraken[0].losseKeren).toEqual(a.losseKeren);
    // Een RDATE zonder RRULE telt ook, en een periode gaat ongewijzigd mee.
    const [los] = leesIcs(kalender("BEGIN:VEVENT", "UID:l@test", "DTSTART:20270301T090000", "DURATION:PT1H", "RDATE:20270310T090000", "RDATE;VALUE=PERIOD:20270312T090000/PT1H", "END:VEVENT")).afspraken;
    expect(tijden(los, new Date(2027, 2, 1), new Date(2027, 3, 1))).toEqual(["2027-03-01T09:00", "2027-03-10T09:00"]);
    expect(los.extra).toEqual(["RDATE;VALUE=PERIOD:20270312T090000/PT1H"]);
  });

  it("BYWEEKNO: de maandag van week 21", () => {
    const a = reeks("20260518T090000", "FREQ=YEARLY;BYWEEKNO=21;BYDAY=MO");
    expect(a.herhaling?.delen).toEqual({ weekdagen: [1], weken: [21] });
    expect(dagen(a, new Date(2026, 0, 1), new Date(2030, 0, 1))).toEqual(["2026-05-18", "2027-05-24", "2028-05-22", "2029-05-21"]);
    expect(/RRULE:(.*)\r\n/.exec(schrijfIcs([a], { zone: null }))?.[1]).toBe("FREQ=YEARLY;BYWEEKNO=21;BYDAY=MO");
    // Zonder BYDAY de weekdag van de eerste keer; de laatste week van het jaar.
    expect(dagen(reeks("20261228T090000", "FREQ=YEARLY;BYWEEKNO=-1"), new Date(2026, 0, 1), new Date(2029, 0, 1))).toEqual(["2026-12-28", "2027-12-27", "2028-12-25"]);
  });

  it("BYHOUR en BYMINUTE: meer tijden op een dag", () => {
    const a = reeks("20270301T090000", "FREQ=DAILY;BYHOUR=9,13;BYMINUTE=0,30;COUNT=6");
    expect(a.herhaling?.delen).toEqual({ uren: [9, 13], minuten: [0, 30] });
    expect(tijden(a, new Date(2027, 2, 1), new Date(2027, 2, 5))).toEqual(["2027-03-01T09:00", "2027-03-01T09:30", "2027-03-01T13:00", "2027-03-01T13:30", "2027-03-02T09:00", "2027-03-02T09:30"]);
    expect(/RRULE:(.*)\r\n/.exec(schrijfIcs([a], { zone: null }))?.[1]).toBe("FREQ=DAILY;BYHOUR=9,13;BYMINUTE=0,30;COUNT=6");
    expect(tijden(reeks("20270301T080000", "FREQ=WEEKLY;BYDAY=MO;BYHOUR=8,17"), new Date(2027, 2, 1), new Date(2027, 2, 9))).toEqual(["2027-03-01T08:00", "2027-03-01T17:00", "2027-03-08T08:00", "2027-03-08T17:00"]);
  });

  it("FREQ=HOURLY en MINUTELY, met filters en een bovengrens per venster", () => {
    const uur = reeks("20270301T090000", "FREQ=HOURLY;INTERVAL=2;BYHOUR=9,11,13,15");
    expect(uur.herhaling).toMatchObject({ freq: "uur", interval: 2 });
    expect(tijden(uur, new Date(2027, 2, 1), new Date(2027, 2, 2, 12))).toEqual(["2027-03-01T09:00", "2027-03-01T11:00", "2027-03-01T13:00", "2027-03-01T15:00", "2027-03-02T09:00", "2027-03-02T11:00"]);
    expect(/RRULE:(.*)\r\n/.exec(schrijfIcs([uur], { zone: null }))?.[1]).toBe("FREQ=HOURLY;INTERVAL=2;BYHOUR=9,11,13,15");
    const minuut = reeks("20270301T090000", "FREQ=MINUTELY;INTERVAL=15;COUNT=5");
    expect(tijden(minuut, new Date(2027, 2, 1), new Date(2027, 2, 2))).toEqual(["2027-03-01T09:00", "2027-03-01T09:15", "2027-03-01T09:30", "2027-03-01T09:45", "2027-03-01T10:00"]);
    // Ver na het begin: alleen de keren in het venster, zonder alles vanaf het begin af te lopen.
    const altijd = reeks("20200101T000000", "FREQ=MINUTELY");
    const venster = kerenVan(altijd, new Date(2027, 2, 1, 12), new Date(2027, 2, 1, 12, 5));
    // Elke keer duurt een uur: van 11:01 (eindigt na 12:00) tot en met 12:04.
    expect(venster).toHaveLength(64);
    expect(tijdTekst(venster[0].begin)).toBe("2027-03-01T11:01");
    expect(tijdTekst(venster.at(-1)!.begin)).toBe("2027-03-01T12:04");
    // Een hele week per minuut blijft begrensd.
    expect(kerenVan(altijd, new Date(2027, 2, 1), new Date(2027, 2, 8)).length).toBeLessThanOrEqual(5000);
  });
});

describe("een reeks in een andere tijdzone (#101)", () => {
  /** Uur en minuut van een tijdstip op de wandklok van New York. */
  const inNewYork = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);

  it("herhaalt op de wandklok van New York, ook in de weken dat de VS en de EU verschillen", () => {
    const [a] = leesIcs(
      kalender("BEGIN:VEVENT", "UID:ny@test", "DTSTART;TZID=America/New_York:20270301T090000", "DTEND;TZID=America/New_York:20270301T100000", "SUMMARY:Standup", "RRULE:FREQ=WEEKLY;BYDAY=MO;COUNT=6", "END:VEVENT"),
    ).afspraken;
    expect(a.tijdzone).toBe("America/New_York");
    const keren = kerenVan(a, new Date(2027, 1, 20), new Date(2027, 4, 1));
    expect(keren).toHaveLength(6);
    // 1, 8 maart: beide wintertijd; 15, 22 maart: alleen de VS zomertijd; 29 maart, 5 april: beide zomertijd.
    expect(keren.map((v) => inNewYork(v.begin))).toEqual(["09:00", "09:00", "09:00", "09:00", "09:00", "09:00"]);
    expect(keren.map((v) => v.begin.toISOString())).toEqual([
      "2027-03-01T14:00:00.000Z",
      "2027-03-08T14:00:00.000Z",
      "2027-03-15T13:00:00.000Z",
      "2027-03-22T13:00:00.000Z",
      "2027-03-29T13:00:00.000Z",
      "2027-04-05T13:00:00.000Z",
    ]);
    // De duur blijft een uur.
    expect(keren.every((v) => v.eind.getTime() - v.begin.getTime() === 3_600_000)).toBe(true);
  });

  it("een overgeslagen keer gebruikt de lokale tijd van die keer", () => {
    const [a] = leesIcs(
      kalender("BEGIN:VEVENT", "UID:ny@test", "DTSTART;TZID=America/New_York:20270301T090000", "DURATION:PT1H", "RRULE:FREQ=WEEKLY;COUNT=4", "EXDATE;TZID=America/New_York:20270315T090000", "END:VEVENT"),
    ).afspraken;
    expect(kerenVan(a, new Date(2027, 1, 20), new Date(2027, 4, 1)).map((v) => v.begin.toISOString())).toEqual([
      "2027-03-01T14:00:00.000Z",
      "2027-03-08T14:00:00.000Z",
      "2027-03-22T13:00:00.000Z",
    ]);
  });

  it("schrijft de reeks terug in haar eigen zone, zodat ze daar blijft herhalen", () => {
    const [a] = leesIcs(
      kalender("BEGIN:VEVENT", "UID:ny@test", "DTSTART;TZID=America/New_York:20270301T090000", "DURATION:PT1H", "RRULE:FREQ=WEEKLY;COUNT=6", "END:VEVENT"),
    ).afspraken;
    const tekst = schrijfIcs([a], { zone: "Asia/Tokyo" });
    expect(tekst).toContain("TZID:America/New_York\r\n");
    expect(tekst).toContain("DTSTART;TZID=America/New_York:20270301T090000\r\n");
    const [terug] = leesIcs(tekst).afspraken;
    expect(kerenVan(terug, new Date(2027, 1, 20), new Date(2027, 4, 1)).map((v) => inNewYork(v.begin))).toEqual(Array(6).fill("09:00"));
  });
});

describe("uitzonderingen over de klokwissel na opnieuw openen (#94, #98, #101)", () => {
  const uitpakken = (tekst: string) => {
    const afspraken = leesIcs(tekst).afspraken;
    return voorkomens(afspraken, new Date(2027, 0, 1), new Date(2028, 0, 1))
      .map((v) => v.afspraak.heleDag ? datumTekst(v.begin) : v.begin.toISOString());
  };

  it.each([
    { start: "20270314", weg: "20270321", los: "20270328", eerste: "2027-03-14T08:00", later: "2027-03-28T10:00", laatste: "2027-04-04T07:00" },
    { start: "20271017", weg: "20271024", los: "20271031", eerste: "2027-10-17T07:00", later: "2027-10-31T11:00", laatste: "2027-11-07T08:00" },
  ])("houdt 09:00 Amsterdam, de overgeslagen en de verplaatste keer rond $los", ({ start, weg, los, eerste, later, laatste }) => {
    const bron = kalender(
      "BEGIN:VEVENT", "UID:klok@test", `DTSTART;TZID=Europe/Amsterdam:${start}T090000`, "DURATION:PT1H",
      "RRULE:FREQ=WEEKLY;COUNT=4", `EXDATE;TZID=Europe/Amsterdam:${weg}T090000`, "END:VEVENT",
      "BEGIN:VEVENT", "UID:klok@test", `RECURRENCE-ID;TZID=Europe/Amsterdam:${los}T090000`,
      `DTSTART;TZID=Europe/Amsterdam:${los}T120000`, "DURATION:PT1H", "END:VEVENT",
    );
    const verwacht = [eerste, later, laatste].map((tijd) => tijd + ":00.000Z");
    expect(uitpakken(bron)).toEqual(verwacht);
    const tekst = schrijfIcs(leesIcs(bron).afspraken, { zone: "Asia/Tokyo" });
    expect(tekst.match(/^EXDATE.*$/gm)).toEqual([`EXDATE;TZID=Europe/Amsterdam:${weg}T090000`]);
    expect(uitpakken(tekst)).toEqual(verwacht);
  });

  it("verplaatst één keer naar de hele dag zonder het oorspronkelijke tijdslot te herstellen", () => {
    const bron = kalender(
      "BEGIN:VEVENT", "UID:klok@test", "DTSTART;TZID=Europe/Amsterdam:20270321T090000", "DURATION:PT1H",
      "RRULE:FREQ=WEEKLY;COUNT=3", "END:VEVENT",
      "BEGIN:VEVENT", "UID:klok@test", "RECURRENCE-ID;TZID=Europe/Amsterdam:20270328T090000",
      "DTSTART;VALUE=DATE:20270329", "DTEND;VALUE=DATE:20270330", "END:VEVENT",
    );
    const verwacht = ["2027-03-29", "2027-03-21T08:00:00.000Z", "2027-04-04T07:00:00.000Z"];
    expect(uitpakken(bron)).toEqual(verwacht);
    const tekst = schrijfIcs(leesIcs(bron).afspraken, { zone: "Asia/Tokyo" });
    expect(uitpakken(tekst)).toEqual(verwacht);
    expect(tekst).toContain("RECURRENCE-ID;TZID=Europe/Amsterdam:20270328T090000\r\n");
    expect(tekst).not.toContain("EXDATE");
  });

  it("behoudt zonder meegeleverde reeks de oorspronkelijke sleutel van een losse keer", () => {
    const bron = kalender(
      "BEGIN:VEVENT", "UID:tijd@test", "RECURRENCE-ID;TZID=Europe/Amsterdam:20270328T090000",
      "DTSTART;VALUE=DATE:20270329", "DTEND;VALUE=DATE:20270330", "END:VEVENT",
      "BEGIN:VEVENT", "UID:dag@test", "RECURRENCE-ID;VALUE=DATE:20271031",
      "DTSTART;TZID=Europe/Amsterdam:20271101T120000", "DURATION:PT1H", "END:VEVENT",
    );
    for (const los of leesIcs(bron).afspraken) {
      const tekst = schrijfIcs([los], { zone: "Asia/Tokyo" });
      expect(leesIcs(tekst).afspraken.map((a) => a.id)).toEqual([los.id]);
      if (los.heleDag) expect(tekst).toContain("TZID:Asia/Tokyo\r\n");
    }
  });

  it("verplaatst één hele dag naar een tijdslot zonder de oorspronkelijke hele dag te herstellen", () => {
    const bron = kalender(
      "BEGIN:VEVENT", "UID:dag@test", "DTSTART;VALUE=DATE:20271024", "DTEND;VALUE=DATE:20271025",
      "RRULE:FREQ=WEEKLY;COUNT=3", "END:VEVENT",
      "BEGIN:VEVENT", "UID:dag@test", "RECURRENCE-ID;VALUE=DATE:20271031",
      "DTSTART;TZID=Europe/Amsterdam:20271101T120000", "DURATION:PT1H", "END:VEVENT",
    );
    const verwacht = ["2027-10-24", "2027-11-07", "2027-11-01T11:00:00.000Z"];
    expect(uitpakken(bron)).toEqual(verwacht);
    const tekst = schrijfIcs(leesIcs(bron).afspraken, { zone: "Asia/Tokyo" });
    expect(uitpakken(tekst)).toEqual(verwacht);
    expect(tekst).toContain("RECURRENCE-ID;VALUE=DATE:20271031\r\n");
    expect(tekst).not.toContain("EXDATE");
  });
});

describe("versie van een uitnodiging (#104)", () => {
  const a: Afspraak = { id: "q@test", titel: "Overleg", heleDag: false, begin: "2027-03-01T09:00", eind: "2027-03-01T10:00", gewijzigd: "2027-01-01T00:00:00.000Z" };

  it("leest SEQUENCE, schrijft het terug en hoogt op", () => {
    const [gelezen] = leesIcs(kalender("BEGIN:VEVENT", "UID:q@test", "DTSTART:20270301T090000", "SEQUENCE:3", "END:VEVENT")).afspraken;
    expect(gelezen.versie).toBe(3);
    expect(gelezen.extra).toBeUndefined();
    expect(schrijfIcs([gelezen], { zone: null })).toContain("SEQUENCE:3\r\n");
    expect(volgendeVersie(gelezen).versie).toBe(4);
    expect(volgendeVersie(a).versie).toBe(1);
    expect(schrijfIcs([a], { zone: null })).not.toContain("SEQUENCE");
    expect(leesIcs(schrijfIcs([volgendeVersie(gelezen)], { zone: null, methode: "REQUEST" })).afspraken[0].versie).toBe(4);
  });

  it("een afzegging krijgt een hogere versie dan de laatste uitnodiging", () => {
    expect(schrijfIcs([{ ...a, versie: 2 }], { zone: null, methode: "CANCEL" })).toContain("SEQUENCE:3\r\n");
    expect(schrijfIcs([a], { zone: null, methode: "CANCEL" })).toContain("SEQUENCE:1\r\n");
  });

  it("weet welke wijzigingen een bijgewerkte uitnodiging vragen", () => {
    expect(ingrijpendGewijzigd(a, { ...a, begin: "2027-03-01T10:00", eind: "2027-03-01T11:00" })).toBe(true);
    expect(ingrijpendGewijzigd(a, { ...a, locatie: "Zaal 2" })).toBe(true);
    expect(ingrijpendGewijzigd(a, { ...a, herhaling: { freq: "week", interval: 1 } })).toBe(true);
    expect(ingrijpendGewijzigd(a, { ...a, extra: ["STATUS:TENTATIVE"] })).toBe(true);
    expect(ingrijpendGewijzigd(a, { ...a, notitie: "Agenda volgt", gewijzigd: "2027-02-01T00:00:00.000Z", extra: ["COLOR:teal"] })).toBe(false);
  });
});
