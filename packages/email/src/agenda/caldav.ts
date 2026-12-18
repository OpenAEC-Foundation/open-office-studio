/**
 * Agenda's op een CalDAV-server (#103): de verzamelingen van een account
 * ontdekken, de afspraken van een periode ophalen en wijzigingen terugschrijven
 * met de bekende versie (ETag), zodat een nieuwere versie op de server nooit
 * ongemerkt wordt overschreven. De verzoeken zelf gaan via de schil; hier staan
 * de inhoud van de verzoeken en het lezen van de antwoorden.
 */
import { roep } from "./desktop";
import { leesIcs, schrijfIcs } from "./ics";
import type { Afspraak } from "./model";
import type { CaldavOnderdeel, Kalender } from "./opslag";

const ACCOUNTS = "openaec-agenda-caldav";

/** Een account op een server; het wachtwoord staat alleen in de sleutelhanger van het besturingssysteem. */
export interface CaldavAccount {
  id: string;
  url: string;
  gebruiker: string;
}

export type CaldavFout = "netwerk" | "aanmelden" | "sleutelhanger" | `status:${number}`;

export interface CaldavVerzoek {
  account: string;
  url: string;
  gebruiker: string;
  methode: "PROPFIND" | "REPORT" | "GET" | "PUT" | "DELETE";
  diepte?: "0" | "1";
  inhoud?: string;
  inhoudstype?: "application/xml" | "text/calendar";
  /** If-Match: alleen uitvoeren als de server nog deze versie heeft. */
  alsGelijk?: string;
  /** If-None-Match: *, alleen uitvoeren als er nog niets staat. */
  alsNieuw?: boolean;
}

export interface CaldavAntwoord {
  status: number;
  tekst: string;
  url: string;
  etag?: string | null;
  locatie?: string | null;
}

export type Stuur = (verzoek: CaldavVerzoek) => Promise<CaldavAntwoord>;

/** Verzoeken via de schil van de desktopapp. */
export const stuurViaSchil: Stuur = (verzoek) => roep<CaldavAntwoord>("agenda_caldav", { verzoek });

// ------------------------------------------------------------------ accounts

/** Het adres van een server: https, zonder inloggegevens; anders null. */
export function caldavAdres(invoer: string): string | null {
  const tekst = invoer.trim();
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(tekst) ? tekst : `https://${tekst}`);
    return url.protocol === "https:" && url.hostname.includes(".") && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function leesCaldavAccounts(): CaldavAccount[] {
  try {
    const waarde = JSON.parse(localStorage.getItem(ACCOUNTS) ?? "[]");
    if (!Array.isArray(waarde)) return [];
    // Alleen deze drie velden: een wachtwoord komt hier nooit in.
    return waarde.filter((a) => !!a && typeof a.id === "string" && a.id && typeof a.url === "string" && typeof a.gebruiker === "string").map((a) => ({ id: a.id, url: a.url, gebruiker: a.gebruiker }));
  } catch {
    return [];
  }
}

export function bewaarCaldavAccounts(accounts: CaldavAccount[]): boolean {
  try {
    localStorage.setItem(ACCOUNTS, JSON.stringify(accounts.map((a) => ({ id: a.id, url: a.url, gebruiker: a.gebruiker }))));
    return true;
  } catch {
    return false;
  }
}

// ------------------------------------------------------------------ verzoeken

const KOP = '<?xml version="1.0" encoding="utf-8"?>';
const RUIMTEN = 'xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"';

/** Wie ben ik en waar staan mijn agenda's (current-user-principal, calendar-home-set). */
export const PROPFIND_BEGIN = `${KOP}<d:propfind ${RUIMTEN}><d:prop><d:current-user-principal/><c:calendar-home-set/><d:resourcetype/></d:prop></d:propfind>`;

/** De verzamelingen in de agendamap, met naam, kleur en wat erin mag staan. */
export const PROPFIND_KALENDERS = `${KOP}<d:propfind ${RUIMTEN} xmlns:k="http://apple.com/ns/ical/"><d:prop><d:resourcetype/><d:displayname/><k:calendar-color/><c:supported-calendar-component-set/></d:prop></d:propfind>`;

