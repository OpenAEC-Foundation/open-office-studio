/**
 * Gegroepeerde bladen (#61): Ctrl- of Shift-klik op bladtabs kiest meerdere
 * bladen. Invoer, wissen en opmaak op het actieve blad gelden dan voor
 * hetzelfde bereik op elk blad van de groep, als één stap terug.
 */
import type {
  CellInputEdit,
  EditResult,
  WorkbookHandle,
  XlsxEditStep,
} from "@betteroffice/xlsx";
import i18next from "../i18n/config";
import { leesBladZichtbaarheid } from "./bladzichtbaarheid";

const TABS = '[data-testid="xlsx-sheet-tabs"] [role="tab"]';

interface Groep {
  /** Blad-id's; die blijven gelijk bij verplaatsen en hernoemen. */
  ids: string[];
  luisteraars: Set<() => void>;
}
const boeken = new WeakMap<WorkbookHandle, Groep>();
const voorbereid = new WeakSet<WorkbookHandle>();
function groepVan(h: WorkbookHandle): Groep {
  let c = boeken.get(h);
  if (!c) boeken.set(h, (c = { ids: [], luisteraars: new Set() }));
  return c;
}

/**
 * De groep na Ctrl-klik (blad erbij of eraf) of Shift-klik (alles van het
 * actieve blad tot en met de tab). Het actieve blad hoort er altijd bij; een
 * groep van één blad is geen groep.
 */
export function kiesGroep(
  groep: number[],
  actief: number,
  index: number,
  shift: boolean,
  zichtbaar: number[],
): number[] {
  let nieuw: number[];
  if (shift) {
    const a = zichtbaar.indexOf(actief),
      b = zichtbaar.indexOf(index);
    if (a < 0 || b < 0) return groep;
    nieuw = zichtbaar.slice(Math.min(a, b), Math.max(a, b) + 1);
  } else {
    const basis = groep.includes(actief) ? groep : [actief];
    nieuw =
      index === actief
        ? basis
        : basis.includes(index)
          ? basis.filter((i) => i !== index)
          : [...basis, index];
  }
  nieuw = nieuw.filter((i) => zichtbaar.includes(i)).sort((a, b) => a - b);
  return nieuw.length > 1 ? nieuw : [];
}

/** Dezelfde stappen nogmaals voor de andere bladen; de oorspronkelijke stappen blijven vooraan. */
export function stappenVoorBladen(
  steps: readonly XlsxEditStep[],
  ids: string[],
): XlsxEditStep[] {
  const uit = [...steps];
  for (const stap of steps)
    for (const sheetId of ids) {
      if (sheetId === stap.target.sheetId) continue;
      // De celverwachting hoort bij het bronblad en gaat niet mee.
      const { expect: _, ...kaal } = stap;
      uit.push({ ...kaal, target: { ...stap.target, sheetId } } as XlsxEditStep);
    }
  return uit;
}

/** Celinvoer als stappen: een gevuld rechthoekig blok in één stap, anders per cel. */
export function invoerStappen(
  sheetId: string,
  edits: readonly CellInputEdit[],
): XlsxEditStep[] {
  if (!edits.length || edits.some((e) => e.copyFrom)) return [];
  const stap = (
    top: number,
    left: number,
    inputs: string[][],
  ): XlsxEditStep => ({
    op: "setCellInputs",
    target: {
      sheetId,
      range: {
        kind: "rowCol",
        start: { row: top, col: left },
        end: { row: top + inputs.length - 1, col: left + inputs[0].length - 1 },
      },
    },
    inputs,
  });
  const top = Math.min(...edits.map((e) => e.row)),
    left = Math.min(...edits.map((e) => e.col)),
    rijen = Math.max(...edits.map((e) => e.row)) - top + 1,
    kolommen = Math.max(...edits.map((e) => e.col)) - left + 1;
  const blok: (string | undefined)[][] = Array.from({ length: rijen }, () =>
    new Array(kolommen).fill(undefined),
  );
  for (const e of edits) blok[e.row - top][e.col - left] = e.input;
  return blok.every((rij) => rij.every((c) => c !== undefined))
    ? [stap(top, left, blok as string[][])]
    : edits.map((e) => stap(e.row, e.col, [[e.input]]));
}

/** Bladindexen van de groep, oplopend; leeg zonder groep. */
export function bladgroep(h: WorkbookHandle): number[] {
  const c = boeken.get(h);
  if (!c || c.ids.length < 2) return [];
  const info = h.sheetInfo();
  const bladen = c.ids
    .map((id) => info.sheetIds.indexOf(id))
    .filter((i) => i >= 0)
    .sort((a, b) => a - b);
  // Een ander blad openen, of bladen verwijderen, heft de groep op.
  if (bladen.length < 2 || !bladen.includes(info.activeSheet)) {
    c.ids = [];
    return [];
  }
  return bladen;
}

export function zetBladgroep(h: WorkbookHandle, bladen: number[]) {
  const c = groepVan(h),
    info = h.sheetInfo();
  c.ids = bladen.length > 1 ? bladen.map((i) => info.sheetIds[i]) : [];
  c.luisteraars.forEach((l) => l());
}

