/**
 * De openroute: bepaalt per bestand hoe het in een editor terechtkomt
 * (rechtstreeks, eigen omzetting of kantoorruntime) en welk rapport erbij
 * hoort. De UI geeft alleen de vragen (wachtwoord, CSV-instellingen) mee.
 */
import i18next from "../i18n/config";
import { formatGetal } from "../i18n/opmaak";
import type { Soort } from "../editors";
import {
  bestandssoort,
  bestandstypen,
  kiesRoute,
  isNativeOdf,
  uitvoerformaat,
} from "../formaten";
import { LIEVER_RUNTIME, TEKSTFORMATEN, zetTekstOm } from "./tekstimport";
import { zetEpubOm } from "./epubbestand";
import {
  csvNaarXlsx,
  herkenInstellingen,
  scheidingsnaam,
  type CsvInstellingen,
} from "./csvimport";
import type { Rapportregel } from "./rapport";
import {
  controleerPakket,
  InhoudsbesturingTeDiep,
  MAX_ONDERDEEL_MIB,
  MAX_SDT_DIEPTE,
  WerkmapOnderdeelTeGroot,
} from "../pakketcontrole";
import { MACRO_ID, macronaam, openRapport, type Rapport } from "./rapport";
import { MACRO_INVOER, MACROFORMAAT, scheidMacros } from "./macros";
import type { Bronkenmerken } from "./bron";
import { isSjabloon, OOXML_SJABLONEN, sjabloonNaarDocument } from "./sjabloon";
import { openIfcx } from "../ifcx/dossier";
import { bronMacros } from "./bronmacros";
import { conversieZonderInhoud } from "./conversieinhoud";
import { inspecteerOdfBron } from "./odfverlies";
import { presentatieVariant } from "../presentatie/bestandsvariant";
import {
  VerkeerdWachtwoord,
  herkenVersleuteling,
  ontsleutel,
  versleutelingsMelding,
} from "./versleuteling";
import { herkenOdfVersleuteling, ontsleutelOdf } from "./odfVersleuteling";
import {
  WEIGER_BESTAND,
  WEIGER_BLADEN,
  beoordeelWerkmap,
  inMb,
  schatCellen,
  werkbladBytes,
} from "./werkmapgrootte";

export interface Openhulp {
  /** Omzetting via de kantoorruntime (desktop); gooit een fout zonder runtime. */
  converteer: (
    bytes: Uint8Array,
    van: string,
    naar: string,
    soort: Soort,
  ) => Promise<Uint8Array>;
  /** Is de kantoorruntime beschikbaar? Standaard: nee. */
  runtimeBeschikbaar?: () => Promise<boolean>;
  /** Importvenster voor CSV/TSV; null = geannuleerd. Zonder: herkende instellingen. */
  vraagCsv?: (
    naam: string,
    bytes: Uint8Array,
    ext: string,
  ) => Promise<CsvInstellingen | null>;
  /** Wachtwoordvenster; null = geannuleerd. `fout` na een onjuist wachtwoord. */
  vraagWachtwoord?: (naam: string, fout?: string) => Promise<string | null>;
  /**
   * Zeer grote werkmap: toch openen? `cellen` is 0 als het aantal onbekend
   * is. Zonder deze vraag opent de route tot aan de bovengrens.
   */
  vraagGroot?: (naam: string, mb: number, cellen: number) => Promise<boolean>;
}

export interface Openresultaat {
  /** Sjabloon of conversie met bekend verlies: open als losstaande kopie. */
  alsNieuw?: boolean;
  soort: Soort;
  /** Naam van het tabblad, met de extensie van het formaat in de editor. */
  naam: string;
  bytes: Uint8Array;
  /** Een kopie die nog niet in het eigen formaat bewaard is. */
  gewijzigd: boolean;
  rapport: Rapport | null;
  /** Voorstel voor Ctrl+S als dat afwijkt van het eigen formaat. */
  exportFormaat?: string;
  /** PPS/PPSX: bied na laden de keuze om meteen een voorstelling te starten. */
  voorstelling?: boolean;
  /** Kenmerken van het origineel (versleuteling, macro’s). */
  bron?: Bronkenmerken;
}

export function extensieVan(naam: string) {
  return naam.split(".").pop()?.toLowerCase() ?? "";
}

function metExtensie(naam: string, ext: string) {
  return naam.replace(/\.[^.]+$/, "") + "." + ext;
}