const twee = (n: number) => String(n).padStart(2, "0");
const utc = (d: Date) => `${d.getUTCFullYear()}${twee(d.getUTCMonth() + 1)}${twee(d.getUTCDate())}T${twee(d.getUTCHours())}${twee(d.getUTCMinutes())}${twee(d.getUTCSeconds())}Z`;

/**
 * REPORT calendar-query: alles van één soort (VEVENT of VTODO) met versie en
 * inhoud; met een periode alleen wat die periode raakt.
 */
export function reportVraag(soort: "VEVENT" | "VTODO", periode?: { van: Date; tot: Date }): string {
  const bereik = periode ? `<c:time-range start="${utc(periode.van)}" end="${utc(periode.tot)}"/>` : "";
  return `${KOP}<c:calendar-query ${RUIMTEN}><d:prop><d:getetag/><c:calendar-data/></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="${soort}">${bereik}</c:comp-filter></c:comp-filter></c:filter></c:calendar-query>`;
}

// ------------------------------------------------------------------ antwoorden lezen

interface Knoop {
  /** Naam zonder voorvoegsel van de naamruimte. */
  naam: string;
  attributen: Record<string, string>;
  kinderen: Knoop[];
  tekst: string;
}

const TEKENS: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
const ontsnap = (tekst: string) =>
  tekst.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (heel, code: string) => {
    if (code[0] !== "#") return TEKENS[code.toLowerCase()] ?? heel;
    const punt = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
    return punt > 0 && punt <= 0x10ffff ? String.fromCodePoint(punt) : "";
  });

/** Leest XML tot een boom van elementen; genoeg voor een multistatus-antwoord. */
function leesXml(xml: string): Knoop {
  const wortel: Knoop = { naam: "", attributen: {}, kinderen: [], tekst: "" };
  const stapel = [wortel];
  const deel = /<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<![^>]*>|<(\/?)([^\s>/]+)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>|([^<]+)/g;
  for (let m = deel.exec(xml); m; m = deel.exec(xml)) {
    const boven = stapel[stapel.length - 1];
    if (m[1] !== undefined) boven.tekst += m[1];
    else if (m[6] !== undefined) boven.tekst += ontsnap(m[6]);
    else if (m[3] !== undefined && m[2]) {
      if (stapel.length > 1) stapel.pop();
    } else if (m[3] !== undefined) {
      const knoop: Knoop = { naam: m[3].replace(/^.*:/, "").toLowerCase(), attributen: {}, kinderen: [], tekst: "" };
      for (const a of m[4].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) knoop.attributen[a[1].replace(/^.*:/, "").toLowerCase()] = ontsnap(a[2] ?? a[3] ?? "");
      boven.kinderen.push(knoop);
      if (!m[5]) stapel.push(knoop);
    }
  }
  return wortel;
}

const kind = (k: Knoop, naam: string) => k.kinderen.find((x) => x.naam === naam);
const alleTekst = (k: Knoop): string => k.tekst + k.kinderen.map(alleTekst).join("");
function zoek(k: Knoop, naam: string, uit: Knoop[] = []): Knoop[] {
  for (const x of k.kinderen) {
    if (x.naam === naam) uit.push(x);
    else zoek(x, naam, uit);
  }
  return uit;
}

/** Eén `response` uit een multistatus-antwoord. */
export interface DavAntwoord {
  href: string;
  /** De status van het antwoord zelf, als de server die geeft (bijvoorbeeld 404). */
  status?: number;
  /** Tekst per gevonden eigenschap (naam zonder naamruimte). */
  eigenschappen: Record<string, string>;
  /** De verwijzing in een eigenschap, zoals bij current-user-principal en calendar-home-set. */
  verwijzingen: Record<string, string>;
  /** De soorten uit resourcetype, zoals "collection" en "calendar". */
  soorten: string[];
  /** Wat de verzameling mag bevatten (VEVENT, VTODO); leeg als de server het niet zegt. */
  componenten: string[];
}

const statuscode = (tekst: string | undefined) => {
  const m = /\b(\d{3})\b/.exec(tekst ?? "");
  return m ? Number(m[1]) : undefined;
};

