import { describe, expect, it } from "vitest";
import { normaliseerInstellingen, pasToe, standaardInstellingen } from "./instellingen";

describe("instellingen", () => {
  it("migreert de oude auteursnaam zonder een bewust gewist profiel terug te zetten", () => {
    expect(normaliseerInstellingen({}, "Oude auteur").gebruiker).toEqual({ naam: "Oude auteur", initialen: "" });
    expect(normaliseerInstellingen({ gebruiker: { naam: "", initialen: "" } }, "Oude auteur").gebruiker)
      .toEqual({ naam: "", initialen: "" });
    expect(normaliseerInstellingen({ gebruiker: { naam: 42, initialen: [] } }).gebruiker)
      .toEqual({ naam: "", initialen: "" });
    // Het concept normaliseert bij iedere toetsaanslag: een spatie moet blijven staan.
    expect(pasToe(standaardInstellingen, { gebruiker: { naam: "Anne " } }).gebruiker.naam).toBe("Anne ");
  });

  it("valt terug op standaarden bij onbekende of beschadigde gegevens", () => {
    expect(normaliseerInstellingen(null)).toEqual(standaardInstellingen);
    expect(normaliseerInstellingen("tekst")).toEqual(standaardInstellingen);
    const raar = normaliseerInstellingen({
      thema: "paars",
      opslagformaat: { docx: "exe", xlsx: "ods" },
      lint: { compact: "ja" },
      statusbalk: { zoom: false },
      emailExterneInhoud: "altijd",
    });
    expect(raar.thema).toBe("forge");
    expect(raar.opslagformaat).toEqual({ docx: "docx", xlsx: "ods", pptx: "pptx" });
    expect(raar.lint.compact).toBe(false);
    expect(raar.statusbalk.zoom).toBe(false);
    expect(raar.statusbalk.tekst).toBe(true);
    expect(raar.emailExterneInhoud).toBe("account");
  });

  it("voegt geneste wijzigingen samen", () => {
    const na = pasToe(standaardInstellingen, { lint: { compact: true }, thema: "systeem" });
    expect(na.lint).toEqual({ compact: true, ingeklapt: false });
    expect(na.thema).toBe("systeem");
    expect(pasToe(na, { opslagformaat: { pptx: "odp" } }).opslagformaat).toEqual({
      docx: "docx",
      xlsx: "xlsx",
      pptx: "odp",
    });
  });
  it("migreert en bewaart de documentweergave los van thema en bestaande tekstkeuzes", () => {
    expect(normaliseerInstellingen({tekst:{miniWerkbalk:false}}).tekst).toEqual({
      sneltoetsprofiel:"standaard", miniWerkbalk:false, documentWeergave:"thema",
    });
    const gewijzigd=pasToe(normaliseerInstellingen({tekst:{sneltoetsprofiel:"word",miniWerkbalk:false}}),{tekst:{documentWeergave:"papier"}});
    expect(normaliseerInstellingen(JSON.parse(JSON.stringify(gewijzigd))).tekst).toEqual({
      sneltoetsprofiel:"word",miniWerkbalk:false,documentWeergave:"papier",
    });
    expect(pasToe(gewijzigd,{thema:"light"}).tekst.documentWeergave).toBe("papier");
    expect(normaliseerInstellingen({tekst:{documentWeergave:"ongeldig"}}).tekst.documentWeergave).toBe("thema");
  });
  it("behoudt oude statuskeuzes en bewaart de vijf selectiestatistieken afzonderlijk", () => {
    const oud = normaliseerInstellingen({ statusbalk: { rekenblad: false, zoom: true } });
    expect(oud.statusbalk.rekenblad).toBe(false);
    expect(oud.rekenbladStatistiek).toEqual({ gemiddelde: true, aantal: true, som: true, minimum: false, maximum: false });
    const aangepast = pasToe(oud, { rekenbladStatistiek: { minimum: true, aantal: false } });
    expect(normaliseerInstellingen(JSON.parse(JSON.stringify(aangepast))).rekenbladStatistiek)
      .toEqual({ gemiddelde: true, aantal: false, som: true, minimum: true, maximum: false });
    expect(normaliseerInstellingen({ rekenbladStatistiek: { minimum: "ja", maximum: true } }).rekenbladStatistiek)
      .toEqual({ gemiddelde: true, aantal: true, som: true, minimum: false, maximum: true });
  });
});

describe("rekenblad: standaardraster (#371)", () => {
  it("is standaard onbeperkt met een marge van 5 rijen en 3 kolommen", () => {
    expect(normaliseerInstellingen({}).rekenblad).toEqual({ raster: "onbeperkt", rastermarge: { rijen: 5, kolommen: 3 } });
  });
  it("herstelt ongeldige waarden en voegt een gedeeltelijke wijziging samen", () => {
    expect(
      normaliseerInstellingen({ rekenblad: { raster: "eindeloos", rastermarge: { rijen: -2, kolommen: 400 } } }).rekenblad,
    ).toEqual({ raster: "onbeperkt", rastermarge: { rijen: 0, kolommen: 50 } });
    const begrensd = pasToe(normaliseerInstellingen({}), { rekenblad: { raster: "begrensd" } });
    expect(begrensd.rekenblad).toEqual({ raster: "begrensd", rastermarge: { rijen: 5, kolommen: 3 } });
  });
});

describe("recente bestanden: limiet (#13)", () => {
  it("is standaard 25 en blijft tussen 5 en 50", () => {
    expect(normaliseerInstellingen({}).recent).toEqual({ limiet: 25 });
    expect(normaliseerInstellingen({ recent: { limiet: 2 } }).recent.limiet).toBe(5);
    expect(normaliseerInstellingen({ recent: { limiet: 400 } }).recent.limiet).toBe(50);
    expect(normaliseerInstellingen({ recent: { limiet: 12.4 } }).recent.limiet).toBe(12);
    expect(normaliseerInstellingen({ recent: { limiet: "veel" } }).recent.limiet).toBe(25);
    expect(normaliseerInstellingen({ recent: 10 }).recent.limiet).toBe(25);
    expect(pasToe(normaliseerInstellingen({}), { recent: { limiet: 40 } }).recent.limiet).toBe(40);
  });
});

describe("opslaan: standaardmap (#23)", () => {
  it("is standaard leeg, zodat de systeemstandaard geldt", () => {
    expect(normaliseerInstellingen({}).opslaan).toEqual({ standaardMap: "" });
  });
  it("bewaart een gekozen map en herstelt ongeldige waarden", () => {
    const gekozen = pasToe(normaliseerInstellingen({}), { opslaan: { standaardMap: "  C:\Werk\Documenten " } });
    expect(gekozen.opslaan.standaardMap).toBe("C:\Werk\Documenten");
    expect(normaliseerInstellingen(JSON.parse(JSON.stringify(gekozen))).opslaan.standaardMap).toBe("C:\Werk\Documenten");
    expect(normaliseerInstellingen({ opslaan: { standaardMap: 12 } }).opslaan.standaardMap).toBe("");
    expect(normaliseerInstellingen({ opslaan: "map" }).opslaan.standaardMap).toBe("");
    expect(normaliseerInstellingen({ opslaan: { standaardMap: "a".repeat(2000) } }).opslaan.standaardMap).toHaveLength(1024);
  });
});
