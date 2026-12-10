import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { uitvoerformaat } from "../formaten";
import { controleerPakket } from "../pakketcontrole";
import { openRapport, opslagRapport, rapportTekst } from "./rapport";
import { bereidOpenen } from "./openen";
import { verliesrapport } from "../export/bewaar";
import { beginToestand, tabbladReducer } from "../tabbladen";
import { opslagplan } from "../werkbestand";

const formaat = (soort: "docx" | "xlsx" | "pptx", ext: string) =>
  uitvoerformaat(soort, ext)!;

describe("Rapport bij openen", () => {
  it("geeft geen rapport als alles volledig wordt ondersteund", () => {
    expect(
      openRapport({
        soort: "docx",
        risicos: [],
        route: "engine",
        bronformaat: "docx",
      }),
    ).toBeNull();
  });
  it("noemt ingebedde objecten, grafieken en macro’s bij direct geopende OOXML", () => {
    const rapport = openRapport({
      soort: "docx",
      risicos: ["grafieken", "ingebedde_objecten", "revisies"],
      macros: true,
      route: "engine",
      bronformaat: "docx",
    })!;
    expect(rapport.moment).toBe("openen");
    const onderdelen = rapport.regels.map((r) => r.onderdeel);
    expect(onderdelen).toEqual([
      "Grafieken",
      "Ingebedde objecten",
      "VBA-macro’s",
    ]);
    // Revisies worden gewoon ondersteund en horen niet in het rapport.
    expect(rapport.kop).not.toContain("revisies");
    expect(rapport.regels[2].gevolg).toContain("nooit uitgevoerd");
  });
  it("is eerlijk over ongemeten behoud in rekenbladen", () => {
    const rapport = openRapport({
      soort: "xlsx",
      risicos: ["draaitabellen", "ingebedde_objecten"],
      route: "engine",
      bronformaat: "xlsx",
    })!;
    expect(
      rapport.regels.find((r) => r.onderdeel === "Ingebedde objecten")!.gevolg,
    ).toContain("niet gemeten");
    expect(rapport.regels.map((r) => r.onderdeel)).toContain("Draaitabellen");
  });
  it("meldt bij conversie de omzetting en het aangetoonde verlies", () => {
    const rapport = openRapport({
      soort: "docx",
      risicos: ["onbekende_onderdelen", "opmerkingen"],
      route: "conversie",
      bronformaat: "docm",
      macros: true,
    })!;
    expect(rapport.kop).toContain("bewerkbare kopie");
    expect(rapport.regels[0].onderdeel).toBe("Omzetting");
    expect(rapport.regels[1].onderdeel).toBe("Onbekende pakketonderdelen");
    expect(rapport.regels.at(-1)!.gevolg).toContain("niet overgenomen");
  });
  it("is als platte tekst te kopiëren", () => {
    const rapport = openRapport({
      soort: "pptx",
      risicos: ["ingebedde_objecten"],
      route: "engine",
      bronformaat: "pptx",
    })!;
    const tekst = rapportTekst(
      rapport,
      "Dia's.pptx",
      "2026-W44.1",
      new Date("2026-10-28T10:00:00Z"),
    );
    expect(tekst).toContain("Bestand: Dia's.pptx");
    expect(tekst).toContain("2026-10-28 10:00:00");
    expect(tekst).toContain("- Ingebedde objecten: ");
  });
});

