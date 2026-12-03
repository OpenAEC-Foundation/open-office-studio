/**
 * Zoeken en vervangen in Presentatie (Ctrl+F, Ctrl+H; #19/#29). Alles via de publieke
 * editor-API: `readContent` (tekst per verhaal), `findText` (exact, hoofdlettergevoelig),
 * `selectText` (naar de dia en de treffer) en `applyEdits` (`replaceText`, één ongedaan-stap,
 * tegen de gelezen versie). Zonder hoofdlettergevoeligheid zoeken we eerst welke schrijfwijzen
 * van de zoektekst in de dia's staan en vragen we de engine elk daarvan exact op, zodat de
 * posities altijd die van de engine zijn.
 */
import type { PptxEditorApi } from "@betteroffice/pptx-react";
import type { PptxEditStep } from "@betteroffice/pptx";
import { notitieTekst, vervangNotitieTekst, type NotitieDocument } from "../presentatie/notitiesModel";

export type ZoekApi = Pick<PptxEditorApi, "readContent" | "findText" | "applyEdits">;

export interface Treffer {
  /** 1-gebaseerd diannummer (voor `selectText`). */
  dia: number;
  slideId: string;
  shapeId: string;
  storyId: string;
  start: number;
  end: number;
  tekst: string;
  /** Treffer in de sprekernotities van de dia; `slideId` is dan de sleutel van de notitie. */
  notitie?: true;
}

/** De notitietekst van één dia (`dia` 1-gebaseerd), zoals de notitiesessie hem nu heeft. */
export interface NotitieBron {
  dia: number;
  id: string;
  tekst: string;
}

export interface Zoekuitkomst {
  versie: string;
  treffers: Treffer[];
  /** Bij zoeken met een reguliere expressie: het patroon, voor groepen (`$1`) in de vervangtekst. */
  patroon?: RegExp;
}

/** Maakt van de zoektekst een reguliere expressie; een ongeldig patroon geeft een melding. */
export function maakPatroon(zoek: string, hoofdletters: boolean): RegExp {
  try {
    return new RegExp(zoek, hoofdletters ? "gu" : "giu");
  } catch (fout) {
    throw new ZoekFout(fout instanceof Error ? fout.message : String(fout));
  }
}

/** De treffers van een patroon in één tekst; lege treffers tellen niet mee. */
export function patroonTreffers(tekst: string, patroon: RegExp): { start: number; end: number; tekst: string }[] {
  const uit: { start: number; end: number; tekst: string }[] = [];
  for (const m of tekst.matchAll(patroon)) if (m[0]) uit.push({ start: m.index, end: m.index + m[0].length, tekst: m[0] });
  return uit;
}

/** Een melding voor de gebruiker (engine weigerde), geen programmeerfout. */
export class ZoekFout extends Error {}
/** De engine heeft niet alle treffers geleverd; publiceer/vervang geen deelresultaat. */
export class ZoekLimietFout extends ZoekFout {}

const escape = (tekst: string) => tekst.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const woordTeken = /[\p{L}\p{M}\p{N}_]/u;
const verhaalSleutel = (r: { slideId: string; shapeId: string; storyId: string }) =>
  JSON.stringify([r.slideId, r.shapeId, r.storyId]);

/** Alle schrijfwijzen van `zoek` in de teksten, zonder op hoofdletters te letten. */
export function schrijfwijzen(teksten: readonly string[], zoek: string): string[] {
  if (!zoek) return [];
  const patroon = new RegExp(escape(zoek), "giu");
  const gevonden = new Set<string>();
  for (const tekst of teksten) for (const m of tekst.matchAll(patroon)) gevonden.add(m[0]);
  return [...gevonden];
}

/** Sorteert op dia, dan op volgorde van de verhalen in de dia, dan op positie; zonder overlap. */
export function ordenTreffers(treffers: readonly Treffer[], verhaalvolgorde: Map<string, number>): Treffer[] {
  const gesorteerd = [...treffers].sort(
    (a, b) =>
      a.dia - b.dia ||
      (verhaalvolgorde.get(`${a.slideId}/${a.storyId}`) ?? 0) -
        (verhaalvolgorde.get(`${b.slideId}/${b.storyId}`) ?? 0) ||
      a.start - b.start ||
      b.end - a.end,
  );
  const uit: Treffer[] = [];
  for (const t of gesorteerd) {
    const vorige = uit.at(-1);
    if (vorige && vorige.slideId === t.slideId && vorige.storyId === t.storyId && t.start < vorige.end) continue;
    uit.push(t);
  }
  return uit;
}

