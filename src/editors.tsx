import { qaSaveTrace, qaSaveTraceId } from "./presentatie/saveTrace";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { DocxEditor, type DocxEditorRef } from "@betteroffice/docx-react";
import { configureDefaultFonts } from "@betteroffice/docx/layout";
import { XlsxEditor, type XlsxEditorApi } from "@betteroffice/xlsx-react";
import { PptxEditor, type PptxEditorApi } from "@betteroffice/pptx-react";
import { PresentatieOpenwijze } from "./presentatie/PresentatieOpenwijze";
import { werkDianummersBij } from "./presentatie/dianummers";
import { useAfbeeldingNeerzetten } from "./presentatie/useAfbeeldingNeerzetten";
import { usePresentatieKlembord } from "./presentatie/useKlembord";
import { metRijkeNotities } from "./presentatie/notitiesSessie";
import { RijkeNotitiesPaneel } from "./presentatie/RijkeNotitiesPaneel";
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
import { bereidStructuurBeveiliging } from "./rekenblad/structuurbeveiliging";
import { registreerWerkmap } from "./rekenblad/bladNaarWerkmap";
import { installeerValidatie } from "./rekenblad/gegevensvalidatie";
import { laadTabellen } from "./rekenblad/tabellen";
import { bereidTabelweergave } from "./rekenblad/tabelweergave";
import { metValidatieAnkers } from "./rekenblad/validatieAnkers";
import { installeerBladBeveiliging, installeerBeveiligdeSelectie } from "./rekenblad/bladbeveiliging";
import { bereidVoorwaardelijkeWeergave } from "./rekenblad/voorwaardelijke-weergave";
import { bereidBladEigenschappen } from "./rekenblad/bladEigenschappen";
import { bereidGroepen } from "./rekenblad/groepsbediening";
import { installeerBladgroep } from "./rekenblad/bladgroep";
import { metBeginregio } from "./rekenblad/werkmapregio";
import { intlLocale } from "./i18n/config";
import { useHerladen } from "./grafieken/ui/herladen";
import { laadFiltersUitBestand, maakRekenbladLaag } from "./lint/rekenblad-laag";
import { werkboekBytes } from "./lint/rekenblad-filter";
import { bereidRasterWeergave } from "./rekenblad/rasterWeergave";
import { laadCelnotities, metCelnotitieAnkers } from "./rekenblad/celnotitieAnkers";
import { controleerDocumentbehoud } from "./tekst/behoud/onderdelen";
import { werkEigenschappenBij } from "./tekst/info/opslaan";
import { registreerVeldNaam, werkDocumentVeldenBij } from "./tekst/veldenDocument/opdrachten";
import type { Serialiseerder } from "./opslag";
import { koppelEditor } from "./export/editorKoppeling";
import { registreerActieveEditor } from "./assistent/actieveEditor";
import { lettertypeModule } from "./lettertypen/provider";
import { lettertypeBasis } from "./lettertypen/catalogus";
import { DocumentLettertypen } from "./lettertypen/context";
import { tekstSelectiePlugin } from "./lettertypen/koppeling";
import { installeerFontCitering } from "./lettertypen/canvasFont";
import { useTekstSpelling } from "./spelling/tekst/useTekstSpelling";
import { vergeetSplitsing } from "./rekenblad/splitsing";
import { SplitsVenster } from "./rekenblad/SplitsVenster";
import { laadSplitsing } from "./rekenblad/splitsingBestand";
import { useRekenbladSpelling } from "./spelling/rekenblad/useRekenbladSpelling";
import { usePresentatieSpelling } from "./spelling/presentatie/usePresentatieSpelling";
import { TEKST_PLUGINS } from "./tekst/gedeeld/markering";
import { useAuteur } from "./auteursprofiel";
import { useDocumentWeergave } from "./tekst/info/documentWeergave";
import "./tekst/info/documentWeergave.css";
import { leesBewaardeInstellingen } from "./instellingen";
import { noteerNieuweOpmerkingInitialen } from "./tekst/opmerkingen/initialen";
import { herstelLijstvervolg } from "./tekst/lijst/vervolg";
import { laadTekenobjecten, metTekenAnkers } from "./rekenblad/tekenAnkers";
import { laadGrafiekbladen } from "./grafieken/ui/Grafiekblad";
import { maakMarkeringenPlugin } from "./tekst/pagina/Markeringen";
import { maakOpsommingsplaatjesPlugin } from "./tekst/lijst/Opsommingsplaatjes";
import { bereidTekstOpslagVoor } from "./tekst/gedeeld/opslagvoorbereiding";
import { useSamen, useSamenVerbinding } from "./samen/samen";
import { metEigenKleuren } from "./samen/kleuren";
import { SamenStatus } from "./samen/SamenStatus";
import type { CollaborationPresence } from "@betteroffice/docx/collaboration";
import type { CollaborationAwareness } from "@betteroffice/xlsx/collaboration";
import type { PptxPresence } from "@betteroffice/pptx/collaboration";