/** Leest een multistatus-antwoord (207); eigenschappen met een andere status dan 200 vallen af. */
export function leesMultistatus(xml: string): DavAntwoord[] {
  return zoek(leesXml(xml), "response").map((r) => {
    const uit: DavAntwoord = { href: alleTekst(kind(r, "href") ?? { naam: "", attributen: {}, kinderen: [], tekst: "" }).trim(), eigenschappen: {}, verwijzingen: {}, soorten: [], componenten: [] };
    const eigen = statuscode(kind(r, "status")?.tekst);
    if (eigen) uit.status = eigen;
    for (const ps of r.kinderen.filter((k) => k.naam === "propstat")) {
      const status = statuscode(kind(ps, "status")?.tekst);
      if (status && status !== 200) continue;
      for (const p of kind(ps, "prop")?.kinderen ?? []) {
        uit.eigenschappen[p.naam] = alleTekst(p).trim();
        const href = kind(p, "href");
        if (href) uit.verwijzingen[p.naam] = alleTekst(href).trim();
        if (p.naam === "resourcetype") uit.soorten = p.kinderen.map((k) => k.naam);
        if (p.naam === "supported-calendar-component-set") uit.componenten = p.kinderen.map((k) => (k.attributen.name ?? "").toUpperCase()).filter(Boolean);
      }
    }
    return uit;
  });
}

/** Een verwijzing van de server als volledig adres; alleen https op dezelfde server, anders null. */
export function volledigAdres(basis: string, href: string): string | null {
  try {
    const b = new URL(basis);
    const url = new URL(href, b);
    return url.protocol === "https:" && url.host === b.host ? url.href : null;
  } catch {
    return null;
  }
}

const NAMEN: [string, number, number, number][] = [
  ["crimson", 220, 20, 60],
  ["darkorange", 255, 140, 0],
  ["gold", 255, 215, 0],
  ["seagreen", 46, 139, 87],
  ["teal", 0, 128, 128],
  ["royalblue", 65, 105, 225],
  ["darkorchid", 153, 50, 204],
  ["slategray", 112, 128, 144],
];

/** De kleur van de server (#RRGGBB, eventueel met doorzichtigheid) als de dichtstbijzijnde kleur uit het eigen palet. */
export function paletkleur(kleur: string | undefined): string | undefined {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})(?:[0-9a-f]{2})?$/i.exec((kleur ?? "").trim());
  if (!m) return undefined;
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16));
  let beste = NAMEN[0];
  let kleinst = Infinity;
  for (const n of NAMEN) {
    const afstand = (n[1] - r) ** 2 + (n[2] - g) ** 2 + (n[3] - b) ** 2;
    if (afstand < kleinst) [beste, kleinst] = [n, afstand];
  }
  return beste[0];
}

export interface GevondenKalender {
  onderdelen?: CaldavOnderdeel[];
  href: string;
  naam: string;
  kleur?: string;
}

/** De agendaverzamelingen uit een PROPFIND op de agendamap: alleen wat afspraken of taken kan bevatten. */
export function kalendersUit(antwoorden: DavAntwoord[], basis: string): GevondenKalender[] {
  const uit: GevondenKalender[] = [];
  for (const a of antwoorden) {
    if (!a.soorten.includes("calendar")) continue;
    const onderdelen = a.componenten.filter((c): c is CaldavOnderdeel => c === "VEVENT" || c === "VTODO");
    if (a.componenten.length && !onderdelen.length) continue;
    const adres = volledigAdres(basis, a.href);
    if (!adres) continue;
    const href = adres.endsWith("/") ? adres : `${adres}/`;
    if (uit.some((k) => k.href === href)) continue;
    let naam = a.eigenschappen.displayname ?? "";
    if (!naam) {
      const stuk = href.split("/").filter(Boolean).pop() ?? href;
      try {
        naam = decodeURIComponent(stuk);
      } catch {
        naam = stuk;
      }
    }
    const kleur = paletkleur(a.eigenschappen["calendar-color"]);
    uit.push({ href, naam, ...(kleur ? { kleur } : {}), ...(onderdelen.length ? { onderdelen } : {}) });
  }
  return uit;
}

export interface DavItem {
  href: string;
  etag?: string;
  ics: string;
}

