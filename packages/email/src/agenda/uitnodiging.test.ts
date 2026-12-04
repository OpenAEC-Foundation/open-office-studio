import { describe, expect, it } from "vitest";
import { leesIcs, schrijfIcs } from "./ics";
import { leesTijd, type Afspraak } from "./model";
import { voegSamen } from "./opslag";
import { afzegBijlage, antwoordBijlage, eigenDeelnemer, isOrganisator, metAntwoord } from "./uitnodiging";

const crlf = (regels: string[]) => regels.join("\r\n") + "\r\n";
const tekst = (b: { bytes: Uint8Array }) => new TextDecoder().decode(b.bytes);

/** Bron A: zone met een systeemnaam en een eigen VTIMEZONE, gevouwen regels, een herinnering. */
const ZONE_A = [
  "BEGIN:VTIMEZONE",
  "TZID:W. Europe Standard Time",
  "BEGIN:STANDARD",
  "DTSTART:16010101T030000",
  "TZOFFSETFROM:+0200",
  "TZOFFSETTO:+0100",
  "RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=10",
  "END:STANDARD",
  "BEGIN:DAYLIGHT",
  "DTSTART:16010101T020000",
  "TZOFFSETFROM:+0100",
  "TZOFFSETTO:+0200",
  "RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=3",
  "END:DAYLIGHT",
  "END:VTIMEZONE",
];
const BRON_A = crlf([
  "BEGIN:VCALENDAR",
  "PRODID:-//Bron A//Agenda 16.0//NL",
  "VERSION:2.0",
  "METHOD:REQUEST",
  ...ZONE_A,
  "BEGIN:VEVENT",
  'ORGANIZER;CN="Jansen, Eva":mailto:eva@voorbeeld.nl',
  'ATTENDEE;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE;CN="Bakker, T',
  " om\":mailto:tom@voorbeeld.nl",
  "ATTENDEE;ROLE=OPT-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE;CN=Sara:mailto:sara@voorbeeld.nl",
  "DESCRIPTION;LANGUAGE=nl-NL:Voortgang bespreken\\n\\nGraag de planning meenemen.\\n",
  "UID:040000008200E00074C5B7101A82E00800000000A0B1C2D3E4F5A601000000000000000",
  " 010000000F1E2D3C4B5A69788",
  "SUMMARY;LANGUAGE=nl-NL:Bouwvergadering",
  'DTSTART;TZID="W. Europe Standard Time":20270315T140000',
  'DTEND;TZID="W. Europe Standard Time":20270315T153000',
  "CLASS:PUBLIC",
  "PRIORITY:5",
  "DTSTAMP:20270301T081500Z",
  "TRANSP:OPAQUE",
  "STATUS:CONFIRMED",
  "SEQUENCE:0",
  "LOCATION;LANGUAGE=nl-NL:Bouwkeet",
  "BEGIN:VALARM",
  "DESCRIPTION:REMINDER",
  "TRIGGER;RELATED=START:-PT15M",
  "ACTION:DISPLAY",
  "END:VALARM",
  "END:VEVENT",
  "END:VCALENDAR",
]);

/** Bron B: tijden in UTC, geen zoneblok, deelnemers met een antwoord. */
const BRON_B = crlf([
  "BEGIN:VCALENDAR",
  "PRODID:-//Bron B//Webagenda 70.2//EN",
  "VERSION:2.0",
  "CALSCALE:GREGORIAN",
  "METHOD:REQUEST",
  "BEGIN:VEVENT",
  "DTSTART:20270715T080000Z",
  "DTEND:20270715T090000Z",
  "DTSTAMP:20270701T120000Z",
  "ORGANIZER;CN=Eva Jansen:mailto:eva@voorbeeld.nl",
  "UID:5f2k9c1p0q7r3s8t4u6v@bron-b.voorbeeld",
  "ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;RSVP=TRUE",
  " ;CN=Eva Jansen;X-NUM-GUESTS=0:mailto:eva@voorbeeld.nl",
  "ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=",
  " TRUE;CN=tom@voorbeeld.nl;X-NUM-GUESTS=0:mailto:Tom@Voorbeeld.nl",
  "CREATED:20270701T115900Z",
  "DESCRIPTION:",
  "LAST-MODIFIED:20270701T120000Z",
  "LOCATION:",
  "SEQUENCE:0",
  "STATUS:CONFIRMED",
  "SUMMARY:Kort overleg",
  "TRANSP:OPAQUE",
  "END:VEVENT",
  "END:VCALENDAR",
]);

