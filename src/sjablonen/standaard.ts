/** Personal per-module default: a local snapshot, never a live source-file handle. */
import type { Soort } from "../editors";
import { controleerPakket } from "../pakketcontrole";
import { alsDocument, alsSjabloon } from "./pakket";

export const STANDAARD_MODULES = ["docx", "xlsx", "pptx"] as const;
export const MAX_SJABLOON_BYTES = 50 * 1024 * 1024;
const DB = "open-office-studio-standaardsjablonen";
const VOORKEUREN = "voorkeuren", KOPIEEN = "kopieen";
interface Voorkeur { soort: Soort; id: string; naam: string; datum: number }
interface Kopie { id: string; soort: Soort; bytes: Uint8Array }
export type StandaardStatus =
  | { status: "none" }
  | { status: "available"; naam: string; bytes: Uint8Array }
  | { status: "missing" | "invalid" | "unreadable"; naam?: string };

const voorkeur = (raw: unknown, soort: Soort): raw is Voorkeur => {
  if (!raw || typeof raw !== "object") return false;
  const r = raw as Partial<Voorkeur>;
  return r.soort === soort && typeof r.id === "string" && r.id.startsWith(`${soort}:`) &&
    typeof r.naam === "string" && !!r.naam.trim() && r.naam.length <= 200 && typeof r.datum === "number" && Number.isFinite(r.datum);
};

/** Validate before any template conversion or persistent write. */
export function sjabloonKopie(bytes: Uint8Array, soort: Soort): Uint8Array {
  if (!STANDAARD_MODULES.includes(soort) || !bytes.length || bytes.length > MAX_SJABLOON_BYTES) throw new Error("invalid-template");
  if (controleerPakket(bytes, soort).macros) throw new Error("unsupported-template");
  return alsSjabloon(bytes.slice(), soort).slice();
}

export function standaardUitData(soort: Soort, meta: unknown, snapshot: unknown): StandaardStatus {
  if (meta === undefined) return { status: "none" };
  if (!voorkeur(meta, soort)) return { status: "invalid" };
  if (snapshot === undefined) return { status: "missing", naam: meta.naam };
  if (!snapshot || typeof snapshot !== "object") return { status: "invalid", naam: meta.naam };
  const kopie = snapshot as Partial<Kopie>;
  if (kopie.id !== meta.id || kopie.soort !== soort || !(kopie.bytes instanceof Uint8Array)) return { status: "invalid", naam: meta.naam };
  try {
    // Keep the stored snapshot unchanged; the editor gets its own buffer later.
    if (!kopie.bytes.length || kopie.bytes.length > MAX_SJABLOON_BYTES || controleerPakket(kopie.bytes, soort).macros) return { status: "invalid", naam: meta.naam };
    return { status: "available", naam: meta.naam, bytes: kopie.bytes.slice() };
  } catch { return { status: "invalid", naam: meta.naam }; }
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") { reject(new Error("storage-unavailable")); return; }
    const request = indexedDB.open(DB, 1);
    let klaar = false;
    const timer = setTimeout(() => { klaar = true; reject(new Error("storage-timeout")); }, 5000);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(VOORKEUREN)) db.createObjectStore(VOORKEUREN, { keyPath: "soort" });
      if (!db.objectStoreNames.contains(KOPIEEN)) db.createObjectStore(KOPIEEN, { keyPath: "id" });
    };
    request.onsuccess = () => { clearTimeout(timer); if (klaar) request.result.close(); else { klaar = true; resolve(request.result); } };
    const fout = (error: unknown) => { clearTimeout(timer); if (!klaar) { klaar = true; reject(error); } };
    request.onerror = () => fout(request.error ?? new Error("storage-unavailable"));
    request.onblocked = () => fout(new Error("storage-blocked"));
  });
}