/** Bereidt het openen voor; null betekent dat de gebruiker heeft geannuleerd. */
export async function bereidOpenen(
  naam: string,
  bytes: Uint8Array,
  hulp: Openhulp,
): Promise<Openresultaat | null> {
  let resultaat: Openresultaat | null;
  try {
    resultaat = await bereidBestandOpenen(naam, bytes, hulp);
  } catch (fout) {
    if (fout instanceof WerkmapOnderdeelTeGroot) {
      const sleutel = fout.bladbestand
        ? "import:largeWorkbook.sheetPartTooLarge"
        : "import:largeWorkbook.partTooLarge";
      throw new Error(i18next.t(sleutel, {
        part: fout.bladbestand ?? formatGetal(fout.nummer),
        size: formatGetal(fout.bytes),
        limit: formatGetal(MAX_ONDERDEEL_MIB),
      }), { cause: fout });
    }
    if (fout instanceof InhoudsbesturingTeDiep)
      throw new Error(i18next.t("import:errors.nestedContentControls", { limit: MAX_SDT_DIEPTE }), { cause: fout });
    throw fout;
  }
  if (!resultaat || !isSjabloon(naam)) return resultaat;
  return {
    ...resultaat,
    alsNieuw: true,
    gewijzigd: true,
    exportFormaat: resultaat.bron?.macro
      ? MACROFORMAAT[resultaat.soort]
      : resultaat.soort,
  };
}

async function bereidBestandOpenen(
  naam: string,
  bytes: Uint8Array,
  hulp: Openhulp,
): Promise<Openresultaat | null> {
  if (extensieVan(naam) === "ifcx") {
    const document = await openIfcx(bytes);
    // De gewone route bewaakt ook pakketgeldigheid, macro's en wachtwoorden.
    const resultaat = await bereidOpenen(document.naam, document.bytes, hulp);
    if (!resultaat) return null;
    if (resultaat.soort !== document.soort)
      throw new Error(i18next.t("import:ifcx.documents"));
    let rapport = resultaat.rapport;
    if (document.afwijkendeKopversie !== undefined) {
      const gevolg = i18next.t("import:ifcx.schemaVersionMismatch", { header: document.afwijkendeKopversie });
      rapport = {
        moment: "openen",
        kop: rapport ? `${rapport.kop} ${gevolg}` : gevolg,
        regels: [...(rapport?.regels ?? []), { onderdeel: i18next.t("import:ifcx.schemaVersion"), gevolg }],
      };
    }
    return {
      ...resultaat,
      rapport,
      naam,
      gewijzigd: resultaat.gewijzigd,
      exportFormaat: "ifcx",
      bron: { ...resultaat.bron, ifcx: document.bron },
    };
  }
  const versleuteling = herkenVersleuteling(bytes);
  // ODF-pakketten (odt, ods, odp) beschrijven hun versleuteling in het manifest.
  const odf = versleuteling ? null : herkenOdfVersleuteling(bytes);
  if (!versleuteling && !odf) return bereidOnversleuteld(naam, bytes, hulp, []);
  if (
    versleuteling &&
    versleuteling.soort !== "agile" &&
    versleuteling.soort !== "standard"
  )
    throw new Error(versleutelingsMelding(versleuteling));
  const schema = odf ? "odf" : (versleuteling!.soort as "agile" | "standard");
  if (!hulp.vraagWachtwoord)
    throw new Error(i18next.t("import:errors.encrypted"));
  let fout: string | undefined;
  let ontsleuteld: Uint8Array;
  for (;;) {
    const wachtwoord = await hulp.vraagWachtwoord(naam, fout);
    if (wachtwoord === null) return null;
    try {
      ontsleuteld = odf
        ? await ontsleutelOdf(odf, wachtwoord)
        : await ontsleutel(versleuteling!, wachtwoord);
      break;
    } catch (e) {
      if (!(e instanceof VerkeerdWachtwoord)) throw e;
      fout = i18next.t("import:password.wrong");
    }
  }
  const resultaat = await bereidOnversleuteld(naam, ontsleuteld, hulp, [
    {
      onderdeel: i18next.t("import:report.parts.passwordProtection"),
      info: true,
      gevolg: i18next.t("import:sources.decrypted", {
        method:
          schema === "odf"
            ? "ODF AES"
            : schema === "agile"
              ? "ECMA-376 Agile"
              : "ECMA-376 Standard",
      }),
    },
  ]);
  if (resultaat)
    resultaat.bron = { ...resultaat.bron, versleuteling: schema };
  return resultaat;
}

