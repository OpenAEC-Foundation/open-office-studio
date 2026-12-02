import { describe, expect, it } from "vitest";
import { isAgendaBijlage, leesIcs, schrijfIcs, vouw } from "./ics";
import { heleDagOp, isoWeek, kerenVan, leesTijd, plaatsNaastElkaar, uurOpRaster, voorkomens, type Afspraak } from "./model";
import { importVoorbeeld, voegSamen } from "./opslag";

const basis = (deel: Partial<Afspraak>): Afspraak => ({
  id: "a@test",
  titel: "Overleg",
  heleDag: false,
  begin: "2026-12-01T10:00",
  eind: "2026-12-01T11:00",
  gewijzigd: "2026-12-01T00:00:00.000Z",
  ...deel,
});
const dagen = (lijst: { begin: Date }[]) => lijst.map((v) => `${v.begin.getFullYear()}-${String(v.begin.getMonth() + 1).padStart(2, "0")}-${String(v.begin.getDate()).padStart(2, "0")}`);
const ics = (...regels: string[]) => ["BEGIN:VCALENDAR", "VERSION:2.0", ...regels, "END:VCALENDAR"].join("\r\n");

describe("herhalingen", () => {
  it("wekelijks op meerdere dagen met een aantal", () => {
    const a = basis({ begin: "2026-12-01T10:00", herhaling: { freq: "week", interval: 1, dagen: [2, 4], aantal: 4 } });
    expect(dagen(kerenVan(a, new Date(2026, 11, 1), new Date(2027, 0, 1)))).toEqual(["2026-12-01", "2026-12-03", "2026-12-08", "2026-12-10"]);
  });

  it("om de week, met een overgeslagen keer en een einddatum", () => {
    const a = basis({ herhaling: { freq: "week", interval: 2, tot: "2027-01-15" }, uitzonderingen: ["2026-12-15T10:00"] });
    expect(dagen(kerenVan(a, new Date(2026, 10, 1), new Date(2027, 2, 1)))).toEqual(["2026-12-01", "2026-12-29", "2027-01-12"]);
  });

  it("maandelijks op de 31e slaat kortere maanden over", () => {
    const a = basis({ begin: "2027-01-31T09:00", eind: "2027-01-31T09:30", herhaling: { freq: "maand", interval: 1, aantal: 3 } });
    expect(dagen(kerenVan(a, new Date(2027, 0, 1), new Date(2028, 0, 1)))).toEqual(["2027-01-31", "2027-03-31", "2027-05-31"]);
  });

  it("maandelijks op de tweede dinsdag en de laatste vrijdag", () => {
    const tweede = basis({ begin: "2026-12-08T09:00", eind: "2026-12-08T10:00", herhaling: { freq: "maand", interval: 1, ndeWeekdag: { nde: 2, dag: 2 }, aantal: 3 } });
    expect(dagen(kerenVan(tweede, new Date(2026, 11, 1), new Date(2027, 5, 1)))).toEqual(["2026-12-08", "2027-01-12", "2027-02-09"]);
    const laatste = basis({ begin: "2026-12-25T09:00", eind: "2026-12-25T10:00", herhaling: { freq: "maand", interval: 1, ndeWeekdag: { nde: -1, dag: 5 }, aantal: 3 } });
    expect(dagen(kerenVan(laatste, new Date(2026, 11, 1), new Date(2027, 5, 1)))).toEqual(["2026-12-25", "2027-01-29", "2027-02-26"]);
  });

  it("houdt de wandkloktijd over de zomertijdwissel", () => {
    const a = basis({ begin: "2027-03-22T09:00", eind: "2027-03-22T10:00", herhaling: { freq: "week", interval: 1, aantal: 2 } });
    const keren = kerenVan(a, new Date(2027, 2, 1), new Date(2027, 4, 1));
    expect(keren.map((k) => k.begin.getHours())).toEqual([9, 9]);
    expect(keren.map((k) => k.eind.getHours())).toEqual([10, 10]);
  });

  it("toont een afspraak van meerdere hele dagen in elke dag van de periode", () => {
    const a = basis({ heleDag: true, begin: "2026-12-24", eind: "2026-12-27" });
    expect(voorkomens([a], new Date(2026, 11, 26), new Date(2026, 11, 27))).toHaveLength(1);
    expect(voorkomens([a], new Date(2026, 11, 27), new Date(2026, 11, 28))).toHaveLength(0);
  });

  it("zet overlappende afspraken naast elkaar", () => {
    const keren = voorkomens(
      [basis({ id: "1" }), basis({ id: "2", begin: "2026-12-01T10:30", eind: "2026-12-01T12:00" }), basis({ id: "3", begin: "2026-12-01T13:00", eind: "2026-12-01T14:00" })],
      new Date(2026, 11, 1),
      new Date(2026, 11, 2),
    );
    const p = plaatsNaastElkaar(keren);
    const van = (id: string) => p.find((x) => x.voorkomen.afspraak.id === id)!;
    expect([van("1").kolom, van("2").kolom, van("1").kolommen]).toEqual([0, 1, 2]);
    expect([van("3").kolom, van("3").kolommen]).toEqual([0, 1]);
  });

  it("geeft ISO-weeknummers", () => {
    expect(isoWeek(new Date(2026, 11, 31))).toBe(53);
    expect(isoWeek(new Date(2027, 0, 4))).toBe(1);
    expect(isoWeek(new Date(2026, 0, 1))).toBe(1);
  });
});

