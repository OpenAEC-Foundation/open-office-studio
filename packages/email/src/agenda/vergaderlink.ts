/**
 * Online vergaderingen: een link naar een videoruimte maken en bestaande
 * vergaderlinks in locatie of beschrijving herkennen. Er gaat niets naar een
 * externe dienst; een link wordt pas geopend als de gebruiker daarvoor kiest.
 */
import type { Afspraak } from "./model";

export type Vergaderdienst = "Jitsi" | "Teams" | "Zoom" | "Google Meet" | "Webex" | "Whereby";

export interface Vergaderlink {
  url: string;
  dienst: Vergaderdienst;
}

const SERVER = "openaec-agenda-vergaderserver";
export const STANDAARD_SERVER = "https://meet.jit.si";

const DIENSTEN: [Vergaderdienst, RegExp][] = [
  ["Teams", /^teams\.(microsoft|live)\.com$/],
  ["Zoom", /(^|\.)zoom\.us$/],
  ["Google Meet", /^meet\.google\.com$/],
  ["Webex", /(^|\.)webex\.com$/],
  ["Whereby", /^whereby\.com$/],
  ["Jitsi", /(^|\.)jit\.si$|(^|\.)jitsi\.|^meet\./],
];

function dienstVan(url: URL, eigenServer: string): Vergaderdienst | null {
  if (url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase();
  try {
    if (host === new URL(eigenServer).hostname.toLowerCase() && url.pathname.length > 1) return "Jitsi";
  } catch {
    // Een ongeldige eigen server telt niet mee.
  }
  if (url.pathname.length <= 1) return null;
  return DIENSTEN.find(([, patroon]) => patroon.test(host))?.[0] ?? null;
}

/** De eerste vergaderlink in locatie of beschrijving, of null. */
export function vindVergaderlink(afspraak: Pick<Afspraak, "locatie" | "notitie">, eigenServer = leesServer()): Vergaderlink | null {
  const tekst = `${afspraak.locatie ?? ""}\n${afspraak.notitie ?? ""}`;
  for (const ruw of tekst.match(/https:\/\/[^\s<>"')\]]+/g) ?? []) {
    try {
      const url = new URL(ruw.replace(/[.,;:!?]+$/, ""));
      const dienst = dienstVan(url, eigenServer);
      if (dienst) return { url: url.href, dienst };
    } catch {
      // Geen geldige link; verder zoeken.
    }
  }
  return null;
}

/** Alle weblinks (http of https) in een tekst, elk één keer en zonder leesteken aan het eind. */
export function vindWeblinks(tekst: string): string[] {
  const uit = new Set<string>();
  for (const ruw of tekst.match(/https?:\/\/[^\s<>"')\]]+/gi) ?? []) {
    try {
      uit.add(new URL(ruw.replace(/[.,;:!?]+$/, "")).href);
    } catch {
      // Geen geldige link.
    }
  }
  return [...uit];
}

/** Een ruimtenaam die in een link past: letters, cijfers en streepjes. */
export function ruimtenaam(tekst: string): string {
  return tekst
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** Voorstel voor een ruimte: de titel met een willekeurig achtervoegsel, zodat de naam niet te raden is. */
export function ruimteVoorstel(titel: string, willekeurig: () => number = Math.random): string {
  const staart = Array.from({ length: 6 }, () => "abcdefghjkmnpqrstuvwxyz23456789"[Math.floor(willekeurig() * 31)]).join("");
  return [ruimtenaam(titel) || "overleg", staart].join("-");
}

/** De link naar een Jitsi-ruimte, of null bij een ongeldige server of lege ruimte. */
export function jitsiLink(server: string, ruimte: string): string | null {
  const naam = ruimtenaam(ruimte);
  if (!naam) return null;
  try {
    const basis = new URL(/^https?:\/\//i.test(server.trim()) ? server.trim() : `https://${server.trim()}`);
    if (basis.protocol !== "https:" || !basis.hostname.includes(".")) return null;
    return `${basis.origin}${basis.pathname.replace(/\/+$/, "")}/${encodeURIComponent(naam)}`;
  } catch {
    return null;
  }
}

export function leesServer(): string {
  try {
    return localStorage.getItem(SERVER) || STANDAARD_SERVER;
  } catch {
    return STANDAARD_SERVER;
  }
}

export function bewaarServer(server: string) {
  try {
    if (server.trim() && server.trim() !== STANDAARD_SERVER) localStorage.setItem(SERVER, server.trim());
    else localStorage.removeItem(SERVER);
  } catch {
    // Zonder opslag geldt de standaardserver.
  }
}
