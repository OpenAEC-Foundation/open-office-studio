import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import type { WorkbookHandle } from "@betteroffice/xlsx";
import type { XlsxEditorApi } from "@betteroffice/xlsx-react";
import { MAX_KOLOMMEN, verschuifInvoer, verschuifPlan, type Bereik, type VerschuifPlan } from "./rekenblad-logica";
import { Melding, verschuifBereik } from "./rekenblad-opdrachten";

const b = (top: number, left: number, bottom: number, right: number): Bereik => ({ top, left, bottom, right });
const gebruikt = b(0, 0, 9, 5);

describe("plan voor cellen invoegen en verwijderen", () => {
  it("schuift bij invoegen de rest van de rijen naar rechts", () => {
    expect(verschuifPlan(b(1, 2, 2, 3), gebruikt, "rechts")).toEqual({
      bron: b(1, 2, 2, 5),
      doel: b(1, 2, 2, 7),
      stap: 2,
      kolommen: true,
    });
  });
  it("schuift bij invoegen de rest van de kolommen omlaag", () => {
    expect(verschuifPlan(b(4, 1, 4, 2), gebruikt, "omlaag")).toEqual({
      bron: b(4, 1, 9, 2),
      doel: b(4, 1, 10, 2),
      stap: 1,
      kolommen: false,
    });
  });
  it("schrijft bij verwijderen hetzelfde blok terug", () => {
    expect(verschuifPlan(b(1, 2, 2, 3), gebruikt, "links")).toEqual({
      bron: b(1, 2, 2, 5),
      doel: b(1, 2, 2, 5),
      stap: -2,
      kolommen: true,
    });
    expect(verschuifPlan(b(8, 0, 12, 0), gebruikt, "omhoog")).toEqual({
      bron: b(8, 0, 9, 0),
      doel: b(8, 0, 9, 0),
      stap: -5,
      kolommen: false,
    });
  });
  it("beperkt de rijen tot het gebruikte bereik en doet niets daarbuiten", () => {
    expect(verschuifPlan(b(8, 1, 20, 1), gebruikt, "rechts")).toMatchObject({ bron: b(8, 1, 9, 5) });
    expect(verschuifPlan(b(0, 6, 0, 6), gebruikt, "rechts")).toBeNull();
    expect(verschuifPlan(b(10, 0, 10, 0), gebruikt, "omhoog")).toBeNull();
    expect(verschuifPlan(b(0, 0, 0, 0), null, "links")).toBeNull();
  });
  it("weigert als inhoud van het blad zou vallen", () => {
    expect(verschuifPlan(b(0, 0, 0, 0), b(0, 0, 0, MAX_KOLOMMEN - 1), "rechts")).toBe("buiten");
  });
});

describe("verschoven invoer", () => {
  const plan = (stap: number, kolommen: boolean) => ({ stap, kolommen }) as VerschuifPlan;
  const invoer = [
    ["a", "b", "c"],
    ["d", "e", "f"],
  ];
  it("voegt lege cellen voor of boven in", () => {
    expect(verschuifInvoer(invoer, plan(1, true))).toEqual([
      ["", "a", "b", "c"],
      ["", "d", "e", "f"],
    ]);
    expect(verschuifInvoer(invoer, plan(1, false))).toEqual([["", "", ""], ...invoer]);
  });
  it("haalt cellen weg en vult met leeg aan", () => {
    expect(verschuifInvoer(invoer, plan(-2, true))).toEqual([
      ["c", "", ""],
      ["f", "", ""],
    ]);
    expect(verschuifInvoer(invoer, plan(-5, false))).toEqual([
      ["", "", ""],
      ["", "", ""],
    ]);
  });
});