/** Bron C: IANA-zone met een eigen VTIMEZONE, en daarnaast een afspraak voor hele dagen. */
const ZONE_C = [
  "BEGIN:VTIMEZONE",
  "TZID:Europe/Amsterdam",
  "X-LIC-LOCATION:Europe/Amsterdam",
  "BEGIN:DAYLIGHT",
  "TZOFFSETFROM:+0100",
  "TZOFFSETTO:+0200",
  "TZNAME:CEST",
  "DTSTART:19700329T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
  "END:DAYLIGHT",
  "BEGIN:STANDARD",
  "TZOFFSETFROM:+0200",
  "TZOFFSETTO:+0100",
  "TZNAME:CET",
  "DTSTART:19701025T030000",
  "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
  "END:STANDARD",
  "END:VTIMEZONE",
];
const BRON_C = crlf([
  "BEGIN:VCALENDAR",
  "PRODID:-//Bron C//Agenda 5.4//NL",
  "VERSION:2.0",
  "METHOD:REQUEST",
  ...ZONE_C,
  "BEGIN:VEVENT",
  "CREATED:20270102T090000Z",
  "LAST-MODIFIED:20270102T090500Z",
  "DTSTAMP:20270102T090500Z",
  "UID:0c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f",
  "SUMMARY:Oplevering",
  "ORGANIZER;CN=Eva Jansen:mailto:eva@voorbeeld.nl",
  "ATTENDEE;CN=Tom Bakker;PARTSTAT=NEEDS-ACTION;ROLE=REQ-PARTICIPANT;RSVP=TRUE:mailto:tom@voorbeeld.nl",
  "DTSTART;TZID=Europe/Amsterdam:20270120T093000",
  "DTEND;TZID=Europe/Amsterdam:20270120T103000",
  "TRANSP:OPAQUE",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "CREATED:20270102T090000Z",
  "LAST-MODIFIED:20270102T090500Z",
  "DTSTAMP:20270102T090500Z",
  "UID:7b8c9d0e-1f2a-4b3c-9d4e-5f6a7b8c9d0e",
  "SUMMARY:Bouwvak",
  "ORGANIZER;CN=Eva Jansen:mailto:eva@voorbeeld.nl",
  "ATTENDEE;CN=Tom Bakker;PARTSTAT=NEEDS-ACTION;ROLE=REQ-PARTICIPANT;RSVP=TRUE:mailto:tom@voorbeeld.nl",
  "DTSTART;VALUE=DATE:20270726",
  "DTEND;VALUE=DATE:20270814",
  "TRANSP:TRANSPARENT",
  "END:VEVENT",
  "END:VCALENDAR",
]);

describe("uitnodigingen uit verschillende bronnen (#101)", () => {
  it("bron A: TZID met een systeemnaam en een VTIMEZONE", () => {
    const u = leesIcs(BRON_A);
    expect(u.methode).toBe("REQUEST");
    expect(u.overgeslagen).toBe(0);
    const [a] = u.afspraken;
    expect(a.titel).toBe("Bouwvergadering");
    expect(a.locatie).toBe("Bouwkeet");
    expect(a.id).toBe("040000008200E00074C5B7101A82E00800000000A0B1C2D3E4F5A601000000000000000010000000F1E2D3C4B5A69788");
    // 14:00 in Amsterdam op 15 maart is 13:00 UTC (wintertijd).
    expect(leesTijd(a.begin).getTime()).toBe(Date.UTC(2027, 2, 15, 13, 0));
    expect(leesTijd(a.eind).getTime()).toBe(Date.UTC(2027, 2, 15, 14, 30));
    expect(a.tijdzone).toBe("Europe/Amsterdam");
    expect(a.organisator).toBe("eva@voorbeeld.nl");
    expect(a.deelnemers).toEqual(["tom@voorbeeld.nl", "sara@voorbeeld.nl"]);
    expect(a.deelnemerstatus).toBeUndefined();
    expect(a.zoneblok).toEqual(ZONE_A);
    expect(a.extra).toContain("BEGIN:VALARM");
  });

  it("bron B: tijden in UTC en een deelnemer die al heeft geantwoord", () => {
    const [a] = leesIcs(BRON_B).afspraken;
    expect(a.titel).toBe("Kort overleg");
    expect(leesTijd(a.begin).getTime()).toBe(Date.UTC(2027, 6, 15, 8, 0));
    expect(leesTijd(a.eind).getTime()).toBe(Date.UTC(2027, 6, 15, 9, 0));
    expect(a.heleDag).toBe(false);
    expect(a.zoneblok).toBeUndefined();
    expect(a.deelnemers).toEqual(["eva@voorbeeld.nl", "Tom@Voorbeeld.nl"]);
    expect(a.deelnemerstatus).toEqual({ "eva@voorbeeld.nl": "ACCEPTED" });
  });

  it("bron C: IANA-zone met een VTIMEZONE en een afspraak voor hele dagen", () => {
    const [tijd, dagen] = leesIcs(BRON_C).afspraken;
    expect(leesTijd(tijd.begin).getTime()).toBe(Date.UTC(2027, 0, 20, 8, 30));
    expect(tijd.zoneblok).toEqual(ZONE_C);
    expect(dagen).toMatchObject({ titel: "Bouwvak", heleDag: true, begin: "2027-07-26", eind: "2027-08-14" });
    expect(dagen.zoneblok).toBeUndefined();
  });
});

