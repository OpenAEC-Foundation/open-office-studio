import { describe, expect, it, vi } from "vitest";
import { kalendersUit, leesMultistatus, ontdek, volledigAdres, vraagServer, type Stuur, type CaldavVerzoek } from "../../../packages/email/src/agenda/caldav";

const BASE = "https://dav.test/dav/calendars/anna/";
const response = (href: string, name: string, components = "VEVENT", type = "calendar", colour = "#FF0000") =>
  `<d:response><d:href>${href}</d:href><d:propstat><d:prop><d:resourcetype><d:collection/><c:${type}/></d:resourcetype><d:displayname>${name}</d:displayname><x:calendar-color>${colour}</x:calendar-color><c:supported-calendar-component-set>${components ? `<c:comp name="${components}"/>` : ""}</c:supported-calendar-component-set></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
const multi = (...rows: string[]) => `<d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:x="http://apple.com/ns/ical/">${rows.join("")}</d:multistatus>`;
const account = { id: "synthetic", url: "https://dav.test/dav/", gebruiker: "review-fixture" };

describe("independent CalDAV #444 semantics", () => {
  it("joins resolved dot-segment/root-relative/default-port spellings while preserving first eligible metadata", () => {
    const xml = multi(response("./werk", "First &amp; fixed", "VTODO"), response("/dav/calendars/anna/werk/", "Changed", "VEVENT", "calendar", "#2e8b57"), response("https://DAV.TEST:443/dav/calendars/anna/x/../werk", "Last"));
    expect(kalendersUit(leesMultistatus(xml), BASE)).toEqual([
      { href: "https://dav.test/dav/calendars/anna/werk/", naam: "First & fixed", kleur: "crimson", onderdelen: ["VTODO"] },
    ]);
  });
  it("does not consume a key for non-calendar or unsupported components", () => {
    const xml = multi(response("werk", "Not a calendar", "VEVENT", "addressbook"), response("werk/", "Journal", "VJOURNAL"), response("werk", "Task calendar", "VTODO"), response("werk/", "Later", "VEVENT"));
    expect(kalendersUit(leesMultistatus(xml), BASE)).toEqual([
      { href: "https://dav.test/dav/calendars/anna/werk/", naam: "Task calendar", kleur: "crimson", onderdelen: ["VTODO"] },
    ]);
  });
  it("keeps three genuinely distinct paths including case and another parent", () => {
    const xml = multi(response("werk", "One"), response("Werk", "Two"), response("/other/werk", "Three"), response("./werk/", "Duplicate"));
    expect(kalendersUit(leesMultistatus(xml), BASE).map(k => [k.href, k.naam])).toEqual([
      ["https://dav.test/dav/calendars/anna/werk/", "One"],
      ["https://dav.test/dav/calendars/anna/Werk/", "Two"],
      ["https://dav.test/other/werk/", "Three"],
    ]);
  });
  it("keeps the first unknown component declaration without enriching it from a later duplicate", () => {
    const xml = multi(response("werk", "", "", "calendar", "invalid"), response("werk/", "Later metadata", "VTODO"));
    expect(kalendersUit(leesMultistatus(xml), BASE)).toEqual([{ href: "https://dav.test/dav/calendars/anna/werk/", naam: "werk" }]);
  });
  it("preserves same-server HTTPS filtering before deduplication", () => {
    const xml = multi(response("http://dav.test/dav/calendars/anna/werk", "HTTP"), response("https://foreign.test/werk", "Foreign"), response("https://dav.test:8443/werk", "Other port"), response("http://[", "Malformed"), response("werk", "Valid"));
    expect(kalendersUit(leesMultistatus(xml), BASE)).toEqual([{ href: "https://dav.test/dav/calendars/anna/werk/", naam: "Valid", kleur: "crimson", onderdelen: ["VEVENT"] }]);
    expect(volledigAdres(BASE, "http://dav.test/werk")).toBeNull();
    expect(volledigAdres(BASE, "https://foreign.test/werk")).toBeNull();
  });
  it("does not mutate parsed responses while retaining first metadata", () => {
    const parsed = leesMultistatus(multi(response("werk", "First"), response("werk", "Later")));
    const before = JSON.stringify(parsed);
    const output = kalendersUit(parsed, BASE);
    expect(output).toHaveLength(1);expect(output[0].naam).toBe("First");expect(JSON.stringify(parsed)).toBe(before);
  });
  it("uses public Stuur through principal/home discovery, parser and collection selection with no real network", async () => {
    const calls: CaldavVerzoek[] = [];
    const bodies = [
      '<d:multistatus xmlns:d="DAV:"><d:response><d:href>/dav/</d:href><d:propstat><d:prop><d:current-user-principal><d:href>/principals/review/</d:href></d:current-user-principal></d:prop></d:propstat></d:response></d:multistatus>',
      '<d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:response><d:href>/principals/review/</d:href><d:propstat><d:prop><c:calendar-home-set><d:href>/dav/calendars/anna/</d:href></c:calendar-home-set></d:prop></d:propstat></d:response></d:multistatus>',
      multi(response("werk", "First"), response(`${BASE}werk/`, "Overwrite attempt"), response("privaat", "Private")),
    ];
    const send: Stuur = async request => { calls.push(request); const text = bodies[calls.length - 1]; expect(text).toBeDefined(); return { status: 207, tekst: text, url: request.url }; };
    expect(await ontdek(send, account)).toEqual([
      { href: "https://dav.test/dav/calendars/anna/werk/", naam: "First", kleur: "crimson", onderdelen: ["VEVENT"] },
      { href: "https://dav.test/dav/calendars/anna/privaat/", naam: "Private", kleur: "crimson", onderdelen: ["VEVENT"] },
    ]);
    expect(calls.map(x => [x.methode, x.url, x.diepte, x.account, x.gebruiker])).toEqual([
      ["PROPFIND", "https://dav.test/dav/", "0", "synthetic", "review-fixture"],
      ["PROPFIND", "https://dav.test/principals/review/", "0", "synthetic", "review-fixture"],
      ["PROPFIND", BASE, "1", "synthetic", "review-fixture"],
    ]);
  });
  it("does not follow a foreign redirect in the unchanged request adapter", async () => {
    const send = vi.fn<Stuur>(async request => ({ status: 302, locatie: "https://foreign.test/", tekst: "", url: request.url }));
    expect((await vraagServer(send, account, { url: BASE, methode: "PROPFIND" })).status).toBe(302);
    expect(send).toHaveBeenCalledTimes(1);
  });
});