describe("Rapport vóór opslaan", () => {
  it("is leeg voor het eigen formaat zonder bijzonderheden", () => {
    expect(
      opslagRapport({
        soort: "docx",
        formaat: formaat("docx", "docx"),
        route: "engine",
        risicos: ["opmerkingen"],
      }),
    ).toBeNull();
  });
  it("meldt dat macro’s vervallen bij een formaat zonder macro’s", () => {
    const rapport = opslagRapport({
      soort: "docx",
      formaat: formaat("docx", "docx"),
      route: "engine",
      risicos: [],
      macros: true,
    })!;
    expect(rapport.regels[0].onderdeel).toBe("VBA-macro’s");
  });
  it("meldt aangetoond conversieverlies en ongemeten rekenbladkenmerken", () => {
    const tekst = opslagRapport({
      soort: "docx",
      formaat: formaat("docx", "odt"),
      route: "runtime",
      risicos: ["onbekende_onderdelen"],
    })!;
    expect(tekst.regels[0].gevolg).toContain("verloren");
    const rekenblad = opslagRapport({
      soort: "xlsx",
      formaat: formaat("xlsx", "ods"),
      route: "runtime",
      risicos: ["draaitabellen", "slicers"],
    })!;
    expect(rekenblad.regels[0].gevolg).toContain("niet gemeten");
  });
  it("noemt bij tekstformaten wat niet meekomt", () => {
    const rapport = opslagRapport({
      soort: "docx",
      formaat: formaat("docx", "md"),
      route: "engine",
      risicos: ["opmerkingen", "ingebedde_objecten"],
    })!;
    expect(rapport.regels[0].onderdeel).toBe("Formaat .md");
    expect(rapport.regels[1].onderdeel).toContain("Opmerkingen");
  });
  it("waarschuwt bij onversleuteld opslaan van een versleuteld origineel", () => {
    const rapport = opslagRapport({
      soort: "xlsx",
      formaat: formaat("xlsx", "xlsx"),
      route: "engine",
      risicos: [],
      wordtOnversleuteld: true,
    })!;
    expect(rapport.regels[0].onderdeel).toBe("Wachtwoordbeveiliging");
  });
});

describe("Pakketcontrole voor het rapport", () => {
  it("herkent rekenbladrisico’s, besturingselementen en handtekeningen", () => {
    const pakket = zipSync({
      "xl/workbook.xml": strToU8("<workbook/>"),
      "xl/pivotTables/pivotTable1.xml": strToU8("<x/>"),
      "xl/slicers/slicer1.xml": strToU8("<x/>"),
      "xl/externalLinks/externalLink1.xml": strToU8("<x/>"),
      "xl/connections.xml": strToU8("<x/>"),
      "xl/activeX/activeX1.xml": strToU8("<x/>"),
      "_xmlsignatures/sig1.xml": strToU8("<x/>"),
    });
    expect(controleerPakket(pakket, "xlsx").risicos).toEqual([
      "besturingselementen",
      "draaitabellen",
      "externe_koppelingen",
      "gegevensverbindingen",
      "handtekening",
      "slicers",
    ]);
  });
});

describe("Beveiliging zonder versleuteling", () => {
  it("onderscheidt schrijf- en documentbeveiliging van versleuteling", () => {
    const pakket = zipSync({
      "word/document.xml": strToU8("<document/>"),
      "word/settings.xml": strToU8(
        '<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:writeProtection w:recommended="1"/></w:settings>',
      ),
    });
    const { risicos } = controleerPakket(pakket, "docx");
    expect(risicos).toEqual(["beveiliging"]);
    const rapport = openRapport({
      soort: "docx",
      risicos,
      route: "engine",
      bronformaat: "docx",
    })!;
    expect(rapport.regels[0].gevolg).toContain("geen versleuteling");
  });
});

