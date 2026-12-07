import type { XlsxEditorApi } from "@betteroffice/xlsx-react";
import i18next from "../i18n/config";
import { leesBladZichtbaarheid, verborgenBladMelding } from "../rekenblad/bladzichtbaarheid";
import { laatsteRasterCel } from "../rekenblad/begrensdRaster";
import { rasterBlad } from "../rekenblad/rasterWeergave";
import { groepsStappen } from "../rekenblad/bladgroep";
import { schuifVerwijzingen, type CelSchuif } from "../rekenblad/formuleVerwijzing";
import { meldWijziging, zichtbaarElement } from "./editorApi";
import { filtersNaOps } from "./rekenblad-filter";
import type {
  CapturedFormat,
  NumberFormatMutation,
  XlsxCellValue,
  XlsxEditRequest,
  XlsxEditStep,
  XlsxRangeTarget,
  XlsxTextMatch,
} from "@betteroffice/xlsx";
import {
  adres,
  autoSom,
  bereikA1,
  bladnaamFout,
  DATUMNOTATIE,
  datumTekst,
  kolomLetters,
  kolomNummer,
  MAX_KOLOMMEN,
  MAX_RIJEN,
  nieuweBladnaam,
  ontleedAdres,
  ontleedVerwijzing,
  selectieRond,
  serieleDatum,
  TIJDNOTATIE,
  tijdTekst,
  verborgenIndices,
  verschuifPlan,
  vervangTekst,
  zoekPatroon,
  filterTreffers,
  type ZoekOpties,
  type Bereik,
  type CelVerschuiving,
  type Cel,
} from "./rekenblad-logica";

/** Een melding voor de gebruiker, geen programmeerfout. */
export class Melding extends Error {}

/** Meldingstekst in de interfacetaal, op het moment van de melding. */
const melding = (sleutel: string, opties?: Record<string, unknown>) =>
  i18next.t(`ribbon:spreadsheet.messages.${sleutel}`, opties) as string;

export interface Selectie {
  blad: number;
  sheetId: string;
  bereik: Bereik;
  focus: Cel;
}

type Pane = { rows: number; cols: number; top_left: Cel } | null;
/** Ruwe structurele engine-opdrachten die `applyOps` aantoonbaar accepteert. */
export type RuweOp =
  | { type: "setCell"; sheet: number; at: Cel; cell: { value: XlsxCellValue; formula: string | null; style: number | null } }
  | import("@betteroffice/xlsx").XlsxDefinedNameOp
  | import("../rekenblad/voorwaardelijke-opmaak").VoorwaardelijkeOp
  | {
      type: "insertRows" | "deleteRows";
      sheet: number;
      at: number;
      count: number;
    }
  | {
      type: "insertCols" | "deleteCols";
      sheet: number;
      at: number;
      count: number;
    }
  | { type: "setRangeNumberFormat"; sheet: number; range: { start: Cel; end: Cel }; format: NumberFormatMutation }
  | { type: "addSheet"; index: number; name: string }
  | { type: "removeSheet"; index: number }
  | { type: "moveSheet"; from: number; to: number }
  | { type: "renameSheet"; sheet: number; name: string }
  | { type: "setFreezePane"; sheet: number; pane: Pane }
  | { type: "setColWidth"; sheet: number; col: number; width: number | null }
  | { type: "setRowHeight"; sheet: number; row: number; height: number | null }
  | { type: "setColVisibility"; sheet: number; col: number; hidden: boolean }
  | { type: "setRowVisibility"; sheet: number; row: number; hidden: boolean }
  | { type: "mergeCells"; sheet: number; range: { start: Cel; end: Cel } }
  | {
      type: "applyRangeFormat";
      sheet: number;
      range: { start: Cel; end: Cel };
      format: CapturedFormat;
    };

export const rekenbladHost = () =>
  zichtbaarElement<HTMLElement>(".office-rekenblad-host");

export const alleenLezen = (api: XlsxEditorApi) =>
  api.commands.getState("bold").disabledReason?.code === "read-only";

const doel = (sheetId: string, b: Bereik): XlsxRangeTarget => ({
  sheetId,
  range: {
    kind: "rowCol",
    start: { row: b.top, col: b.left },
    end: { row: b.bottom, col: b.right },
  },
});

export function leesSelectie(api: XlsxEditorApi): Selectie {
  const info = api.handle.sheetInfo();
  const host = rekenbladHost();
  const focus = ontleedAdres(
    host?.querySelector<HTMLInputElement>('[data-testid="xlsx-name-box"]')
      ?.value ?? "",
  );
  if (!focus) throw new Melding(melding("selectCell"));
  const grootte = api.commands.getState("merge").value ?? {
    rows: 1,
    columns: 1,
  };
  const zichtbaar = [
    ...(host?.querySelectorAll(
      '[role="grid"] [role="gridcell"][aria-selected="true"]',
    ) ?? []),
  ]
    .map((cel) => ontleedAdres(cel.textContent?.split(",")[0] ?? ""))
    .filter((cel): cel is Cel => cel !== null);
  return {
    blad: info.activeSheet,
    sheetId: info.sheetIds[info.activeSheet],
    bereik: selectieRond(focus, grootte, zichtbaar),
    focus,
  };
}