describe("cellen verschuiven in een werkmap", () => {
  let xlsx: typeof import("@betteroffice/xlsx");
  beforeAll(async () => {
    xlsx = await import("@betteroffice/xlsx");
    await xlsx.initWasm(readFileSync("node_modules/@betteroffice/xlsx/dist/generated/xlsx_wasm_bg.wasm"));
  });

  function werkmap() {
    const handle = xlsx.openWorkbook(new Uint8Array(readFileSync("public/templates/nieuw.xlsx")));
    // A1:C2 = 1 2 3 / 4 =A2*2 6
    [
      ["1", "2", "3"],
      ["4", "=A2*2", "6"],
    ].forEach((rij, r) => rij.forEach((tekst, c) => handle.editCell(0, r, c, tekst)));
    const api = {
      handle,
      commands: { getState: () => ({}) },
      version: async () => handle.version(),
      applyEdits: async (r: Parameters<WorkbookHandle["applyEdits"]>[0]) => handle.applyEdits(r),
    } as unknown as XlsxEditorApi;
    const invoer = (a1: string) => handle.rangeCells(0, a1).map((rij) => rij.map((c) => c.input));
    const doe = (bereik: Bereik, richting: Parameters<typeof verschuifBereik>[4]) =>
      verschuifBereik(api, 0, handle.sheetInfo().sheetIds[0], bereik, richting);
    return { handle, invoer, doe };
  }

  it("voegt een cel in en schuift de rij naar rechts", async () => {
    const { invoer, doe } = werkmap();
    await doe(b(0, 1, 0, 1), "rechts");
    expect(invoer("A1:D2")).toEqual([
      ["1", "", "2", "3"],
      ["4", "=A2*2", "6", ""],
    ]);
  });
  it("voegt een cel in en schuift de kolom omlaag; een verwijzing buiten de kolom blijft staan", async () => {
    const { invoer, doe } = werkmap();
    await doe(b(0, 1, 0, 1), "omlaag");
    expect(invoer("A1:C3")).toEqual([
      ["1", "", "3"],
      ["4", "2", "6"],
      ["", "=A2*2", ""],
    ]);
  });
  it("verwijdert cellen naar links en omhoog en maakt de vrijgekomen cellen leeg", async () => {
    const links = werkmap();
    await links.doe(b(1, 0, 1, 0), "links");
    // A2 is verwijderd: de verwijzing ernaar wordt #REF!.
    expect(links.invoer("A1:C2")).toEqual([
      ["1", "2", "3"],
      ["=#REF!*2", "6", ""],
    ]);
    const omhoog = werkmap();
    await omhoog.doe(b(0, 0, 0, 1), "omhoog");
    // A2 schuift naar A1 en de formule wijst mee.
    expect(omhoog.invoer("A1:C2")).toEqual([
      ["4", "=A1*2", "3"],
      ["", "", "6"],
    ]);
  });
  it("schuift meerdere rijen in één bewerking en verwijzingen schuiven mee", async () => {
    const { invoer, doe } = werkmap();
    await doe(b(0, 0, 1, 0), "rechts");
    expect(invoer("A1:D2")).toEqual([
      ["", "1", "2", "3"],
      ["", "4", "=B2*2", "6"],
    ]);
  });
  it("past formules buiten het verschoven gebied aan", async () => {
    const { handle, invoer, doe } = werkmap();
    handle.editCell(0, 5, 0, "=SUM(A1:C1)+C2");
    handle.editCell(0, 6, 0, "=B1+A2");
    await doe(b(0, 1, 0, 1), "rechts");
    // A1:C1 ligt in de verschoven rij: het eind schuift mee; C2 ligt erbuiten.
    expect(invoer("A6:A7")).toEqual([["=SUM(A1:D1)+C2"], ["=C1+A2"]]);
  });
  it("laat de opmaak met de cellen meeschuiven", async () => {
    const { handle, doe } = werkmap();
    const sheetId = handle.sheetInfo().sheetIds[0];
    handle.applyEdits({
      expectVersion: handle.version(),
      steps: [{ op: "patchStyle", target: { sheetId, range: { kind: "a1", a1: "B1" } }, patch: { bold: true } }],
    });
    const vet = (a1: string) => JSON.stringify(handle.captureFormat(0, a1).formats[0]).includes('"bold":true');
    expect(vet("B1")).toBe(true);
    await doe(b(0, 0, 0, 0), "rechts");
    expect(vet("C1")).toBe(true);
    expect(vet("B1")).toBe(false);
    await doe(b(0, 0, 0, 1), "links");
    expect(vet("A1")).toBe(true);
    expect(vet("C1")).toBe(false);
  });
  it("commits typed cells, imported formatting, cross-sheet formulas and scoped names together", async () => {
    const { handle, doe } = werkmap();
    handle.applyOps([
      { type: "addSheet", index: 1, name: "Totals" },
      { type: "setDefinedName", name: "LocalPick", scope: 0, hidden: true, refers_to: "$B$1" },
      { type: "setDefinedName", name: "LocalPick", scope: 1, hidden: false, refers_to: "$B$1" },
    ]);
    const naam = handle.sheetInfo().sheetNames[0];
    handle.applyOps([{ type: "setDefinedName", name: "VisibleSum", scope: null, refers_to: `'${naam}'!$B$1:$C$1` }]);
    const target = { sheetId: handle.sheetInfo().sheetIds[0], range: { kind: "a1" as const, a1: "B1" } };
    expect(handle.applyEdits({ expectVersion: handle.version(), steps: [{ op: "setCellValues", target, values: [[{ kind: "text", value: "00017" }]] }] }).ok).toBe(true);
    expect(handle.applyEdits({ expectVersion: handle.version(), steps: [{ op: "patchStyle", target, patch: { bold: true } }] }).ok).toBe(true);
    handle.editCell(1, 0, 0, `='${naam}'!B1`);
    handle.editCell(1, 800000, 88, "far marker");
    const namen = (h: WorkbookHandle) => h.listDefinedNames().items.map(n => [n.name, n.scope, n.refersTo, n.hidden]);
    const oud = namen(handle);
    const na = () => expect(namen(handle)).toEqual(expect.arrayContaining([
      ["VisibleSum",null,`'${naam}'!$C$1:$D$1`,false], ["LocalPick",0,"$C$1",true], ["LocalPick",1,"$B$1",false],
    ]));
    await doe(b(0,1,0,1),"rechts");
    na();
    expect(handle.cell(1,0,0).input).toBe(`='${naam}'!C1`);
    expect(handle.cell(1,800000,88).input).toBe("far marker");
    const typed = handle.readCells({ ranges: [{ ...target, range: { kind: "a1", a1: "C1" } }] });
    expect(typed.ok && typed.ranges[0].cells[0][0].value).toEqual({kind:"text",value:"00017"});
    expect(JSON.stringify(handle.captureFormat(0,"C1").formats)).toContain('"bold":true');
    handle.undo();
    expect(namen(handle)).toEqual(oud);
    expect(handle.cell(1,0,0).input).toBe(`='${naam}'!B1`);
    expect(JSON.stringify(handle.captureFormat(0,"B1").formats)).toContain('"bold":true');
    handle.redo();
    na();
    const x = await import("@betteroffice/xlsx");
    const fresh = x.openWorkbook(handle.save());
    try {
      expect(namen(fresh)).toEqual(namen(handle));
      expect(fresh.cell(1,0,0).input).toBe(`='${naam}'!C1`);
      expect(JSON.stringify(fresh.captureFormat(0,"C1").formats)).toContain('"bold":true');
    } finally { fresh.dispose(); handle.dispose(); }
  });

  it("updates formulas and names pointing into a currently empty band", async () => {
    const { handle, doe } = werkmap();
    handle.applyOps([{ type: "setDefinedName", name: "FutureEntry", scope: 0, refers_to: "$B$90" }]);
    handle.editCell(0,0,0,"=B90");
    await doe(b(89,1,89,1),"rechts");
    expect(handle.cell(0,0,0).input).toBe("=C90");
    expect(handle.listDefinedNames().items.find(n => n.name === "FutureEntry")?.refersTo).toBe("$C$90");
    handle.undo();
    expect(handle.cell(0,0,0).input).toBe("=B90");
    handle.dispose();
  });

  it("meldt het als inhoud van het blad zou vallen", async () => {
    const { handle, doe } = werkmap();
    handle.editCell(0, 0, MAX_KOLOMMEN - 1, "rand");
    await expect(doe(b(0, 0, 0, 0), "rechts")).rejects.toBeInstanceOf(Melding);
  });
});