describe("Openroute", () => {
  const niet = async () => {
    throw new Error("geen runtime");
  };
  it("opent het eigen formaat rechtstreeks met rapport", async () => {
    const bytes = zipSync({
      "word/document.xml": strToU8("<document/>"),
      "word/embeddings/oleObject1.bin": new Uint8Array([1]),
    });
    const resultaat = (await bereidOpenen("Brief.docx", bytes, {
      converteer: niet,
    }))!;
    expect(resultaat.gewijzigd).toBe(false);
    expect(resultaat.bytes).toBe(bytes);
    expect(resultaat.rapport!.regels[0].onderdeel).toBe("Ingebedde objecten");
  });
  it("meldt onbekende XML ook bij enkele quotes en behoudt het bronpakket", async () => {
    const bytes = zipSync({
      "word/document.xml": strToU8(
        `<w:document xmlns:w='http://schemas.openxmlformats.org/wordprocessingml/2006/main' xmlns:ext = 'urn:openaec:onbekend'><w:body/></w:document>`,
      ),
      "word/_rels/document.xml.rels": strToU8(
        `<Relationships xmlns='http://schemas.openxmlformats.org/package/2006/relationships'><Relationship Id='r1' Type = 'urn:openaec:onbekend' Target='onbekend.xml'/></Relationships>`,
      ),
      "word/onbekend.xml": strToU8("<voorbeeld/>"),
    });
    const voor = bytes.slice();
    const resultaat = (await bereidOpenen("Brief.docx", bytes, {
      converteer: niet,
    }))!;
    expect(resultaat.bytes).toBe(bytes);
    expect(bytes).toEqual(voor);
    expect(resultaat.rapport!.regels.map((r) => r.onderdeel)).toEqual([
      "Onbekende extensie-elementen",
      "Onbekende pakketonderdelen",
    ]);
    const opslaan = opslagRapport({
      soort: "docx",
      formaat: formaat("docx", "odt"),
      route: "runtime",
      risicos: controleerPakket(bytes, "docx").risicos,
    })!;
    expect(opslaan.regels[0].onderdeel).toContain(
      "Onbekende extensie-elementen",
    );
    expect(opslaan.regels[0].gevolg).toContain("verloren");
  });
  it("zet andere formaten om via de runtime en stelt het bronformaat voor", async () => {
    const omgezet = zipSync({ "word/document.xml": strToU8("<document/>") });
    const resultaat = (await bereidOpenen(
      "Oud.doc",
      new Uint8Array([0xd0, 0xcf]),
      {
        converteer: async () => omgezet,
      },
    ))!;
    expect(resultaat.naam).toBe("Oud.docx");
    expect(resultaat.gewijzigd).toBe(true);
    // Standaardvoorstel voor oude binaire formaten is het eigen formaat (#34–#36).
    expect(resultaat.exportFormaat).toBeUndefined();
    expect(resultaat.rapport!.regels[0].onderdeel).toBe("Omzetting");
  });
});

describe("Oude binaire formaten en datumsysteem 1904 (#34–#36)", () => {
  const omgezet = (bestand: string) =>
    zipSync({
      [bestand]: strToU8(
        bestand === "xl/workbook.xml"
          ? '<workbook><workbookPr date1904="1"/></workbook>'
          : "<x/>",
      ),
    });
  it("houdt ODF als voorstel en waarschuwt bij opslaan als DOC, XLS of PPT", async () => {
    const odt = (await bereidOpenen("Brief.odt", new Uint8Array([1]), {
      converteer: async () => omgezet("word/document.xml"),
    }))!;
    expect(odt.exportFormaat).toBe("odt");
    for (const [soort, ext] of [
      ["docx", "doc"],
      ["xlsx", "xls"],
      ["pptx", "ppt"],
    ] as const) {
      const rapport = opslagRapport({
        soort,
        formaat: formaat(soort, ext),
        route: "runtime",
        risicos: [],
      })!;
      expect(rapport.regels.map((r) => r.onderdeel)).toContain(
        "Ouder binair formaat",
      );
    }
  });
  it("meldt het datumsysteem 1904 na omzetten van XLS", async () => {
    const xls = (await bereidOpenen("Mac.xls", new Uint8Array([1]), {
      converteer: async () => omgezet("xl/workbook.xml"),
    }))!;
    expect(xls.exportFormaat).toBeUndefined();
    expect(xls.rapport!.regels.map((r) => r.onderdeel)).toContain(
      "Datumsysteem 1904",
    );
    expect(controleerPakket(omgezet("xl/workbook.xml"), "xlsx").datum1904).toBe(
      true,
    );
  });
});