export async function zoekTreffers(
  api: ZoekApi,
  zoek: string,
  hoofdletters: boolean,
  heleWoorden = false,
  pogingen = 3,
  regex = false,
): Promise<Zoekuitkomst> {
  const inhoud = await api.readContent();
  if (!inhoud.ok) throw new ZoekFout(inhoud.failure.message);
  if (!zoek) return { versie: inhoud.version, treffers: [] };
  const dia = new Map(inhoud.slides.map((s, i) => [s.id, i + 1]));
  const volgorde = new Map(inhoud.stories.map((s, i) => [`${s.slideId}/${s.storyId}`, i]));
  if (regex) {
    // De gelezen tekst en de posities van de engine zijn beide UTF-16; het patroon zoekt dus direct in de tekst.
    const patroon = maakPatroon(zoek, hoofdletters);
    const gevonden: Treffer[] = [];
    for (const s of inhoud.stories)
      for (const m of patroonTreffers(s.text, patroon)) {
        if (heleWoorden) {
          const voor = Array.from(s.text.slice(Math.max(0, m.start - 2), m.start)).at(-1) ?? "";
          const na = Array.from(s.text.slice(m.end, m.end + 2))[0] ?? "";
          if (woordTeken.test(voor) || woordTeken.test(na)) continue;
        }
        gevonden.push({ dia: dia.get(s.slideId) ?? 0, slideId: s.slideId, shapeId: s.shapeId, storyId: s.storyId, ...m });
        if (gevonden.length > 10_000) throw new ZoekLimietFout();
      }
    return { versie: inhoud.version, treffers: ordenTreffers(gevonden, volgorde), patroon };
  }
  const verhalen = heleWoorden ? new Map(inhoud.stories.map((s) => [verhaalSleutel(s), s.text])) : null;
  const varianten = hoofdletters ? [zoek] : schrijfwijzen(inhoud.stories.map((s) => s.text), zoek);
  const treffers: Treffer[] = [];
  for (const tekst of varianten) {
    const r = await api.findText({ text: tekst, limit: 10_000 });
    if (!r.ok) throw new ZoekFout(r.failure.message);
    // Een nieuwere versie dan gelezen: de gebruiker typte tussendoor; opnieuw beginnen is veilig.
    if (r.version !== inhoud.version) {
      if (pogingen <= 1) throw new ZoekFout(r.version);
      return zoekTreffers(api, zoek, hoofdletters, heleWoorden, pogingen - 1, regex);
    }
    if (r.truncated) throw new ZoekLimietFout();
    for (const { text, range } of r.matches) {
      if (verhalen) {
        const verhaal = verhalen.get(verhaalSleutel(range));
        if (
          verhaal === undefined || range.start < 0 || range.end > verhaal.length ||
          verhaal.slice(range.start, range.end) !== text
        ) continue;
        // Engineposities zijn UTF-16. Twee code-eenheden behouden een eventuele
        // astrale letter naast de treffer; combining marks horen bij het woord.
        const voor = Array.from(verhaal.slice(Math.max(0, range.start - 2), range.start)).at(-1) ?? "";
        const na = Array.from(verhaal.slice(range.end, range.end + 2))[0] ?? "";
        if (woordTeken.test(voor) || woordTeken.test(na)) continue;
      }
      treffers.push({ ...range, dia: dia.get(range.slideId) ?? 0, tekst: text });
    }
  }
  return { versie: inhoud.version, treffers: ordenTreffers(treffers, volgorde) };
}

/** Buurtekens van een treffer zijn geen woordtekens (UTF-16-posities, zie `zoekTreffers`). */
const heelWoord = (tekst: string, start: number, end: number) =>
  !woordTeken.test(Array.from(tekst.slice(Math.max(0, start - 2), start)).at(-1) ?? "") &&
  !woordTeken.test(Array.from(tekst.slice(end, end + 2))[0] ?? "");