/** De agenda-items uit een REPORT: adres, versie en inhoud. */
export function itemsUit(antwoorden: DavAntwoord[], basis: string): DavItem[] {
  const uit: DavItem[] = [];
  for (const a of antwoorden) {
    const ics = a.eigenschappen["calendar-data"];
    const href = volledigAdres(basis, a.href);
    if (!ics || !href) continue;
    const etag = a.eigenschappen.getetag;
    uit.push({ href, ics, ...(etag ? { etag } : {}) });
  }
  return uit;
}

/** De afspraken en taken uit de items, in de agenda `kalender`, elk met adres en versie van haar item. */
export function afsprakenUit(kalender: string, items: DavItem[]): Afspraak[] {
  const uit = new Map<string, Afspraak>();
  for (const item of items) {
    for (const a of leesIcs(item.ics).afspraken) uit.set(a.id, { ...a, kalender, bron: { href: item.href, ...(item.etag ? { etag: item.etag } : {}) } });
  }
  return [...uit.values()];
}

// ------------------------------------------------------------------ wijzigingen terugschrijven

/** Eén verzoek aan de server na een wijziging: een item schrijven (PUT) of weghalen (DELETE). */
export interface Bewerking {
  soort: "zet" | "wis";
  kalender: string;
  uid: string;
  href: string;
  /** Het item stond bij de wijziging nog niet op de server: schrijven mag dan niets overschrijven. */
  nieuw: boolean;
  /** De versie die hier bekend is. */
  etag?: string;
  /** De hele afspraak met haar losgemaakte keren, bij "zet". Bij het weghalen na een verplaatsing: de afspraken zoals ze hier stonden. */
  afspraken: Afspraak[];
  /** Bij een verplaatsing naar een andere serveragenda (#96): de agenda waar het item heen gaat. Weghalen wacht tot het daar staat. */
  naar?: string;
  /** Een lokale wijziging die bij opnieuw verbinden botste. Niet opnieuw versturen. */
  conflict?: true;
}

const uidVan = (a: Afspraak) => a.id.split("#")[0];

/** Het adres van een nieuw item in een verzameling. */
export function itemAdres(verzameling: string, uid: string): string {
  return `${verzameling.endsWith("/") ? verzameling : `${verzameling}/`}${encodeURIComponent(uid)}.ics`;
}

/**
 * Wat er na een wijziging van de lijst naar de server moet. Een item is een UID
 * met haar losgemaakte keren. Bestond het al, dan gaat de bekende versie mee;
 * een nieuw item (ook een kopie of een verplaatsing uit een andere agenda)
 * krijgt een eigen adres en mag niets overschrijven.
 */
export function syncBewerkingen(oud: Afspraak[], nieuw: Afspraak[], kalenders: Kalender[]): Bewerking[] {
  const verzameling = new Map(kalenders.filter((k) => k.caldav).map((k) => [k.id, k.caldav!.href]));
  if (!verzameling.size) return [];
  const groepeer = (lijst: Afspraak[]) => {
    const uit = new Map<string, Afspraak[]>();
    for (const a of lijst) {
      if (!a.kalender || !verzameling.has(a.kalender)) continue;
      const sleutel = `${a.kalender}\n${uidVan(a)}`;
      uit.set(sleutel, [...(uit.get(sleutel) ?? []), a]);
    }
    return uit;
  };
  const was = groepeer(oud);
  const wordt = groepeer(nieuw);
  const zetten: Bewerking[] = [];
  const wissen: Bewerking[] = [];
  const bekend = (groep: Afspraak[], kalender: string) => groep.map((a) => a.bron).find((b) => b && b.href.startsWith(verzameling.get(kalender)!));
  for (const [sleutel, groep] of wordt) {
    const vorige = was.get(sleutel);
    if (vorige && JSON.stringify(vorige) === JSON.stringify(groep)) continue;
    const [kalender, uid] = sleutel.split("\n");
    const bron = vorige && bekend(vorige, kalender);
    zetten.push({ soort: "zet", kalender, uid, href: bron?.href ?? itemAdres(verzameling.get(kalender)!, uid), nieuw: !bron, ...(bron?.etag ? { etag: bron.etag } : {}), afspraken: groep });
  }
  for (const [sleutel, groep] of was) {
    if (wordt.has(sleutel)) continue;
    const [kalender, uid] = sleutel.split("\n");
    const bron = bekend(groep, kalender);
    // Verplaatst naar een andere agenda op een server: hier pas weghalen als het daar staat (#96).
    const naar = zetten.find((z) => z.uid === uid && z.kalender !== kalender)?.kalender;
    // Zonder bekend adres is het item nieuw; het gaat alleen weg als het intussen op de server is aangekomen.
    wissen.push({ soort: "wis", kalender, uid, href: bron?.href ?? itemAdres(verzameling.get(kalender)!, uid), nieuw: !bron, ...(bron?.etag ? { etag: bron.etag } : {}), afspraken: naar ? groep : [], ...(naar ? { naar } : {}) });
  }
  // Eerst schrijven, dan weghalen: bij een verplaatsing raakt de afspraak zo nooit kwijt.
  const uit = [...zetten, ...wissen];
  return uit;
}