/** Foutcodes van de engine naar een meldingssleutel. */
const foutsleutels: Record<string, string> = {
  "locked-target": "lockedTarget",
  "read-only": "readOnly",
  "stale-version": "staleVersion",
  "limit-exceeded": "limitExceeded",
};
const fouttekst = (failure: { code: string; message: string }) =>
  foutsleutels[failure.code]
    ? melding(foutsleutels[failure.code])
    : failure.message;

async function bewerk(
  api: XlsxEditorApi,
  steps: XlsxEditStep[],
  extra: Partial<XlsxEditRequest> = {},
) {
  if (!steps.length) return null;
  const resultaat = await api.applyEdits({
    expectVersion: await api.version(),
    ...extra,
    steps,
  });
  if (!resultaat.ok)
    throw new Melding(fouttekst(resultaat.failure));
  return resultaat;
}

/** Engelse engine-meldingen naar een meldingssleutel. */
const engineteksten: [RegExp, string][] = [
  [/duplicate sheet name/i, "duplicateSheet"],
  [/last (visible )?sheet|only sheet/i, "keepOneSheet"],
  [/out of (range|bounds)/i, "outOfRange"],
];

export async function voerOpsUit(api: XlsxEditorApi, ops: RuweOp[], verwachteVersie?: string) {
  if (alleenLezen(api)) throw new Melding(melding("readOnly"));
  const versie = await api.version();
  if (verwachteVersie !== undefined && (versie !== verwachteVersie || api.handle.version() !== verwachteVersie))
    throw new Melding(melding("staleVersion"));
  if (alleenLezen(api)) throw new Melding(melding("readOnly"));
  let resultaat;
  try {
    resultaat = api.handle.applyOps(ops);
  } catch (fout) {
    const tekst = fout instanceof Error ? fout.message : String(fout);
    const vertaald = engineteksten.find(([patroon]) => patroon.test(tekst));
    throw new Melding(vertaald ? melding(vertaald[1]) : tekst);
  }
  // Filterbereiken schuiven mee met invoegen en verwijderen (#62).
  if (resultaat.applied) filtersNaOps(api.handle, ops);
  // applyOps loopt buiten de wijzigingsmelding van de editor om.
  if (resultaat.applied) meldWijziging(api.handle);
  return resultaat;
}

export async function rijenInvoegen(api: XlsxEditorApi, onder: boolean) {
  const { blad, bereik } = leesSelectie(api);
  await voerOpsUit(api, [
    {
      type: "insertRows",
      sheet: blad,
      at: onder ? bereik.bottom + 1 : bereik.top,
      count: bereik.bottom - bereik.top + 1,
    },
  ]);
}

export async function kolommenInvoegen(api: XlsxEditorApi, rechts: boolean) {
  const { blad, bereik } = leesSelectie(api);
  await voerOpsUit(api, [
    {
      type: "insertCols",
      sheet: blad,
      at: rechts ? bereik.right + 1 : bereik.left,
      count: bereik.right - bereik.left + 1,
    },
  ]);
}

export async function rijenVerwijderen(api: XlsxEditorApi) {
  const { blad, bereik } = leesSelectie(api);
  await voerOpsUit(api, [
    {
      type: "deleteRows",
      sheet: blad,
      at: bereik.top,
      count: bereik.bottom - bereik.top + 1,
    },
  ]);
}

export async function kolommenVerwijderen(api: XlsxEditorApi) {
  const { blad, bereik } = leesSelectie(api);
  await voerOpsUit(api, [
    {
      type: "deleteCols",
      sheet: blad,
      at: bereik.left,
      count: bereik.right - bereik.left + 1,
    },
  ]);
}

/**
 * Cellen invoegen of verwijderen met schuiven (#60). De engine kent dit niet;
 * de rest van de rij of kolom wordt tot het gebruikte bereik gelezen en
 * verschoven teruggeschreven. Inhoud, opmaak, bereiknamen en verwijzingen in
 * de hele werkmap veranderen als één bewerking; verwijzingen naar verwijderde cellen worden #REF!.
 */