const PRESENTATIE_PLUGINS = [tekstSelectiePlugin];
import { usePresentatieStatus, useRekenbladStatus } from "./status/useEditorStatus";
import { noteerDias } from "./status/diatelling";
// Meegeleverde en extra lettertypen, aangevuld met die van deze computer (#22).
// Relatief aan de app, zodat een build onder een submap ze ook vindt (#109).
configureDefaultFonts({
  fonts: lettertypeModule,
  baseUrl: lettertypeBasis(),
});
// "Source Serif 4" e.d. alleen geldig tussen aanhalingstekens op het canvas.
installeerFontCitering();
export type Soort = "docx" | "xlsx" | "pptx";
export interface EditorProps {
  docs?: import("./docsHost").DocsBestand;
  soort: Soort;
  bytes: Uint8Array;
  naam: string;
  gewijzigd: () => void;
  kamerRecht?: (alleenLezen: boolean) => void;
  fout: (f: Error) => void;
  /** Melding rechtsonder met een eigen toon; zonder valt het terug op `fout`. */
  melding?: (tekst: string, toon: "info" | "waarschuwing") => void;
  registreer: (opslaan: Serialiseerder | null) => void;
  opslaan: () => void | Promise<void>;
  bestandsmenu: () => void;
  inactief: boolean;
  /** Onwaar als dit document in een verborgen tabblad staat. */
  zichtbaar?: boolean;
  voorstellingBijOpenen?: boolean;
  voorstellingKeuzeGedaan?: () => void;
  /** Actuele documentzoom voor de statusbalk; null zolang onbekend. */
  zoom: (zoom: number | null) => void;
  bestandKoppeling?: (adres: string) => Promise<void>;
}
// De bestaande synchrone lint-API heeft deze compatibiliteitsprojectie nodig.
// Haar vertraagde melding mag de opslagstatus niet opnieuw wijzigen.
const behoudSynchroneProjectie = () => {};

