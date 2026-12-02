/** Een eenvoudig rekenblad (XLSX) met één blad uit werkkopiewaarden: kopregel plus rijen. */
import { strToU8, zipSync } from "fflate";
import type { Waarde } from "../werkkopie/contract.ts";

const xml = (tekst: string) =>
  tekst
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** Kolomletters van een nulgebaseerde index: 0 → A, 26 → AA. */
export function kolomLetters(index: number): string {
  let naam = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) naam = String.fromCharCode(65 + ((n - 1) % 26)) + naam;
  return naam;
}

function cel(ref: string, waarde: Waarde, vet = false): string {
  const stijl = vet ? ' s="1"' : "";
  if (waarde === null || waarde === "") return "";
  if (typeof waarde === "number") return Number.isFinite(waarde) ? `<c r="${ref}"${stijl}><v>${waarde}</v></c>` : "";
  if (typeof waarde === "boolean") return `<c r="${ref}"${stijl} t="b"><v>${waarde ? 1 : 0}</v></c>`;
  // Een cel bevat hooguit 32.767 tekens; binaire inhoud krijgt alleen een aanduiding.
  const tekst = waarde instanceof Uint8Array ? `[${waarde.length} bytes]` : waarde.slice(0, 32767);
  return `<c r="${ref}"${stijl} t="inlineStr"><is><t xml:space="preserve">${xml(tekst)}</t></is></c>`;
}

/** De bladnaam mag hooguit 31 tekens zijn en geen van : \ / ? * [ ] bevatten. */
export function bladnaam(naam: string): string {
  return naam.replace(/[:\\/?*[\]]/g, " ").replace(/^\x27+|\x27+$/g, "").trim().slice(0, 31).trim() || "Blad1";
}

const KOP = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`;
const HOOFD = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PAKKET = "http://schemas.openxmlformats.org/package/2006";
const SOORT = "application/vnd.openxmlformats-officedocument.spreadsheetml";

export function xlsxUitWaarden(naam: string, kolommen: string[], rijen: Waarde[][]): Uint8Array {
  const regel = (nr: number, waarden: Waarde[], vet: boolean) =>
    `<row r="${nr}">${waarden.map((w, k) => cel(`${kolomLetters(k)}${nr}`, w, vet)).join("")}</row>`;
  const blad =
    `${KOP}<worksheet xmlns="${HOOFD}">` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<sheetData>${regel(1, kolommen, true)}${rijen.map((r, i) => regel(i + 2, r, false)).join("")}</sheetData></worksheet>`;
  return zipSync({
    "[Content_Types].xml": strToU8(
      `${KOP}<Types xmlns="${PAKKET}/content-types">` +
        `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
        `<Default Extension="xml" ContentType="application/xml"/>` +
        `<Override PartName="/xl/workbook.xml" ContentType="${SOORT}.sheet.main+xml"/>` +
        `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="${SOORT}.worksheet+xml"/>` +
        `<Override PartName="/xl/styles.xml" ContentType="${SOORT}.styles+xml"/></Types>`,
    ),
    "_rels/.rels": strToU8(
      `${KOP}<Relationships xmlns="${PAKKET}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ),
    "xl/workbook.xml": strToU8(
      `${KOP}<workbook xmlns="${HOOFD}" xmlns:r="${REL}"><sheets><sheet name="${xml(bladnaam(naam))}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `${KOP}<Relationships xmlns="${PAKKET}/relationships">` +
        `<Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/>` +
        `<Relationship Id="rId2" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    ),
    "xl/styles.xml": strToU8(
      `${KOP}<styleSheet xmlns="${HOOFD}">` +
        `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>` +
        `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
        `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
        `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
        `<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>` +
        `</styleSheet>`,
    ),
    "xl/worksheets/sheet1.xml": strToU8(blad),
  });
}
