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
  it("meldt het als inhoud van het blad zou vallen", async () => {
    const { handle, doe } = werkmap();
    handle.editCell(0, 0, MAX_KOLOMMEN - 1, "rand");
    await expect(doe(b(0, 0, 0, 0), "rechts")).rejects.toBeInstanceOf(Melding);
  });
});