export default function OfficeEditor(props: EditorProps) {
  const auteursnaam = useAuteur();
  const documentWeergave = useDocumentWeergave();
  // Engine-teksten in de interfacetaal; wisselt live mee zonder het document te herladen.
  const engineTaal = useEngineVertaling();
  const { t } = useTranslation("shell");
  const docx = useRef<DocxEditorRef>(null);
  // Samen bewerken als de host (de SuperCloud-werkplek) het aanbiedt; anders opent het document gewoon (src/samen).
  const samen = useSamen(props.naam, props.soort, props.docs?.id);
  const samenVerbinding = useSamenVerbinding(samen, props.soort);
  // Vast per provider: een nieuwe aanwezigheid bij elke weergave zou de editor steeds opnieuw laten aanmelden.
  const aanwezigheid = useMemo(() => {
    const provider = samenVerbinding.provider;
    return {
      docx: provider && props.soort === "docx" ? metEigenKleuren(provider as CollaborationPresence, "onPeers") : undefined,
      xlsx: provider && props.soort === "xlsx" ? metEigenKleuren(provider as CollaborationAwareness, "onAwareness") : null,
      pptx: provider && props.soort === "pptx" ? metEigenKleuren(provider as PptxPresence, "onPresence") : undefined,
    };
  }, [samenVerbinding.provider, props.soort]);
  const samenKamer = samen.status === "samen" ? samen : null;
  const meekijken = !!props.docs?.readOnly || samenKamer?.kamer.recht === "lezen";
  const samenOpties = samenKamer
    ? {
        clientId: samenKamer.clientId,
        initialUpdate: samenKamer.kamer.stand ?? undefined,
        onReplica: samenVerbinding.bijReplica,
      }
    : null;
  const samenLabel = samenKamer ? (
    <SamenStatus leden={samenVerbinding.leden} verbonden={samenVerbinding.verbonden} meekijken={meekijken} />
  ) : null;
  const stopLijstvervolg = useRef<(() => void) | null>(null);
  useEffect(() => () => stopLijstvervolg.current?.(), []);
  const exporteren = useRef(false);
  const [fontFaces, setFontFaces] = useState<PptxFontFace[]>([]);
  const [documentLettertypen, setDocumentLettertypen] = useState<readonly string[]>([]);
  const [liniaal, setLiniaal] = useState(true);
  const [navigatie, setNavigatie] = useState(false);
  const [documentGereed, setDocumentGereed] = useState(false);
  const splitsSleutel = useId();
  useEffect(() => () => vergeetSplitsing(splitsSleutel), [splitsSleutel]);
  const rekenbladHost = useRef<HTMLDivElement>(null);
  const presentatieNotitieHost = useRef<HTMLDivElement>(null);
  const [openFout, zetOpenFout] = useState<{ bytes: Uint8Array; bericht: string } | null>(null);
  const [trageStart, zetTrageStart] = useState<Uint8Array | null>(null);
  const [startpoging, zetStartpoging] = useState(0);
  const [rekenbladApi, setRekenbladApi] = useState<XlsxEditorApi | null>(null);
  const [diaBreedte, setDiaBreedte] = useState<number>();
  const [presentatieApi, setPresentatieApi] = useState<PptxEditorApi | null>(
    null,
  );
  const stopDiaWijzigingen = useRef<(() => void) | null>(null);
  useEffect(() => () => stopDiaWijzigingen.current?.(), []);
  const recent = useRef(props);
  recent.current = props;
  const kamerAlleenLezen = samenKamer?.kamer.recht === "lezen";
  useEffect(() => {
    recent.current.kamerRecht?.(kamerAlleenLezen);
  }, [kamerAlleenLezen]);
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
      recent.current.registreer(null);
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
        return werkDianummersBij(await presentatieApi.save(), true);
      }
      if (!docx.current?.getDocument())
        throw new Error(i18next.t("shell:errors.documentNotReady"));
      exporteren.current = true;
      try {
        await docx.current.flushPendingInput();
        const bytes = await docx.current.save();
        if (!bytes) throw new Error(i18next.t("shell:errors.documentSaveFailed"));
        // Wachtende eigenschappen uit Bestand › Info gaan mee door het herladen.
        const uitvoer = await werkEigenschappenBij(herladenRecent.current.api, docx.current, new Uint8Array(bytes), false);
        controleerDocumentbehoud(herladenRecent.current.bytes, uitvoer);
        return uitvoer;
      } finally {
        exporteren.current = false;
      }
    },
  });
  // Filterpijlen, vulgreep en formulehulp boven het raster (#58, #62, #63).
  const rekenbladLaag = useMemo(maakRekenbladLaag, []);
  const herladenRecent = useRef(herladen);
  herladenRecent.current = herladen;
  // Spellingcontrole in tekstcellen, celeditor en F7 (#21).
  const rekenbladSpelling = useRekenbladSpelling(
    props.soort === "xlsx" ? rekenbladApi : null,
    rekenbladHost,
    props.soort === "xlsx" && props.zichtbaar !== false,
    () => (props.soort === "xlsx" ? herladenRecent.current.bytes : null),
  );
  // Spellingcontrole op de dia's en in de notities (#21).
  const presentatieSpelling = usePresentatieSpelling(
    props.soort === "pptx" ? presentatieApi : null,
    props.soort === "pptx" && props.zichtbaar !== false,
    () => (props.soort === "pptx" ? herladenRecent.current.bytes : null),
  );
  const pptxPlugins = useMemo(() => [...PRESENTATIE_PLUGINS, presentatieSpelling.plugin], [presentatieSpelling.plugin]);
  const xlsxPlugins = useMemo(
    () => [...herladen.plugins, rekenbladLaag.plugin, rekenbladSpelling.plugin],
    [herladen.plugins, rekenbladLaag, rekenbladSpelling.plugin],
  );
  const apis = useMemo(
    () => ({
      tekst: () => docx.current,
      rekenblad: rekenbladApi,
      presentatie: presentatieApi,
      herlaad: herladen.api,
      grafiekSelectie: herladen.grafiekSelectie,
      rekenbladLaag,
      bestandKoppeling: async (adres: string) => {
        if (!recent.current.bestandKoppeling) throw new Error("link-browser");
        return recent.current.bestandKoppeling(adres);
      },
    }),
    [rekenbladApi, presentatieApi, herladen.api, herladen.grafiekSelectie, rekenbladLaag],
  );
  const beginRegio = useRef(intlLocale());
  const rekenbladBytes = useMemo(
    () => props.soort === "xlsx"
      ? metTekenAnkers(metCelnotitieAnkers(metValidatieAnkers(metBeginregio(herladen.bytes, beginRegio.current))))
      : herladen.bytes,
    [herladen.bytes, props.soort],
  );
  const rekenbladOpenMislukt = openFout?.bytes === rekenbladBytes;
  useEffect(() => {
    if (props.soort !== "xlsx" || rekenbladApi || rekenbladOpenMislukt ||
        samen.status === "wachten" || samen.status === "geweigerd") return;
    const timer = window.setTimeout(() => {
      zetTrageStart(rekenbladBytes);
    }, 30_000);
    return () => window.clearTimeout(timer);
  }, [props.soort, rekenbladBytes, rekenbladApi, rekenbladOpenMislukt, samen.status, startpoging]);
  const herstartRekenblad = () => {
    zetOpenFout(null);
    zetTrageStart(null);
    zetStartpoging(poging => poging + 1);
  };
  // Spellingcontrole en autocorrectie (#21): golflijnen, menu, F7, statusbalk.
  const spelling = useTekstSpelling(
    () => docx.current,
    props.soort === "docx" && props.zichtbaar !== false,
    () => herladenRecent.current.bytes,
  );
  useEffect(() => {
    if (props.soort === "docx" && documentGereed && docx.current) {
      const ref = docx.current;
      let actief = true;
      void ref.flushPendingInput().then(() => { if (actief) registreerVeldNaam(ref, props.naam, herladen.api, herladen.bytes); }).catch(e => { if (actief) recent.current.fout(e); });
      return () => { actief = false; };
    }
  }, [props.soort, props.naam, documentGereed, herladen.sleutel]);
  const markeringenPlugin = useMemo(() => maakMarkeringenPlugin(() => docx.current), []);
  // Afbeelding als opsommingsteken: de engine tekent alleen het terugvalteken (#46).
  const plaatjesPlugin = useMemo(() => maakOpsommingsplaatjesPlugin(() => docx.current), []);
  const tekstPlugins = useMemo(() => [...TEKST_PLUGINS, plaatjesPlugin, markeringenPlugin, ...spelling.plugins], [spelling.plugins, markeringenPlugin, plaatjesPlugin]);
  // Tekst: wijzigingen buiten de engine (zoals Bestand › Info) als gewijzigd melden.
  useEffect(
    () => registreerWijziging(herladen.api, () => recent.current.gewijzigd()),
    [herladen.api],
  );
  // Selectie en huidige dia voor de statusbalk.
  useRekenbladStatus(rekenbladApi, props.zichtbaar !== false);
  // Andere werkmappen kunnen een blad naar deze werkmap kopiëren (#61); niet bij meekijken.
  useEffect(
    () =>
      rekenbladApi && !meekijken
        ? registreerWerkmap(rekenbladApi, () => recent.current.naam)
        : undefined,
    [rekenbladApi, meekijken],
  );
  usePresentatieStatus(presentatieApi, props.zichtbaar !== false);
  useAfbeeldingNeerzetten(presentatieApi, props.zichtbaar !== false, (f) => recent.current.fout(f));
  usePresentatieKlembord(presentatieApi, herladen.api, props.zichtbaar !== false, (f) => recent.current.fout(f));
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
  // De assistent van de SuperCloud-werkplek leest en bewerkt het zichtbare document (src/assistent/appTools.ts).
  useEffect(() => {
    if (props.zichtbaar === false) return;
    return registreerActieveEditor({
      soort: props.soort,
      naam: props.naam,
      alleenLezen: props.inactief || meekijken,
      tekst: documentGereed ? docx.current : null,
      rekenblad: rekenbladApi,
      presentatie: presentatieApi,
    });
  }, [props.soort, props.zichtbaar, props.naam, props.inactief, meekijken, documentGereed, rekenbladApi, presentatieApi]);
  const zoomKoppeling = useMemo(
    () => ({
      sleutel: `${props.soort}:${props.naam}:${props.bytes.byteLength}`,
      melden: (zoom: number | null) => recent.current.zoom(zoom),
    }),
    [props.soort, props.naam, props.bytes],
  );
  useEffect(() => {
    if (props.soort !== "docx" || !documentGereed || meekijken) return;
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
  }, [documentGereed, herladen.sleutel, props.soort, meekijken]);
  useEffect(() => {
    if (props.soort !== "docx" || !documentGereed) return;
    if (props.docs?.readOnly && !samenKamer) {
      // Een historische Docs-versie is onveranderlijk. Opslaan als behoudt de oorspronkelijke bytes.
      props.registreer(async () => props.bytes.slice());
      return () => props.registreer(null);
    }
    props.registreer(Object.assign(async () => {
      if (!docx.current?.getDocument())
        throw new Error(i18next.t("shell:errors.documentNotReady"));
      exporteren.current = true;
      try {
        const bytes = await docx.current.save();
        if (!bytes) throw new Error(i18next.t("shell:errors.documentSaveFailed"));
        // docProps (Bestand › Info, statistieken, bewerkingstijd) bijwerken.
        const uitvoer = await werkEigenschappenBij(herladen.api, docx.current, new Uint8Array(bytes), true);
        controleerDocumentbehoud(herladen.bytes, uitvoer);
        return uitvoer;
      } finally {
        exporteren.current = false;
      }
    }, {
      bereidVoor: async () => {
        const ref = docx.current;
        if (!ref) throw new Error(i18next.t("shell:errors.documentNotReady"));
        await ref.flushPendingInput();
        await werkDocumentVeldenBij(ref);
      },
    }));
    // Laad de opslagafhankelijkheden vooraf, ook voor later offline opslaan.
    // Een groot gebruikersdocument hiervoor serialiseren onderbreekt invoer.
    let proef = 0;
    if (!("__TAURI_INTERNALS__" in window))
      proef = window.setTimeout(() => {
        void bereidTekstOpslagVoor()
          .catch(() => {
            // Alleen een voorbereiding; echte fouten verschijnen bij opslaan.
          });
      }, 2500);
    return () => {
      window.clearTimeout(proef);
      props.registreer(null);
    };
  }, [documentGereed, props.docs?.readOnly, props.bytes, samenKamer?.kamer]);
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
      if (!actief) return;
      setDocumentLettertypen(info.namen);
      if (props.soort === "pptx") {
        const faces = await lt.presentatieLettertypen(info);
        if (actief) setFontFaces(faces);
      }
      if (props.soort === "xlsx") await lt.registreerVervangers(info);
      // Zonder systeemlijst (te trage schijfscan) is "niet op deze computer"
      // niet vast te stellen: dan wel de vervangers, geen melding.
      const melding =
        info.systeemBekend === false ? null : vervangingsMelding(info.vervangingen);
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
      bereidStructuurBeveiliging(api.handle, herladenRecent.current.bytes);
      installeerValidatie(api.handle, herladenRecent.current.bytes);
      installeerBladBeveiliging(api.handle, herladenRecent.current.bytes);
      installeerBeveiligdeSelectie(api);
      try {
        laadTabellen(api.handle, herladenRecent.current.bytes);
        bereidTabelweergave(api.handle, herladenRecent.current.bytes);
      } catch {
        // Source XML remains in the package if table metadata cannot be read.
      }
      try {
        laadCelnotities(api.handle, rekenbladBytes);
      } catch {
        // Een onleesbare notitie blokkeert het raster niet.
      }
      bereidBladEigenschappen(api.handle, herladenRecent.current.bytes);
      bereidVoorwaardelijkeWeergave(api.handle);
      bereidGroepen(api.handle, herladenRecent.current.bytes);
      // Na validatie en beveiliging, zodat die ook de groepsbewerking toetsen.
      installeerBladgroep(api.handle);
      bereidRasterWeergave(api, herladenRecent.current.bytes, recent.current.naam);
      // De gesplitste weergave uit het bestand (#60).
      laadSplitsing(api.handle, splitsSleutel, herladenRecent.current.bytes);
      zetTrageStart(null);
      setRekenbladApi(api);
      const stopWijziging = registreerWijziging(api.handle, () =>
        recent.current.gewijzigd(),
      );
      props.registreer(async () => {
        await api.version();
        return werkboekBytes(api);
      });
      laadFiltersUitBestand(api, herladenRecent.current.bytes);
      laadTekenobjecten(api.handle, herladenRecent.current.bytes);
      laadGrafiekbladen(api.handle, herladenRecent.current.bytes);
      herladenRecent.current.naXlsx(api);
      // Vergelijk oorspronkelijke caches alleen met de nog onbewerkte werkmap.
      const bronbytes = herladenRecent.current.bytes;
      const beginversie = api.handle.version();
      let gekoppeld = true;
      void import("./rekenbladcontrole")
        .then(
          ({
            inventariseerRekenblad,
            vergelijkCache,
            leesUitWerkboek,
            rekenbladMelding,
          }) => {
            if (!gekoppeld) return;
            const controle = inventariseerRekenblad(bronbytes);
            const metCache = controle.cellen.filter(cel => cel.opgeslagen !== null);
            const afwijkend = metCache.length && api.handle.version() === beginversie
              ? vergelijkCache(controle, leesUitWerkboek(api.handle, { cellen: metCache }))
              : [];
            const melding = rekenbladMelding(controle, afwijkend);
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
      return () => {
        gekoppeld = false;
        stopWijziging();
        setRekenbladApi(null);
        props.registreer(null);
      };
    },
    [rekenbladBytes, splitsSleutel, props.registreer],
  );
  const gereedPptx = useCallback(
    (nativeApi: PptxEditorApi) => {
      qaSaveTrace("editor.ready", nativeApi, {handle:qaSaveTraceId(nativeApi.handle)});
      const api = metRijkeNotities(
        nativeApi,
        herladenRecent.current.bytes,
        () => recent.current.gewijzigd(),
      );
      // EMU naar CSS-pixels bij 96 dpi.
      const snapshot = api.handle.snapshot();
      noteerDias(api.handle, snapshot.slides);
      setDiaBreedte(snapshot.widthEmu / 9525);
      setPresentatieApi(api);
      // Directe engine-bewerkingen uit het lint lopen buiten onChange om.
      stopDiaWijzigingen.current?.();
      stopDiaWijzigingen.current = api.handle.onUpdate((_, herkomst) => {
        qaSaveTrace("editor.update", api, {handle:qaSaveTraceId(api.handle),origin:herkomst});
        if (herkomst === "local") recent.current.gewijzigd();
      });
      props.registreer(Object.assign(
        async () => {
          qaSaveTrace("editor.flush.enter", api, {handle:qaSaveTraceId(api.handle)});
          await api.flushPendingInput();
          qaSaveTrace("editor.flush.exit", api);
          qaSaveTrace("editor.save.enter", api);
          const qaBytes = api.save();
          qaSaveTrace("editor.save.exit", api, {bytes:qaBytes.byteLength});
          const qaResult = werkDianummersBij(qaBytes, true);
          qaSaveTrace("editor.postprocess.exit", api, {bytes:qaResult.byteLength});
          return qaResult;
        },
        { bereidVoor: () => api.flushPendingInput() },
      ));
    },
    [props.registreer],
  );
  // Eerst weten of er al een gedeelde stand is: daaruit openen, of uit de bytes.
  if (samen.status === "geweigerd") return <p role="alert">{t(`collaboration.${samen.reden}`)}</p>;
  if (samen.status === "wachten") return <p className="office-loading">{t("loading.document")}</p>;
  if (props.soort === "docx")
    return (
      <RibbonFout.Provider value={(bericht) => props.fout(new Error(bericht))}>
        <EditorApi.Provider value={apis}>
          <DocumentLettertypen.Provider value={documentLettertypen}>
          <EditorZichtbaar.Provider value={props.zichtbaar ?? true}>
            <DocxEditor
              legacySyncApi
              key={String(herladen.sleutel) + (meekijken ? "-viewer" : "-editor")}
              ref={docx}
              documentBuffer={herladen.bytes}
              collaboration={
                samenOpties
                  ? {
                      ...samenOpties,
                      user: { name: samenKamer!.kamer.gebruiker.naam || "?" },
                      presence: aanwezigheid.docx,
                    }
                  : undefined
              }
              readOnly={meekijken || undefined}
              showFileOpen={false}
              showHelpMenu={false}
              plugins={tekstPlugins}
              pluginGrants={spelling.grants}
              onPluginError={spelling.pluginFout}
              downloadOnSave={false}
              // Naam bij opmerkingen en bijgehouden wijzigingen (Instellingen), niet "User".
              author={auteursnaam || i18next.t("writer:general.unknownAuthor")}
              onCommentReply={(antwoord) => noteerNieuweOpmerkingInitialen(
                herladen.api, antwoord, leesBewaardeInstellingen().gebruiker.initialen,
              )}
              onSave={() => {
                if (!exporteren.current) props.opslaan();
              }}
              // De oude Document-projectie meldt dezelfde invoer soms pas na
              // opslaan. De versiemelding hoort bij de bevestigde bewerking.
              onChange={behoudSynchroneProjectie}
              onDocumentChange={props.gewijzigd}
              onError={props.fout}
              rulerUnit="cm"
              onFirstPagePainted={() => {
                setDocumentGereed(true);
                if (!meekijken) herladenRecent.current.naDocx(docx.current);
              }}
              loadingIndicator={
                <p className="office-loading">{t("loading.document")}</p>
              }
              // Eigen liniaal (src/tekst/liniaal) in plaats van die van de engine.
              showRuler={false}
              // Eigen Navigator (src/tekst/navigator) in plaats van de overzichtsbalk van de engine.
              showOutline={false}
              showOutlineButton={false}
              colorMode={documentWeergave.thema === "forge" ? "dark" : "light"}
              i18n={engineTaal.tekst}
              className={`office-tekst${documentWeergave.donker ? " office-tekst-donker" : ""}`}
              // Het tabpaneel blokkeert invoer met inert. Een verborgen editor
              // moet zijn bewerksessie houden: readOnly kiest een viewer zonder
              // de synchrone document-API die het eigen lint gebruikt.
              toolbar={meekijken ? <></> :
                <TekstRibbon
                  bestand={props.bestandsmenu}
                  liniaal={liniaal}
                  navigatie={navigatie}
                  wijzigLiniaal={() => setLiniaal(!liniaal)}
                  wijzigNavigatie={() => setNavigatie(!navigatie)}
                  zoomKoppeling={zoomKoppeling}
                />
              }
            />
            {!meekijken && spelling.element}
            {samenLabel}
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
              {trageStart === rekenbladBytes && !rekenbladApi && !rekenbladOpenMislukt && (
                <div className="office-editorfout">
                  <p role="status">{t("errors.spreadsheetNotReady")}</p>
                  <button type="button" onClick={herstartRekenblad}>{t("common:retry")}</button>
                </div>
              )}
              {openFout && rekenbladOpenMislukt && !rekenbladApi ? (
                <div role="alert" className="office-editorfout">
                  <p>{t("errors.editorFailed", { error: openFout.bericht })}</p>
                  <button type="button" onClick={herstartRekenblad}>
                    {t("common:retry")}
                  </button>
                </div>
              ) : <XlsxEditor
                key={`${herladen.sleutel}:${startpoging}`}
                legacySyncApi
                file={rekenbladBytes}
                plugins={xlsxPlugins}
                fileName={props.naam}
                onReady={gereedXlsx}
                onError={fout => {
                  if (!rekenbladApi) zetOpenFout({ bytes: rekenbladBytes, bericht: fout.message });
                  else props.fout(fout);
                }}
                onChange={props.gewijzigd}
                onSave={props.opslaan}
                i18n={engineTaal.rekenblad}
                className="office-rekenblad"
                readOnly={props.inactief || meekijken}
                collaboration={
                  samenOpties
                    ? {
                        ...samenOpties,
                        provider: aanwezigheid.xlsx,
                      }
                    : undefined
                }
                toolbar={
                  <RekenbladRibbon
                    bestand={props.bestandsmenu}
                    zoomKoppeling={zoomKoppeling}
                    splitsSleutel={splitsSleutel}
                  />
                }
              />}
              <RekenbladKoppen host={rekenbladHost} api={rekenbladApi} laag={rekenbladLaag} />
              <SplitsVenster host={rekenbladHost} api={rekenbladApi} laag={rekenbladLaag} sleutel={splitsSleutel} />
              {rekenbladSpelling.element}
              {samenLabel}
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
          <div className="office-presentatie-notitiehost" ref={presentatieNotitieHost}>
          <PptxEditor
            legacySyncApi
            key={herladen.sleutel}
            file={herladen.bytes}
            initialSlide={herladen.dia}
            fileName={props.naam}
            fonts={fontFaces}
            plugins={pptxPlugins}
            onReady={gereedPptx}
            onChange={(snapshot) => {
              noteerDias(presentatieApi?.handle, snapshot.slides);
              props.gewijzigd();
            }}
            onError={props.fout}
            onSaveRequest={props.opslaan}
            i18n={engineTaal.dia}
            className="office-presentatie"
            readOnly={props.inactief || meekijken}
            collaboration={
              samenOpties
                ? { ...samenOpties, presence: aanwezigheid.pptx }
                : undefined
            }
            toolbar={
              <PresentatieRibbon
                bestand={props.bestandsmenu}
                zoomKoppeling={zoomKoppeling}
                diaBreedte={diaBreedte}
              />
            }
          />
          {presentatieApi && (
            <RijkeNotitiesPaneel
              api={presentatieApi}
              host={presentatieNotitieHost}
              opslaan={props.opslaan}
            />
          )}
          </div>
          {presentatieApi && (
            <PresentatieOpenwijze
              api={presentatieApi}
              vraag={!!props.voorstellingBijOpenen}
              zichtbaar={props.zichtbaar ?? true}
              klaar={props.voorstellingKeuzeGedaan}
            />
          )}
          {presentatieSpelling.element}
          {samenLabel}
        </EditorZichtbaar.Provider>
        </DocumentLettertypen.Provider>
        </EditorApi.Provider>
    </RibbonFout.Provider>
  );
}
