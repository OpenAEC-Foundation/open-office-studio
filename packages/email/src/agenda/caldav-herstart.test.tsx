import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setImmediate } from "node:timers/promises";
import { Children, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import Agenda from "./Agenda";
import {
  bewaarCaldavAccounts, bewaarWachtrij, leesWachtrij, stuurViaSchil, syncBewerkingen,
  type CaldavVerzoek,
} from "./caldav";
import { bewaarAfspraken, bewaarKalenders, leesAfspraken, type Kalender } from "./opslag";
import { schrijfIcs } from "./ics";
import type { Afspraak } from "./model";

// Geen Y-app-host in deze proef.
vi.mock("./useHostAgenda", () => ({ useHostAgenda: () => ({ afspraken: [], kalenders: [], bronnen: [], inhoud: {} }) }));
vi.mock("./caldav", async (importOriginal) => ({
  ...await importOriginal<typeof import("./caldav")>(),
  stuurViaSchil: vi.fn(),
}));

const stuur = vi.mocked(stuurViaSchil);
const url = "https://dav.test/werk/";
const werk: Kalender = { id: "werk", naam: "Werk", caldav: { account: "test", href: url, onderdelen: ["VEVENT"] } };
const afspraak = (id: string, titel: string): Afspraak => ({
  id, titel, kalender: werk.id, heleDag: false, begin: "2026-12-03T10:00", eind: "2026-12-03T11:00",
  gewijzigd: "2026-12-01T08:00:00.000Z", bron: { href: url + id + ".ics", etag: '"v1"' },
});

let map: string;
beforeEach(() => {
  map = mkdtempSync(join(tmpdir(), "agenda103-"));
  mkdirSync(join(map, "actief"));
  stuur.mockReset();
});
afterEach(() => {
  vi.unstubAllGlobals();
  rmSync(map, { recursive: true, force: true });
});

// Elk exemplaar krijgt uitsluitend de opgeslagen JSON terug, zonder gedeelde React-refs.
function opslag(stand = "actief") {
  const pad = (sleutel: string) => join(map, stand, encodeURIComponent(sleutel));
  vi.stubGlobal("localStorage", {
    getItem: (s: string) => existsSync(pad(s)) ? readFileSync(pad(s), "utf8") : null,
    setItem: (s: string, v: string) => writeFileSync(pad(s), v),
    removeItem: (s: string) => rmSync(pad(s), { force: true }),
  });
}

function bereidVoor(lokaal: Afspraak[]) {
  opslag();
  expect(bewaarCaldavAccounts([{ id: "test", url, gebruiker: "test" }])).toBe(true);
  expect(bewaarKalenders([werk])).toBe(true);
  expect(bewaarAfspraken(lokaal)).toBe(true);
  const rij = syncBewerkingen(lokaal.map((a) => ({ ...a, titel: "Eerst" })), lokaal, [werk]);
  expect(bewaarWachtrij(werk.id, rij)).toBe(true);
  return rij;
}

// SSR draait geen effecten. Gebruik de echte ververshandler van de serveragenda.
function openAgenda(stand = "actief") {
  opslag(stand);
  const knoppen: (() => void)[] = [];
  function vind(node: ReactNode) {
    Children.forEach(node, (kind) => {
      if (!isValidElement<{ children?: ReactNode; onClick?: () => void; "aria-label"?: string }>(kind)) return;
      if (kind.type === "button" && kind.props["aria-label"] === "Verversen: Werk") knoppen.push(kind.props.onClick!);
      else vind(kind.props.children);
    });
  }
  function Proef() {
    const boom = Agenda({
      bestandsmenu: vi.fn(), inactief: false, melding: vi.fn(), navigatie: null,
      toonZijpaneel: true, wisselZijpaneel: vi.fn(), naarDatum: "2026-12-03",
    });
    vind(boom);
    return boom;
  }
  const html = renderToStaticMarkup(<Proef />);
  expect(knoppen).toHaveLength(1);
  return { html, ververs: knoppen[0] };
}

function mockServer(items: { id: string; titel: string; etag: string }[]) {
  const bron = new Map(items.map(({ id, titel, etag }) => [url + id + ".ics", { etag, tekst: schrijfIcs([afspraak(id, titel)]) }]));
  const geschreven: string[] = [];
  const verwerk = (v: CaldavVerzoek) => {
    if (v.methode === "REPORT") {
      const regels = [...bron].map(([href, item]) =>
        `<response><href>${href}</href><propstat><prop><getetag>${item.etag}</getetag>
         <c:calendar-data><![CDATA[${item.tekst}]]></c:calendar-data></prop>
         <status>HTTP/1.1 200 OK</status></propstat></response>`);
      return { status: 207, tekst: `<multistatus xmlns="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">${regels.join("")}</multistatus>`, url };
    }
    const huidig = bron.get(v.url);
    if (!huidig || v.methode !== "PUT" || !v.inhoud) throw Error("Onverwacht verzoek");
    if (v.alsGelijk !== huidig.etag) return { status: 412, tekst: "", url: v.url };
    geschreven.push(v.url);
    bron.set(v.url, { etag: '"v3"', tekst: v.inhoud });
    return { status: 204, tekst: "", url: v.url, etag: '"v3"' };
  };
  return { bron, geschreven, verwerk };
}

it("houdt na 412 het conflict ook in een verse Agenda vast en verwerkt de andere afspraak", async () => {
  const a = afspraak("a", "Lokaal A"), b = afspraak("b", "Lokaal B");
  const [eerste, tweede] = bereidVoor([a, b]);
  const server = mockServer([{ id: "a", titel: "Server A", etag: '"v2"' }, { id: "b", titel: "Eerst", etag: '"v1"' }]);
  const serverA = server.bron.get(a.bron!.href);
  let offline = true;
  stuur.mockImplementation(async (v) => {
    if (v.url === b.bron!.href && offline) throw "netwerk";
    return server.verwerk(v);
  });
  openAgenda().ververs();
  await setImmediate();
  const conflict = { ...eerste, conflict: true };
  expect(leesWachtrij(werk.id)).toEqual([conflict, tweede]);

  offline = false;
  const opnieuw = openAgenda();
  expect(opnieuw.html).toContain("Conflict bij ‘Lokaal A’");
  expect(opnieuw.html).toContain("Wacht op de server: 1");
  opnieuw.ververs();
  await setImmediate();
  expect(leesWachtrij(werk.id)).toEqual([conflict]);
  expect(leesAfspraken()).toContainEqual(a);
  expect(leesAfspraken()).toContainEqual({ ...b, bron: { href: b.bron!.href, etag: '"v3"' } });
  expect(server.bron.get(a.bron!.href)).toEqual(serverA);
  expect(server.bron.get(b.bron!.href)?.tekst).toContain("SUMMARY:Lokaal B");
  expect(server.geschreven).toEqual([b.bron!.href]);
  expect(stuur.mock.calls.map(([v]) => [v.methode, v.url, v.alsGelijk])).toEqual([
    ["REPORT", url, undefined], ["PUT", a.bron!.href, '"v1"'], ["PUT", b.bron!.href, '"v1"'],
    ["REPORT", url, undefined], ["PUT", b.bron!.href, '"v1"'],
  ]);
});

it("herstelt de schijfstand tijdens een PUT zonder antwoord en overschrijft de server niet opnieuw", async () => {
  const a = afspraak("a", "Lokaal A");
  const [bewerking] = bereidVoor([a]);
  const server = mockServer([{ id: "a", titel: "Eerst", etag: '"v1"' }]);
  let vrij!: () => void;
  const wacht = new Promise<void>((resolve) => { vrij = resolve; });
  stuur.mockImplementation(async (v) => {
    const antwoord = server.verwerk(v);
    if (v.methode === "PUT" && antwoord.status === 204) await wacht;
    return antwoord;
  });
  openAgenda().ververs();
  await setImmediate();
  // De server heeft geschreven maar de eerste Agenda heeft nog geen antwoord.
  try {
    expect(server.geschreven).toEqual([a.bron!.href]);
    expect(leesWachtrij(werk.id)).toEqual([bewerking]);
    cpSync(join(map, "actief"), join(map, "moment"), { recursive: true });
  } finally {
    vrij();
    await setImmediate();
  }
  expect(leesWachtrij(werk.id)).toEqual([]);

  // De herstart leest uitsluitend de bestanden van vóór de bevestiging.
  const herstel = openAgenda("moment");
  expect(leesWachtrij(werk.id)).toEqual([bewerking]);
  herstel.ververs();
  await setImmediate();
  expect(leesWachtrij(werk.id)).toEqual([{ ...bewerking, conflict: true }]);
  expect(leesAfspraken()).toEqual([a]);
  expect(server.geschreven).toEqual([a.bron!.href]);
  expect(stuur.mock.calls.filter(([v]) => v.methode === "PUT").map(([v]) => v.alsGelijk)).toEqual(['"v1"', '"v1"']);
});