export async function verschuifBereik(
  api: XlsxEditorApi,
  blad: number,
  sheetId: string,
  bereik: Bereik,
  richting: CelVerschuiving,
) {
  const h = api.handle;
  const plan = verschuifPlan(bereik, h.selectionData(blad, 0, 0, "usedRange").usedRange, richting);
  if (plan === "buiten") throw new Melding(melding("outOfRange"));
  const info = h.sheetInfo();
  const kolommen = richting === "rechts" || richting === "links";
  const invoegen = richting === "rechts" || richting === "omlaag";
  const aantal = kolommen ? bereik.right - bereik.left + 1 : bereik.bottom - bereik.top + 1;
  const schuif: CelSchuif = {
    blad: info.sheetNames[blad], kolommen, invoegen, aantal,
    band: kolommen ? { van: bereik.top, tot: bereik.bottom } : { van: bereik.left, tot: bereik.right },
    start: kolommen ? bereik.left : bereik.top,
  };
  const versie = h.version();
  if (alleenLezen(api)) throw new Melding(melding("readOnly"));
  const ops: RuweOp[] = [];
  const controles: XlsxEditStep[] = [];
  const wijzigFormule = (tekst: string, eigenBlad: string) =>
    schuifVerwijzingen("=" + tekst, eigenBlad, schuif).slice(1);
  if (plan) {
    const gelezen = h.readCells({ ranges: [doel(sheetId, plan.bron)] });
    if (!gelezen.ok) throw new Melding(fouttekst(gelezen.failure));
    const invoer = gelezen.ranges[0].cells;

    // Capture the engine's exact style IDs, including imported XF extensions.
    const veld = invoegen ? plan.doel : plan.kolommen
      ? { ...plan.bron, right: Math.min(MAX_KOLOMMEN - 1, plan.bron.right + aantal) }
      : { ...plan.bron, bottom: Math.min(MAX_RIJEN - 1, plan.bron.bottom + aantal) };
    const stijl = h.captureFormat(blad, bereikA1(veld));
    if (stijl.sourceStyles?.length !== stijl.rows * stijl.columns) throw new Melding(melding("limitExceeded"));
    const waarden: XlsxCellValue[][] = [];
    for (let r = plan.doel.top; r <= plan.doel.bottom; r++) {
      const rij: XlsxCellValue[] = [];
      for (let c = plan.doel.left; c <= plan.doel.right; c++) {
        const bronR = r - veld.top - (plan.kolommen ? 0 : plan.stap);
        const bronC = c - veld.left - (plan.kolommen ? plan.stap : 0);
        const cel = invoer[bronR]?.[bronC];
        const leegIngevoegd = bronR < 0 || bronC < 0;
        const stijlR = leegIngevoegd ? r - veld.top : Math.min(bronR, stijl.rows - 1);
        const stijlC = leegIngevoegd ? c - veld.left : Math.min(bronC, stijl.columns - 1);
        const value = cel?.value ?? { kind: "empty" };
        const formula = cel?.formula == null ? null : wijzigFormule(cel.formula, schuif.blad);
        const style = stijl.sourceStyles[stijlR * stijl.columns + stijlC];
        const oudeStijl = stijl.sourceStyles[(r - veld.top) * stijl.columns + c - veld.left];
        if (style !== oudeStijl && !gelezen.sheets[blad]?.editable) throw new Melding(melding("lockedTarget"));
        ops.push({ type: "setCell", sheet: blad, at: { row: r, col: c }, cell: { value, formula, style } });
        rij.push(value);
      }
      waarden.push(rij);
    }
    controles.push({ op: "setCellValues", target: doel(sheetId, plan.doel), values: waarden });
  }

  // Search stored cells, including hidden sheets, without materialising all
  // the empty coordinates between a formula and a distant populated cell.
  const exporteer = (i: number, gebied: Bereik): void => {
    const uit = h.exportStructured({ scope: [{ sheet: i, range: bereikA1(gebied) }], includeHiddenSheets: true,
      includeHiddenRows: true, includeHiddenColumns: true, includeDefinedNames: false });
    if (!uit.ok) throw new Melding(uit.failure.message);
    if (uit.content.truncated) {
      if (gebied.top < gebied.bottom) {
        const midden = Math.floor((gebied.top + gebied.bottom) / 2);
        exporteer(i, { ...gebied, bottom: midden });
        exporteer(i, { ...gebied, top: midden + 1 });
      } else if (gebied.left < gebied.right) {
        const midden = Math.floor((gebied.left + gebied.right) / 2);
        exporteer(i, { ...gebied, right: midden });
        exporteer(i, { ...gebied, left: midden + 1 });
      } else throw new Melding(melding("limitExceeded"));
      return;
    }
    for (const cel of uit.content.sheets[0]?.cells ?? []) {
      if (cel.formula === null || cel.anchor.kind !== "cell") continue;
      const plek = ontleedAdres(cel.anchor.a1);
      if (!plek || (plan && i === blad && binnen(plan.doel, plek))) continue;
      const formula = wijzigFormule(cel.formula, info.sheetNames[i]);
      if (formula === cel.formula) continue;
      if (cel.value.kind === "unavailable") throw new Melding(melding("limitExceeded"));
      const target = { sheetId: info.sheetIds[i], range: { kind: "a1" as const, a1: cel.anchor.a1 } };
      controles.push({ op: "setFormulas", target, formulas: [[formula]] });
      const stijl = h.captureFormat(i, cel.anchor.a1).sourceStyles;
      if (!stijl || stijl.length !== 1) throw new Melding(melding("limitExceeded"));
      ops.push({ type: "setCell", sheet: i, at: plek, cell: { value: cel.value, formula, style: stijl[0] } });
    }
  };
  info.sheetIds.forEach((_, i) => {
    const gebruikt = h.selectionData(i, 0, 0, "usedRange").usedRange;
    if (gebruikt) exporteer(i, gebruikt);
  });
  let offset: number | null = 0;
  do {
    const pagina = h.listDefinedNames({ offset, limit: 100 });
    for (const n of pagina.items) {
      const heeftGelijk = n.refersTo.startsWith("=");
      const origineel = heeftGelijk ? n.refersTo.slice(1) : n.refersTo;
      const nieuw = wijzigFormule(origineel, n.scope === null ? "" : info.sheetNames[n.scope]);
      if (nieuw !== origineel) ops.push({ type: "setDefinedName", name: n.name, scope: n.scope,
        hidden: n.hidden, refers_to: (heeftGelijk ? "=" : "") + nieuw });
    }
    offset = pagina.nextOffset;
  } while (offset !== null);

  // The host's edit validation enforces merged/array and locked cell rules.
  // Submit the prepared cell states, formats and names in a single undo step.
  if (!ops.length) return;
  if (controles.length) {
    const controle = h.validateEdits({ expectVersion: versie, steps: controles });
    if (!controle.ok) throw new Melding(fouttekst(controle.failure));
  }
  await voerOpsUit(api, ops, versie);
}