describe("VTIMEZONE uit een bestand blijft bij de afspraak (#100)", () => {
  it("schrijft het blok ongewijzigd terug en houdt de TZID van de bron", () => {
    const uit = schrijfIcs(leesIcs(BRON_A).afspraken, { zone: "America/New_York" });
    expect(uit).toContain(ZONE_A.join("\r\n"));
    expect(uit.match(/BEGIN:VTIMEZONE/g)).toHaveLength(1);
    expect(uit).toContain("DTSTART;TZID=W. Europe Standard Time:20270315T140000");
    expect(uit).toContain("DTEND;TZID=W. Europe Standard Time:20270315T153000");
    // Opnieuw lezen geeft dezelfde afspraak.
    const [a] = leesIcs(BRON_A).afspraken;
    const [b] = leesIcs(uit).afspraken;
    expect({ ...b, gewijzigd: "" }).toEqual({ ...a, gewijzigd: "" });
  });

  it("één blok voor meer afspraken; een afspraak zonder blok krijgt de zone van de agenda", () => {
    const eigen: Afspraak = { id: "eigen@test", titel: "Eigen", heleDag: false, begin: "2027-01-21T10:00", eind: "2027-01-21T11:00", gewijzigd: "2027-01-01T00:00:00.000Z" };
    const [tijd, dagen] = leesIcs(BRON_C).afspraken;
    const uit = schrijfIcs([tijd, { ...tijd, id: "kopie@test" }, dagen, eigen], { zone: "UTC" });
    expect(uit.match(/BEGIN:VTIMEZONE/g)).toHaveLength(1);
    expect(uit).toContain(ZONE_C.join("\r\n"));
    expect(uit.match(/DTSTART;TZID=Europe\/Amsterdam:20270120T093000/g)).toHaveLength(2);
    expect(uit).toContain("DTSTART;VALUE=DATE:20270726");
    expect(uit).toMatch(/DTSTART:202701\d\dT\d{6}Z/);
  });

  it("een eigen export krijgt bij het teruglezen geen bewaard blok", () => {
    const eigen: Afspraak = { id: "eigen@test", titel: "Eigen", heleDag: false, begin: "2027-01-21T10:00", eind: "2027-01-21T11:00", gewijzigd: "2027-01-01T00:00:00.000Z" };
    const uit = schrijfIcs([eigen], { zone: "Europe/Amsterdam" });
    expect(uit).toContain("BEGIN:VTIMEZONE");
    expect(leesIcs(uit).afspraken[0].zoneblok).toBeUndefined();
  });
});

