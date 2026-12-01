import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DocxEditor, type DocxEditorRef } from "@betteroffice/docx-react";
import { configureDefaultFonts } from "@betteroffice/docx/layout";
import { XlsxEditor, type XlsxEditorApi } from "@betteroffice/xlsx-react";
import { PptxEditor, type PptxEditorApi } from "@betteroffice/pptx-react";
import type { PptxFontFace } from "@betteroffice/pptx";
import "@betteroffice/docx-react/styles.css";
import { useTranslation } from "react-i18next";
import i18next from "./i18n/config";
import {
  TekstRibbon,
  RekenbladRibbon,
  PresentatieRibbon,
} from "./editor-ribbons";
import { RibbonFout } from "./Ribbon";
import { useEngineVertaling } from "./i18n/engine";
import { RekenbladKoppen } from "./RekenbladKoppen";
import {
  EditorApi,
  EditorZichtbaar,
  registreerWijziging,
} from "./lint/editorApi";
import { metBeginregio } from "./rekenblad/werkmapregio";
import { intlLocale } from "./i18n/config";
import { useHerladen } from "./grafieken/ui/herladen";
import { laadFiltersUitBestand, maakRekenbladLaag } from "./lint/rekenblad-laag";
import { werkboekBytes } from "./lint/rekenblad-filter";
import { legHerstelEigenschappenVast, werkEigenschappenBij } from "./tekst/info/opslaan";
import { maakInterneOpslag } from "./tekst/gedeeld/interneOpslag";
import type { Serialiseerder } from "./opslag";
import { koppelEditor } from "./export/editorKoppeling";
import { lettertypeModule } from "./lettertypen/provider";
import { laadSysteemLettertypen } from "./lettertypen/systeem";
import { lettertypeBasis } from "./lettertypen/catalogus";
import { DocumentLettertypen } from "./lettertypen/context";
import { tekstSelectiePlugin } from "./lettertypen/koppeling";
import { installeerFontCitering } from "./lettertypen/canvasFont";
import { useTekstSpelling } from "./spelling/tekst/useTekstSpelling";
import { maakStatusLeesPlugin } from "./tekst/info/statusLeesPlugin";
import { TEKST_PLUGINS } from "./tekst/gedeeld/markering";
import { auteur } from "./tekst/gedeeld/engine";
import { useOfficeThema } from "./stijl/ThemaKnop";
import { leesPaginaUitPakket } from "./tekst/randen/pagina";
import "./tekst/papier.css";
import { wijzigPaginaLive } from "./tekst/pagina/ui/liveSecties";
import { maakPaginaVolger } from "./tekst/pagina/ui/paginaVolgen";
import { donkerePapierkleur, installeerPapierWeergave } from "./tekst/papierWeergave";
import { RustPlakLaag } from "./tekst/bewerken/RustPlakLaag";
import { meldWriterEngineFout } from "./tekst/engineFouten";
import type { SectionProperties } from "@betteroffice/docx/types/document";
import { herstelLijstvervolg } from "./tekst/lijst/vervolg";

