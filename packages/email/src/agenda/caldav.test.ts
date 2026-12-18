import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  afsprakenUit,
  bewaarCaldavAccounts,
  caldavAdres,
  haalAfspraken,
  verversKalender,
  haalItem,
  itemAdres,
  itemsUit,
  kalendersUit,
  leesCaldavAccounts,
  leesMultistatus,
  metBron,
  metItem,
  metKalender,
  ontdek,
  paletkleur,
  PROPFIND_BEGIN,
  PROPFIND_KALENDERS,
  reportVraag,
  schrijf,
  syncBewerkingen,
  bewaarWachtrij,
  inWachtrij,
  verwerkWachtrij,
  leesWachtrij,
  metWachtrij,
  terugNaVerplaatsing,
  voerOpVolgordeUit,
  volledigAdres,
  vraagServer,
  zonderVreemdeBron,
  type CaldavAccount,
  type CaldavAntwoord,
  type CaldavVerzoek,
} from "./caldav";
import { haalViaSchil } from "./abonnement";
import type { Afspraak } from "./model";
import { bewaarKalenders, leesKalenders, type Kalender } from "./opslag";

const ics = (uid: string, titel: string, extra: string[] = []) =>
  ["BEGIN:VCALENDAR", "VERSION:2.0", "BEGIN:VEVENT", `UID:${uid}`, "DTSTAMP:20261201T080000Z", "DTSTART:20261203T090000Z", "DTEND:20261203T100000Z", `SUMMARY:${titel}`, ...extra, "END:VEVENT", "END:VCALENDAR"].join("\r\n");

const BEGIN = `<?xml version="1.0"?>
<d:multistatus xmlns:d="DAV:" xmlns:cal="urn:ietf:params:xml:ns:caldav">
  <d:response>
    <d:href>/dav/</d:href>
    <d:propstat>
      <d:prop><d:current-user-principal><d:href>/dav/principals/anna/</d:href></d:current-user-principal><d:resourcetype><d:collection/></d:resourcetype></d:prop>
      <d:status>HTTP/1.1 200 OK</d:status>
    </d:propstat>
    <d:propstat><d:prop><cal:calendar-home-set/></d:prop><d:status>HTTP/1.1 404 Not Found</d:status></d:propstat>
  </d:response>
</d:multistatus>`;

const PRINCIPAAL = `<multistatus xmlns="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav"><response><href>/dav/principals/anna/</href><propstat><prop><C:calendar-home-set><href>/dav/calendars/anna/</href></C:calendar-home-set></prop><status>HTTP/1.1 200 OK</status></propstat></response></multistatus>`;

const KALENDERS = `<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav" xmlns:K="http://apple.com/ns/ical/">
  <D:response><D:href>/dav/calendars/anna/</D:href><D:propstat><D:prop><D:resourcetype><D:collection/></D:resourcetype><D:displayname>Anna</D:displayname></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>
  <D:response><D:href>/dav/calendars/anna/werk/</D:href><D:propstat><D:prop><D:resourcetype><D:collection/><C:calendar/></D:resourcetype><D:displayname>Werk &amp; overleg</D:displayname><K:calendar-color>#1E90FFFF</K:calendar-color><C:supported-calendar-component-set><C:comp name="VEVENT"/><C:comp name="VTODO"/></C:supported-calendar-component-set></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>
  <D:response><D:href>/dav/calendars/anna/priv%C3%A9</D:href><D:propstat><D:prop><D:resourcetype><D:collection/><C:calendar/></D:resourcetype></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>
  <D:response><D:href>/dav/calendars/anna/dagboek/</D:href><D:propstat><D:prop><D:resourcetype><D:collection/><C:calendar/></D:resourcetype><D:displayname>Dagboek</D:displayname><C:supported-calendar-component-set><C:comp name="VJOURNAL"/></C:supported-calendar-component-set></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>
  <D:response><D:href>https://elders.test/agenda/</D:href><D:propstat><D:prop><D:resourcetype><C:calendar/></D:resourcetype></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>
</D:multistatus>`;