async function transactie<T>(mode: IDBTransactionMode, actie: (meta: IDBObjectStore, kopie: IDBObjectStore, klaar: (waarde: T) => void) => void): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction([VOORKEUREN, KOPIEEN], mode);
      let waarde: T;
      tx.oncomplete = () => resolve(waarde);
      tx.onabort = () => reject(tx.error ?? new Error("storage-aborted"));
      try { actie(tx.objectStore(VOORKEUREN), tx.objectStore(KOPIEEN), v => { waarde = v; }); }
      catch (error) { tx.abort(); reject(error); }
    });
  } finally { db.close(); }
}

async function leesRuw(soort: Soort, metBytes = true) {
  return transactie<{ meta: unknown; snapshot?: unknown }>("readonly", (metas, kopieen, klaar) => {
    const request = metas.get(soort);
    request.onsuccess = () => {
      const meta: unknown = request.result;
      if (!metBytes || !voorkeur(meta, soort)) { klaar({ meta }); return; }
      const bytes = kopieen.get(meta.id);
      bytes.onsuccess = () => klaar({ meta, snapshot: bytes.result });
    };
  });
}

export async function leesStandaard(soort: Soort): Promise<StandaardStatus> {
  try { const raw = await leesRuw(soort); return standaardUitData(soort, raw.meta, raw.snapshot); }
  catch { return { status: "unreadable" }; }
}

export async function standaardNaam(soort: Soort): Promise<{ naam: string | null; fout: boolean }> {
  try { const { meta } = await leesRuw(soort, false); return meta === undefined ? { naam: null, fout: false } : voorkeur(meta, soort) ? { naam: meta.naam, fout: false } : { naam: null, fout: true }; }
  catch { return { naam: null, fout: true }; }
}

const luisteraars = new Set<() => void>();
export function volgStandaarden(fn: () => void) { luisteraars.add(fn); return () => { luisteraars.delete(fn); }; }
const meld = () => luisteraars.forEach(fn => fn());

export async function bewaarStandaard(soort: Soort, naam: string, bytes: Uint8Array): Promise<void> {
  const inhoud = sjabloonKopie(bytes, soort);
  const meta: Voorkeur = { soort, naam: naam.trim().slice(0, 200) || soort.toUpperCase(), id: `${soort}:${crypto.randomUUID()}`, datum: Date.now() };
  await transactie<void>("readwrite", (metas, kopieen, klaar) => {
    const previous = metas.get(soort);
    previous.onsuccess = () => {
      if (voorkeur(previous.result, soort)) kopieen.delete(previous.result.id);
      kopieen.add({ id: meta.id, soort, bytes: inhoud } satisfies Kopie);
      metas.put(meta); klaar();
    };
  });
  meld();
}

export async function wisStandaard(soort: Soort): Promise<void> {
  await transactie<void>("readwrite", (metas, kopieen, klaar) => {
    const previous = metas.get(soort);
    previous.onsuccess = () => { if (voorkeur(previous.result, soort)) kopieen.delete(previous.result.id); metas.delete(soort); klaar(); };
  });
  meld();
}

async function leegDocument(soort: Soort) {
  const response = await fetch(`${import.meta.env.BASE_URL}templates/nieuw.${soort}`);
  if (!response.ok) throw new Error("blank-template-unavailable");
  return new Uint8Array(await response.arrayBuffer());
}

/** The same New command is used by Suite and standalone document studios. */
export async function nieuwMetStandaard(
  soort: Soort,
  lees: (soort: Soort) => Promise<StandaardStatus> = leesStandaard,
  leeg: (soort: Soort) => Promise<Uint8Array> = leegDocument,
): Promise<{ bytes: Uint8Array; alsNieuw: boolean; fallback?: "missing" | "invalid" | "unreadable" }> {
  let state: StandaardStatus;
  try { state = await lees(soort); } catch { state = { status: "unreadable" }; }
  if (state.status === "available") {
    try { const bytes = alsDocument(state.bytes.slice(), soort); controleerPakket(bytes, soort); return { bytes, alsNieuw: true }; }
    catch { state = { status: "invalid" }; }
  }
  const bytes = (await leeg(soort)).slice(); controleerPakket(bytes, soort);
  return { bytes, alsNieuw: false, ...(state.status === "none" ? {} : { fallback: state.status }) };
}
