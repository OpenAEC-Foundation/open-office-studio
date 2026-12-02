import { describe, expect, it } from "vitest";
import { eigenRegelVan, herhalingUitEigen } from "./AfspraakDialoog";

const dinsdag = new Date(2026, 11, 1, 9, 0);

describe("eigen herhaalregel", () => {
  it("begint zonder regel met elke week op de dag van de afspraak", () => {
    expect(eigenRegelVan(undefined, dinsdag)).toEqual({ freq: "week", interval: 1, dagen: [2], aantal: "" });
  });

  it("neemt een bestaande regel over in de velden", () => {
    expect(eigenRegelVan({ freq: "week", interval: 3, dagen: [1, 4], aantal: 6 }, dinsdag)).toEqual({ freq: "week", interval: 3, dagen: [1, 4], aantal: "6" });
  });

  it("maakt een wekelijkse regel met gesorteerde dagen en een aantal", () => {
    expect(herhalingUitEigen({ freq: "week", interval: 3, dagen: [4, 1, 4], aantal: "6" }, dinsdag, "")).toEqual({ freq: "week", interval: 3, dagen: [1, 4], aantal: 6 });
  });

  it("laat een einddatum voorgaan op het aantal en begrenst het interval", () => {
    expect(herhalingUitEigen({ freq: "dag", interval: 0, dagen: [], aantal: "4" }, dinsdag, "2027-01-31")).toEqual({ freq: "dag", interval: 1, tot: "2027-01-31" });
  });

  it("valt zonder gekozen weekdag terug op de dag van de afspraak", () => {
    expect(herhalingUitEigen({ freq: "week", interval: 1, dagen: [], aantal: "" }, dinsdag, "").dagen).toEqual([2]);
  });

  it("behoudt de n-de weekdag van een maandelijkse reeks", () => {
    const oud = { freq: "maand" as const, interval: 1, ndeWeekdag: { nde: 1, dag: 2 } };
    expect(herhalingUitEigen({ freq: "maand", interval: 2, dagen: [], aantal: "" }, dinsdag, "", oud)).toEqual({ freq: "maand", interval: 2, ndeWeekdag: { nde: 1, dag: 2 } });
  });
});