describe("Bekend verlies bij OpenDocument", () => {
  const manifest = "urn:oasis:names:tc:opendocument:xmlns:manifest:1.0";
  const grafiek = `<m:manifest xmlns:m="${manifest}"><m:file-entry m:full-path="Object 1/" m:media-type="application/vnd.oasis.opendocument.chart"/></m:manifest>`;
  const style = "urn:oasis:names:tc:opendocument:xmlns:style:1.0";
  const draw = "urn:oasis:names:tc:opendocument:xmlns:drawing:1.0";
  const modellen = (inhoud: string) => `<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:s="${style}" xmlns:d="${draw}">${inhoud}</office:document-styles>`;

  it.each([
    ["ods", "xlsx", "META-INF/manifest.xml", grafiek, "xl/workbook.xml", "grafieken"],
    ["odp", "pptx", "styles.xml", modellen('<s:master-page s:name="Studio"/><s:master-page s:name="Research"/>'), "ppt/presentation.xml", "diamodellen"],
    ["odp", "pptx", "styles.xml", modellen('<s:master-page s:name="Studio"><d:frame/></s:master-page>'), "ppt/presentation.xml", "diamodellen"],
    ["odp", "pptx", "styles.xml", modellen('<s:style s:name="Achtergrond" s:family="drawing-page"><s:drawing-page-properties d:fill="solid" d:fill-color="#245a9a"/></s:style><s:master-page s:name="Studio" d:style-name="Achtergrond"/>'), "ppt/presentation.xml", "diamodellen"],
    ["odp", "pptx", "styles.xml", modellen('<s:presentation-page-layout s:name="Title"><s:placeholder/></s:presentation-page-layout>'), "ppt/presentation.xml", "diamodellen"],
  ] as const)("opent %s bij bekend verlies als losstaande %s-kopie", async (ext, soort, pad, invoer, hoofd, verlies) => {
    const resultaat = (await bereidOpenen(`Bron.${ext}`, zipSync({ [pad]: strToU8(invoer) }), {
      converteer: async () => zipSync({ [hoofd]: strToU8("<root/>") }),
    }))!;
    expect(resultaat.exportFormaat).toBe(soort);
    expect(resultaat.rapport?.regels).toContainEqual(expect.objectContaining({ id: `native-odf-${verlies}` }));
    const toestand = tabbladReducer(beginToestand, {
      ...resultaat,
      type: "openDocument",
      werkbestand: { token: "bron", naam: `Bron.${ext}` },
    });
    const tab = toestand.tabbladen[0];
    expect(tab.type).toBe("document");
    if (tab.type !== "document") throw new Error("Documenttabblad verwacht");
    expect(opslagplan({ ...tab, heeftKeuze: false })).toEqual({ route: "opslaanAls" });
  });

  it("behoudt de gewone ODP-opslagroute voor een enkel leeg diamodel", async () => {
    const resultaat = await bereidOpenen("Bron.odp", zipSync({
      "styles.xml": strToU8(modellen('<s:master-page s:name="Default"/>')),
    }), {
      converteer: async () => zipSync({ "ppt/presentation.xml": strToU8("<root/>") }),
    });
    expect(resultaat?.alsNieuw).toBeUndefined();
    expect(resultaat?.exportFormaat).toBe("odp");
    expect(resultaat?.rapport?.regels.some((r) => r.id === "native-odf-diamodellen")).toBe(false);
  });

  it("benoemt de niet-geëxporteerde onderdelen in Opslaan als", () => {
    const xlsx = zipSync({
      "xl/workbook.xml": strToU8("<workbook/>"),
      "xl/charts/chart1.xml": strToU8("<chart/>"),
      "xl/pivotTables/pivotTable1.xml": strToU8("<pivotTableDefinition/>"),
    });
    const pptx = zipSync({
      "ppt/presentation.xml": strToU8("<presentation/>"),
      "ppt/slideMasters/slideMaster1.xml": strToU8("<master/>"),
    });
    expect(verliesrapport(xlsx, "xlsx", formaat("xlsx", "ods"), "native-odf")?.regels.map((r) => r.id))
      .toEqual([undefined, "native-odf-draaitabellen", "native-odf-grafieken"]);
    expect(verliesrapport(pptx, "pptx", formaat("pptx", "odp"), "native-odf")?.regels.map((r) => r.id))
      .toEqual([undefined, "native-odf-diamodellen"]);
    expect(verliesrapport(pptx, "pptx", formaat("pptx", "pptx"), "engine")).toBeNull();
  });
});
