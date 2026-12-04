import { describe, expect, it } from "vitest";
import {
  DREMPELS,
  HERBEREKEN_50K_MAX_MS,
  OPEN_100K_MAX_MS,
  PIEK_100K_MAX_MIB,
  maakSamenvatting,
  toetsDrempels,
} from "./rekenblad-drempels.mjs";

const groot = "100k-rijen-30-kolommen";
const formules = "50k-afhankelijke-formules";

describe("bewaakwaarden voor grote werkmappen", () => {
  it("blijft minstens driemaal boven de lokale meting", () => {
    expect(OPEN_100K_MAX_MS).toBeGreaterThanOrEqual(3 * 112527);
    expect(PIEK_100K_MAX_MIB).toBeGreaterThanOrEqual(3 * 1871);
    expect(HERBEREKEN_50K_MAX_MS).toBeGreaterThanOrEqual(3 * 119);
  });
  it("laat metingen binnen en precies op de grens door", () => {
    expect(
      toetsDrempels({ naam: groot, openMs: 75875, piekRssMiB: 1866 }),
    ).toEqual([]);
    expect(
      toetsDrempels({
        naam: groot,
        openMs: OPEN_100K_MAX_MS,
        piekRssMiB: PIEK_100K_MAX_MIB,
      }),
    ).toEqual([]);
    expect(toetsDrempels({ naam: formules, herberekenMs: 119 })).toEqual([]);
  });
  it("meldt elke overschrijding met gemeten waarde en grens", () => {
    expect(
      toetsDrempels({
        naam: groot,
        openMs: OPEN_100K_MAX_MS + 1,
        piekRssMiB: PIEK_100K_MAX_MIB + 1,
      }),
    ).toEqual([
      `${groot}: open measured ${OPEN_100K_MAX_MS + 1} ms, guard is ${OPEN_100K_MAX_MS} ms`,
      `${groot}: peak memory measured ${PIEK_100K_MAX_MIB + 1} MiB, guard is ${PIEK_100K_MAX_MIB} MiB`,
    ]);
    expect(
      toetsDrempels({
        naam: formules,
        herberekenMs: HERBEREKEN_50K_MAX_MS + 1,
      }),
    ).toHaveLength(1);
  });
  it("keurt een ontbrekende meting af en laat onbekende referenties met rust", () => {
    expect(toetsDrempels({ naam: formules, herberekenMs: null })).toEqual([
      `${formules}: recalculation was not measured, guard is ${HERBEREKEN_50K_MAX_MS} ms`,
    ]);
    expect(toetsDrempels({ naam: "300k-cellen", openMs: 1e9 })).toEqual([]);
    expect(Object.keys(DREMPELS)).toEqual([groot, formules]);
  });
  it.each([NaN, Infinity, -1])("rejects an invalid benchmark measurement %s", value => {
    const row = { naam: formules, herberekenMs: value };
    expect(toetsDrempels(row)).toHaveLength(1);
    expect(maakSamenvatting([row])).toContain("not measured");
  });
  it("zet gemeten waarden, grenzen en fouten in de samenvatting", () => {
    const tekst = maakSamenvatting([
      { naam: groot, openMs: 75875, piekRssMiB: 1866 },
      { naam: formules, herberekenMs: 2001, fout: "Guard value exceeded" },
    ]);
    expect(tekst).toContain(
      `| ${groot} | open | 75875 ms | ${OPEN_100K_MAX_MS} ms | ok |`,
    );
    expect(tekst).toContain(
      `| ${formules} | recalculation | 2001 ms | ${HERBEREKEN_50K_MAX_MS} ms | exceeded |`,
    );
    expect(tekst).toContain(`- ${formules}: Guard value exceeded`);
  });
});
