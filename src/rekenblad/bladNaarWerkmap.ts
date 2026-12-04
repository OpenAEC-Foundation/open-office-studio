/**
 * Een blad naar een andere open werkmap kopiëren (#61). De kopie loopt via de
 * rekenkern van de doelwerkmap: celinvoer, formules, celopmaak, samengevoegde
 * cellen en kolombreedten. De doelwerkmap wordt niet herladen.
 *
 * Een werkmap in een verborgen tabblad neemt via haar editor geen bewerkingen
 * aan; het doel wordt daarom rechtstreeks op de rekenkern bijgewerkt.
 */
import type { XlsxEditorApi } from "@betteroffice/xlsx-react";
import type { XlsxCellRead, XlsxEditStep } from "@betteroffice/xlsx";
import i18next from "../i18n/config";
import {
  bereikA1,
  bladnaamFout,
  ontleedBereik,
  type Bereik,
} from "../lint/rekenblad-logica";
import { meldWijziging } from "../lint/editorApi";
import { Melding, type RuweOp } from "../lint/rekenblad-opdrachten";
import { kopieFormule } from "./bladkopieFormules";
import { kopieNaam } from "./bladen";
import { breedteTekens } from "./maten";

/** Zoveel cellen kopiëren we hooguit in één keer. */
export const MAX_CELLEN = 200_000;

interface OpenWerkmap {
  api: XlsxEditorApi;
  naam: () => string;
}
const open = new Set<OpenWerkmap>();

/** De editor meldt hier elke bewerkbare werkmap aan; de teruggave meldt haar af. */
export function registreerWerkmap(api: XlsxEditorApi, naam: () => string) {
  const werkmap = { api, naam };
  open.add(werkmap);
  return () => void open.delete(werkmap);
}

/** De andere open werkmappen, met hun bestandsnaam. */
export const andereWerkmappen = (api: XlsxEditorApi) =>
  [...open]
    .filter((w) => w.api !== api)
    .map((w) => ({ api: w.api, naam: w.naam() }));

/** De bladnaam zelf als die in de doelwerkmap vrij is, anders "Naam (2)". */
export const naamInDoel = (naam: string, namen: string[]) =>
  namen.some((n) => n.toLowerCase() === naam.toLowerCase())
    ? kopieNaam(naam, namen)
    : naam;

/** Per rij aaneengesloten waarden en formules als stappen; lege cellen blijven leeg. */
export function celStappen(
  sheetId: string,
  b: Bereik,
  cellen: XlsxCellRead[][],
  formule: (f: string) => string = (f) => f,
): XlsxEditStep[] {
  const stappen: XlsxEditStep[] = [];
  const soort = (c: XlsxCellRead) =>
    c.formula !== null ? "f" : c.value.kind === "empty" ? "" : "w";
  cellen.forEach((rij, r) => {
    for (let c = 0; c < rij.length; ) {
      const s = soort(rij[c]);
      let eind = c + 1;
      while (eind < rij.length && soort(rij[eind]) === s) eind++;
      const stuk = rij.slice(c, eind);
      const target = {
        sheetId,
        range: {
          kind: "rowCol" as const,
          start: { row: b.top + r, col: b.left + c },
          end: { row: b.top + r, col: b.left + eind - 1 },
        },
      };
      if (s === "f")
        stappen.push({
          op: "setFormulas",
          target,
          formulas: [stuk.map((x) => formule(x.formula!))],
        });
      else if (s === "w")
        stappen.push({
          op: "setCellValues",
          target,
          values: [stuk.map((x) => x.value)],
        });
      c = eind;
    }
  });
  return stappen;
}

const kolomPx = (api: XlsxEditorApi, blad: number, kolom: number) =>
  api.handle.cellPosition(blad, 0, kolom + 1).x -
  api.handle.cellPosition(blad, 0, kolom).x;

/** Kopieert blad `blad` van `bron` als nieuw laatste blad naar `doel`; geeft de index daar. */
export async function bladNaarWerkmap(
  bron: XlsxEditorApi,
  blad: number,
  doel: XlsxEditorApi,
  naam: string,
): Promise<number> {
  await bron.version();
  const info = bron.handle.sheetInfo();
  const doelNamen = doel.handle.sheetInfo().sheetNames;
  const ongeldig = bladnaamFout(naam, doelNamen);
  if (ongeldig) throw new Melding(ongeldig);
  naam = naam.trim();
  const uitvoer = bron.handle.exportStructured({
    scope: [{ sheet: blad }],
    maxCells: 1,
    includeDefinedNames: false,
  });
  if (!uitvoer.ok) throw new Melding(uitvoer.failure.message);
  const beeld = uitvoer.content.sheets[0];
  const b = beeld?.usedRange
    ? ontleedBereik(beeld.usedRange.replace(/\$/g, ""))
    : null;
  if (b && (b.bottom - b.top + 1) * (b.right - b.left + 1) > MAX_CELLEN)
    throw new Melding(i18next.t("spreadsheet:sheets.copyTooLarge"));
  const index = doelNamen.length;
  const ops: RuweOp[] = [{ type: "addSheet", index, name: naam }];
  let stappen = (_sheetId: string): XlsxEditStep[] => [];
  if (b) {
    const range = {
      start: { row: b.top, col: b.left },
      end: { row: b.bottom, col: b.right },
    };
    // Alleen de opmaak zelf: de stijlnummers gelden alleen in de bronwerkmap.
    const { rows, columns, formats } = bron.handle.captureFormat(
      blad,
      bereikA1(b),
    );
    ops.push({
      type: "applyRangeFormat",
      sheet: index,
      range,
      format: { rows, columns, formats },
    });
    for (const m of beeld.merges) {
      const s = m.anchor.kind === "range" ? ontleedBereik(m.anchor.a1) : null;
      if (s)
        ops.push({
          type: "mergeCells",
          sheet: index,
          range: {
            start: { row: s.top, col: s.left },
            end: { row: s.bottom, col: s.right },
          },
        });
    }
    // Een verborgen kolom (0 px) houdt in de kopie de standaardbreedte.
    const standaard = kolomPx(bron, blad, b.right + 1);
    for (let col = 0; col <= b.right; col++) {
      const px = kolomPx(bron, blad, col);
      if (px > 0.5 && Math.abs(px - standaard) > 0.01)
        ops.push({
          type: "setColWidth",
          sheet: index,
          col,
          width: breedteTekens(px),
        });
    }
    const gelezen = await bron.readCells({
      ranges: [
        {
          sheetId: info.sheetIds[blad],
          range: { kind: "rowCol", ...range },
        },
      ],
    });
    if (!gelezen.ok) throw new Melding(gelezen.failure.message);
    const cellen = gelezen.ranges[0].cells;
    stappen = (sheetId) =>
      celStappen(sheetId, b, cellen, (f) =>
        kopieFormule(f, info.sheetNames[blad], naam),
      );
  }
  const h = doel.handle;
  h.applyOps(ops);
  const steps = stappen(h.sheetInfo().sheetIds[index]);
  const r = steps.length
    ? h.applyEdits({ expectVersion: h.version(), steps })
    : null;
  if (r && !r.ok) {
    // Geen half gevuld blad achterlaten.
    h.applyOps([{ type: "removeSheet", index }]);
    throw new Melding(r.failure.message);
  }
  // Bewerkingen op de rekenkern lopen buiten de wijzigingsmelding van de editor om.
  meldWijziging(h);
  return index;
}