const report = (items: { href: string; etag: string; ics: string }[]) =>
  `<d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">${items
    .map((i) => `<d:response><d:href>${i.href}</d:href><d:propstat><d:prop><d:getetag>${i.etag.replace(/"/g, "&quot;")}</d:getetag><c:calendar-data><![CDATA[${i.ics}]]></c:calendar-data></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`)
    .join("")}<d:response><d:href>/dav/calendars/anna/werk/weg.ics</d:href><d:status>HTTP/1.1 404 Not Found</d:status></d:response></d:multistatus>`;

const account: CaldavAccount = { id: "acc-1", url: "https://dav.test/dav/", gebruiker: "anna" };
const werk: Kalender = { id: "k-werk", naam: "Werk", caldav: { account: "acc-1", href: "https://dav.test/dav/calendars/anna/werk/" } };
const lokaal: Kalender = { id: "lokaal", naam: "" };
const antwoord = (status: number, tekst = "", meer: Partial<CaldavAntwoord> = {}): CaldavAntwoord => ({ status, tekst, url: "", ...meer });
const afspraak = (id: string, meer: Partial<Afspraak> = {}): Afspraak => ({ id, titel: id, heleDag: false, begin: "2026-12-03T10:00", eind: "2026-12-03T11:00", gewijzigd: "2026-12-01T08:00:00.000Z", ...meer });

/** Een nagebootste server: antwoord per methode en adres, en wat er gevraagd is. */
function server(antwoorden: Record<string, CaldavAntwoord | CaldavAntwoord[]>) {
  const gevraagd: CaldavVerzoek[] = [];
  const stuur = async (v: CaldavVerzoek) => {
    gevraagd.push(v);
    const uit = antwoorden[`${v.methode} ${v.url}`];
    const een = Array.isArray(uit) ? uit.shift() : uit;
    return een ? { ...een, url: v.url } : antwoord(404);
  };
  return { stuur, gevraagd };
}


describe("CalDAV: verzoeken opbouwen (#103)", () => {
  it("vraagt wie de gebruiker is, waar de agendamap staat en wat erin zit", () => {
    expect(PROPFIND_BEGIN).toContain("<d:current-user-principal/>");
    expect(PROPFIND_BEGIN).toContain("<c:calendar-home-set/>");
    expect(PROPFIND_BEGIN).toContain('xmlns:c="urn:ietf:params:xml:ns:caldav"');
    for (const naam of ["d:resourcetype", "d:displayname", "calendar-color", "c:supported-calendar-component-set"]) expect(PROPFIND_KALENDERS).toContain(naam);
  });

  it("vraagt de afspraken van een periode in UTC en de taken zonder periode", () => {
    const vraag = reportVraag("VEVENT", { van: new Date(Date.UTC(2026, 10, 1)), tot: new Date(Date.UTC(2027, 0, 15, 12, 30)) });
    expect(vraag).toContain('<c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"><c:time-range start="20261101T000000Z" end="20270115T123000Z"/></c:comp-filter></c:comp-filter>');
    expect(vraag).toContain("<d:getetag/><c:calendar-data/>");
    expect(reportVraag("VTODO")).toContain('<c:comp-filter name="VTODO"></c:comp-filter>');
    expect(reportVraag("VTODO")).not.toContain("time-range");
  });

  it("neemt alleen een https-adres zonder inloggegevens", () => {
    expect(caldavAdres(" dav.test/dav ")).toBe("https://dav.test/dav");
    expect(caldavAdres("https://dav.test:8443/")).toBe("https://dav.test:8443/");
    expect(caldavAdres("http://dav.test/")).toBeNull();
    expect(caldavAdres("https://anna:geheim@dav.test/")).toBeNull();
    expect(caldavAdres("")).toBeNull();
  });
});

describe("CalDAV: antwoorden lezen (#103)", () => {
  it("leest een multistatus ongeacht voorvoegsels en slaat eigenschappen met een andere status over", () => {
    const [a] = leesMultistatus(BEGIN);
    expect(a.href).toBe("/dav/");
    expect(a.verwijzingen).toEqual({ "current-user-principal": "/dav/principals/anna/" });
    expect(a.soorten).toEqual(["collection"]);
    expect(a.eigenschappen).not.toHaveProperty("calendar-home-set");
    expect(leesMultistatus(PRINCIPAAL)[0].verwijzingen["calendar-home-set"]).toBe("/dav/calendars/anna/");
    expect(leesMultistatus("geen xml")).toEqual([]);
  });

  it("vindt de agenda's met naam en kleur; geen gewone map, geen dagboek en niets van een andere server", () => {
    expect(kalendersUit(leesMultistatus(KALENDERS), "https://dav.test/dav/calendars/anna/")).toEqual([
      { href: "https://dav.test/dav/calendars/anna/werk/", naam: "Werk & overleg", kleur: "royalblue", onderdelen: ["VEVENT", "VTODO"] },
      { href: "https://dav.test/dav/calendars/anna/priv%C3%A9/", naam: "privé" },
    ]);
  });

  describe("deduplicatie van agendaverwijzingen", () => {
    const basis = "https://dav.test/dav/calendars/anna/";
    const verzameling = (href: string, naam: string, kleur: string) =>
      `<D:response><D:href>${href}</D:href><D:propstat><D:prop><D:resourcetype><D:collection/><C:calendar/></D:resourcetype><D:displayname>${naam}</D:displayname><K:calendar-color>${kleur}</K:calendar-color><C:supported-calendar-component-set><C:comp name="VEVENT"/></C:supported-calendar-component-set></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>`;
    const multistatus = (...verzamelingen: string[]) =>
      `<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav" xmlns:K="http://apple.com/ns/ical/">${verzamelingen.join("")}</D:multistatus>`;

    it.each([
      ["twee zonder slash", "werk", "werk"],
      ["zonder en met slash", "werk", "werk/"],
      ["met en zonder slash", "werk/", "werk"],
      ["twee met slash", "werk/", "werk/"],
      ["relatief en absoluut", "werk", `${basis}werk`],
    ])("bewaart dezelfde agenda één keer met de eerste naam en kleur: %s", (_geval, eerste, tweede) => {
      const xml = multistatus(verzameling(eerste, "Eerste", "#FF0000"), verzameling(tweede, "Latere", "#2e8b57").replace("VEVENT", "VTODO"));
      expect(kalendersUit(leesMultistatus(xml), basis)).toEqual([{ href: `${basis}werk/`, naam: "Eerste", kleur: "crimson", onderdelen: ["VEVENT"] }]);
    });

    it("behoudt de volgorde en eerste gegevens als een agenda na een andere opnieuw voorkomt", () => {
      const xml = multistatus(
        verzameling("werk/", "Werk", "#FF0000"),
        verzameling("privé", "Privé", "#2e8b57"),
        verzameling("werk", "Latere", "#2e8b57").replace("VEVENT", "VTODO"),
      );
      expect(kalendersUit(leesMultistatus(xml), basis)).toEqual([
        { href: `${basis}werk/`, naam: "Werk", kleur: "crimson", onderdelen: ["VEVENT"] },
        { href: `${basis}priv%C3%A9/`, naam: "Privé", kleur: "seagreen", onderdelen: ["VEVENT"] },
      ]);
    });

    it("houdt twee verschillende agendapaden afzonderlijk", () => {
      const xml = multistatus(verzameling("werk", "Werk", "#FF0000"), verzameling("privé", "Privé", "#2e8b57"));
      expect(kalendersUit(leesMultistatus(xml), basis)).toEqual([
        { href: `${basis}werk/`, naam: "Werk", kleur: "crimson", onderdelen: ["VEVENT"] },
        { href: `${basis}priv%C3%A9/`, naam: "Privé", kleur: "seagreen", onderdelen: ["VEVENT"] },
      ]);
    });

    it("laat een ongeschikte eerste verzameling geen geldige agenda met hetzelfde adres verbergen", () => {
      const xml = multistatus(verzameling("werk", "Dagboek", "#2e8b57").replace("VEVENT", "VJOURNAL"), verzameling("werk", "Werk", "#FF0000"));
      expect(kalendersUit(leesMultistatus(xml), basis)).toEqual([{ href: `${basis}werk/`, naam: "Werk", kleur: "crimson", onderdelen: ["VEVENT"] }]);
    });

    it("ontdekt één agenda via de echte PROPFIND-route bij herhaalde verwijzingen zonder slash", async () => {
      const xml = multistatus(verzameling("werk", "Eerste", "#FF0000"), verzameling("werk", "Latere", "#2e8b57"));
      const { stuur, gevraagd } = server({
        "PROPFIND https://dav.test/dav/": antwoord(207, BEGIN),
        "PROPFIND https://dav.test/dav/principals/anna/": antwoord(207, PRINCIPAAL),
        [`PROPFIND ${basis}`]: antwoord(207, xml),
      });
      expect(await ontdek(stuur, account)).toEqual([{ href: `${basis}werk/`, naam: "Eerste", kleur: "crimson", onderdelen: ["VEVENT"] }]);
      expect(gevraagd.map((v) => [v.methode, v.url, v.diepte])).toEqual([
        ["PROPFIND", account.url, "0"],
        ["PROPFIND", "https://dav.test/dav/principals/anna/", "0"],
        ["PROPFIND", basis, "1"],
      ]);
    });
  });

  it("zet een kleur van de server om naar het eigen palet", () => {
    expect(paletkleur("#FF0000")).toBe("crimson");
    expect(paletkleur("#2e8b57")).toBe("seagreen");
    expect(paletkleur("ffd700cc")).toBe("gold");
    expect(paletkleur("rood")).toBeUndefined();
    expect(paletkleur(undefined)).toBeUndefined();
  });

  it("maakt van een verwijzing een volledig adres, alleen https op dezelfde server", () => {
    expect(volledigAdres("https://dav.test/dav/", "/dav/a.ics")).toBe("https://dav.test/dav/a.ics");
    expect(volledigAdres("https://dav.test/dav/", "b.ics")).toBe("https://dav.test/dav/b.ics");
    expect(volledigAdres("https://dav.test/dav/", "https://elders.test/a.ics")).toBeNull();
    expect(volledigAdres("https://dav.test/dav/", "http://dav.test/a.ics")).toBeNull();
  });

  it("koppelt adres en versie van elk item aan haar afspraken", () => {
    const xml = report([
      { href: "/dav/calendars/anna/werk/a.ics", etag: '"v1"', ics: ics("a@test", "Overleg") },
      { href: "/dav/calendars/anna/werk/b.ics", etag: 'W/"v7"', ics: ics("b@test", "Borrel <&> meer") },
    ]);
    const items = itemsUit(leesMultistatus(xml), werk.caldav!.href);
    expect(items.map((i) => [i.href, i.etag])).toEqual([
      ["https://dav.test/dav/calendars/anna/werk/a.ics", '"v1"'],
      ["https://dav.test/dav/calendars/anna/werk/b.ics", 'W/"v7"'],
    ]);
    const afspraken = afsprakenUit("k-werk", items);
    expect(afspraken.map((a) => [a.id, a.titel, a.kalender, a.bron])).toEqual([
      ["a@test", "Overleg", "k-werk", { href: "https://dav.test/dav/calendars/anna/werk/a.ics", etag: '"v1"' }],
      ["b@test", "Borrel <&> meer", "k-werk", { href: "https://dav.test/dav/calendars/anna/werk/b.ics", etag: 'W/"v7"' }],
    ]);
  });
});

