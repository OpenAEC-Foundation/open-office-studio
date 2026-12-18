import { afterEach, describe, expect, it, vi } from "vitest";
import { writeFileSync } from "node:fs";
import { leesIcs, schrijfIcs } from "../../../packages/email/src/agenda/ics";
import { datumTekst, voorkomens } from "../../../packages/email/src/agenda/model";
import { schrijf, bewaarWachtrij, leesWachtrij, verwerkWachtrij, type Bewerking, type CaldavVerzoek } from "../../../packages/email/src/agenda/caldav";

const calendar = (...s: string[]) => ["BEGIN:VCALENDAR", "VERSION:2.0", ...s, "END:VCALENDAR"].join("\r\n");
const fixtures = [
  { name: "timed-to-date", expectedRid: "RECURRENCE-ID;TZID=Europe/Amsterdam:20270328T090000", source: calendar(
    "BEGIN:VEVENT", "UID:review@test", "DTSTART;TZID=Europe/Amsterdam:20270321T090000", "DURATION:PT1H", "RRULE:FREQ=WEEKLY;COUNT=3", "X-REVIEW:master", "END:VEVENT",
    "BEGIN:VEVENT", "UID:review@test", "RECURRENCE-ID;TZID=Europe/Amsterdam:20270328T090000", "DTSTART;VALUE=DATE:20270329", "DTEND;VALUE=DATE:20270330", "X-REVIEW:exception", "END:VEVENT"),
    expected: ["2027-03-29", "2027-03-21T08:00:00.000Z", "2027-04-04T07:00:00.000Z"] },
  { name: "date-to-timed", expectedRid: "RECURRENCE-ID;VALUE=DATE:20271031", source: calendar(
    "BEGIN:VEVENT", "UID:review@test", "DTSTART;VALUE=DATE:20271024", "DTEND;VALUE=DATE:20271025", "RRULE:FREQ=WEEKLY;COUNT=3", "X-REVIEW:master", "END:VEVENT",
    "BEGIN:VEVENT", "UID:review@test", "RECURRENCE-ID;VALUE=DATE:20271031", "DTSTART;TZID=Europe/Amsterdam:20271101T120000", "DURATION:PT1H", "X-REVIEW:exception", "END:VEVENT"),
    expected: ["2027-10-24", "2027-11-07", "2027-11-01T11:00:00.000Z"] },
];
const occurrences = (text: string) => voorkomens(leesIcs(text).afspraken, new Date(2027, 0, 1), new Date(2028, 0, 1)).map((v) => v.afspraak.heleDag ? datumTekst(v.begin) : v.begin.toISOString()).sort();
const unfold = (s: string) => s.replace(/\r\n[ \t]/g, "");
const trace: unknown[] = [];
afterEach(() => {
  vi.unstubAllGlobals();
  writeFileSync(`.local/review9498/counter-${(process.env.TZ ?? "default").replaceAll("/", "_")}.json`, JSON.stringify(trace, null, 2));
});

describe("independent recurrence review", () => {
  it.each(fixtures)("keeps the master type/zone and exact three occurrences for $name", (f) => {
    for (const zone of ["Asia/Tokyo", "UTC", null]) {
      const read = leesIcs(f.source).afspraken;
      const output = schrijfIcs(read, { zone });
      expect(occurrences(output)).toEqual([...f.expected].sort());
      expect(unfold(output)).toContain(f.expectedRid + "\r\n");
      expect(output).not.toContain("EXDATE");
      expect(output).toContain("X-REVIEW:master\r\n");
      expect(output).toContain("X-REVIEW:exception\r\n");
      expect(leesIcs(output).afspraken.map((a) => a.id).sort()).toEqual(read.map((a) => a.id).sort());
      trace.push({ fixture: f.name, zone, output, occurrences: occurrences(output) });
    }
  });

  it("keeps detached exception identity and RECURRENCE-ID value type with UTC/local/export-zone outputs", () => {
    for (const f of fixtures) {
      const exception = leesIcs(f.source).afspraken.find((a) => a.id.includes("#"))!;
      for (const zone of ["Asia/Tokyo", "UTC", null]) {
        const output = schrijfIcs([exception], { zone });
        expect(leesIcs(output).afspraken.map((a) => a.id)).toEqual([exception.id]);
        const rid = unfold(output).split("\r\n").find((s) => s.startsWith("RECURRENCE-ID"))!;
        expect(rid.includes(";VALUE=DATE:")).toBe(f.name === "date-to-timed");
        if (f.name === "timed-to-date" && zone === "Asia/Tokyo") expect(output).toContain("TZID:Asia/Tokyo\r\n");
        trace.push({ detached: f.name, zone, output, id: exception.id });
      }
    }
  });

  it.each(fixtures)("retains the exception through the real CalDAV writer/offline-412 queue for $name", async (f) => {
    const storage = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v), removeItem: (k: string) => storage.delete(k) });
    const b: Bewerking = { soort: "zet", kalender: "review", uid: "review@test", href: "https://dav.test/cal/review.ics", etag: '"v1"', nieuw: false, afspraken: leesIcs(f.source).afspraken };
    const account = { id: "review", url: "https://dav.test/", gebruiker: "review" };
    const calls: CaldavVerzoek[] = [];
    expect(await schrijf(async (q) => { calls.push(q); return { status: 204, tekst: "", url: q.url, etag: '"v2"' }; }, account, b, "Asia/Tokyo")).toEqual({ soort: "gelukt", etag: '"v2"' });
    expect(calls[0].alsGelijk).toBe('"v1"');
    expect(unfold(calls[0].inhoud!)).toContain(f.expectedRid + "\r\n");
    expect(occurrences(calls[0].inhoud!)).toEqual([...f.expected].sort());
    await expect(schrijf(async () => { throw "netwerk"; }, account, b, "Asia/Tokyo")).rejects.toBe("netwerk");
    expect(bewaarWachtrij("review", [b])).toBe(true);
    let active = leesWachtrij("review");
    const send = async (operation: Bewerking) => (await schrijf(async (q) => { calls.push(q); return { status: 412, tekst: "", url: q.url }; }, account, operation, "Asia/Tokyo")).soort;
    const sync = () => verwerkWachtrij(() => active, (rest) => { active = rest; bewaarWachtrij("review", rest); }, send);
    expect(await sync()).toBe(true);
    active = leesWachtrij("review");
    expect(active[0]).toMatchObject({ conflict: true, etag: '"v1"' });
    expect(active[0].afspraken.map((a) => a.id)).toEqual(b.afspraken.map((a) => a.id));
    expect(await sync()).toBe(true);
    expect(calls).toHaveLength(2); // initial success and one conditional replay; no auto-retry
    expect(occurrences(calls[1].inhoud!)).toEqual([...f.expected].sort());
    trace.push({ caldav: f.name, calls, queue: active });
  });
});