describe("iCalendar lezen", () => {
  it("rekent TZID en UTC om naar lokale tijd", () => {
    const { afspraken } = leesIcs(
      ics(
        "BEGIN:VEVENT",
        "UID:een",
        "DTSTART;TZID=Europe/Amsterdam:20261203T100000",
        "DTEND;TZID=W. Europe Standard Time:20261203T113000",
        "SUMMARY:Bouwvergadering\\, fase 2",
        "LOCATION:Keet\\nNoordzijde",
        "END:VEVENT",
        "BEGIN:VEVENT",
        "UID:twee",
        "DTSTART:20260701T080000Z",
        "DURATION:PT45M",
        "SUMMARY:Zomer",
        "END:VEVENT",
      ),
    );
    expect(afspraken).toHaveLength(2);
    expect(leesTijd(afspraken[0].begin).getTime()).toBe(Date.UTC(2026, 11, 3, 9, 0));
    expect(leesTijd(afspraken[0].eind).getTime()).toBe(Date.UTC(2026, 11, 3, 10, 30));
    expect(afspraken[0].titel).toBe("Bouwvergadering, fase 2");
    expect(afspraken[0].locatie).toBe("Keet\nNoordzijde");
    expect(afspraken[0].tijdzone).toBe("Europe/Amsterdam");
    expect(leesTijd(afspraken[1].begin).getTime()).toBe(Date.UTC(2026, 6, 1, 8, 0));
    expect(leesTijd(afspraken[1].eind).getTime()).toBe(Date.UTC(2026, 6, 1, 8, 45));
  });

  it("leest hele dagen, herhaling, uitzonderingen en een gewijzigde keer", () => {
    const { afspraken } = leesIcs(
      ics(
        "BEGIN:VEVENT",
        "UID:reeks",
        "DTSTART;VALUE=DATE:20261207",
        "DTEND;VALUE=DATE:20261208",
        "RRULE:FREQ=WEEKLY;BYDAY=MO;COUNT=4",
        "EXDATE;VALUE=DATE:20261214",
        "SUMMARY:Weekstart",
        "END:VEVENT",
        "BEGIN:VEVENT",
        "UID:reeks",
        "RECURRENCE-ID;VALUE=DATE:20261221",
        "DTSTART;VALUE=DATE:20261222",
        "DTEND;VALUE=DATE:20261223",
        "SUMMARY:Weekstart (dinsdag)",
        "END:VEVENT",
      ),
    );
    const reeks = afspraken.find((a) => a.id === "reeks")!;
    expect(reeks.heleDag).toBe(true);
    expect(reeks.herhaling).toMatchObject({ freq: "week", dagen: [1], aantal: 4 });
    expect(reeks.uitzonderingen).toEqual(["2026-12-14", "2026-12-21"]);
    expect(afspraken.find((a) => a.id === "reeks#2026-12-21")?.begin).toBe("2026-12-22");
    expect(dagen(voorkomens(afspraken, new Date(2026, 11, 1), new Date(2027, 1, 1)))).toEqual(["2026-12-07", "2026-12-22", "2026-12-28"]);
  });

  it("herkent afzeggingen", () => {
    const uit = leesIcs(["BEGIN:VCALENDAR", "METHOD:CANCEL", "BEGIN:VEVENT", "UID:weg", "DTSTART:20261203T100000Z", "END:VEVENT", "END:VCALENDAR"].join("\n"));
    expect(uit.afspraken).toEqual([]);
    expect(uit.afgezegd).toEqual(["weg"]);
  });

  it("slaat een VEVENT zonder begintijd over in plaats van te falen", () => {
    expect(leesIcs(ics("BEGIN:VEVENT", "UID:x", "SUMMARY:Kapot", "END:VEVENT")).overgeslagen).toBe(1);
    expect(leesIcs("geen agenda").afspraken).toEqual([]);
  });
});

