import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Pakket } from "../grafieken/pakket";
import { leesBestandsThema, pasThemaToe, THEMAS } from "./ontwerp";
import {
  organisatieThemas,
  themaBestanden,
  themaUitBestand,
} from "./organisatieThemas";
import { schrijfThemaBestand } from "./themaBestand";

const bron = () =>
  new Uint8Array(readFileSync("docs/voorbeelden/Ontwerpvisie.pptx"));

describe("thema's van de organisatie (#78)", () => {
  it("kiest alleen themabestanden en presentatiesjablonen, op naam gesorteerd", () => {
    expect(
      themaBestanden([
        { naam: "Huisstijl 10.potx", grootte: 5000, gewijzigd: 1 },
        { naam: "Huisstijl 2.POTX", grootte: 5000, gewijzigd: 2 },
        { naam: "Accent.oos-theme", grootte: 600, gewijzigd: 3 },
        { naam: "te-groot.oos-theme", grootte: 70 * 1024, gewijzigd: 4 },
        { naam: "leeg.potx", grootte: 0, gewijzigd: 5 },
        { naam: "Brief.dotx", grootte: 5000, gewijzigd: 6 },
        { naam: "Dia's.otp", grootte: 5000, gewijzigd: 7 },
      ]),
    ).toEqual(["Accent.oos-theme", "Huisstijl 2.POTX", "Huisstijl 10.potx"]);
  });

  it("leest een themabestand en het thema van een sjabloon", () => {
    expect(
      themaUitBestand("Accent.oos-theme", schrijfThemaBestand(THEMAS[1])),
    ).toEqual(THEMAS[1]);
    expect(
      themaUitBestand("Huisstijl.potx", pasThemaToe(bron(), [0], THEMAS[2])),
    ).toEqual({ ...THEMAS[2], naam: "Huisstijl" });
    expect(themaUitBestand("Kapot.potx", new Uint8Array([1, 2, 3]))).toBe(
      undefined,
    );
    expect(themaUitBestand("Kapot.oos-theme", new Uint8Array([1]))).toBe(
      undefined,
    );
  });

  it("neemt bij een sjabloon zonder dia's het thema van het eerste diamodel", () => {
    const p = new Pakket(bron());
    const pad = "ppt/presentation.xml";
    const zonder = p.lees(pad).replace(/<p:sldIdLst>.*?<\/p:sldIdLst>/s, "");
    expect(zonder).not.toBe(p.lees(pad));
    p.schrijf(pad, zonder);
    const thema = leesBestandsThema(p.inpakken());
    expect(thema?.kleuren).toHaveLength(12);
    expect(thema?.kop).toBe("Calibri");
    // Het diamodel verwijst via een stijl naar de lichte themakleur.
    expect(thema?.achtergrond).toBe("#FFFFFF");
  });

  it("geeft in de browser geen thema's", async () => {
    expect(await organisatieThemas()).toEqual([]);
  });
});