/**
 * Een afspraak die er bij een wijziging nieuw bij komt (een kopie, het vervolg
 * van een gesplitste reeks) wijst niet naar het item van haar voorbeeld: anders
 * zou een latere wijziging dat andere item op de server overschrijven.
 */
export function zonderVreemdeBron(oud: Afspraak[], nieuw: Afspraak[]): Afspraak[] {
  const bekend = new Set(oud.map((a) => a.id));
  const vreemd = (a: Afspraak) => !!a.bron && !bekend.has(a.id);
  return nieuw.some(vreemd) ? nieuw.map((a) => (vreemd(a) ? { ...a, bron: undefined } : a)) : nieuw;
}

/**
 * Voert de bewerkingen na een wijziging op volgorde uit. Lukt het schrijven
 * naar de nieuwe agenda van een verplaatsing niet, dan blijft het item in de
 * oude agenda staan: dat weghalen wordt overgeslagen en komt terug in de
 * uitkomst, zodat de afspraak hier weer in de oude agenda kan worden gezet.
 */
export async function voerOpVolgordeUit(bewerkingen: Bewerking[], voer: (b: Bewerking, verplaatsing: boolean) => Promise<boolean>): Promise<Bewerking[]> {
  const mislukt = new Set<string>();
  const terug: Bewerking[] = [];
  for (const b of bewerkingen) {
    if (b.soort === "wis" && b.naar) {
      if (mislukt.has(`${b.naar}\n${b.uid}`)) {
        terug.push(b);
        continue;
      }
    }
    const verplaatsing = b.soort === "zet" && bewerkingen.some((w) => w.soort === "wis" && w.naar === b.kalender && w.uid === b.uid);
    if (!(await voer(b, verplaatsing)) && verplaatsing) mislukt.add(`${b.kalender}\n${b.uid}`);
  }
  return terug;
}

/**
 * Items die uit een agenda zonder server naar een serveragenda zijn verplaatst,
 * met hoe ze er stonden: weigert de server ze, dan kunnen ze zo terug (#96).
 */
export function lokaleHerkomst(oud: Afspraak[], nieuw: Afspraak[], bewerkingen: Bewerking[]): { uid: string; naar: string; afspraken: Afspraak[] }[] {
  const uit: { uid: string; naar: string; afspraken: Afspraak[] }[] = [];
  for (const b of bewerkingen) {
    if (b.soort !== "zet" || !b.nieuw || bewerkingen.some((w) => w.soort === "wis" && w.naar === b.kalender && w.uid === b.uid)) continue;
    const was = oud.filter((a) => uidVan(a) === b.uid && a.kalender !== b.kalender);
    if (!was.length || nieuw.some((a) => uidVan(a) === b.uid && a.kalender !== b.kalender)) continue;
    uit.push({ uid: b.uid, naar: b.kalender, afspraken: was });
  }
  return uit;
}

/** Een mislukte verplaatsing terugdraaien: het item weg uit de nieuwe agenda en zoals het was terug in de oude. */
export function terugNaVerplaatsing(lijst: Afspraak[], wis: Bewerking): Afspraak[] {
  if (!wis.naar) return lijst;
  return metItem(metItem(lijst, wis.naar, wis.uid, []), wis.kalender, wis.uid, wis.afspraken);
}

// ------------------------------------------------------------------ wachtrij voor als de server even weg is

const WACHTRIJ = "openaec-agenda-caldav-wachtrij:";