/**
 * Stappen op het actieve blad, uitgebreid naar de groep. Stappen die (ook)
 * een ander blad raken blijven zoals ze zijn.
 */
export function groepsStappen(
  h: WorkbookHandle,
  steps: readonly XlsxEditStep[],
): XlsxEditStep[] {
  const groep = bladgroep(h);
  if (!groep.length) return [...steps];
  const info = h.sheetInfo(),
    actief = info.sheetIds[info.activeSheet];
  if (steps.some((s) => s.target.sheetId !== actief)) return [...steps];
  return stappenVoorBladen(
    steps,
    groep.map((i) => info.sheetIds[i]),
  );
}

/**
 * De editor schrijft getypte invoer, wissen en lintopmaak per blad via de
 * handle. Binnen een groep gaat dat als één bewerking voor alle bladen.
 */
export function installeerBladgroep(h: WorkbookHandle) {
  if (voorbereid.has(h)) return;
  voorbereid.add(h);
  const samen = (
    blad: number,
    maak: (sheetId: string) => XlsxEditStep[],
  ): EditResult | null => {
    if (!bladgroep(h).length) return null;
    const info = h.sheetInfo();
    if (blad !== info.activeSheet) return null;
    const eigen = maak(info.sheetIds[blad]);
    if (!eigen.length) return null;
    const r = h.applyEdits({
      expectVersion: h.version(),
      steps: groepsStappen(h, eigen),
    });
    if (!r.ok) {
      // Een bereik dat de groepsbewerking niet kent: alleen het actieve blad.
      if (r.failure.code === "invalid-step" || r.failure.code === "unsupported")
        return null;
      throw new Error(
        r.failure.code === "locked-target"
          ? i18next.t("ribbon:spreadsheet.messages.lockedTarget")
          : r.failure.message,
      );
    }
    return { applied: r.applied, sheetInfo: h.sheetInfo() };
  };
  const a1 = (sheetId: string, ref: string) => ({
    sheetId,
    range: { kind: "a1" as const, a1: ref },
  });
  const editCell = h.editCell.bind(h),
    editCells = h.editCells.bind(h),
    patch = h.patchRangeStyle.bind(h),
    num = h.setNumberFormat.bind(h);
  h.editCell = (blad, row, col, input) =>
    samen(blad, (id) => invoerStappen(id, [{ row, col, input }])) ??
    editCell(blad, row, col, input);
  h.editCells = (blad, edits) =>
    samen(blad, (id) => invoerStappen(id, edits)) ?? editCells(blad, edits);
  h.patchRangeStyle = (blad, ref, p) =>
    samen(blad, (id) => [{ op: "patchStyle", target: a1(id, ref), patch: p }]) ??
    patch(blad, ref, p);
  h.setNumberFormat = (blad, ref, f) =>
    samen(blad, (id) => [
      { op: "setNumberFormat", target: a1(id, ref), format: f },
    ]) ?? num(blad, ref, f);
}

/** Ctrl- en Shift-klik op de tabs, en de markering van de groep. */
export function koppelBladgroep(
  host: HTMLElement,
  h: WorkbookHandle,
): () => void {
  const tabs = () => [...host.querySelectorAll<HTMLElement>(TABS)];
  const indexVan = (tab: HTMLElement, lijst: HTMLElement[]) =>
    tab.dataset.oosBlad !== undefined
      ? Number(tab.dataset.oosBlad)
      : lijst.indexOf(tab);
  const toon = () => {
    const groep = bladgroep(h),
      actief = h.sheetInfo().activeSheet;
    tabs().forEach((tab, _, lijst) => {
      const index = indexVan(tab, lijst);
      if (!groep.includes(index)) delete tab.dataset.oosGroep;
      else
        tab.dataset.oosGroep =
          index === actief ? i18next.t("spreadsheet:sheets.groupHint") : "";
    });
  };
  const klik = (e: MouseEvent) => {
    const tab =
      e.target instanceof Element ? e.target.closest<HTMLElement>(TABS) : null;
    if (!tab || !(e.ctrlKey || e.metaKey || e.shiftKey)) return;
    // De editor zou anders naar het aangeklikte blad gaan.
    e.preventDefault();
    e.stopPropagation();
    zetBladgroep(
      h,
      kiesGroep(
        bladgroep(h),
        h.sheetInfo().activeSheet,
        indexVan(tab, tabs()),
        e.shiftKey,
        leesBladZichtbaarheid(h)
          .filter((b) => !b.verborgen)
          .map((b) => b.index),
      ),
    );
  };
  const c = groepVan(h);
  c.luisteraars.add(toon);
  const kijker = new MutationObserver(toon);
  kijker.observe(
    host.querySelector('[data-testid="xlsx-sheet-tabs"]') ?? host,
    {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-selected"],
    },
  );
  host.addEventListener("click", klik, true);
  toon();
  return () => {
    kijker.disconnect();
    c.luisteraars.delete(toon);
    host.removeEventListener("click", klik, true);
  };
}