const binnen = (b: Bereik, c: Cel) => c.row >= b.top && c.row <= b.bottom && c.col >= b.left && c.col <= b.right;

export async function cellenVerschuiven(api: XlsxEditorApi, richting: CelVerschuiving) {
  const { blad, sheetId, bereik } = leesSelectie(api);
  await verschuifBereik(api, blad, sheetId, bereik, richting);
}

function verborgen(api: XlsxEditorApi, blad: number, bereik: Bereik) {
  const uitvoer = api.handle.exportStructured({
    scope: [{ sheet: blad, range: bereikA1(bereik) }],
    maxCells: 1,
    includeDefinedNames: false,
  });
  const blad0 = uitvoer.ok ? uitvoer.content.sheets[0] : undefined;
  return {
    rijen: verborgenIndices(blad0?.hiddenRows ?? [], false),
    kolommen: verborgenIndices(blad0?.hiddenColumns ?? [], true),
  };
}

export async function rijenZichtbaarheid(
  api: XlsxEditorApi,
  verbergen: boolean,
) {
  const { blad, bereik } = leesSelectie(api);
  const rijen = verbergen
    ? Array.from(
        { length: bereik.bottom - bereik.top + 1 },
        (_, i) => bereik.top + i,
      )
    : verborgen(api, blad, bereik).rijen;
  if (!rijen.length)
    throw new Melding(melding("noHiddenRows"));
  await voerOpsUit(
    api,
    rijen.map((row) => ({
      type: "setRowVisibility",
      sheet: blad,
      row,
      hidden: verbergen,
    })),
  );
}

export async function kolommenZichtbaarheid(
  api: XlsxEditorApi,
  verbergen: boolean,
) {
  const { blad, bereik } = leesSelectie(api);
  const kolommen = verbergen
    ? Array.from(
        { length: bereik.right - bereik.left + 1 },
        (_, i) => bereik.left + i,
      )
    : verborgen(api, blad, bereik).kolommen;
  if (!kolommen.length)
    throw new Melding(melding("noHiddenColumns"));
  await voerOpsUit(
    api,
    kolommen.map((col) => ({
      type: "setColVisibility",
      sheet: blad,
      col,
      hidden: verbergen,
    })),
  );
}

export async function gaNaarBlad(api: XlsxEditorApi, index: number) {
  const info = api.handle.sheetInfo();
  if (
    index < 0 ||
    index >= info.sheetNames.length ||
    index === info.activeSheet
  )
    return;
  const blad = leesBladZichtbaarheid(api.handle)[index];
  if (blad?.verborgen) throw new Melding(verborgenBladMelding(blad.naam));
  const host = rekenbladHost();
  const tabs = host?.querySelectorAll<HTMLButtonElement>(
    '[data-testid="xlsx-sheet-tabs"] [role="tab"]',
  );
  const tab = host?.querySelector<HTMLButtonElement>(`[data-testid="xlsx-sheet-tabs"] [data-oos-blad="${index}"]`)
    ?? (!host?.querySelector('[data-oos-blad]') ? tabs?.[index] : undefined);
  if (tab) tab.click();
  else
    api.selectCells(index, {
      anchor: { row: 0, col: 0 },
      focus: { row: 0, col: 0 },
    });
  await api.version();
}

export async function bladInvoegen(api: XlsxEditorApi) {
  const info = api.handle.sheetInfo();
  const index = info.activeSheet + 1;
  await voerOpsUit(api, [
    { type: "addSheet", index, name: nieuweBladnaam(info.sheetNames) },
  ]);
  await gaNaarBlad(api, index);
}

/** Verwijdert het actieve blad, of alle opgegeven bladen in één stap. */
export async function bladVerwijderen(api: XlsxEditorApi, bladen?: number[]) {
  const weg = bladen?.length ? bladen : [api.handle.sheetInfo().activeSheet];
  const doel = leesBladZichtbaarheid(api.handle).find(
    (b) => !b.verborgen && !weg.includes(b.index),
  )?.index;
  if (doel === undefined) throw new Melding(melding("keepOneSheet"));
  await voerOpsUit(
    api,
    [...weg].sort((a, b) => b - a).map((index) => ({ type: "removeSheet", index })),
  );
  await gaNaarBlad(api, doel - weg.filter((i) => i < doel).length);
}

export async function bladHernoemen(api: XlsxEditorApi, naam: string) {
  const info = api.handle.sheetInfo();
  const fout = bladnaamFout(naam, info.sheetNames, info.activeSheet);
  if (fout) throw new Melding(fout);
  if (naam.trim() === info.sheetNames[info.activeSheet]) return;
  await voerOpsUit(api, [
    { type: "renameSheet", sheet: info.activeSheet, name: naam.trim() },
  ]);
}

export type Fixeren = "cel" | "rij" | "kolom" | "opheffen";
export async function fixeren(api: XlsxEditorApi, soort: Fixeren) {
  const info = api.handle.sheetInfo();
  const blad = info.activeSheet;
  let pane: Pane = null;
  if (soort === "rij")
    pane = { rows: 1, cols: 0, top_left: { row: 1, col: 0 } };
  if (soort === "kolom")
    pane = { rows: 0, cols: 1, top_left: { row: 0, col: 1 } };
  if (soort === "cel") {
    const { focus } = leesSelectie(api);
    if (!focus.row && !focus.col)
      throw new Melding(melding("freezeCursor"));
    pane = { rows: focus.row, cols: focus.col, top_left: focus };
  }
  await voerOpsUit(api, [{ type: "setFreezePane", sheet: blad, pane }]);
}

