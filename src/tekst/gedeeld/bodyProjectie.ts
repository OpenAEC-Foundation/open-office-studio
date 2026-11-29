/** De volledige route blijft verplicht totdat deze worker dezelfde omgeving heeft verwerkt. */
interface Snapshot {
  clientId: number;
  fontsRevision: number;
  fonts: readonly unknown[];
  renderInputs: readonly { story: string; env: unknown }[];
  measureInputs: readonly unknown[];
  layoutInput: string;
  layoutWithRegions: boolean;
  workerAuthoritative?: boolean;
  partialDocument?: boolean;
}

function jsonGegevens(v: unknown, pad = new Set<object>()): boolean {
  if (v === null || typeof v === "string" || typeof v === "boolean") return true;
  if (typeof v === "number") return Number.isFinite(v) && !Object.is(v, -0);
  if (typeof v !== "object" || pad.has(v) || Object.getOwnPropertySymbols(v).length) return false;
  if (!Array.isArray(v) && Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null) return false;
  if (Array.isArray(v) && (Object.keys(v).length !== v.length || !Array.from({ length: v.length }, (_, i) => Object.hasOwn(v, i)).every(Boolean))) return false;
  pad.add(v);
  const goed = Object.values(v).every(x => jsonGegevens(x, pad));
  pad.delete(v);
  return goed;
}

export class BodyProjectie {
  private readonly basis = new WeakMap<object, string>();
  private readonly ingekort = new WeakSet<object>();

  private sleutel(s: Snapshot): string | undefined {
    if (s.workerAuthoritative || s.partialDocument || s.layoutWithRegions !== true
      || s.renderInputs.length !== 1 || s.renderInputs[0].story !== "body"
      || s.measureInputs.length !== 0 || s.fonts.length !== 0
      || !Number.isSafeInteger(s.clientId) || s.clientId < 0
      || !Number.isSafeInteger(s.fontsRevision) || s.fontsRevision < 0
      || typeof s.layoutInput !== "string") return;
    try {
      if (!jsonGegevens(s.renderInputs[0].env)) return;
      return JSON.stringify([s.clientId, s.fontsRevision, s.layoutInput, s.renderInputs[0].env]);
    } catch { return; }
  }

  /** Alleen de sync-aanroep gebruikt deze keuze; bootstrap krijgt altijd de volledige snapshot. */
  kies<T extends Snapshot>(sessie: object, snapshot: T): T {
    const sleutel = this.sleutel(snapshot);
    if (sleutel === undefined || this.basis.get(sessie) !== sleutel) return snapshot;
    const uit = { ...snapshot, renderInputs: [] };
    this.ingekort.add(uit);
    return uit;
  }

  /** Pas na een geslaagde snapshot/layout-aanroep is de basis bruikbaar. */
  uitgevoerd(sessie: object, snapshot: Snapshot): void {
    if (this.ingekort.delete(snapshot)) return;
    const sleutel = this.sleutel(snapshot);
    if (sleutel === undefined) this.basis.delete(sessie);
    else this.basis.set(sessie, sleutel);
  }

  mislukt(sessie: object): void { this.basis.delete(sessie); }
}