/** De wijzigingen aan één serveragenda die nog niet op de server staan (#103). */
export function leesWachtrij(kalender: string): Bewerking[] {
  try {
    const waarde = JSON.parse(localStorage.getItem(WACHTRIJ + kalender) ?? "[]");
    if (!Array.isArray(waarde)) return [];
    return waarde.filter((b) => !!b && (b.soort === "zet" || b.soort === "wis") && b.kalender === kalender && typeof b.uid === "string" && typeof b.href === "string" && Array.isArray(b.afspraken));
  } catch {
    return [];
  }
}

export function bewaarWachtrij(kalender: string, rij: Bewerking[]): boolean {
  try {
    if (rij.length) localStorage.setItem(WACHTRIJ + kalender, JSON.stringify(rij));
    else localStorage.removeItem(WACHTRIJ + kalender);
    return true;
  } catch {
    return false;
  }
}

/**
 * Zet een wijziging in de wachtrij. Per item telt alleen de laatste wijziging,
 * met de versie en het nieuw-zijn van de eerste: dat is wat de server nog heeft.
 * Een nieuw item of lokale conflictversie weghalen vereist geen serververzoek.
 */
export function inWachtrij(rij: Bewerking[], b: Bewerking): Bewerking[] {
  const eerste = rij.find((x) => x.uid === b.uid);
  const rest = rij.filter((x) => x.uid !== b.uid);
  if (!eerste) return [...rest, b];
  if ((eerste.nieuw || eerste.conflict) && b.soort === "wis") return rest;
  const { etag: _etag, ...zonder } = b;
  return [...rest, { ...zonder, ...(eerste.conflict ? { conflict: true as const } : {}), href: eerste.href, nieuw: eerste.nieuw, ...(eerste.etag ? { etag: eerste.etag } : {}) }];
}

/**
 * Verstuur wachtende items op volgorde. Laat de lokale versie bij een conflict
 * ook na herstart voorrang houden, zonder andere items te blokkeren.
 * lees() geeft de actieve rij in het geheugen, met dezelfde itemreferenties.
 */
export async function verwerkWachtrij(
  lees: () => Bewerking[],
  bewaar: (rij: Bewerking[]) => void,
  verstuur: (b: Bewerking) => Promise<"gelukt" | "conflict" | "netwerk" | "fout">,
): Promise<boolean> {
  for (const b of lees()) {
    if (b.conflict || !lees().includes(b)) continue;
    const uitkomst = await verstuur(b);
    if (uitkomst === "netwerk") return false;
    const rij = lees();
    if (!rij.includes(b)) continue; // Intussen ontkoppeld.
    if (uitkomst === "conflict" && b.soort === "zet") {
      bewaar(rij.map((x) => x === b ? { ...b, conflict: true } : x));
    } else {
      bewaar(rij.filter((x) => x !== b));
    }
  }
  return true;
}

/** Wat de server heeft, met daaroverheen de wijzigingen die nog in de wachtrij staan: ophalen overschrijft die niet. */
export function metWachtrij(vanServer: Afspraak[], rij: Bewerking[]): Afspraak[] {
  let uit = vanServer;
  for (const b of rij) {
    const rest = uit.filter((a) => uidVan(a) !== b.uid);
    uit = b.soort === "zet" ? [...rest, ...b.afspraken.map((a) => ({ ...a, kalender: b.kalender }))] : rest;
  }
  return uit;
}

/** Zet adres en versie bij de afspraken van een item; de rest blijft dezelfde lijst. */
export function metBron(lijst: Afspraak[], kalender: string, uid: string, bron: { href: string; etag?: string }): Afspraak[] {
  return lijst.map((a) => (a.kalender === kalender && uidVan(a) === uid ? { ...a, bron } : a));
}

/** Vervangt één item door wat de server heeft (leeg = het is daar weg). */
export function metItem(lijst: Afspraak[], kalender: string, uid: string, vanServer: Afspraak[]): Afspraak[] {
  const rest = lijst.filter((a) => !(a.kalender === kalender && uidVan(a) === uid));
  const bezet = new Set(rest.map((a) => a.id));
  return [...rest, ...vanServer.filter((a) => !bezet.has(a.id))];
}