// Sorteren en doorvoeren staan in rekenblad-gegevens.ts (#62, #63).

export async function autoSomInvoegen(api: XlsxEditorApi) {
  const { blad, sheetId, bereik } = leesSelectie(api);
  const cache = new Map<string, XlsxCellValue>();
  const laad = (b: Bereik) => {
    const lezing = api.handle.readCells({ ranges: [doel(sheetId, b)] });
    if (!lezing.ok) return;
    lezing.ranges[0].cells.forEach((r, i) =>
      r.forEach((c, j) => cache.set(`${b.top + i}:${b.left + j}`, c.value)),
    );
  };
  laad({ ...bereik, top: Math.max(0, bereik.top - 2000) });
  laad({ ...bereik, left: Math.max(0, bereik.left - 200) });
  const plan = autoSom(
    bereik,
    ({ row, col }) => cache.get(`${row}:${col}`) ?? { kind: "empty" },
  );
  if (!plan)
    throw new Melding(melding("autoSumNoNumbers"));
  if (plan.soort === "cel") {
    await bewerk(api, groepsStappen(api.handle, [
      {
        op: "setFormulas",
        target: doel(sheetId, {
          top: plan.doel.row,
          left: plan.doel.col,
          bottom: plan.doel.row,
          right: plan.doel.col,
        }),
        formulas: [[`SUM(${bereikA1(plan.bron)})`]],
      },
    ]));
    api.selectCells(blad, { anchor: plan.doel, focus: plan.doel });
    return;
  }
  const formules = [];
  for (let c = plan.links; c <= plan.rechts; c++)
    formules.push(
      `SUM(${kolomLetters(c)}${plan.vanaf + 1}:${kolomLetters(c)}${plan.tot + 1})`,
    );
  await bewerk(api, groepsStappen(api.handle, [
    {
      op: "setFormulas",
      target: doel(sheetId, {
        top: plan.rij,
        bottom: plan.rij,
        left: plan.links,
        right: plan.rechts,
      }),
      formulas: [formules],
    },
  ]));
}

const tekstveld = (element: Element | null): element is HTMLElement =>
  element instanceof HTMLTextAreaElement ||
  (element instanceof HTMLInputElement && !element.readOnly) ||
  (element instanceof HTMLElement && element.isContentEditable);

export const bewerktTekst = () => tekstveld(document.activeElement);

/** Ctrl+; en Ctrl+Shift+;: in een open celinvoer als tekst, anders als waarde. */
export async function datumTijdInvoegen(api: XlsxEditorApi, tijd: boolean) {
  const nu = new Date();
  const actief = document.activeElement;
  if (tekstveld(actief) && rekenbladHost()?.contains(actief)) {
    document.execCommand(
      "insertText",
      false,
      tijd ? tijdTekst(nu) : datumTekst(nu),
    );
    return;
  }
  const { sheetId, focus } = leesSelectie(api);
  const serieel = serieleDatum(nu);
  const target = doel(sheetId, {
    top: focus.row,
    bottom: focus.row,
    left: focus.col,
    right: focus.col,
  });
  await bewerk(api, groepsStappen(api.handle, [
    {
      op: "setCellInputs",
      target,
      inputs: [[String(tijd ? serieel.tijd : serieel.datum)]],
    },
    {
      op: "setNumberFormat",
      target,
      format: { type: "custom", pattern: tijd ? TIJDNOTATIE : DATUMNOTATIE },
    },
  ]));
}

export async function datumnotatie(api: XlsxEditorApi) {
  const { sheetId, bereik } = leesSelectie(api);
  await bewerk(api, groepsStappen(api.handle, [
    {
      op: "setNumberFormat",
      target: doel(sheetId, bereik),
      format: { type: "custom", pattern: DATUMNOTATIE },
    },
  ]));
}

/** Klembord via de eigen toetsafhandeling van de engine. */
export function klembord(api: XlsxEditorApi, toets: "c" | "x" | "v") {
  const raster = rekenbladHost()?.querySelector<HTMLElement>(
    '[data-testid="xlsx-scroll"]',
  );
  if (!raster) return;
  if (document.activeElement !== raster) api.focus();
  raster.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: toets,
      code: `Key${toets.toUpperCase()}`,
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    }),
  );
}

// Een apostrof ontsnapt bijzondere tekens in een XLSX-kolomkop.
const tabelKolom = String.raw`\[((?:'['#@\[\]]|[^'\[\]#@])+)\]`;
const tabelKolomVerwijzing = new RegExp(
  String.raw`^([\p{L}_\\][\p{L}\p{M}\p{N}_.\\]*)(?:${tabelKolom}|\[${tabelKolom}\s*:\s*${tabelKolom}\])$`,
  "u",
);