describe("iCalendar schrijven", () => {
  it("bewaart onbekende regels, herinneringen en de herhaling bij heen en terug", () => {
    const bron = ics(
      "BEGIN:VEVENT",
      "UID:rond",
      "DTSTART:20261203T090000Z",
      "DTEND:20261203T100000Z",
      "RRULE:FREQ=MONTHLY;BYDAY=2TU",
      "SUMMARY:Rondje",
      "X-EIGEN-VELD;X-PARAM=1:waarde",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "TRIGGER:-PT15M",
      "END:VALARM",
      "END:VEVENT",
    );
    const eerste = leesIcs(bron).afspraken;
    const tekst = schrijfIcs(eerste, { zone: "Europe/Amsterdam", nu: new Date(Date.UTC(2026, 11, 1)) });
    expect(tekst).toContain("X-EIGEN-VELD;X-PARAM=1:waarde\r\n");
    expect(tekst).toContain("BEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER:-PT15M\r\nEND:VALARM");
    expect(tekst).toContain("RRULE:FREQ=MONTHLY;BYDAY=2TU");
    expect(tekst).toContain("BEGIN:VTIMEZONE\r\nTZID:Europe/Amsterdam");
    expect(tekst).toContain("RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU");
    const tweede = leesIcs(tekst).afspraken;
    expect(tweede.map(({ gewijzigd: _, tijdzone: __, ...rest }) => rest)).toEqual(eerste.map(({ gewijzigd: _, tijdzone: __, ...rest }) => rest));
  });

  it("bewaart een RRULE die de agenda niet zelf uitrekent", () => {
    const [a] = leesIcs(ics("BEGIN:VEVENT", "UID:r", "DTSTART:20261203T090000Z", "RRULE:FREQ=YEARLY;BYMONTH=6;BYMONTHDAY=1,15", "END:VEVENT")).afspraken;
    expect(a.herhaling?.bronregel).toBe("FREQ=YEARLY;BYMONTH=6;BYMONTHDAY=1,15");
    expect(kerenVan(a, new Date(2026, 0, 1), new Date(2030, 0, 1))).toHaveLength(1);
    expect(schrijfIcs([a], { zone: "UTC" })).toContain("RRULE:FREQ=YEARLY;BYMONTH=6;BYMONTHDAY=1,15");
  });

  it("vouwt lange regels op 75 octets zonder een teken te splitsen", () => {
    const lang = `SUMMARY:${"ë".repeat(60)}`;
    const gevouwen = vouw(lang).split("\r\n");
    expect(gevouwen.length).toBeGreaterThan(1);
    for (const r of gevouwen) expect(new TextEncoder().encode(r).length).toBeLessThanOrEqual(75);
    expect(gevouwen.map((r, i) => (i ? r.slice(1) : r)).join("")).toBe(lang);
  });

  it("schrijft hele dagen als datum en escapet tekst", () => {
    const tekst = schrijfIcs([basis({ heleDag: true, begin: "2026-12-24", eind: "2026-12-26", titel: "Kerst; vrij, echt", notitie: "regel 1\nregel 2" })], { zone: null });
    expect(tekst).toContain("DTSTART;VALUE=DATE:20261224");
    expect(tekst).toContain("DTEND;VALUE=DATE:20261226");
    expect(tekst).toContain("SUMMARY:Kerst\\; vrij\\, echt");
    expect(tekst).toContain("DESCRIPTION:regel 1\\nregel 2");
  });

  it("herkent agendabijlagen", () => {
    expect(isAgendaBijlage({ bestandsnaam: "invite.ics", inhoudstype: "application/octet-stream" })).toBe(true);
    expect(isAgendaBijlage({ bestandsnaam: "x", inhoudstype: "text/calendar; method=REQUEST" })).toBe(true);
    expect(isAgendaBijlage({ bestandsnaam: "notities.txt", inhoudstype: "text/plain" })).toBe(false);
  });
});