const PRESENTATIE_PLUGINS = [tekstSelectiePlugin];
import { usePresentatieStatus, useRekenbladStatus } from "./status/useEditorStatus";
// Meegeleverde en extra lettertypen, aangevuld met die van deze computer (#22).
// Relatief aan de app, zodat een build onder een submap ze ook vindt (#109).
configureDefaultFonts({
  fonts: lettertypeModule,
  baseUrl: lettertypeBasis(),
});
void laadSysteemLettertypen();
// "Source Serif 4" e.d. alleen geldig tussen aanhalingstekens op het canvas.
installeerFontCitering();
installeerPapierWeergave();
export type Soort = "docx" | "xlsx" | "pptx";
export interface EditorProps {
  soort: Soort;
  bytes: Uint8Array;
  naam: string;
  gewijzigd: () => void;
  fout: (f: Error) => void;
  /** Melding rechtsonder met een eigen toon; zonder valt het terug op `fout`. */
  melding?: (tekst: string, toon: "info" | "waarschuwing") => void;
  registreer: (opslaan: Serialiseerder | null) => void;
  opslaan: () => void;
  bestandsmenu: () => void;
  inactief: boolean;
  /** Onwaar als dit document in een verborgen tabblad staat. */
  zichtbaar?: boolean;
  /** Actuele documentzoom voor de statusbalk; null zolang onbekend. */
  zoom: (zoom: number | null) => void;
}
export default function OfficeEditor(props: EditorProps) {
  // Engine-teksten in de interfacetaal; wisselt live mee zonder het document te herladen.
  const engineTaal = useEngineVertaling();
  const { thema } = useOfficeThema();
  const [lichtPapier, setLichtPapier] = useState(false);
  const donkerPapier = thema === "forge" && !lichtPapier;
  const { t } = useTranslation("shell");
  const docx = useRef<DocxEditorRef>(null);
  const [paginaVolger] = useState(() => maakPaginaVolger(() => docx.current));
  useEffect(() => () => paginaVolger.stop(), [paginaVolger]);
  const [interneOpslag] = useState(maakInterneOpslag);
  const stopLijstvervolg = useRef<(() => void) | null>(null);
  useEffect(() => () => stopLijstvervolg.current?.(), []);
  const exporteren = useRef(false);
  const [fontFaces, setFontFaces] = useState<PptxFontFace[]>([]);
  const [documentLettertypen, setDocumentLettertypen] = useState<readonly string[]>([]);
  const [liniaal, setLiniaal] = useState(true);
  const [navigatie, setNavigatie] = useState(false);
  const [documentGereed, setDocumentGereed] = useState(false);
  const rekenbladHost = useRef<HTMLDivElement>(null);
  const [rekenbladApi, setRekenbladApi] = useState<XlsxEditorApi | null>(null);
  const [diaBreedte, setDiaBreedte] = useState<number>();
  const [presentatieApi, setPresentatieApi] = useState<PptxEditorApi | null>(
    null,
  );
  const stopDiaWijzigingen = useRef<(() => void) | null>(null);
  useEffect(() => () => stopDiaWijzigingen.current?.(), []);
  const recent = useRef(props);
  recent.current = props;
  const writerFout = useCallback((fout: Error) => {
    meldWriterEngineFout(fout, recent.current.fout);
  }, []);
  // Ook het venster ‘Aangepaste marges’ gebruikt de bestaande documentsessie.
  const paginaToepassen = useCallback((p: SectionProperties) => {
    const geometrie = new Set(["pageWidth", "pageHeight", "orientation", "marginTop", "marginBottom", "marginLeft", "marginRight"]);
    // Andere toekomstige venstervelden blijven bij de engine in behandeling.
    if (Object.keys(p).some((k) => !geometrie.has(k))) return false;
    const ref = docx.current;
    if (!ref) return false;
    void wijzigPaginaLive(ref, {
      ...(p.pageWidth !== undefined && p.pageHeight !== undefined ? { formaat: { breedte: p.pageWidth, hoogte: p.pageHeight } } : {}),
      ...(p.orientation ? { afdrukstand: p.orientation === "landscape" ? "liggend" : "staand" } as const : {}),
      marges: { boven: p.marginTop, onder: p.marginBottom, links: p.marginLeft, rechts: p.marginRight },
    }).then(() => ref.focus()).catch((e) => recent.current.fout(e instanceof Error ? e : new Error(String(e))));
    return true;
  }, []);
  const meldEditor = (tekst: string, toon: "info" | "waarschuwing") =>
    recent.current.melding
      ? recent.current.melding(tekst, toon)
      : recent.current.fout(new Error(tekst));
  // Grafieken bewerken het pakket zelf en laden de editor daarna opnieuw.
  const herladen = useHerladen({
    bytes: props.bytes,
    gewijzigd: () => recent.current.gewijzigd(),
    // De oude engine-handles worden bij het hermounten opgeruimd; niemand mag ze dan nog lezen.
    voorVervangen: () => {
      stopLijstvervolg.current?.();
      stopLijstvervolg.current = null;
      setDocumentGereed(false);
      setRekenbladApi(null);
      setPresentatieApi(null);
    },
    serialiseer: async () => {
      if (props.soort === "xlsx") {
        if (!rekenbladApi) throw new Error(i18next.t("shell:errors.spreadsheetNotReady"));
        await rekenbladApi.version();
        return werkboekBytes(rekenbladApi);
      }
      if (props.soort === "pptx") {
        if (!presentatieApi)
          throw new Error(i18next.t("shell:errors.presentationNotReady"));
        await presentatieApi.flushPendingInput();
        return presentatieApi.save();
      }
      const ref = docx.current;
      if (!ref?.getDocument())
        throw new Error(i18next.t("shell:errors.documentNotReady"));
      return interneOpslag.voerUit(async () => {
        exporteren.current = true;
        try {
          await ref.flushPendingInput();
          const bytes = await ref.save();
          if (!bytes) throw new Error(i18next.t("shell:errors.documentSaveFailed"));
          // Wachtende eigenschappen uit Bestand › Info gaan mee door het herladen.
          return await werkEigenschappenBij(herladenRecent.current.api, ref, new Uint8Array(bytes), false);
        } finally {
          exporteren.current = false;
        }
      });
    },
  });
  // Filterpijlen, vulgreep en formulehulp boven het raster (#58, #62, #63).
  const rekenbladLaag = useMemo(maakRekenbladLaag, []);
  const xlsxPlugins = useMemo(() => [...herladen.plugins, rekenbladLaag.plugin], [herladen.plugins, rekenbladLaag]);
  const papierkleur = useMemo(() => {
    if (props.soort !== "docx") return null;
    try { return leesPaginaUitPakket(herladen.bytes).kleur; }
    catch { return null; }
  }, [props.soort, herladen.bytes]);
  const herladenRecent = useRef(herladen);
  herladenRecent.current = herladen;
  const apis = useMemo(
    () => ({
      tekst: () => docx.current,
      rekenblad: rekenbladApi,
      presentatie: presentatieApi,
      herlaad: herladen.api,
      grafiekSelectie: herladen.grafiekSelectie,
      rekenbladLaag,
    }),
    [rekenbladApi, presentatieApi, herladen.api, herladen.grafiekSelectie, rekenbladLaag],
  );
  const beginRegio = useRef(intlLocale());
  const rekenbladBytes = useMemo(
    () => props.soort === "xlsx" ? metBeginregio(herladen.bytes, beginRegio.current) : herladen.bytes,
    [herladen.bytes, props.soort],
  );
  // Spellingcontrole en autocorrectie (#21): golflijnen, menu, F7, statusbalk.
  const spelling = useTekstSpelling(
    () => docx.current,
    props.soort === "docx" && props.zichtbaar !== false,
    () => herladenRecent.current.bytes,
  );
  const statusLeesPlugin = useMemo(() => maakStatusLeesPlugin(() => docx.current), []);
  const tekstPlugins = useMemo(() => [...TEKST_PLUGINS, statusLeesPlugin, ...spelling.plugins], [statusLeesPlugin, spelling.plugins]);
  // Tekst: wijzigingen buiten de engine (zoals Bestand › Info) als gewijzigd melden.
  useEffect(
    () => registreerWijziging(herladen.api, () => recent.current.gewijzigd()),
    [herladen.api],
  );
  // Selectie en huidige dia voor de statusbalk.
  useRekenbladStatus(rekenbladApi, props.zichtbaar !== false);
  usePresentatieStatus(presentatieApi, props.zichtbaar !== false);
  // Opslaan als gebruikt het actieve blad, de huidige dia en het afdrukvenster.
  useEffect(() => {
    if (props.zichtbaar === false) return;
    return koppelEditor(
      props.soort,
      {
        tekst: documentGereed ? docx.current : null,
        rekenblad: rekenbladApi,
        presentatie: presentatieApi,
        herlaad: herladen.api,
      },
      props.naam,
    );
  }, [
    props.soort,
    props.zichtbaar,
    props.naam,
    documentGereed,
    rekenbladApi,
    presentatieApi,
    herladen.api,
  ]);
  const zoomKoppeling = useMemo(
    () => ({
      sleutel: `${props.soort}:${props.naam}:${props.bytes.byteLength}`,
      melden: (zoom: number | null) => recent.current.zoom(zoom),
    }),
    [props.soort, props.naam, props.bytes],
  );
  useEffect(() => {
    if (props.soort !== "docx" || !documentGereed) return;
    let actief = true;
    const ref = docx.current;
    // De eerste pagina kan al getekend zijn vóór de synchrone sessie gereed
    // is. Wacht daarom op dezelfde invoergrens als de lintbewerkingen.
    void ref?.flushPendingInput().then(() => {
      if (!actief) return;
      const sessie = docx.current?.getEditorRef()?.getYrsSession();
      stopLijstvervolg.current?.();
      stopLijstvervolg.current = sessie ? herstelLijstvervolg(sessie) : null;
    }).catch((fout) => recent.current.fout(fout));
    return () => {
      actief = false;
      stopLijstvervolg.current?.();
      stopLijstvervolg.current = null;
    };
  }, [documentGereed, herladen.sleutel, props.soort]);
  useEffect(() => {
    if (props.soort !== "docx" || !documentGereed) return;
    const serialiseer = async (bijwerken: true | "herstel") => {
      const ref = docx.current;
      // Herstel bouwt geen documentkopie voor een voorcontrole; flush/save bewaken de invoersessie.
      if (!ref || (bijwerken !== "herstel" && !ref.getDocument()))
        throw new Error(i18next.t("shell:errors.documentNotReady"));
      return interneOpslag.voerUit(async () => {
        exporteren.current = true;
        try {
          await ref.flushPendingInput();
          const herstelEigenschappen = bijwerken === "herstel" ? legHerstelEigenschappenVast(herladen.api) : null;
          const bytes = await ref.save();
          if (!bytes) throw new Error(i18next.t("shell:errors.documentSaveFailed"));
          // docProps (Bestand › Info, statistieken, bewerkingstijd) bijwerken.
          return herstelEigenschappen
            ? herstelEigenschappen(new Uint8Array(bytes))
            : await werkEigenschappenBij(herladen.api, ref, new Uint8Array(bytes), bijwerken);
        } finally {
          exporteren.current = false;
        }
      });
    };
    props.registreer(Object.assign(() => serialiseer(true), {
      herstel: () => serialiseer("herstel"),
      bereidVoor: async () => {
        const ref = docx.current;
        if (!ref) throw new Error(i18next.t("shell:errors.documentNotReady"));
        await ref.flushPendingInput();
      },
    }));
    // Alleen de browser warmt de opslagmodule vooraf op; de teller omvat alle interne exports.
    let proef = 0;
    if (!("__TAURI_INTERNALS__" in window))
      proef = window.setTimeout(() => {
        const ref = docx.current;
        if (exporteren.current || !ref?.getDocument()) return;
        void interneOpslag.voerUit(async () => {
          exporteren.current = true;
          try { await ref.flushPendingInput(); await ref.save(); }
          finally { exporteren.current = false; }
        }).catch(() => {});
      }, 2500);
    return () => {
      window.clearTimeout(proef);
      props.registreer(null);
    };
  }, [documentGereed, interneOpslag]);
  // Lettertypen van het document: vervangers voor wat hier ontbreekt, met een
  // melding; de presentatie-engine krijgt de lettertypebestanden zelf.
  useEffect(() => {
    let actief = true;
    void (async () => {
      const lt = await import("./lettertypen/document");
      const { vervangingsMelding } = await import("./lettertypen/vervanging");
      let info: Awaited<ReturnType<typeof lt.documentLettertypen>> = { namen: [], vervangingen: [] };
      try {
        info = await lt.documentLettertypen(props.bytes);
      } catch {
        // Zonder inventaris: alleen de standaardvervanging (Calibri → Carlito).
      }
      if (actief) setDocumentLettertypen(info.namen);
      if (props.soort === "pptx") {
        const faces = await lt.presentatieLettertypen(info);
        if (actief) setFontFaces(faces);
      }
      if (props.soort === "xlsx") await lt.registreerVervangers(info);
      const melding = vervangingsMelding(info.vervangingen);
      // Metrisch gelijke vervangers veranderen de opmaak niet: alleen ter
      // informatie. Een benadering kan regels laten verschuiven: blijft staan.
      const toon = info.vervangingen.some((v) => v.soort === "benadering")
        ? "waarschuwing"
        : "info";
      if (melding && actief) meldEditor(melding, toon);
    })().catch((e) => {
      if (actief) recent.current.fout(e);
    });
    return () => {
      actief = false;
    };
  }, []);
  const gereedXlsx = useCallback(
    (api: XlsxEditorApi) => {
      setRekenbladApi(api);
      const stopWijziging = registreerWijziging(api.handle, () =>
        recent.current.gewijzigd(),
      );
      // De engine rekent stil opnieuw en laat onbekende functies op hun oude
      // uitkomst staan; meld dat vóór de eerste bewerking.
      void import("./rekenbladcontrole")
        .then(
          ({
            inventariseerRekenblad,
            vergelijkCache,
            leesUitWerkboek,
            rekenbladMelding,
          }) => {
            const controle = inventariseerRekenblad(recent.current.bytes);
            const melding = rekenbladMelding(
              controle,
              vergelijkCache(controle, leesUitWerkboek(api.handle, controle)),
            );
            if (melding?.ernst === "waarschuwing")
              meldEditor(
                `${melding.titel}. ${melding.regels.join(" ")}`,
                "waarschuwing",
              );
          },
        )
        .catch(() => {
          // Een mislukte controle mag het openen niet blokkeren.
        });
      props.registreer(async () => {
        await api.version();
        return werkboekBytes(api);
      });
      laadFiltersUitBestand(api, herladenRecent.current.bytes);
      herladenRecent.current.naXlsx(api);
      return () => {
        stopWijziging();
        setRekenbladApi(null);
        props.registreer(null);
      };
    },
    [props.registreer],
  );
  const gereedPptx = useCallback(
    (api: PptxEditorApi) => {
      // EMU naar CSS-pixels bij 96 dpi.
      setDiaBreedte(api.handle.snapshot().widthEmu / 9525);
      setPresentatieApi(api);
      // Directe engine-bewerkingen uit het lint lopen buiten onChange om.
      stopDiaWijzigingen.current?.();
      stopDiaWijzigingen.current = api.handle.onUpdate((_, herkomst) => {
        if (herkomst === "local") recent.current.gewijzigd();
      });
      props.registreer(async () => {
        await api.flushPendingInput();
        return api.save();
      });
    },
    [props.registreer],
  );
  if (props.soort === "docx")
    return (
      <RibbonFout.Provider value={(bericht) => props.fout(new Error(bericht))}>
        <EditorApi.Provider value={apis}>
          <DocumentLettertypen.Provider value={documentLettertypen}>
          <EditorZichtbaar.Provider value={props.zichtbaar ?? true}>
            <RustPlakLaag key={herladen.sleutel} gewijzigd={() => recent.current.gewijzigd()} fout={(fout) => recent.current.fout(fout)}>
            <DocxEditor
              // De indeling draait in een worker; het lint gebruikt nog de synchrone documentkopie.
              legacySyncApi
              pageMirror="full"
              key={herladen.sleutel}
              ref={docx}
              documentBuffer={herladen.bytes}
              showFileOpen={false}
              showHelpMenu={false}
              plugins={tekstPlugins}
              pluginGrants={spelling.grants}
              onPluginError={spelling.pluginFout}
              downloadOnSave={false}
              // Naam bij opmerkingen en bijgehouden wijzigingen (Instellingen), niet "User".
              author={auteur()}
              // Alleen de gebruikersopdracht opent onze opslagdialoog. Een
              // interne export voor herladen of herstel doet dat niet.
              onSaveRequest={() => { if (!exporteren.current) props.opslaan(); }}
              onDocumentChange={() => {
                props.gewijzigd();
                paginaVolger.gewijzigd();
              }}
              onPageSetupApply={paginaToepassen}
              onError={writerFout}
              // Het lint leest de actuele bron op verzoek. Een lege onChange
              // laat de engine bij iedere invoergroep het hele document kopiëren.
              rulerUnit="cm"
              onFirstPagePainted={() => {
                paginaVolger.onthoud();
                setDocumentGereed(true);
                herladenRecent.current.naDocx(docx.current);
              }}
              loadingIndicator={
                <p className="office-loading">{t("loading.document")}</p>
              }
              // Eigen liniaal (src/tekst/liniaal) in plaats van die van de engine.
              showRuler={false}
              showOutline={navigatie}
              showOutlineButton={false}
              colorMode={thema === "forge" ? "dark" : "light"}
              style={{ "--office-papierkleur": donkerPapier ? donkerePapierkleur(papierkleur ? `#${papierkleur}` : "#ffffff") : papierkleur ? `#${papierkleur}` : "#ffffff" } as React.CSSProperties}
              i18n={engineTaal.tekst}
              className={`office-tekst${donkerPapier ? " office-papier-donker" : ""}`}
              readOnly={props.inactief}
              toolbar={
                <TekstRibbon
                  bestand={props.bestandsmenu}
                  liniaal={liniaal}
                  navigatie={navigatie}
                  wijzigLiniaal={() => setLiniaal(!liniaal)}
                  wijzigNavigatie={() => setNavigatie(!navigatie)}
                  donkerPapier={donkerPapier}
                  wisselPapier={thema === "forge" ? () => setLichtPapier((v) => !v) : undefined}
                  zoomKoppeling={zoomKoppeling}
                />
              }
            />
            </RustPlakLaag>
            {spelling.element}
          </EditorZichtbaar.Provider>
          </DocumentLettertypen.Provider>
        </EditorApi.Provider>
      </RibbonFout.Provider>
    );
  if (props.soort === "xlsx")
    return (
      <RibbonFout.Provider value={(bericht) => props.fout(new Error(bericht))}>
        <EditorApi.Provider value={apis}>
          <DocumentLettertypen.Provider value={documentLettertypen}>
          <EditorZichtbaar.Provider value={props.zichtbaar ?? true}>
            <div className="office-rekenblad-host" ref={rekenbladHost}>
              <XlsxEditor
                legacySyncApi
                key={herladen.sleutel}
                file={rekenbladBytes}
                plugins={xlsxPlugins}
                fileName={props.naam}
                onReady={gereedXlsx}
                onError={props.fout}
                onChange={props.gewijzigd}
                onSave={props.opslaan}
                i18n={engineTaal.rekenblad}
                className="office-rekenblad"
                readOnly={props.inactief}
                toolbar={
                  <RekenbladRibbon
                    bestand={props.bestandsmenu}
                    zoomKoppeling={zoomKoppeling}
                  />
                }
              />
              <RekenbladKoppen host={rekenbladHost} api={rekenbladApi} />
            </div>
          </EditorZichtbaar.Provider>
          </DocumentLettertypen.Provider>
        </EditorApi.Provider>
      </RibbonFout.Provider>
    );
  if (!fontFaces.length) return <p role="status">{t("loading.fonts")}</p>;
  return (
    <RibbonFout.Provider value={(bericht) => props.fout(new Error(bericht))}>
      <EditorApi.Provider value={apis}>
          <DocumentLettertypen.Provider value={documentLettertypen}>
        <EditorZichtbaar.Provider value={props.zichtbaar ?? true}>
          <PptxEditor
            key={herladen.sleutel}
            file={herladen.bytes}
            initialSlide={herladen.dia}
            fileName={props.naam}
            fonts={fontFaces}
            plugins={PRESENTATIE_PLUGINS}
            onReady={gereedPptx}
            onChange={props.gewijzigd}
            onError={props.fout}
            onSave={props.opslaan}
            i18n={engineTaal.dia}
            className="office-presentatie"
            readOnly={props.inactief}
            toolbar={
              <PresentatieRibbon
                bestand={props.bestandsmenu}
                zoomKoppeling={zoomKoppeling}
                diaBreedte={diaBreedte}
              />
            }
          />
        </EditorZichtbaar.Provider>
        </DocumentLettertypen.Provider>
        </EditorApi.Provider>
    </RibbonFout.Provider>
  );
}
