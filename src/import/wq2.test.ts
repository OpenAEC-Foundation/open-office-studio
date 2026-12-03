import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { initWasm, openWorkbook } from "@betteroffice/xlsx";
import { bereidOpenen } from "./openen";
import { herstelWq2Zoekkolom } from "./wq2";

const map = "docs/tests/issue381-20261124/runtime-45404556426/";
const bron = readFileSync(map + "reference-TESTLU.WQ2");
const oud = readFileSync(
  process.env.OPENAEC_TEST_LEGACY_DIR
    ? process.env.OPENAEC_TEST_LEGACY_DIR + "/source.xlsx"
    : map + "real-proof/packaged/converted.xlsx",
);
const gecorrigeerd = readFileSync(map + "real-proof/patched/converted.xlsx");

describe("WQ2-zoekkolommen (#381)", () => {
  it("laat een reeds gecorrigeerde conversie bytegelijk", () => {
    expect(herstelWq2Zoekkolom(bron, gecorrigeerd)).toBe(gecorrigeerd);
  });
  it("behoudt de cellen en kiest dezelfde kolom na bewerken, ongedaan maken en heropenen", async () => {
    const bestand = await bereidOpenen("lookup.wq2", bron, {
      converteer: async () => oud,
    });
    await initWasm(
      readFileSync(
        "node_modules/@betteroffice/xlsx/dist/generated/xlsx_wasm_bg.wasm",
      ),
    );
    const boek = openWorkbook(bestand!.bytes),
      referentie = openWorkbook(gecorrigeerd);
    const waarden = (b: typeof boek) => {
      const r = b.readCells({
        ranges: [
          {
            sheetId: b.sheetInfo().sheetIds[0],
            range: { kind: "a1", a1: "B15:E15" },
          },
        ],
      });
      if (!r.ok) throw new Error("Cannot read lookup results");
      return r.ranges[0].cells[0].map((c) => c.value);
    };
    for (let rij = 0; rij < 15; rij++)
      for (let kol = 0; kol < 5; kol++)
        expect(boek.cell(0, rij, kol).input).toBe(
          referentie.cell(0, rij, kol).input,
        );
    expect(waarden(boek)).toEqual(waarden(referentie));
    expect(
      waarden(boek).map((v) => ("value" in v ? v.value : undefined)),
    ).toEqual([683.93, 3134.2, "c", "sal"]);
    boek.editCell(0, 14, 0, "4007");
    expect(
      waarden(boek).map((v) => ("value" in v ? v.value : undefined)),
    ).toEqual([685.35, 3134.58, "c", "l"]);
    boek.undo();
    expect(waarden(boek)).toEqual(waarden(referentie));
    boek.redo();
    const opnieuw = openWorkbook(boek.save());
    expect(waarden(opnieuw)).toEqual(waarden(boek));
    opnieuw.dispose();
    boek.dispose();
    referentie.dispose();
  });
});