describe("antwoorden op een uitnodiging (#104)", () => {
  const [uitnodiging] = leesIcs(BRON_B).afspraken;

  it("kiest het eigen adres van de deelnemerslijst, ongeacht hoofdletters", () => {
    expect(eigenDeelnemer(uitnodiging, ["info@voorbeeld.nl", "tom@voorbeeld.nl"])).toBe("Tom@Voorbeeld.nl");
    // Niet uitgenodigd: het eerste eigen adres.
    expect(eigenDeelnemer(uitnodiging, ["gast@voorbeeld.nl"])).toBe("gast@voorbeeld.nl");
  });

  it("zet het eigen antwoord op de afspraak en laat andere antwoorden staan", () => {
    const a = metAntwoord(uitnodiging, "Tom@Voorbeeld.nl", "TENTATIVE");
    expect(a.deelnemerstatus).toEqual({ "eva@voorbeeld.nl": "ACCEPTED", "tom@voorbeeld.nl": "TENTATIVE" });
    expect(uitnodiging.deelnemerstatus).toEqual({ "eva@voorbeeld.nl": "ACCEPTED" });
  });

  it.each(["ACCEPTED", "TENTATIVE", "DECLINED"] as const)("maakt een antwoord met PARTSTAT=%s voor de organisator", (status) => {
    const b = antwoordBijlage(uitnodiging, "Tom@Voorbeeld.nl", status, { zone: "UTC" });
    expect(b.inhoudstype).toBe("text/calendar; method=REPLY; charset=utf-8");
    const ics = tekst(b);
    expect(ics).toContain("METHOD:REPLY");
    expect(ics).toContain("UID:5f2k9c1p0q7r3s8t4u6v@bron-b.voorbeeld");
    // Parameters van organisator en deelnemer gaan mee terug (#100); PARTSTAT is het antwoord.
    const ontvouwen = ics.replace(/\r\n[ \t]/g, "");
    expect(ontvouwen).toContain("ORGANIZER;CN=Eva Jansen:mailto:eva@voorbeeld.nl");
    expect(ontvouwen.match(/^ATTENDEE.*$/gm)?.map((r) => r.trim())).toEqual([
      `ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;RSVP=TRUE;CN=tom@voorbeeld.nl;X-NUM-GUESTS=0;PARTSTAT=${status}:mailto:Tom@Voorbeeld.nl`,
    ]);
    expect(ics).toContain("DTSTART:20270715T080000Z");
    // Teruglezen: een antwoord, geen afspraak.
    const u = leesIcs(ics);
    expect(u.afspraken).toEqual([]);
    expect(u.antwoorden).toEqual([{ uid: "5f2k9c1p0q7r3s8t4u6v@bron-b.voorbeeld", adres: "tom@voorbeeld.nl", status }]);
  });

  it("een ontvangen antwoord werkt alleen de status van die deelnemer bij", () => {
    const antwoord = leesIcs(tekst(antwoordBijlage(uitnodiging, "Tom@Voorbeeld.nl", "DECLINED", { zone: "UTC" })));
    const s = voegSamen([uitnodiging], antwoord.afspraken, antwoord.afgezegd, antwoord.antwoorden);
    expect(s).toMatchObject({ nieuw: 0, bijgewerkt: 1, verwijderd: 0 });
    expect(s.lijst).toHaveLength(1);
    expect(s.lijst[0]).toMatchObject({ titel: "Kort overleg", deelnemers: ["eva@voorbeeld.nl", "Tom@Voorbeeld.nl"] });
    expect(s.lijst[0].deelnemerstatus).toEqual({ "eva@voorbeeld.nl": "ACCEPTED", "tom@voorbeeld.nl": "DECLINED" });
    // Hetzelfde antwoord nog eens verandert niets; een onbekende UID ook niet.
    expect(voegSamen(s.lijst, [], [], antwoord.antwoorden).bijgewerkt).toBe(0);
    expect(voegSamen([], [], [], antwoord.antwoorden).lijst).toEqual([]);
  });

  it("de status van elke deelnemer gaat mee bij het schrijven", () => {
    const ics = schrijfIcs([metAntwoord(uitnodiging, "Tom@Voorbeeld.nl", "ACCEPTED")], { zone: "UTC" });
    expect(leesIcs(ics).afspraken[0].deelnemerstatus).toEqual({ "eva@voorbeeld.nl": "ACCEPTED", "tom@voorbeeld.nl": "ACCEPTED" });
  });
});