describe("samenvoegen bij import", () => {
  it("werkt bij op UID, telt ongewijzigd en haalt afgezegde reeksen weg", () => {
    const oud = [basis({ id: "1" }), basis({ id: "2" }), basis({ id: "3" }), basis({ id: "3#2026-12-08T10:00" })];
    const s = voegSamen(oud, [basis({ id: "1", gewijzigd: "later" }), basis({ id: "2", titel: "Nieuw" }), basis({ id: "4" })], ["3"]);
    expect([s.nieuw, s.bijgewerkt, s.ongewijzigd, s.verwijderd]).toEqual([1, 1, 1, 2]);
    expect(s.lijst.map((a) => a.id)).toEqual(["1", "2", "4"]);
  });

  it("geeft vooraf de aantallen en de eerste titels van een import, zonder de agenda te wijzigen", () => {
    const oud = [basis({ id: "1" }), basis({ id: "2" }), basis({ id: "3" })];
    const v = importVoorbeeld(
      oud,
      [
        { afspraken: [basis({ id: "1" }), basis({ id: "2", titel: "Verplaatst" }), basis({ id: "4", titel: "Nieuw A" })] },
        { afspraken: [basis({ id: "5", titel: "Nieuw B" }), basis({ id: "6", titel: "" })], afgezegd: ["3"] },
      ],
      2,
    );
    expect([v.nieuw, v.bijgewerkt, v.ongewijzigd, v.verwijderd]).toEqual([3, 1, 1, 1]);
    expect(v.titels).toEqual(["Verplaatst", "Nieuw A"]);
    expect(v.meer).toBe(2);
    expect(v.lijst.map((a) => a.id)).toEqual(["1", "2", "4", "5", "6"]);
    expect(oud.map((a) => a.titel)).toEqual(["Overleg", "Overleg", "Overleg"]);
  });
});

describe("slepen tussen de baan voor hele dagen en het tijdraster", () => {
  it("maakt van een hele dag op het raster een afspraak van een uur", () => {
    expect(uurOpRaster(new Date(2026, 11, 3, 14, 15))).toEqual({ begin: new Date(2026, 11, 3, 14, 15), eind: new Date(2026, 11, 3, 15, 15) });
    // Onderaan het raster blijft het uur binnen de dag.
    expect(uurOpRaster(new Date(2026, 11, 3, 23, 45))).toEqual({ begin: new Date(2026, 11, 3, 23, 0), eind: new Date(2026, 11, 4, 0, 0) });
    expect(uurOpRaster(new Date(2026, 11, 4, 0, 0)).begin).toEqual(new Date(2026, 11, 4, 0, 0));
  });

  it("maakt van een afspraak met tijd op de baan een hele dag op die dag", () => {
    expect(heleDagOp(new Date(2026, 11, 3, 14, 15))).toEqual({ begin: new Date(2026, 11, 3), eind: new Date(2026, 11, 4) });
  });
});