describe("CalDAV: wijzigingen naar de server (#103)", () => {
  const bron = { href: "https://dav.test/dav/calendars/anna/werk/a.ics", etag: '"v1"' };
  const kalenders = [lokaal, werk];

  it("doet niets voor lokale agenda's en ongewijzigde afspraken", () => {
    const lijst = [afspraak("x"), afspraak("a@test", { kalender: "k-werk", bron })];
    expect(syncBewerkingen(lijst, [...lijst, afspraak("y")], kalenders)).toEqual([]);
    expect(syncBewerkingen(lijst, [{ ...lijst[0], titel: "anders" }, lijst[1]], kalenders)).toEqual([]);
    expect(syncBewerkingen(lijst, [], [lokaal])).toEqual([]);
  });

  it("schrijft een nieuwe afspraak op een eigen adres, zonder iets te overschrijven", () => {
    const nieuw = afspraak("n@test", { kalender: "k-werk" });
    expect(syncBewerkingen([], [nieuw], kalenders)).toEqual([{ soort: "zet", kalender: "k-werk", uid: "n@test", href: "https://dav.test/dav/calendars/anna/werk/n%40test.ics", nieuw: true, afspraken: [nieuw] }]);
    expect(itemAdres("https://dav.test/map", "a b")).toBe("https://dav.test/map/a%20b.ics");
  });

  it("schrijft een wijziging met de bekende versie en neemt losgemaakte keren mee in hetzelfde item", () => {
    const reeks = afspraak("a@test", { kalender: "k-werk", bron });
    const keer = afspraak("a@test#2026-12-10T10:00", { kalender: "k-werk" });
    const gewijzigd = { ...reeks, uitzonderingen: ["2026-12-10T10:00"] };
    expect(syncBewerkingen([reeks], [gewijzigd, keer], kalenders)).toEqual([{ soort: "zet", kalender: "k-werk", uid: "a@test", href: bron.href, nieuw: false, etag: '"v1"', afspraken: [gewijzigd, keer] }]);
  });

  it("haalt weg met de bekende versie; verplaatsen naar een andere agenda is eerst schrijven en dan weghalen", () => {
    const a = afspraak("a@test", { kalender: "k-werk", bron });
    expect(syncBewerkingen([a], [], kalenders)).toEqual([{ soort: "wis", kalender: "k-werk", uid: "a@test", href: bron.href, nieuw: false, etag: '"v1"', afspraken: [] }]);
    expect(syncBewerkingen([a], [{ ...a, kalender: "lokaal" }], kalenders).map((b) => b.soort)).toEqual(["wis"]);
    const tweede: Kalender = { id: "k-thuis", naam: "Thuis", caldav: { account: "acc-1", href: "https://dav.test/dav/calendars/anna/thuis/" } };
    const verplaatst = syncBewerkingen([a], [{ ...a, kalender: "k-thuis" }], [...kalenders, tweede]);
    expect(verplaatst.map((b) => [b.soort, b.href, b.nieuw, b.etag, b.naar])).toEqual([
      ["zet", "https://dav.test/dav/calendars/anna/thuis/a%40test.ics", true, undefined, undefined],
      ["wis", bron.href, false, '"v1"', "k-thuis"],
    ]);
    // Het weghalen onthoudt hoe de afspraak er stond, om haar bij een fout terug te zetten.
    expect(verplaatst[1].afspraken).toEqual([a]);
  });

  it("laat een kopie niet naar het item van haar voorbeeld wijzen", () => {
    const a = afspraak("a@test", { kalender: "k-werk", bron });
    const kopie = { ...a, id: "kopie@test" };
    const na = zonderVreemdeBron([a], [a, kopie]);
    expect(na[0]).toBe(a);
    expect(na[1].bron).toBeUndefined();
    const zelfde = [a];
    expect(zonderVreemdeBron([a], zelfde)).toBe(zelfde);
  });

  it("verwerkt wat de server teruggeeft: versie bijwerken, een item vervangen, een agenda vervangen", () => {
    const a = afspraak("a@test", { kalender: "k-werk", bron });
    const x = afspraak("x");
    expect(metBron([x, a], "k-werk", "a@test", { href: bron.href, etag: '"v2"' })).toEqual([x, { ...a, bron: { href: bron.href, etag: '"v2"' } }]);
    const vanServer = { ...a, titel: "Van de server", bron: { href: bron.href, etag: '"v9"' } };
    expect(metItem([x, a], "k-werk", "a@test", [vanServer])).toEqual([x, vanServer]);
    expect(metItem([x, a], "k-werk", "a@test", [])).toEqual([x]);
    const lijst = [x, a];
    expect(metKalender(lijst, "k-werk", [{ ...a }])).toBe(lijst);
    expect(metKalender(lijst, "k-werk", [vanServer, afspraak("x", { kalender: "k-werk" })])).toEqual([x, vanServer]);
  });
});