/** Treffers in de sprekernotities; de engine kent die tekst niet, dus zoeken we hem zelf door. */
export function zoekInNotities(
  notities: readonly NotitieBron[],
  zoek: string,
  hoofdletters: boolean,
  heleWoorden = false,
  regex = false,
): Treffer[] {
  if (!zoek) return [];
  const patroon = regex ? maakPatroon(zoek, hoofdletters) : new RegExp(escape(zoek), hoofdletters ? "gu" : "giu");
  const treffers: Treffer[] = [];
  for (const n of notities)
    for (const m of n.tekst.matchAll(patroon)) {
      const start = m.index, end = start + m[0].length;
      if (!m[0]) continue;
      if (heleWoorden && !heelWoord(n.tekst, start, end)) continue;
      treffers.push({ dia: n.dia, slideId: n.id, shapeId: "", storyId: "notities", start, end, tekst: m[0], notitie: true });
    }
  return treffers;
}

/** Per dia eerst de treffers op de dia, dan die in de notities. */
export const metNotities = (opDia: readonly Treffer[], inNotities: readonly Treffer[]): Treffer[] =>
  [...opDia, ...inNotities].sort((a, b) => a.dia - b.dia);

/**
 * Vervangt treffers in één notitie, van achter naar voren zodat eerdere posities blijven
 * kloppen. Een treffer die niet meer klopt of een veld half zou raken, wordt overgeslagen.
 */
export function vervangInNotitie(
  doc: NotitieDocument,
  treffers: readonly Treffer[],
  door: string,
): { doc: NotitieDocument; aantal: number } {
  let aantal = 0;
  for (const t of [...treffers].sort((a, b) => b.start - a.start)) {
    if (notitieTekst(doc).slice(t.start, t.end) !== t.tekst) continue;
    try {
      doc = vervangNotitieTekst(doc, t.start, t.end, door);
      aantal++;
    } catch {
      // Veld of te groot: deze treffer blijft staan.
    }
  }
  return { doc, aantal };
}

/**
 * Index van de volgende (of vorige) treffer na `huidig`; rondgaand. Zonder huidige positie:
 * de eerste treffer vanaf `vanafDia` (de dia die nu in beeld is).
 */
export function volgendeIndex(
  treffers: readonly Treffer[],
  huidig: Pick<Treffer, "slideId" | "storyId" | "start" | "dia"> | null,
  terug: boolean,
  vanafDia = 1,
): number {
  if (!treffers.length) return -1;
  const n = treffers.length;
  if (!huidig) {
    const i = treffers.findIndex((t) => t.dia >= vanafDia);
    if (!terug) return i < 0 ? 0 : i;
    let j = n - 1;
    while (j >= 0 && treffers[j].dia >= vanafDia) j--;
    return j < 0 ? n - 1 : j;
  }
  const zelfde = treffers.findIndex(
    (t) => t.slideId === huidig.slideId && t.storyId === huidig.storyId && t.start === huidig.start,
  );
  if (zelfde >= 0) return (zelfde + (terug ? n - 1 : 1)) % n;
  // De huidige treffer bestaat niet meer (vervangen): de eerste erna.
  const na = treffers.findIndex(
    (t) => t.dia > huidig.dia || (t.dia === huidig.dia && t.storyId === huidig.storyId && t.start >= huidig.start),
  );
  if (!terug) return na < 0 ? 0 : na;
  return ((na < 0 ? n : na) - 1 + n) % n;
}

/** Vervangt de gegeven treffers in één transactie (één ongedaan-stap). */
export async function vervang(
  api: ZoekApi,
  uitkomst: Zoekuitkomst,
  treffers: readonly Treffer[],
  door: string,
  /** Stappen die in dezelfde transactie meegaan, zoals notities (`setSlideNotes`, #29). */
  extra: readonly PptxEditStep[] = [],
): Promise<number> {
  if (!treffers.length && !extra.length) return 0;
  // Met een patroon mag de vervangtekst naar groepen verwijzen ($1, $<naam>).
  const enkel = uitkomst.patroon ? new RegExp(uitkomst.patroon.source, uitkomst.patroon.flags.replace("g", "")) : null;
  const r = await api.applyEdits({
    expectVersion: uitkomst.versie,
    history: "separate",
    steps: [
      ...treffers.map((t) => ({
        op: "replaceText" as const,
        target: { kind: "range" as const, slideId: t.slideId, shapeId: t.shapeId, storyId: t.storyId, start: t.start, end: t.end },
        text: enkel ? t.tekst.replace(enkel, door) : door,
      })),
      ...extra,
    ],
  });
  if (!r.ok) throw new ZoekFout(r.failure.message);
  return treffers.length;
}