async function bereidOnversleuteld(
  naam: string,
  bytes: Uint8Array,
  hulp: Openhulp,
  bronregels: Rapportregel[],
): Promise<Openresultaat | null> {
  // Wordt aangevuld (bijv. datumsysteem 1904); de parameter zelf blijft ongewijzigd.
  bronregels = [...bronregels];
  const ext = extensieVan(naam);
  const soort = bestandssoort(ext);
  if (!soort) throw new Error(i18next.t("import:errors.unsupportedFormat"));

  // Zeer grote werkmappen: eerst vragen, boven de bovengrens niet openen.
  if (soort === "xlsx") {
    const { besluit, reden, cellen } = beoordeelWerkmap(
      bytes.byteLength,
      werkbladBytes(bytes),
    );
    const mb = inMb(bytes.byteLength);
    if (besluit === "weiger")
      throw new Error(
        reden === "bladen"
          ? i18next.t("import:largeWorkbook.tooLargeCells", {
              cells: formatGetal(cellen),
              max: formatGetal(schatCellen(WEIGER_BLADEN)),
            })
          : i18next.t("import:largeWorkbook.tooLarge", {
              size: formatGetal(mb),
              max: formatGetal(inMb(WEIGER_BESTAND)),
            }),
      );
    if (
      besluit === "vraag" &&
      hulp.vraagGroot &&
      !(await hulp.vraagGroot(naam, mb, cellen))
    )
      return null;
  }

  if (ext === soort || (OOXML_SJABLONEN.has(ext) && ext !== "potx")) {
    const controle = controleerPakket(bytes, soort);
    if (controle.datum1904) bronregels = [...bronregels, datum1904()];
    if (!controle.strict)
      return {
        soort,
        naam: OOXML_SJABLONEN.has(ext) ? metExtensie(naam, soort) : naam,
        bytes: OOXML_SJABLONEN.has(ext)
          ? sjabloonNaarDocument(bytes, soort)
          : bytes,
        gewijzigd: false,
        rapport: openRapport({
          soort,
          risicos: controle.risicos,
          macros: controle.macros,
          route: "engine",
          bronformaat: ext,
          extra: bronregels,
        }),
      };
  }

  // Macrobestanden: VBA-project apart houden, het document in de editor.
  if (MACRO_INVOER.has(ext)) {
    controleerPakket(bytes, soort);
    const { bytes: zonder, macros } = await scheidMacros(bytes, soort, ext);
    const controle = controleerPakket(zonder, soort);
    if (!controle.strict) {
      const doel = MACROFORMAAT[soort];
      const aantal = macros.modules.length;
      const modules = aantal
        ? i18next.t("import:sources.moduleList", {
            count: aantal,
            names:
              macros.modules.slice(0, 8).join(", ") + (aantal > 8 ? ", …" : ""),
          })
        : "";
      const regels: Rapportregel[] = macros.heeftVba
        ? [
            {
              id: MACRO_ID,
              onderdeel: macronaam(),
              gevolg: [
                modules
                  ? i18next.t("import:sources.vbaKeptWithModules", {
                      modules,
                      format: doel,
                    })
                  : i18next.t("import:sources.vbaKept", { format: doel }),
                ...(macros.ondertekend
                  ? [i18next.t("import:sources.vbaSigned")]
                  : []),
                i18next.t("import:sources.vbaRemovedOnSave", { format: soort }),
              ].join(" "),
            },
          ]
        : [
            {
              onderdeel: i18next.t("import:report.parts.macroFormat"),
              gevolg: i18next.t("import:sources.noVbaProject", {
                ext,
                format: doel,
              }),
              info: true,
            },
          ];
      return {
        soort,
        naam: ext === doel ? naam : metExtensie(naam, doel),
        bytes: zonder,
        gewijzigd: ext !== doel,
        rapport: openRapport({
          soort,
          risicos: controle.risicos,
          route: "engine",
          bronformaat: ext,
          extra: [...bronregels, ...regels],
        }),
        exportFormaat: doel,
        bron: { macro: macros },
      };
    }
  }

  // PPSX/POTX zijn OOXML-varianten, geen conversies: behoud alle diaonderdelen.
  if (soort === "pptx" && (ext === "ppsx" || ext === "potx")) {
    const controle = controleerPakket(bytes, soort);
    const schoon = controle.macros ? await scheidMacros(bytes, soort, ext) : null;
    const direct = presentatieVariant(schoon?.bytes ?? bytes, "pptx");
    return {
      soort,
      naam: metExtensie(naam, soort),
      bytes: direct,
      gewijzigd: true,
      rapport: openRapport({
        soort,
        risicos: controle.risicos,
        macros: controle.macros,
        route: "engine",
        bronformaat: ext,
        extra: bronregels,
      }),
      exportFormaat: ext === "ppsx" ? "ppsx" : undefined,
      ...(ext === "ppsx" && { voorstelling: true }),
      ...(schoon && { bron: { macro: schoon.macros } }),
    };
  }

  if (isNativeOdf(ext)) return viaConversie();

  const runtime =
    (await hulp.runtimeBeschikbaar?.().catch(() => false)) ?? false;
  /** Voorstel voor Ctrl+S: het bronformaat als de app dat nu kan maken. */
  const voorstel = (doel: string) => {
    const formaat = uitvoerformaat(soort, doel);
    return formaat && kiesRoute(formaat, runtime) ? doel : undefined;
  };

  // Eenvoudige tekstformaten zet de app zelf om; RTF en HTML liever via de
  // runtime als die er is, met de eigen lezer als terugval.
  if (soort === "docx" && (TEKSTFORMATEN.has(ext) || ext === "epub")) {
    let fout: unknown = null;
    if (runtime && LIEVER_RUNTIME.has(ext)) {
      try {
        return await viaConversie();
      } catch (e) {
        fout = e;
      }
    }
    const { bytes: docx, regels } =
      ext === "epub" ? zetEpubOm(bytes) : zetTekstOm(ext, bytes);
    if (fout)
      regels.unshift({
        onderdeel: i18next.t("import:report.parts.officeRuntime"),
        gevolg: i18next.t("import:sources.runtimeFailed", {
          error: String(fout),
        }),
      });
    return {
      soort,
      naam: metExtensie(naam, soort),
      bytes: docx,
      gewijzigd: true,
      rapport: openRapport({
        soort,
        risicos: [],
        route: "import",
        bronformaat: ext,
        extra: [...bronregels, ...regels],
      }),
      exportFormaat:
        ext === "epub"
          ? undefined
          : voorstel(ext === "markdown" ? "md" : ext === "htm" ? "html" : ext),
    };
  }

  // CSV en TSV: altijd zelf, met het importvenster.
  if (soort === "xlsx" && (ext === "csv" || ext === "tsv" || ext === "tab")) {
    const instellingen = hulp.vraagCsv
      ? await hulp.vraagCsv(naam, bytes, ext)
      : herkenInstellingen(bytes, ext);
    if (!instellingen) return null;
    const bladnaam = naam.replace(/\.[^.]+$/, "");
    const resultaat = csvNaarXlsx(bytes, instellingen, bladnaam);
    const regels: Rapportregel[] = [
      {
        onderdeel: i18next.t("import:report.parts.import"),
        gevolg: i18next.t("import:sources.csvImported", {
          rows: i18next.t("import:sources.csvRows", {
            count: resultaat.rijen,
            rows: formatGetal(resultaat.rijen),
          }),
          columns: i18next.t("import:sources.csvColumns", {
            count: resultaat.kolommen,
            columns: formatGetal(resultaat.kolommen),
          }),
          separator: scheidingsnaam(resultaat.scheidingsteken),
          encoding: resultaat.codering,
        }),
        info: true,
      },
    ];
    if (resultaat.formuleachtig)
      regels.push({
        onderdeel: i18next.t("import:report.parts.formulaLikeText"),
        gevolg: i18next.t("import:sources.formulaLike", {
          count: resultaat.formuleachtig,
          cells: formatGetal(resultaat.formuleachtig),
        }),
      });
    if (resultaat.afgekapt)
      regels.push({
        onderdeel: i18next.t("import:report.parts.truncated"),
        gevolg: i18next.t("import:sources.truncated"),
      });
    return {
      soort,
      naam: metExtensie(naam, soort),
      bytes: resultaat.xlsx,
      gewijzigd: true,
      rapport: openRapport({
        soort,
        risicos: [],
        route: "import",
        bronformaat: ext,
        extra: [...bronregels, ...regels],
      }),
      exportFormaat: voorstel(ext === "tab" ? "tsv" : ext),
    };
  }

  return viaConversie();

  // Overige formaten (en Strict-XLSX) via de kantoorruntime.
  async function viaConversie(): Promise<Openresultaat> {
    if (!soort) throw new Error(i18next.t("import:errors.unknownModule"));
    let risicos: ReturnType<typeof controleerPakket>["risicos"] = [];
    let macros = false;
    try {
      const controle = controleerPakket(bytes, soort);
      risicos = controle.risicos;
      macros = controle.macros;
    } catch {
      // Geen OOXML-pakket: niets te meten vóór de omzetting.
    }
    const bronproject = bronMacros(bytes, ext);
    if (bronproject === "vba") macros = true;
    if (bronproject === "scripts")
      bronregels = [
        ...bronregels,
        {
          id: MACRO_ID,
          onderdeel: i18next.t("import:report.parts.macroFormat"),
          gevolg: i18next.t("import:report.open.macrosNotCopied"),
        },
      ];
    let omgezet: Uint8Array;
    let controle: ReturnType<typeof controleerPakket>;
    try {
      omgezet = await hulp.converteer(bytes, ext, soort, soort);
      if (ext === "wq2" && soort === "xlsx") {
        const { herstelWq2Zoekkolom } = await import("./wq2");
        omgezet = herstelWq2Zoekkolom(bytes, omgezet);
      }
      if (ext === "uop" && soort === "pptx") {
        const { herstelUopVullingen } = await import("../presentatie/uop");
        omgezet = herstelUopVullingen(bytes, omgezet);
      }
      controle = controleerPakket(omgezet, soort);
    } catch (oorzaak) {
      // Een catalogusvermelding is geen garantie voor iedere bestandsvariant.
      // Bewaar de concrete fout én geef een bruikbare route vanuit de bronapp.
      const reden = oorzaak instanceof Error ? oorzaak.message : String(oorzaak);
      throw new Error(
        i18next.t("import:errors.conversionVariant", {
          ext: ext.toUpperCase(),
          reason: reden,
          alternative: i18next.t(`import:errors.conversionAlternative.${soort}`),
        }),
        { cause: oorzaak },
      );
    }
    if (controle.datum1904)
      bronregels = [...bronregels, datum1904()];
    if (conversieZonderInhoud(omgezet, soort))
      bronregels = [
        ...bronregels,
        {
          id: "empty-conversion",
          onderdeel: i18next.t("import:errors.emptyConversionTitle"),
          gevolg: i18next.t("import:errors.emptyConversion", {
            ext: ext.toUpperCase(),
            alternative: i18next.t(`import:errors.conversionAlternative.${soort}`),
          }),
        },
      ];
    const odfInspectie = inspecteerOdfBron(bytes, ext);
    const odfVerlies = odfInspectie.status === "volledig" ? odfInspectie.verlies : [];
    const zelfstandigeKopie = odfInspectie.status === "onbekend" || odfVerlies.length > 0;
    if (odfInspectie.status === "onbekend")
      bronregels = [...bronregels, {
        id: "native-odf-inspection-incomplete",
        onderdeel: i18next.t("import:report.parts.conversion"),
        gevolg: i18next.t("import:report.open.odfInspectionIncomplete"),
      }];
    return {
      soort,
      ...(zelfstandigeKopie && { alsNieuw: true }),
      naam: metExtensie(naam, soort),
      bytes: omgezet,
      gewijzigd: true,
      rapport: openRapport({
        soort,
        risicos,
        macros,
        route: isNativeOdf(ext) ? "native-odf" : "conversie",
        bronformaat: ext,
        odfVerlies,
        odfGrafiekenOmgezet: ext === "ods" && controle.risicos.includes("grafieken"),
        extra: bronregels,
      }),
      // Oude binaire formaten (DOC, XLS, PPT, …): standaardvoorstel is het
      // eigen formaat; opslaan als het oude formaat kan, met een waarschuwing.
      exportFormaat:
        zelfstandigeKopie
          ? soort
          : Object.hasOwn(bestandstypen[soort].uitvoer, ext) && !OUD_BINAIR.has(ext)
            ? ext
            : undefined,
      ...(soort === "pptx" && ext === "pps" && { voorstelling: true }),
    };
  }
}

/** Binaire Office 97–2003-formaten (en hun sjablonen en diavoorstellingen). */
export const OUD_BINAIR = new Set([
  "doc",
  "dot",
  "xls",
  "xlt",
  "xlsb",
  "ppt",
  "pps",
  "pot",
]);

/** Regel over het datumsysteem 1904, in de interfacetaal van dit moment. */
const datum1904 = (): Rapportregel => ({
  onderdeel: i18next.t("import:report.parts.dateSystem1904"),
  gevolg: i18next.t("import:sources.dateSystem1904"),
  info: true,
});