function tabelKolomResolver(api: XlsxEditorApi, sheetNames: string[]) {
  type Tabel = { blad: string; kolommen: string[]; bereik: Bereik };
  let tabellen: Map<string, Tabel> | undefined;
  return (formule: string): string | null => {
    const ref = tabelKolomVerwijzing.exec(formule);
    if (!ref) return null;
    const [, naam, kolom, begin, eind] = ref;
    if (!tabellen) {
      tabellen = new Map();
      for (const [index, blad] of sheetNames.entries()) {
        const export_ = api.handle.exportStructured({
          scope: [{ sheet: index }],
          maxCells: 1, includeHiddenSheets: true, includeDefinedNames: false,
        });
        if (!export_.ok) continue;
        for (const tabel of export_.content.sheets[0]?.tables ?? []) {
          const bereik = tabel.anchor.kind === "range" ? ontleedVerwijzing(tabel.anchor.a1)?.bereik : null;
          if (!bereik) continue;
          bereik.top += tabel.headerRows;
          bereik.bottom -= tabel.totalsRows;
          if (bereik.bottom < bereik.top) continue;
          tabellen.set(tabel.name.toLowerCase(), {
            blad, bereik, kolommen: tabel.columns.map(naam => naam.toLowerCase()),
          });
        }
      }
    }
    const tabel = tabellen.get(naam.toLowerCase());
    if (!tabel) return null;
    const indexVan = (naam: string) => tabel.kolommen.indexOf(naam.replace(/'(['#@\[\]])/g, "$1").toLowerCase());
    const links = indexVan(kolom ?? begin);
    const rechts = indexVan(kolom ?? eind);
    if (links < 0 || rechts < links) return null;
    const adres = bereikA1({
      ...tabel.bereik, left: tabel.bereik.left + links, right: tabel.bereik.left + rechts,
    });
    return `'${tabel.blad.replace(/'/g, "''")}'!${adres}`;
  };
}

export function benoemdeBereiken(api: XlsxEditorApi) {
  const info = api.handle.sheetInfo();
  try {
    const uitvoer = api.handle.exportStructured({
      scope: [{ sheet: info.activeSheet, range: "A1" }],
      maxCells: 1,
      includeHiddenNames: true,
    });
    if (!uitvoer.ok) return [];
    const kandidaten = uitvoer.content.definedNames
      .filter((naam) => naam.localSheet === null || naam.localSheet.index === info.activeSheet)
      .sort((a, b) => Number(!!b.localSheet) - Number(!!a.localSheet));
    const gezien = new Set<string>();
    const tabelVerwijzing = tabelKolomResolver(api, info.sheetNames);
    const namen: { naam: string; verwijzing: string }[] = [];
    for (const naam of kandidaten) {
      const sleutel = naam.name.toLowerCase();
      if (gezien.has(sleutel)) continue;
      gezien.add(sleutel);
      // Ook een lokale constante of verborgen naam schermt de werkmapnaam af.
      if (naam.hidden) continue;
      const verwijzing = ontleedVerwijzing(naam.formula) ? naam.formula : tabelVerwijzing(naam.formula);
      if (verwijzing) namen.push({ naam: naam.name, verwijzing });
    }
    return namen;
  } catch {
    return [];
  }
}

/** Table data-region shorthand from the name box. A whole region includes its
 * header, while a numbered or lettered data column excludes header and totals. */
function tabelRegio(api: XlsxEditorApi, tekst: string) {
  const match = /^(.+)\.dr(?:\.([a-z]{1,3}|[1-9]\d{0,4}))?$/i.exec(tekst.trim());
  if (!match) return null;
  const { sheetNames } = api.handle.sheetInfo();
  for (const [blad, naam] of sheetNames.entries()) {
    const resultaat = api.handle.exportStructured({
      scope: [{ sheet: blad }], maxCells: 1,
      includeHiddenSheets: true, includeDefinedNames: false,
    });
    if (!resultaat.ok) throw new Error(resultaat.failure.message);
    for (const sheet of resultaat.content.sheets) {
      const t = sheet.tables.find(t => t.name.toLowerCase() === match[1].toLowerCase());
      if (!t || t.anchor.kind !== "range") continue;
      const bereik = ontleedVerwijzing(t.anchor.a1)?.bereik;
      if (!bereik) return null;
      bereik.bottom -= t.totalsRows;
      if (match[2]) {
        const col = /^\d+$/.test(match[2]) ? Number(match[2]) - 1 : kolomNummer(match[2].toUpperCase());
        if (bereik.left + col > bereik.right) return null;
        bereik.left += col;
        bereik.right = bereik.left;
        bereik.top += t.headerRows;
      }
      if (bereik.top > bereik.bottom) return null;
      return { blad: naam, bereik };
    }
  }
  return null;
}

/** Resolve header/footer offsets from the current extent of one table on the active sheet. */
function tabelGrens(api: XlsxEditorApi, tekst: string, blad = api.handle.sheetInfo().activeSheet) {
  const patroon = /^([a-z]{1,3})\((header|footer)([+-]\d+)?\)$/i;
  const delen = tekst.trim().split(":");
  if (delen.length > 2) return null;
  const [eerste, laatste = eerste] = delen.map(deel => patroon.exec(deel.trim()));
  if (!eerste || !laatste) return null;
  const { sheetNames } = api.handle.sheetInfo();
  const uitvoer = api.handle.exportStructured({
    scope: [{ sheet: blad }], maxCells: 1, includeDefinedNames: false,
  });
  if (!uitvoer.ok) throw new Error(uitvoer.failure.message);
  const links = kolomNummer(eerste[1].toUpperCase());
  const rechts = kolomNummer(laatste[1].toUpperCase());
  const doelen = [];
  for (const tabel of uitvoer.content.sheets[0]?.tables ?? []) {
    const vak = tabel.anchor.kind === "range" && ontleedVerwijzing(tabel.anchor.a1)?.bereik;
    if (!vak || Math.min(links, rechts) < vak.left || Math.max(links, rechts) > vak.right) continue;
    const rijVan = (deel: RegExpExecArray) => {
      const kop = deel[2].toLowerCase() === "header";
      if (!(kop ? tabel.headerRows : tabel.totalsRows)) return null;
      const rij = (kop ? vak.top : vak.bottom) + Number(deel[3] ?? 0);
      return rij >= vak.top && rij <= vak.bottom ? rij : null;
    };
    const begin = rijVan(eerste), eind = rijVan(laatste);
    if (begin === null || eind === null) continue;
    const bereik = { top: Math.min(begin, eind), bottom: Math.max(begin, eind),
      left: Math.min(links, rechts), right: Math.max(links, rechts) };
    doelen.push({ blad: sheetNames[blad], bereik, tabel, vak });
  }
  return doelen.length === 1 ? doelen[0] : null;
}

/** Bewaar het gehele datadeel van de benoemde kolommen als een dynamische XLSX-tabelverwijzing. */
export function tabelDataDefinitie(api: XlsxEditorApi, tekst: string, blad: number): string {
  if (!/^[a-z]{1,3}\(header\+1\)\s*:\s*[a-z]{1,3}\(footer-1\)$/i.test(tekst)) return tekst;
  const doel = tabelGrens(api, tekst, blad);
  if (!doel) throw new Melding(melding("invalidReference", { text: tekst }));
  const { bereik, vak, tabel } = doel;
  const kolom = (n: number) => {
    const naam = tabel.columns[n - vak.left];
    if (!naam) throw new Melding(melding("invalidReference", { text: tekst }));
    return "[" + naam.replace(/['#@\[\]]/g, "'$&") + "]";
  };
  const eerste = kolom(bereik.left);
  return bereik.left === bereik.right
    ? tabel.name + eerste
    : tabel.name + "[" + eerste + ":" + kolom(bereik.right) + "]";
}

export async function gaNaar(api: XlsxEditorApi, tekst: string) {
  const info = api.handle.sheetInfo();
  const naam = benoemdeBereiken(api).find(
    (n) => n.naam.toLowerCase() === tekst.trim().toLowerCase(),
  );
  let invoer = naam?.verwijzing ?? tekst;
  if (!naam && /\(last\)/i.test(invoer)) {
    const scheiding = invoer.lastIndexOf("!") + 1;
    const voorvoegsel = invoer.slice(0, scheiding);
    const doel = ontleedVerwijzing(voorvoegsel + "A1")?.blad;
    const index = doel ? info.sheetNames.findIndex(n => n.toLowerCase() === doel.toLowerCase()) : info.activeSheet;
    if (index < 0) throw new Melding(melding("sheetNotFound", { name: doel }));
    const raster = rasterBlad(api.handle, index);
    const delen = invoer.slice(scheiding).split(":").map(deel => {
      const cel = laatsteRasterCel(deel, raster?.begrensd ? raster.omvang : undefined);
      return cel ? adres(cel) : deel;
    });
    invoer = voorvoegsel + delen.join(":");
  }
  const verwijzing = ontleedVerwijzing(invoer) ?? (!naam && (tabelRegio(api, invoer) ?? tabelGrens(api, invoer)));
  if (!verwijzing)
    throw new Melding(melding("invalidReference", { text: tekst.trim() }));
  const blad =
    verwijzing.blad === null
      ? info.activeSheet
      : info.sheetNames.findIndex(
          (n) => n.toLowerCase() === verwijzing.blad!.toLowerCase(),
        );
  if (blad < 0)
    throw new Melding(melding("sheetNotFound", { name: verwijzing.blad }));
  await gaNaarBlad(api, blad);
  const { top, left, bottom, right } = verwijzing.bereik;
  api.selectCells(blad, {
    anchor: { row: bottom, col: right },
    focus: { row: top, col: left },
  });
  api.focus();
}

/** Meer cellen doorzoeken we niet cel voor cel. */
export const ZOEK_CELGRENS = 200_000;

const zoekMelding = (sleutel: string) =>
  new Melding(i18next.t(`ribbon:spreadsheet.dialogs.find.${sleutel}`) as string);

/**
 * Doorzoekt het gebruikte bereik van elk blad cel voor cel: de invoer
 * (formuletekst) bij `inFormules`, anders de weergegeven tekst. Nodig voor
 * zoeken in formules, reguliere expressies en hele woorden.
 */
export function zoekInCellen(
  api: XlsxEditorApi,
  zoek: string,
  hoofdletters: boolean,
  opties: ZoekOpties,
): XlsxTextMatch[] {
  let patroon: RegExp;
  try {
    patroon = zoekPatroon(zoek, hoofdletters, opties);
  } catch {
    throw zoekMelding("invalidPattern");
  }
  const h = api.handle;
  const info = h.sheetInfo();
  const uit: XlsxTextMatch[] = [];
  let cellen = 0;
  for (let sheet = 0; sheet < info.sheetNames.length; sheet++) {
    if (opties.ditBlad && sheet !== info.activeSheet) continue;
    let b: Bereik | null | undefined;
    try {
      b = h.selectionData(sheet, 0, 0, "usedRange").usedRange;
    } catch {
      b = null;
    }
    if (!b) continue;
    const { top, left } = b;
    cellen += (b.bottom - top + 1) * (b.right - left + 1);
    if (cellen > ZOEK_CELGRENS) throw zoekMelding("tooManyCells");
    const sheetId = info.sheetIds[sheet];
    let teksten: string[][];
    if (opties.inFormules) {
      teksten = h.rangeCells(sheet, bereikA1(b)).map((rij) => rij.map((c) => c.input));
    } else {
      const lezing = h.readCells({ ranges: [doel(sheetId, b)] });
      teksten = lezing.ok
        ? (lezing.ranges[0]?.cells ?? []).map((rij) => rij.map((c) => c.displayText))
        : [];
    }
    teksten.forEach((rij, r) =>
      rij.forEach((tekst, c) => {
        if (!tekst || !patroon.test(opties.heleCel ? tekst.trim() : tekst)) return;
        const row = top + r;
        const col = left + c;
        uit.push({
          sheet,
          sheetId,
          sheetName: info.sheetNames[sheet],
          row,
          col,
          a1: `${kolomLetters(col)}${row + 1}`,
          text: tekst,
        });
      }),
    );
  }
  return uit;
}

function treffers(
  api: XlsxEditorApi,
  zoek: string,
  hoofdletters: boolean,
  opties?: ZoekOpties,
) {
  if (!zoek) return [];
  if (opties?.inFormules || opties?.regex || opties?.heleWoorden)
    return zoekInCellen(api, zoek, hoofdletters, opties);
  return filterTreffers(
    api.handle.searchText(zoek, { caseSensitive: hoofdletters, limit: 10000 }),
    zoek,
    hoofdletters,
    opties,
    api.handle.sheetInfo().activeSheet,
  );
}

function huidige(api: XlsxEditorApi) {
  try {
    const { blad, focus } = leesSelectie(api);
    return { sheet: blad, ...focus };
  } catch {
    return { sheet: api.handle.sheetInfo().activeSheet, row: 0, col: -1 };
  }
}

const volgorde = (a: { sheet: number; row: number; col: number }) =>
  [a.sheet, a.row, a.col] as const;
function na(
  a: { sheet: number; row: number; col: number },
  b: { sheet: number; row: number; col: number },
) {
  const [x, y] = [volgorde(a), volgorde(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

async function selecteer(api: XlsxEditorApi, treffer: XlsxTextMatch) {
  await gaNaarBlad(api, treffer.sheet);
  const cel = { row: treffer.row, col: treffer.col };
  api.selectCells(treffer.sheet, { anchor: cel, focus: cel });
}

/** Selecteert het volgende (of vorige) resultaat, met omloop. */
export async function zoekVolgende(
  api: XlsxEditorApi,
  zoek: string,
  hoofdletters: boolean,
  terug = false,
  opties?: ZoekOpties,
) {
  const lijst = treffers(api, zoek, hoofdletters, opties);
  if (!lijst.length) return null;
  const hier = huidige(api);
  const treffer = terug
    ? ([...lijst].reverse().find((t) => na(hier, t)) ?? lijst[lijst.length - 1])
    : (lijst.find((t) => na(t, hier)) ?? lijst[0]);
  await selecteer(api, treffer);
  return { treffer, aantal: lijst.length };
}

function vervangStap(
  api: XlsxEditorApi,
  treffer: XlsxTextMatch,
  zoek: string,
  door: string,
  hoofdletters: boolean,
  opties?: ZoekOpties,
): XlsxEditStep | null {
  const cel = api.handle.cell(treffer.sheet, treffer.row, treffer.col);
  if (cel.isFormula && !opties?.inFormules) return null;
  const nieuw = vervangTekst(
    cel.input,
    zoek,
    door,
    hoofdletters,
    opties?.regex,
    opties?.heleWoorden,
  );
  if (nieuw === null) return null;
  return {
    op: "setCellInputs",
    target: doel(treffer.sheetId, {
      top: treffer.row,
      bottom: treffer.row,
      left: treffer.col,
      right: treffer.col,
    }),
    inputs: [[nieuw]],
  };
}

/** Vervangt in de huidige cel als die overeenkomt en gaat naar de volgende. */
export async function vervangHuidige(
  api: XlsxEditorApi,
  zoek: string,
  door: string,
  hoofdletters: boolean,
  opties?: ZoekOpties,
) {
  const hier = huidige(api);
  const treffer = treffers(api, zoek, hoofdletters, opties).find(
    (t) => t.sheet === hier.sheet && t.row === hier.row && t.col === hier.col,
  );
  const stap = treffer && vervangStap(api, treffer, zoek, door, hoofdletters, opties);
  if (stap) await bewerk(api, [stap]);
  return {
    vervangen: Boolean(stap),
    volgende: await zoekVolgende(api, zoek, hoofdletters, false, opties),
  };
}

export async function allesVervangen(
  api: XlsxEditorApi,
  zoek: string,
  door: string,
  hoofdletters: boolean,
  opties?: ZoekOpties,
) {
  const lijst = treffers(api, zoek, hoofdletters, opties);
  const stappen = lijst
    .map((t) => vervangStap(api, t, zoek, door, hoofdletters, opties))
    .filter((stap): stap is XlsxEditStep => stap !== null);
  await bewerk(api, stappen);
  return {
    vervangen: stappen.length,
    overgeslagen: lijst.length - stappen.length,
  };
}