describe("CalDAV: met de server praten (#103)", () => {
  it("ontdekt de agenda's via de gebruiker en haar agendamap", async () => {
    const { stuur, gevraagd } = server({
      "PROPFIND https://dav.test/dav/": antwoord(207, BEGIN),
      "PROPFIND https://dav.test/dav/principals/anna/": antwoord(207, PRINCIPAAL),
      "PROPFIND https://dav.test/dav/calendars/anna/": antwoord(207, KALENDERS),
    });
    expect((await ontdek(stuur, account)).map((k) => k.naam)).toEqual(["Werk & overleg", "privé"]);
    expect(gevraagd.map((v) => [v.methode, v.url, v.diepte])).toEqual([
      ["PROPFIND", "https://dav.test/dav/", "0"],
      ["PROPFIND", "https://dav.test/dav/principals/anna/", "0"],
      ["PROPFIND", "https://dav.test/dav/calendars/anna/", "1"],
    ]);
    expect(gevraagd.every((v) => v.account === "acc-1" && v.gebruiker === "anna" && !("wachtwoord" in v))).toBe(true);
  });

  it("probeert het vaste zoekadres en volgt een doorverwijzing alleen op dezelfde server", async () => {
    const { stuur, gevraagd } = server({
      "PROPFIND https://dav.test/.well-known/caldav": antwoord(301, "", { locatie: "/dav/" }),
      "PROPFIND https://dav.test/dav/": [antwoord(404), antwoord(207, PRINCIPAAL)],
      "PROPFIND https://dav.test/dav/calendars/anna/": antwoord(207, KALENDERS),
    });
    expect(await ontdek(stuur, account)).toHaveLength(2);
    expect(gevraagd.map((v) => v.url).slice(0, 3)).toEqual(["https://dav.test/dav/", "https://dav.test/.well-known/caldav", "https://dav.test/dav/"]);
    const elders = server({ "GET https://dav.test/a": antwoord(302, "", { locatie: "https://elders.test/a" }) });
    expect((await vraagServer(elders.stuur, account, { url: "https://dav.test/a", methode: "GET" })).status).toBe(302);
    expect(elders.gevraagd).toHaveLength(1);
  });

  it("meldt een geweigerde aanmelding, geen verbinding en een onverwachte status", async () => {
    await expect(ontdek(server({ "PROPFIND https://dav.test/dav/": antwoord(401) }).stuur, account)).rejects.toBe("aanmelden");
    await expect(ontdek(async () => Promise.reject("netwerk"), account)).rejects.toBe("netwerk");
    await expect(ontdek(async () => Promise.reject("sleutelhanger"), account)).rejects.toBe("sleutelhanger");
    await expect(ontdek(async () => Promise.reject("wachtwoord"), account)).rejects.toBe("aanmelden");
    await expect(ontdek(server({}).stuur, account)).rejects.toBe("status:404");
  });

  it("haalt de afspraken van een periode en de taken; een server zonder taken houdt niets op", async () => {
    const url = werk.caldav!.href;
    const { stuur, gevraagd } = server({ [`REPORT ${url}`]: [antwoord(207, report([{ href: `${url}a.ics`, etag: '"v1"', ics: ics("a@test", "Overleg") }])), antwoord(501)] });
    const { afspraken, takenUitgelezen } = await haalAfspraken(stuur, account, werk, { van: new Date(Date.UTC(2026, 10, 1)), tot: new Date(Date.UTC(2027, 0, 1)) });
    expect(takenUitgelezen).toBe(false);
    expect(afspraken.map((a) => [a.id, a.bron?.etag])).toEqual([["a@test", '"v1"']]);
    expect(gevraagd[0].inhoud).toContain('start="20261101T000000Z"');
    expect(gevraagd[1].inhoud).toContain('name="VTODO"');
  });

  it("ververst legacy-afspraken bij een geweigerde taakproef en behoudt lokaal bekende taken", async () => {
    const url = werk.caldav!.href;
    const { stuur } = server({ [`REPORT ${url}`]: [antwoord(207, report([])), antwoord(403)] });
    const venster = { van: new Date(0), tot: new Date(86400000) };
    const inhoud = await haalAfspraken(stuur, account, werk, venster);
    const taak = afspraak("task", { kalender: werk.id, taak: true });
    const oud = afspraak("event", { kalender: werk.id });
    expect(verversKalender([taak, oud], werk.id, inhoud, [])).toEqual([taak]);
    expect(verversKalender([taak], werk.id, { ...inhoud, takenUitgelezen: true }, [])).toEqual([]);
  });

  it("meldt een tijdelijke taakfout zodat de agenda de cache niet door gedeeltelijke resultaten vervangt", async () => {
    const url = werk.caldav!.href;
    const { stuur } = server({ [`REPORT ${url}`]: [antwoord(207, report([])), antwoord(503)] });
    await expect(haalAfspraken(stuur, account, werk, { van: new Date(0), tot: new Date(86400000) })).rejects.toBe("status:503");
  });

  it("schrijft met If-Match op de bekende versie en geeft de nieuwe versie terug", async () => {
    const href = `${werk.caldav!.href}a.ics`;
    const { stuur, gevraagd } = server({ [`PUT ${href}`]: antwoord(204, "", { etag: '"v2"' }) });
    const a = afspraak("a@test", { kalender: "k-werk" });
    expect(await schrijf(stuur, account, { soort: "zet", kalender: "k-werk", uid: "a@test", href, nieuw: false, etag: '"v1"', afspraken: [a] }, "UTC")).toEqual({ soort: "gelukt", etag: '"v2"' });
    expect(gevraagd[0]).toMatchObject({ methode: "PUT", alsGelijk: '"v1"', inhoudstype: "text/calendar" });
    expect(gevraagd[0].alsNieuw).toBeUndefined();
    expect(gevraagd[0].inhoud).toContain("UID:a@test");
    expect(gevraagd[0].inhoud).not.toMatch(/METHOD:|etag|k-werk/i);
  });

  it("weigert schrijven en wissen zonder de exacte geopende versie", async () => {
    const { stuur, gevraagd } = server({});
    for (const soort of ["zet", "wis"] as const) {
      for (const etag of [undefined, "", "*", 'W/"oud"', '"a", "b"']) {
        const b = { soort, href: werk.caldav!.href + "a.ics", kalender: werk.id, uid: "a@test", nieuw: false, etag, afspraken: [] };
        expect(await schrijf(stuur, account, b)).toEqual({ soort: "conflict" });
      }
    }
    expect(gevraagd).toHaveLength(0);
  });

  it("schrijft een nieuw item alleen als er nog niets staat en meldt 412 als conflict", async () => {
    const href = `${werk.caldav!.href}n.ics`;
    const { stuur, gevraagd } = server({ [`PUT ${href}`]: [antwoord(201), antwoord(412)], [`DELETE ${href}`]: [antwoord(412), antwoord(404)] });
    const nieuw = { soort: "zet" as const, kalender: "k-werk", uid: "n", href, nieuw: true, afspraken: [afspraak("n", { kalender: "k-werk" })] };
    expect(await schrijf(stuur, account, nieuw)).toEqual({ soort: "gelukt" });
    expect(gevraagd[0]).toMatchObject({ alsNieuw: true });
    expect(gevraagd[0].alsGelijk).toBeUndefined();
    expect(await schrijf(stuur, account, { ...nieuw, nieuw: false, etag: '"oud"' })).toEqual({ soort: "conflict" });
    const weg = { soort: "wis" as const, kalender: "k-werk", uid: "n", href, nieuw: false, etag: '"oud"', afspraken: [] };
    expect(await schrijf(stuur, account, weg)).toEqual({ soort: "conflict" });
    expect(gevraagd[2]).toMatchObject({ methode: "DELETE", alsGelijk: '"oud"' });
    // Al weg op de server: dat is wat de gebruiker wilde.
    expect(await schrijf(stuur, account, weg)).toEqual({ soort: "gelukt" });
    await expect(schrijf(server({ [`PUT ${href}`]: antwoord(507) }).stuur, account, nieuw)).rejects.toBe("status:507");
  });

  it("leest één item opnieuw na een conflict; null als het op de server weg is", async () => {
    const href = `${werk.caldav!.href}a.ics`;
    const { stuur } = server({ [`GET ${href}`]: [antwoord(200, ics("a@test", "Van een collega"), { etag: '"v5"' }), antwoord(404)] });
    expect((await haalItem(stuur, account, "k-werk", href))?.map((a) => [a.titel, a.kalender, a.bron])).toEqual([["Van een collega", "k-werk", { href, etag: '"v5"' }]]);
    expect(await haalItem(stuur, account, "k-werk", href)).toBeNull();
  });
});