/** Vervangt alles van één agenda door wat de server heeft; gelijk gebleven = dezelfde lijst. */
export function metKalender(lijst: Afspraak[], kalender: string, vanServer: Afspraak[]): Afspraak[] {
  const eigen = lijst.filter((a) => a.kalender === kalender);
  const sorteer = (l: Afspraak[]) => JSON.stringify([...l].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));
  if (sorteer(eigen) === sorteer(vanServer)) return lijst;
  const rest = lijst.filter((a) => a.kalender !== kalender);
  const bezet = new Set(rest.map((a) => a.id));
  return [...rest, ...vanServer.filter((a) => !bezet.has(a.id))];
}

// ------------------------------------------------------------------ met de server praten

function foutcode(fout: unknown): CaldavFout {
  if (typeof fout === "string" && /^(netwerk|aanmelden|sleutelhanger|status:\d+)$/.test(fout)) return fout as CaldavFout;
  // De schil meldt een ontbrekend wachtwoord als "wachtwoord".
  return fout === "wachtwoord" ? "aanmelden" : "netwerk";
}

/**
 * Eén verzoek. Een doorverwijzing wordt hooguit drie keer gevolgd en alleen naar
 * https op dezelfde server. Gooit een CaldavFout bij geen verbinding of een
 * geweigerde aanmelding; andere statussen beoordeelt de aanroeper.
 */
export async function vraagServer(
  stuur: Stuur, account: CaldavAccount, verzoek: Omit<CaldavVerzoek, "account" | "gebruiker">,
  opties: { laatVerbodenDoor?: boolean } = {},
): Promise<CaldavAntwoord> {
  let url = verzoek.url;
  for (let keer = 0; ; keer++) {
    let antwoord: CaldavAntwoord;
    try {
      antwoord = await stuur({ ...verzoek, url, account: account.id, gebruiker: account.gebruiker });
    } catch (fout) {
      if (fout === "voorwaarde") return { status: 412, tekst: "", url };
      throw foutcode(fout);
    }
    if (antwoord.status === 401 || (antwoord.status === 403 && !opties.laatVerbodenDoor)) throw "aanmelden" satisfies CaldavFout;
    const verder = antwoord.status >= 300 && antwoord.status < 400 && antwoord.locatie ? volledigAdres(url, antwoord.locatie) : null;
    if (!verder || keer >= 3) return { ...antwoord, url };
    url = verder;
  }
}

const status = (antwoord: CaldavAntwoord, ...goed: number[]) => {
  if (!goed.includes(antwoord.status)) throw `status:${antwoord.status}` satisfies CaldavFout;
  return antwoord;
};

/**
 * Zoekt de agenda's van een account: eerst wie de gebruiker is en waar haar
 * agendamap staat (op het opgegeven adres, anders op het vaste zoekadres van
 * de server), daarna de verzamelingen in die map.
 */
export async function ontdek(stuur: Stuur, account: CaldavAccount): Promise<GevondenKalender[]> {
  const begin = (url: string) => vraagServer(stuur, account, { url, methode: "PROPFIND", diepte: "0", inhoud: PROPFIND_BEGIN, inhoudstype: "application/xml" });
  let eerste = await begin(account.url);
  if (eerste.status !== 207) {
    const vast = new URL("/.well-known/caldav", account.url).href;
    eerste = status(vast === account.url ? eerste : await begin(vast), 207);
  }
  const hier = leesMultistatus(eerste.tekst)[0];
  let thuis = hier?.verwijzingen["calendar-home-set"];
  let basis = eerste.url;
  const wie = hier?.verwijzingen["current-user-principal"];
  const principaal = !thuis && wie ? volledigAdres(basis, wie) : null;
  if (principaal) {
    const tweede = await begin(principaal);
    if (tweede.status === 207) {
      thuis = leesMultistatus(tweede.tekst)[0]?.verwijzingen["calendar-home-set"];
      basis = tweede.url;
    }
  }
  // Zonder verwijzing is het opgegeven adres zelf de agendamap (of één agenda).
  const map = (thuis && volledigAdres(basis, thuis)) || eerste.url;
  const lijst = status(await vraagServer(stuur, account, { url: map, methode: "PROPFIND", diepte: "1", inhoud: PROPFIND_KALENDERS, inhoudstype: "application/xml" }), 207);
  return kalendersUit(leesMultistatus(lijst.tekst), lijst.url);
}

