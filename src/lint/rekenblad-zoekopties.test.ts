import { describe, expect, it } from "vitest";
import { filterTreffers } from "./rekenblad-logica";

const lijst = [
  { sheet: 0, text: "Totaal" },
  { sheet: 0, text: "Subtotaal" },
  { sheet: 1, text: "totaal " },
  { sheet: 1, text: "Totaal 2026" },
];

describe("zoekopties in het rekenblad", () => {
  it("laat de lijst zonder opties ongemoeid", () => {
    expect(filterTreffers(lijst, "totaal", false, undefined, 0)).toHaveLength(4);
    expect(filterTreffers(lijst, "totaal", false, {}, 0)).toHaveLength(4);
  });

  it("beperkt tot het actieve blad", () => {
    expect(filterTreffers(lijst, "totaal", false, { ditBlad: true }, 1).map((t) => t.text)).toEqual(["totaal ", "Totaal 2026"]);
  });

  it("houdt alleen cellen met precies de zoektekst over", () => {
    expect(filterTreffers(lijst, "totaal", false, { heleCel: true }, 0).map((t) => t.sheet)).toEqual([0, 1]);
    expect(filterTreffers(lijst, "Totaal", true, { heleCel: true }, 0).map((t) => t.sheet)).toEqual([0]);
  });

  it("combineert beide opties", () => {
    expect(filterTreffers(lijst, "totaal", false, { heleCel: true, ditBlad: true }, 1)).toEqual([{ sheet: 1, text: "totaal " }]);
  });
});
