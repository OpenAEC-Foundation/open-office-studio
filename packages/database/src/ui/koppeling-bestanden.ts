/**
 * Toegang tot de bestanden achter koppelingen. Een gekozen bestand blijft
 * binnen de sessie bereikbaar; een bestandsgreep van de browser wordt ook
 * lokaal onthouden, zodat het bestand bij het heropenen van de database
 * zonder nieuwe keuze te lezen is zolang de leestoestemming nog geldt.
 */
type Toestemming = "granted" | "denied" | "prompt";
interface Greep {
  name: string;
  getFile(): Promise<File>;
  queryPermission?(o: { mode: "read" }): Promise<Toestemming>;
  requestPermission?(o: { mode: "read" }): Promise<Toestemming>;
}
export type BestandBron = File | Greep;

export const odsKoppelingBeschikbaar = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

const sessie = new Map<string, BestandBron | null>();
const isGreep = (b: BestandBron): b is Greep => !(b instanceof File);

function opslag<T>(modus: IDBTransactionMode, actie: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  return new Promise<T | undefined>((klaar) => {
    const open = indexedDB.open("openaec-database-koppelingen", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("bestanden");
    open.onerror = () => klaar(undefined);
    open.onblocked = () => klaar(undefined);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction("bestanden", modus);
        const verzoek = actie(tx.objectStore("bestanden"));
        tx.oncomplete = () => {
          db.close();
          klaar(verzoek.result);
        };
        tx.onabort = () => {
          db.close();
          klaar(undefined);
        };
      } catch {
        db.close();
        klaar(undefined);
      }
    };
  }).catch(() => undefined);
}

/** Laat de gebruiker een CSV- of rekenbladbestand kiezen; `viaInvoer` is de terugval zonder bestandsgrepen. */
export async function kiesBestand(viaInvoer: () => Promise<File | null>): Promise<BestandBron | null> {
  const kies = (window as { showOpenFilePicker?: (o: object) => Promise<Greep[]> }).showOpenFilePicker;
  if (!kies) return viaInvoer();
  try {
    const [greep] = await kies({
      types: [{ accept: { "text/csv": [".csv", ".tsv", ".txt"], "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx", ".xlsm"], ...(odsKoppelingBeschikbaar() ? { "application/vnd.oasis.opendocument.spreadsheet": [".ods"] } : {}) } }],
    });
    return greep ?? null;
  } catch (e) {
    return e instanceof DOMException && e.name === "AbortError" ? null : viaInvoer();
  }
}

export function onthoudBestand(id: string, bron: BestandBron) {
  sessie.set(id, bron);
  if (isGreep(bron)) void opslag("readwrite", (s) => s.put(bron, id));
  else void opslag("readwrite", (s) => s.delete(id));
}

export function vergeetBestand(id: string) {
  sessie.set(id, null);
  void opslag("readwrite", (s) => s.delete(id));
}

/** Leest een zojuist gekozen bestand. */
export async function leesBron(bron: BestandBron): Promise<{ naam: string; bytes: Uint8Array }> {
  const bestand = isGreep(bron) ? await bron.getFile() : bron;
  return { naam: bestand.name, bytes: new Uint8Array(await bestand.arrayBuffer()) };
}

/**
 * Leest het bestand van een koppeling opnieuw. Zonder gebaar van de gebruiker
 * (`magVragen` uit) alleen als de leestoestemming er al is. Null: niet bereikbaar.
 */
export async function leesBestand(id: string, magVragen: boolean): Promise<{ naam: string; bytes: Uint8Array } | null> {
  const eerder = sessie.get(id);
  if (eerder === null) return null;
  const bron = eerder ?? (await opslag("readonly", (s) => s.get(id) as IDBRequest<Greep | undefined>));
  if (!bron || sessie.get(id) !== eerder) return null;
  try {
    if (isGreep(bron)) {
      let staat = (await bron.queryPermission?.({ mode: "read" })) ?? "granted";
      if (staat === "prompt" && magVragen) staat = (await bron.requestPermission?.({ mode: "read" })) ?? staat;
      if (staat !== "granted") return null;
    }
    const gelezen = await leesBron(bron);
    if (sessie.get(id) !== eerder) return null;
    return gelezen;
  } catch {
    // Verplaatst, verwijderd of sinds de keuze gewijzigd: opnieuw laten kiezen.
    return null;
  }
}