export interface AgendaInhoud {
  afspraken: Afspraak[];
  takenUitgelezen: boolean;
}

/** De afspraken van een periode en de taken die de server beschikbaar stelt. */
export async function haalAfspraken(stuur: Stuur, account: CaldavAccount, kalender: Kalender, periode: { van: Date; tot: Date }): Promise<AgendaInhoud> {
  const { href: url, onderdelen } = kalender.caldav!;
  const ophalen = async (soort: CaldavOnderdeel) => {
    const proef = !onderdelen && soort === "VTODO";
    const inhoud = reportVraag(soort, soort === "VEVENT" ? periode : undefined);
    const antwoord = await vraagServer(stuur, account, {
      url, methode: "REPORT", diepte: "1", inhoud, inhoudstype: "application/xml",
    }, { laatVerbodenDoor: proef });
    // Een oude koppeling weet soms niet of de server VTODO accepteert.
    // Een weigering van die proef zegt niets over eerder opgehaalde taken.
    if (proef && [403, 405, 501].includes(antwoord.status)) return null;
    status(antwoord, 207);
    return itemsUit(leesMultistatus(antwoord.tekst), antwoord.url);
  };
  const gevraagde: CaldavOnderdeel[] = onderdelen?.length ? onderdelen : ["VEVENT", "VTODO"];
  const antwoorden = await Promise.all(gevraagde.map(ophalen));
  const items = antwoorden.flatMap(items => items ?? []);
  return {
    afspraken: afsprakenUit(kalender.id, items),
    takenUitgelezen: !antwoorden.includes(null),
  };
}

export function verversKalender(lijst: Afspraak[], kalender: string, inhoud: AgendaInhoud, rij: Bewerking[]) {
  const vorigeTaken = inhoud.takenUitgelezen ? [] : lijst.filter(a => a.kalender === kalender && a.taak);
  return metKalender(lijst, kalender, metWachtrij([...inhoud.afspraken, ...vorigeTaken], rij));
}

/** Eén item zoals het nu op de server staat; null als het daar weg is. */
export async function haalItem(stuur: Stuur, account: CaldavAccount, kalender: string, href: string): Promise<Afspraak[] | null> {
  const antwoord = await vraagServer(stuur, account, { url: href, methode: "GET" });
  if (antwoord.status === 404 || antwoord.status === 410) return null;
  status(antwoord, 200);
  return afsprakenUit(kalender, [{ href, ics: antwoord.tekst, ...(antwoord.etag ? { etag: antwoord.etag } : {}) }]);
}

export type Schrijfuitkomst = { soort: "gelukt"; etag?: string } | { soort: "conflict" };

/**
 * Voert een bewerking uit met de bekende versie (If-Match) of, bij een nieuw
 * item, alleen als er nog niets staat (If-None-Match). 412 is een conflict: de
 * server heeft een andere versie. Iets weghalen dat al weg is, is gelukt.
 */
export async function schrijf(stuur: Stuur, account: CaldavAccount, b: Bewerking, zone?: string | null): Promise<Schrijfuitkomst> {
  if (b.conflict) return { soort: "conflict" };
  // Alleen een sterke ETag identificeert de daadwerkelijk geopende versie.
  const aanmaken = b.nieuw && b.soort === "zet";
  if (!aanmaken && (!b.etag || !/^"[^"\x00-\x20\x7f]*"$/.test(b.etag))) return { soort: "conflict" };
  const voorwaarde = aanmaken ? { alsNieuw: true } : { alsGelijk: b.etag };
  const antwoord =
    b.soort === "wis"
      ? await vraagServer(stuur, account, { url: b.href, methode: "DELETE", ...voorwaarde })
      : await vraagServer(stuur, account, { url: b.href, methode: "PUT", inhoud: schrijfIcs(b.afspraken, zone === undefined ? {} : { zone }), inhoudstype: "text/calendar", ...voorwaarde });
  if (antwoord.status === 412) return { soort: "conflict" };
  if (b.soort === "wis") status(antwoord, 200, 202, 204, 404, 410);
  else status(antwoord, 200, 201, 204);
  return { soort: "gelukt", ...(antwoord.etag ? { etag: antwoord.etag } : {}) };
}