describe("afzeggen als organisator (#104)", () => {
  const eigen: Afspraak = { id: "eigen@test", titel: "Overleg", heleDag: false, begin: "2027-01-21T10:00", eind: "2027-01-21T11:00", deelnemers: ["tom@voorbeeld.nl"], gewijzigd: "2027-01-01T00:00:00.000Z" };

  it("herkent de eigen afspraak", () => {
    expect(isOrganisator(eigen, "eva@voorbeeld.nl")).toBe(true);
    expect(isOrganisator({ ...eigen, organisator: "Eva@voorbeeld.nl" }, "eva@voorbeeld.nl")).toBe(true);
    expect(isOrganisator({ ...eigen, organisator: "ander@voorbeeld.nl" }, "eva@voorbeeld.nl")).toBe(false);
    expect(isOrganisator({ ...eigen, organisator: "ander@voorbeeld.nl" }, undefined)).toBe(false);
  });

  it("maakt een afzegging die bij de ontvanger de afspraak weghaalt", () => {
    const b = afzegBijlage(eigen, "eva@voorbeeld.nl", { zone: "UTC" });
    expect(b.inhoudstype).toBe("text/calendar; method=CANCEL; charset=utf-8");
    const ics = tekst(b);
    expect(ics).toContain("METHOD:CANCEL");
    expect(ics).toContain("STATUS:CANCELLED");
    expect(ics).toContain("ORGANIZER:mailto:eva@voorbeeld.nl");
    expect(ics.replace(/\r\n /g, "")).toContain("RSVP=TRUE:mailto:tom@voorbeeld.nl");
    const u = leesIcs(ics);
    expect(u.afgezegd).toContain("eigen@test");
    expect(voegSamen([eigen], u.afspraken, u.afgezegd).lijst).toEqual([]);
  });
});

describe("iTIP-berichten zonder begintijd (#104)", () => {
  const reeks: Afspraak = { id: "series@test", titel: "Afspraak", begin: "2026-12-04T10:00", eind: "2026-12-04T11:00", heleDag: false, gewijzigd: "", versie: 3, deelnemers: ["member@example.test"], herhaling: { freq: "week", interval: 1 } };
  const los = { ...reeks, id: "series@test#2026-12-11T10:00", herhaling: undefined };
  const lees = (methode: string, ...velden: string[]) => leesIcs(crlf([
    "BEGIN:VCALENDAR", "VERSION:2.0", "BEGIN:VEVENT", "UID:series@test", "DTSTAMP:20261201T120000Z",
    "ORGANIZER:mailto:owner@example.test", ...velden, "END:VEVENT", "METHOD:" + methode, "END:VCALENDAR",
  ]));
  const verwerk = (bericht: ReturnType<typeof lees>) => voegSamen([reeks, los], bericht.afspraken, bericht.afgezegd, bericht.antwoorden, bericht);
  const lid = "ATTENDEE;PARTSTAT=ACCEPTED:mailto:member@example.test";
  const keer = "RECURRENCE-ID:20261211T100000";

  it("verwerkt het antwoord op de bedoelde versie en keer", () => {
    const bericht = lees("REPLY", lid, "SEQUENCE:3", keer);
    expect(bericht.overgeslagen).toBe(0);
    expect(verwerk(bericht).lijst).toEqual([reeks, { ...los, deelnemerstatus: { "member@example.test": "ACCEPTED" } }]);
    expect(verwerk(lees("REPLY", lid, "SEQUENCE:1")).bijgewerkt).toBe(0);
    expect(verwerk(lees("REPLY", "ATTENDEE;PARTSTAT=ACCEPTED:mailto:other@example.test", "SEQUENCE:3")).bijgewerkt).toBe(0);
  });

  it("behoudt de recentere afspraak en accepteert een actuele afzegging", () => {
    expect(verwerk(lees("REQUEST", "DTSTART:20261204T090000", "SEQUENCE:2")).lijst).toEqual([reeks, los]);
    expect(verwerk(lees("CANCEL", "SEQUENCE:2")).lijst).toEqual([reeks, los]);
    expect(verwerk(lees("CANCEL", "SEQUENCE:4", keer)).lijst).toEqual([{ ...reeks, uitzonderingen: ["2026-12-11T10:00"] }]);
    expect(verwerk(lees("CANCEL", "SEQUENCE:4")).lijst).toEqual([]);
    expect(verwerk(lees("CANCEL", "SEQUENCE:4", "RECURRENCE-ID:invalid")).lijst).toEqual([reeks, los]);
  });
});
