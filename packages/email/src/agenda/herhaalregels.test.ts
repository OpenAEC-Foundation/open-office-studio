import { describe, expect, it } from "vitest";
import { leesIcs, schrijfIcs } from "./ics";
import { datumTekst, kapReeksAf, kerenVan } from "./model";

/** Een afspraak met een zwevende begintijd (geen zone), zodat de uitkomst op elk systeem gelijk is. */
const metRegel = (start: string, regel: string) =>
  leesIcs(["BEGIN:VCALENDAR", "VERSION:2.0", "BEGIN:VEVENT", "UID:r@test", `DTSTART:${start}`, "DURATION:PT1H", "SUMMARY:Reeks", `RRULE:${regel}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n")).afspraken[0];
const dagen = (start: string, regel: string, van: [number, number, number], tot: [number, number, number]) =>
  kerenVan(metRegel(start, regel), new Date(...van), new Date(...tot)).map((v) => datumTekst(v.begin));
const regelIn = (tekst: string) => /RRULE:(.*)\r\n/.exec(tekst)?.[1];

describe("herhaalregels met BYMONTH, BYMONTHDAY, BYSETPOS en BYYEARDAY (#98)", () => {
  it("meer dagen van de maand, ook geteld vanaf het einde", () => {
    expect(dagen("20260101T090000", "FREQ=MONTHLY;BYMONTHDAY=1,15,-1", [2026, 0, 1], [2026, 2, 1])).toEqual(["2026-01-01", "2026-01-15", "2026-01-31", "2026-02-01", "2026-02-15", "2026-02-28"]);
  });

  it("een jaarregel in meer maanden", () => {
    expect(dagen("20260310T090000", "FREQ=YEARLY;BYMONTH=3,9", [2026, 0, 1], [2027, 5, 1])).toEqual(["2026-03-10", "2026-09-10", "2027-03-10"]);
  });

  it("de laatste werkdag van de maand (BYSETPOS met BYDAY)", () => {
    expect(dagen("20260130T170000", "FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1", [2026, 0, 1], [2026, 5, 1])).toEqual(["2026-01-30", "2026-02-27", "2026-03-31", "2026-04-30", "2026-05-29"]);
  });

  it("dagen van het jaar, met een aantal keren", () => {
    expect(dagen("20260101T090000", "FREQ=YEARLY;BYYEARDAY=1,100,-1;COUNT=4", [2026, 0, 1], [2030, 0, 1])).toEqual(["2026-01-01", "2026-04-10", "2026-12-31", "2027-01-01"]);
  });

  it("de n-de weekdag van een maand, elk jaar", () => {
    expect(dagen("20261126T180000", "FREQ=YEARLY;BYMONTH=11;BYDAY=4TH", [2026, 0, 1], [2028, 0, 1])).toEqual(["2026-11-26", "2027-11-25"]);
  });

  it("een weekregel die alleen in bepaalde maanden geldt", () => {
    expect(dagen("20260105T090000", "FREQ=WEEKLY;BYDAY=MO;BYMONTH=1;COUNT=5", [2026, 0, 1], [2028, 0, 1])).toEqual(["2026-01-05", "2026-01-12", "2026-01-19", "2026-01-26", "2027-01-04"]);
  });

  it("een keer binnen het venster ver na het begin", () => {
    expect(dagen("20200101T090000", "FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=-1", [2026, 4, 1], [2026, 8, 1])).toEqual(["2026-05-31", "2026-07-31"]);
  });

  it("schrijft de delen terug, met de onbekende delen erbij", () => {
    const a = metRegel("20260130T170000", "FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1;WKST=MO");
    expect(a.herhaling).toMatchObject({ freq: "maand", delen: { weekdagen: [1, 2, 3, 4, 5], positie: [-1] }, rest: ["WKST=MO"] });
    expect(regelIn(schrijfIcs([a], { zone: null }))).toBe("FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1;WKST=MO");
    expect(regelIn(schrijfIcs([metRegel("20260101T090000", "FREQ=YEARLY;BYYEARDAY=1,100,-1;COUNT=4")], { zone: null }))).toBe("FREQ=YEARLY;BYYEARDAY=1,100,-1;COUNT=4");
  });

  it("houdt WKST en X-delen van een gewone regel, die in het venster te bewerken blijft", () => {
    const a = metRegel("20260105T090000", "FREQ=WEEKLY;BYDAY=MO,WE;WKST=SU;X-EIGEN=1");
    expect(a.herhaling).toEqual({ freq: "week", interval: 1, dagen: [1, 3], rest: ["WKST=SU", "X-EIGEN=1"] });
    expect(regelIn(schrijfIcs([a], { zone: null }))).toBe("FREQ=WEEKLY;BYDAY=MO,WE;WKST=SU;X-EIGEN=1");
  });

  it("een afgekapte reeks stopt en krijgt een einddatum in het bestand", () => {
    const a = metRegel("20260101T090000", "FREQ=MONTHLY;BYMONTHDAY=1,15");
    const kort = kapReeksAf(a, new Date(2026, 1, 15, 9))!;
    expect(kerenVan(kort, new Date(2026, 0, 1), new Date(2027, 0, 1)).map((v) => datumTekst(v.begin))).toEqual(["2026-01-01", "2026-01-15", "2026-02-01"]);
    expect(regelIn(schrijfIcs([kort], { zone: null }))).toBe("FREQ=MONTHLY;BYMONTHDAY=1,15;UNTIL=20260214T235959");
  });

  it("wat de eerste keer al zegt, blijft een gewone regel", () => {
    expect(metRegel("20261225T090000", "FREQ=YEARLY;BYMONTH=12;BYMONTHDAY=25").herhaling).toEqual({ freq: "jaar", interval: 1 });
    expect(metRegel("20261203T090000", "FREQ=MONTHLY;BYMONTHDAY=3").herhaling).toEqual({ freq: "maand", interval: 1 });
  });

  it("een regel met een deel dat de agenda niet uitrekent, blijft zoals ze is", () => {
    const a = metRegel("20260518T090000", "FREQ=YEARLY;BYMONTH=5;BYSECOND=0,30");
    expect(a.herhaling?.bronregel).toBe("FREQ=YEARLY;BYMONTH=5;BYSECOND=0,30");
    expect(a.herhaling?.delen).toBeUndefined();
    expect(kerenVan(a, new Date(2026, 0, 1), new Date(2030, 0, 1))).toHaveLength(1);
    expect(regelIn(schrijfIcs([a], { zone: null }))).toBe("FREQ=YEARLY;BYMONTH=5;BYSECOND=0,30");
    expect(metRegel("20260518T090000", "FREQ=MONTHLY;BYMONTHDAY=40").herhaling?.delen).toBeUndefined();
  });
});