describe("CalDAV: verplaatsen tussen twee serveragenda's (#96)", () => {
  const bron = { href: "https://dav.test/dav/calendars/anna/werk/a.ics", etag: '"v1"' };
  const thuis: Kalender = { id: "k-thuis", naam: "Thuis", caldav: { account: "acc-1", href: "https://dav.test/dav/calendars/anna/thuis/" } };
  const kalenders = [lokaal, werk, thuis];
  const a = afspraak("a@test", { kalender: "k-werk", bron });
  const verplaatst = { ...a, kalender: "k-thuis" };
  const doel = "https://dav.test/dav/calendars/anna/thuis/a%40test.ics";

  it("schrijft eerst naar de nieuwe agenda en haalt pas daarna weg bij de oude", async () => {
    const { stuur, gevraagd } = server({ [`PUT ${doel}`]: antwoord(201, "", { etag: '"t1"' }), [`DELETE ${bron.href}`]: antwoord(204) });
    const voer = async (b: Parameters<typeof schrijf>[2]) => (await schrijf(stuur, account, b, "UTC")).soort === "gelukt";
    const terug = await voerOpVolgordeUit(syncBewerkingen([a], [verplaatst], kalenders), voer);
    expect(terug).toEqual([]);
    expect(gevraagd.map((v) => [v.methode, v.url])).toEqual([
      ["PUT", doel],
      ["DELETE", bron.href],
    ]);
  });

  it("raakt de afspraak niet kwijt als schrijven naar de nieuwe agenda mislukt", async () => {
    const { stuur, gevraagd } = server({ [`PUT ${doel}`]: antwoord(507), [`DELETE ${bron.href}`]: antwoord(204) });
    const voer = async (b: Parameters<typeof schrijf>[2]) => {
      try {
        return (await schrijf(stuur, account, b, "UTC")).soort === "gelukt";
      } catch {
        return false;
      }
    };
    const bewerkingen = syncBewerkingen([a], [verplaatst], kalenders);
    const terug = await voerOpVolgordeUit(bewerkingen, voer);
    // Bij de bron is niets weggehaald.
    expect(gevraagd.map((v) => v.methode)).toEqual(["PUT"]);
    expect(terug).toHaveLength(1);
    // Hier staat de afspraak weer in de oude agenda, met haar adres en versie.
    const hersteld = terugNaVerplaatsing([verplaatst, afspraak("x")], terug[0]);
    expect(hersteld.map((x) => [x.id, x.kalender, x.bron?.etag])).toEqual([
      ["x", undefined, undefined],
      ["a@test", "k-werk", '"v1"'],
    ]);
  });

  it("geeft door welke schrijfactie bij een verplaatsing hoort", async () => {
    const gezien: [string, boolean][] = [];
    const b = afspraak("b@test", { kalender: "k-werk" });
    await voerOpVolgordeUit(syncBewerkingen([a, b], [verplaatst, { ...b, titel: "nieuw" }], kalenders), async (x, verplaatsing) => {
      gezien.push([`${x.soort} ${x.uid}`, verplaatsing]);
      return true;
    });
    expect(gezien.sort()).toEqual([
      ["wis a@test", false],
      ["zet a@test", true],
      ["zet b@test", false],
    ]);
  });
});

