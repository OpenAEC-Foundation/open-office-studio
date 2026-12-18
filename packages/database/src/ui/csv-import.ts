/**
 * CSV inlezen als nieuwe tabel: scheidingsteken herkennen, velden met
 * aanhalingstekens ontleden en per kolom een eenvoudige veldsoort afleiden.
 * Puur en zonder DOM; de eerste rij levert de veldnamen.
 */
import type { VeldSchema, Veldsoort, Waarde } from "../werkkopie/contract.ts";
import { leesDatum, leesGetal } from "./invoer.ts";

/** Kiest `;`, `,` of tab: het teken dat buiten aanhalingstekens het vaakst in de eerste regel staat. */
export function kiesScheiding(tekst: string): string {
  const telling: Record<string, number> = { ";": 0, ",": 0, "\t": 0 };
  let binnen = false;
  for (const c of tekst) {
    if (c === '"') binnen = !binnen;
    else if (!binnen && (c === "\n" || c === "\r")) break;
    else if (!binnen && c in telling) telling[c]++;
  }
  return Object.keys(telling).reduce((beste, s) => (telling[s] > telling[beste] ? s : beste), ";");
}

/** Ontleedt CSV-tekst in rijen met cellen; `""` binnen aanhalingstekens is één aanhalingsteken. Lege regels vervallen. */
export function ontleedCsv(tekst: string, scheiding = kiesScheiding(tekst)): string[][] {
  const bron = tekst.replace(/^﻿/, "");
  const rijen: string[][] = [];
  let rij: string[] = [];
  let cel = "";
  let binnen = false;
  let aangehaald = false;
  const sluitRij = () => {
    rij.push(cel);
    if (rij.length > 1 || cel !== "" || aangehaald) rijen.push(rij);
    rij = [];
    cel = "";
    aangehaald = false;
  };
  for (let i = 0; i < bron.length; i++) {
    const c = bron[i];
    if (binnen) {
      if (c !== '"') cel += c;
      else if (bron[i + 1] === '"') {
        cel += '"';
        i++;
      } else binnen = false;
    } else if (c === '"' && cel === "") {
      binnen = true;
      aangehaald = true;
    } else if (c === scheiding) {
      rij.push(cel);
      cel = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && bron[i + 1] === "\n") i++;
      sluitRij();
    } else cel += c;
  }
  if (cel !== "" || rij.length || aangehaald) sluitRij();
  return rijen;
}

const GEHEEL = /^[+-]?(0|[1-9]\d*)$/;
export const isLangeCsvCode = (waarde: Waarde) => typeof waarde === "string" && /^[+-]?\d{16,}$/.test(waarde.trim());

/**
 * Leidt de veldsoort af uit de niet-lege waarden van een kolom: geheel, getal,
 * datum of anders tekst (memo boven 255 tekens). Getallen met voorloopnullen
 * (postcodes, artikelnummers) blijven tekst.
 */
export function leidSoortAf(waarden: string[]): Veldsoort {
  const gevuld = waarden.map((w) => w.trim()).filter(Boolean);
  if (!gevuld.length) return "tekst";
  // Net als bij rekenbladimport blijven lange hele codes tekst, ook als
  // één code nog exact past of de kolom anders op getal zou terugvallen.
  const langeCode = gevuld.some(isLangeCsvCode);
  if (!langeCode && gevuld.every((w) => GEHEEL.test(w) && Number.isSafeInteger(Number(w)))) return "geheel";
  if (!langeCode && gevuld.every((w) => !/^[+-]?0\d/.test(w) && leesGetal(w) !== null)) return "getal";
  if (gevuld.every((w) => /\d[-/.]\d/.test(w) && leesDatum(w) !== null)) return "datum";
  return gevuld.some((w) => w.length > 255) ? "memo" : "tekst";
}

function zetOm(tekst: string, soort: Veldsoort): Waarde {
  if (!tekst.trim()) return null;
  if (soort === "geheel") return Number(tekst.trim());
  if (soort === "getal") return leesGetal(tekst);
  if (soort === "datum") return leesDatum(tekst);
  return tekst;
}

/** Unieke, niet-lege veldnamen; `leeg(n)` levert de naam voor een kolom zonder kop. */
export function veldnamen(kop: string[], leeg: (n: number) => string): string[] {
  const gebruikt = new Set<string>();
  return kop.map((ruw, i) => {
    const basis = ruw.trim() || leeg(i + 1);
    let naam = basis;
    for (let n = 2; gebruikt.has(naam.toLowerCase()); n++) naam = `${basis}_${n}`;
    gebruikt.add(naam.toLowerCase());
    return naam;
  });
}

export interface CsvTabel {
  velden: VeldSchema[];
  rijen: Waarde[][];
}

/** Zet rijen met tekstcellen om naar velden en getypeerde rijen; zonder kopregel krijgen de velden een standaardnaam. Null als er geen rijen zijn. */
export function rijenNaarTabel(rijen: string[][], kop = true, leeg: (n: number) => string = (n) => `Veld${n}`): CsvTabel | null {
  if (!rijen.length) return null;
  const koprij = kop ? rijen[0] : [];
  const gegevens = kop ? rijen.slice(1) : rijen;
  const breedte = gegevens.reduce((b, r) => Math.max(b, r.length), koprij.length);
  const namen = veldnamen(Array.from({ length: breedte }, (_, i) => koprij[i] ?? ""), leeg);
  const velden = namen.map((naam, i): VeldSchema => {
    const soort = leidSoortAf(gegevens.map((r) => r[i] ?? ""));
    return soort === "tekst" ? { naam, soort, lengte: 255 } : { naam, soort };
  });
  return { velden, rijen: gegevens.map((r) => velden.map((v, i) => zetOm(r[i] ?? "", v.soort))) };
}

/** Zet CSV-tekst om naar velden en getypeerde rijen; null als er geen kopregel is. */
export function csvNaarTabel(tekst: string, leeg?: (n: number) => string): CsvTabel | null {
  return rijenNaarTabel(ontleedCsv(tekst), true, leeg);
}

/** Tabelnaam uit de bestandsnaam, uniek gemaakt tegenover de bestaande namen. */
export function vrijeTabelnaam(bestandsnaam: string, bestaand: string[], standaard = "Import"): string {
  const basis = bestandsnaam.replace(/\.[^.]*$/, "").replace(/[[\]`"]/g, " ").trim() || standaard;
  const bezet = new Set(bestaand.map((n) => n.toLowerCase()));
  let naam = basis;
  for (let n = 2; bezet.has(naam.toLowerCase()); n++) naam = `${basis} ${n}`;
  return naam;
}