describe("CalDAV: wachtrij voor als de server weg is (#103)", () => {
  const href = "https://dav.test/dav/calendars/anna/werk/a.ics";
  type B = Parameters<typeof inWachtrij>[1];
  const zet = (titel: string, extra: Partial<B> = {}): B => ({ soort: "zet", kalender: "k-werk", uid: "a@test", href, nieuw: false, etag: '"v1"', afspraken: [afspraak("a@test", { kalender: "k-werk", titel })], ...extra });

  beforeEach(() => {
    const opslag = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => opslag.get(k) ?? null,
      setItem: (k: string, v: string) => void opslag.set(k, v),
      removeItem: (k: string) => void opslag.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("bewaart per agenda wat nog naar de server moet", () => {
    expect(leesWachtrij("k-werk")).toEqual([]);
    expect(bewaarWachtrij("k-werk", [zet("Eén")])).toBe(true);
    expect(leesWachtrij("k-werk").map((b) => b.afspraken[0].titel)).toEqual(["Eén"]);
    expect(leesWachtrij("k-thuis")).toEqual([]);
    bewaarWachtrij("k-werk", []);
    expect(localStorage.getItem("openaec-agenda-caldav-wachtrij:k-werk")).toBeNull();
  });

  it("houdt per item de laatste wijziging, met de versie die de server nog heeft", () => {
    let rij = inWachtrij([], zet("Eén"));
    rij = inWachtrij(rij, zet("Twee", { etag: '"v9"' }));
    expect(rij).toHaveLength(1);
    expect([rij[0].afspraken[0].titel, rij[0].etag]).toEqual(["Twee", '"v1"']);
    // Een nieuw item dat weer weg is, hoeft niet naar de server.
    const nieuw = inWachtrij([], zet("Nieuw", { nieuw: true, etag: undefined }));
    expect(inWachtrij(nieuw, { ...zet(""), soort: "wis", afspraken: [] })).toEqual([]);
  });

  it("bewaart de offline wijziging bij 412 en verstuurt het conflict ook na herladen niet opnieuw", async () => {
    const uid = "a@test";
    const origineel = afspraak(uid, { kalender: werk.id, titel: "Eerst", bron: { href, etag: '"v1"' } });
    const lokaal = { ...origineel, titel: "Lokaal" };
    const [bewerking] = syncBewerkingen([origineel], [lokaal], [werk]);
    const serverItem = { href, etag: '"v2"', ics: ics(uid, "Server") };
    const kalender = { ...werk, caldav: { ...werk.caldav!, onderdelen: ["VEVENT" as const] } };
    const { stuur, gevraagd } = server({
      [`REPORT ${werk.caldav!.href}`]: antwoord(207, report([serverItem])),
      [`PUT ${href}`]: antwoord(412),
    });
    const offline = vi.fn(async () => { throw "netwerk"; });
    await expect(schrijf(offline, account, bewerking)).rejects.toBe("netwerk");
    expect(bewaarWachtrij(werk.id, inWachtrij([], bewerking))).toBe(true);

    let lijst = [lokaal];
    for (let keer = 0; keer < 2; keer++) {
      let rij = leesWachtrij(werk.id);
      const inhoud = await haalAfspraken(stuur, account, kalender, { van: new Date("2026-12-01"), tot: new Date("2027-01-01") });
      expect(inhoud.afspraken[0]).toMatchObject({ titel: "Server", bron: { etag: '"v2"' } });
      lijst = verversKalender(lijst, werk.id, inhoud, rij);
      expect(lijst).toEqual([lokaal]);
      const online = await verwerkWachtrij(() => rij, (rest) => {
        rij = rest;
        expect(bewaarWachtrij(werk.id, rest)).toBe(true);
      }, async (b) => (await schrijf(stuur, account, b)).soort);
      expect(online).toBe(true);
      expect(leesWachtrij(werk.id)).toEqual([{ ...bewerking, conflict: true }]);
    }
    // Ook een rechtstreekse schrijfpoging van het bewaarde conflict gaat niet naar de server.
    expect(await schrijf(stuur, account, leesWachtrij(werk.id)[0])).toEqual({ soort: "conflict" });
    expect(gevraagd.map((v) => v.methode)).toEqual(["REPORT", "PUT", "REPORT"]);
    expect(gevraagd[1]).toMatchObject({ url: href, alsGelijk: '"v1"' });
    expect(gevraagd[1].alsNieuw).toBeUndefined();
    expect(gevraagd[1].inhoud).toContain("SUMMARY:Lokaal");
  });

  it("synchroniseert andere items eenmaal en laat ook een bewerkt conflict lokaal", async () => {
    const conflict = zet("Lokaal", { conflict: true });
    const aangepast = inWachtrij([conflict], zet("Aangepast", { etag: '"v2"' }));
    expect(aangepast).toEqual([zet("Aangepast", { conflict: true })]);
    const ander = zet("Tweede", { uid: "b@test", href: href.replace("a.ics", "b.ics"), afspraken: [afspraak("b@test")] });
    const { stuur, gevraagd } = server({ [`PUT ${ander.href}`]: antwoord(204, "", { etag: '"v2"' }) });
    let rij = [...aangepast, ander];
    const sync = () => verwerkWachtrij(() => rij, (rest) => { rij = rest; }, async (b) => (await schrijf(stuur, account, b)).soort);
    expect(await sync()).toBe(true);
    expect(await sync()).toBe(true);
    expect(rij).toEqual(aangepast);
    expect(gevraagd).toHaveLength(1);
    expect(gevraagd[0]).toMatchObject({ methode: "PUT", url: ander.href, alsGelijk: '"v1"' });
    // Verwijderen van de lokale conflictversie mag geen DELETE op de server worden.
    expect(inWachtrij(rij, { ...zet(""), soort: "wis", afspraken: [] })).toEqual([]);
  });

  it("zet na ontkoppeling tijdens de eerste PUT geen conflict terug en schrijft niet verder", async () => {
    let rij = [zet("Lokaal"), zet("Tweede", { uid: "b@test" })];
    const bewaar = vi.fn();
    const verstuur = vi.fn(async () => {
      rij = [];
      return "conflict" as const;
    });
    await verwerkWachtrij(() => rij, bewaar, verstuur);
    expect(verstuur).toHaveBeenCalledTimes(1);
    expect(bewaar).not.toHaveBeenCalled();
  });

  it("laat bij nieuwe netwerkuitval de hele resterende rij staan", async () => {
    const rij = [zet("Lokaal"), zet("Tweede", { uid: "b@test" })];
    const bewaar = vi.fn();
    const verstuur = vi.fn(async () => "netwerk" as const);
    expect(await verwerkWachtrij(() => rij, bewaar, verstuur)).toBe(false);
    expect(verstuur).toHaveBeenCalledTimes(1);
    expect(bewaar).not.toHaveBeenCalled();
  });

  it("laat ophalen een wijziging in de wachtrij niet overschrijven", () => {
    const vanServer = [afspraak("a@test", { kalender: "k-werk", titel: "Server" }), afspraak("b@test", { kalender: "k-werk" })];
    expect(metWachtrij(vanServer, [zet("Lokaal")]).map((a) => [a.id, a.titel])).toEqual([
      ["b@test", vanServer[1].titel],
      ["a@test", "Lokaal"],
    ]);
    expect(metWachtrij(vanServer, [{ ...zet(""), soort: "wis", afspraken: [] }]).map((a) => a.id)).toEqual(["b@test"]);
  });
});

describe("CalDAV: wat bewaard wordt (#103)", () => {
  beforeEach(() => {
    const opslag = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => opslag.get(k) ?? null,
      setItem: (k: string, v: string) => void opslag.set(k, v),
      removeItem: (k: string) => void opslag.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("bewaart van een account nooit een wachtwoord", () => {
    bewaarCaldavAccounts([{ ...account, wachtwoord: "geheim" } as CaldavAccount]);
    expect(localStorage.getItem("openaec-agenda-caldav")).not.toContain("geheim");
    expect(leesCaldavAccounts()).toEqual([account]);
  });

  it("vraagt een takenagenda uitsluitend om VTODO, ook na opnieuw laden", async () => {
    const taken: Kalender = { ...werk, caldav: { ...werk.caldav!, onderdelen: ["VTODO"] } };
    expect(bewaarKalenders([taken])).toBe(true);
    const [heropend] = leesKalenders();
    const url = heropend.caldav!.href;
    const { stuur, gevraagd } = server({ [`REPORT ${url}`]: antwoord(207, report([])) });
    await expect(haalAfspraken(stuur, account, heropend, { van: new Date(0), tot: new Date(86400000) })).resolves.toEqual({ afspraken: [], takenUitgelezen: true });
    expect(gevraagd).toHaveLength(1);
    expect(gevraagd[0].inhoud).toContain('name="VTODO"');
  });

  it("onthoudt bij een agenda het account en de verzameling op de server", () => {
    localStorage.setItem("openaec-agenda-kalenders", JSON.stringify([lokaal, werk, { id: "fout", naam: "x", caldav: { account: "a", href: "http://dav.test/" } }]));
    expect(leesKalenders()).toEqual([lokaal, werk, { id: "fout", naam: "x" }]);
  });
});

describe("abonnement in de desktopapp (#102)", () => {
  it("haalt op via de schil en geeft status, adres en tekst door", async () => {
    const schil = vi.fn(async () => ({ status: 200, tekst: "BEGIN:VCALENDAR", url: "https://voorbeeld.test/vrij.ics" }));
    const uit = await haalViaSchil("https://voorbeeld.test/vrij.ics", schil as never);
    expect(schil).toHaveBeenCalledWith("agenda_haal_ics", { url: "https://voorbeeld.test/vrij.ics" });
    expect([uit.ok, uit.status, uit.url, await uit.text()]).toEqual([true, 200, "https://voorbeeld.test/vrij.ics", "BEGIN:VCALENDAR"]);
    const mis = await haalViaSchil("https://voorbeeld.test/weg.ics", (async () => ({ status: 404, tekst: "", url: "https://voorbeeld.test/weg.ics" })) as never);
    expect(mis.ok).toBe(false);
  });
});

describe("uit een lokale agenda naar een serveragenda (#96)", () => {
  it("onthoudt hoe de afspraak er stond, zodat ze terug kan als de server weigert", async () => {
    const { lokaleHerkomst, syncBewerkingen } = await import("./caldav");
    const kalenders = [
      { id: "lokaal", naam: "Lokaal", kleur: "#111111", zichtbaar: true },
      { id: "srv", naam: "Server", kleur: "#222222", zichtbaar: true, caldav: { href: "https://dav.test/cal/", account: "a" } },
    ] as never[];
    const a = { id: "x@test", titel: "Overleg", heleDag: false, begin: "2026-12-03T10:00", eind: "2026-12-03T11:00", gewijzigd: "x", kalender: "lokaal" };
    const oud = [a];
    const nieuw = [{ ...a, kalender: "srv" }];
    const bewerkingen = syncBewerkingen(oud as never, nieuw as never, kalenders);
    expect(lokaleHerkomst(oud as never, nieuw as never, bewerkingen)).toEqual([{ uid: "x@test", naar: "srv", afspraken: oud }]);
    // Een kopie (het origineel blijft lokaal staan) is geen verplaatsing.
    expect(lokaleHerkomst(oud as never, [...oud, { ...a, kalender: "srv" }] as never, syncBewerkingen(oud as never, [...oud, { ...a, kalender: "srv" }] as never, kalenders))).toEqual([]);
  });
});
