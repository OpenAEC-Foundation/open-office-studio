import { DocsKiezer } from "./DocsKiezer";
import { docsHost, openDocsBestand, type DocsBestand } from "./docsHost";
import {
  Component,
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { FolderOpen, Save, SaveAll, SlidersHorizontal } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { EmailActies } from "../packages/email/src/ui/EmailStudio";
import { isAgendabestand, kantoorModule } from "../packages/email/src/kantoor";
import type { NotitieActies } from "./notities/NotitiesStudio";
import type { Soort } from "./editors";
import type { DatabaseBinaireUitvoer } from "../packages/database/src/DatabaseStudio";
import type { DatabaseUitvoer } from "../packages/database/src/uitvoer";
import "./office.css";
import { StartScherm, modules } from "./StartScherm";
import { studio } from "./studios/gekozen";
import { staatDocumentToe } from "./studios/model";
import { StudioStart } from "./studios/StudioStart";
import { toonDocumentInfo } from "./tekst/info/winkel";
import { VerlaatDialoog } from "./VerlaatDialoog";
import { OpslaanAlsDialoog } from "./OpslaanAlsDialoog";
import { AfdrukvoorbeeldHost } from "./afdrukken/AfdrukvoorbeeldHost";
import { vraagAfdrukvoorbeeld } from "./afdrukken/openen";
import {
  bewaarInFormaat,
  voorlaadExport,
  standaardKeuze,
  verliesmelding,
  verliesrapport,
  type OpslaanKeuze,
} from "./export/bewaar";
import { editorKoppeling } from "./export/koppeling";
import { controleerPakket } from "./pakketcontrole";
import { SjabloonGalerij } from "./sjablonen/SjabloonGalerij";
import { alsDocument } from "./sjablonen/pakket";
import { nieuwMetStandaard } from "./sjablonen/standaard";
import { bereidOpenen } from "./import/openen";
import { isSjabloon } from "./import/sjabloon";
import { serialiseerIfcxBron } from "./ifcx/opslag";
import { leesSchemaversie, MAX_IFCX_KOP } from "./ifcx/schema";
import { useImportvragen } from "./import/Importvensters";
import { MACROUITVOER } from "./import/bron";
import versie from "../versie.json";
import { ThemaKnop, useOfficeThema } from "./stijl/ThemaKnop";
import {
  bestandssoort,
  conversieStatus,
  converteer,
  invoerformaten,
  isNativeOdf,
  uitvoerformaat,
} from "./formaten";
import { opslagMelding } from "./documentOpslaan";
import { useTabbladen, type MeldOpties } from "./useTabbladen";
import { naamloos, vingerafdruk, type Tabblad } from "./tabbladen";
import { TabBalk, paneelId, tabId } from "./TabBalk";
import { Titelbalk } from "./Titelbalk";
import { Meldingen } from "./Meldingen";
import { raadToon, zichtbaar as zichtbareMeldingen } from "./meldingenWinkel";
import { LintPlek, LintSlot, wijzigPlekken } from "./lintplek";
import { titelbron, venstertitel } from "./venstertitel";
import { toonInstellingen } from "./werkruimte/gebeurtenissen";
import { useTabSneltoetsen } from "./useTabSneltoetsen";
import { useVensters } from "./useVensters";
import { useSysteembestanden } from "./systeembestanden";
import { useHostOpenen } from "./useHostOpenen";
import { useNieuweWriterDocumenten } from "./tekst/samenvoegen/documentOpenen";
import { hostBestandBekend, officeHost } from "./host";
import { Werkruimtehulp } from "./werkruimte/Werkruimtehulp";
import { bijNieuwDocument } from "./werkruimte/gebeurtenissen";
import { Statusbalk } from "./status/Statusbalk";
import { leesInstellingen } from "./instellingen";
import { noteerBrowser } from "./recent";
import { useHerstel } from "./useHerstel";
import { useUpdateBijStart } from "./updates";
import { neerzetMelding, useNeerzetten } from "./Neerzetzone";
import { beeldNeerzetten } from "./neerzetBeelden";
import { VensterMenu, useVenstermenu } from "./VensterMenu";
import {
  bevestigFormaat,
  kiesBestanden,
  opslagplan,
  schrijfTerug,
  type Werkbestand,
} from "./werkbestand";
const Editor = lazy(() => import("./editors"));
const tauri = "__TAURI_INTERNALS__" in window;
/** Database-export via de native opslagdialoog; Rust staat alleen bekende exporttypen toe. */
async function bewaarDatabaseNatief(naam: string, bytes: Uint8Array) {
  const { invoke } = await import("@tauri-apps/api/core");
  const pad = await invoke<string | null>("bewaar_database_export", bytes, {
    headers: { "x-database-naam": encodeURIComponent(naam) },
  });
  return pad
    ? ({ status: "opgeslagen", pad } as const)
    : ({ status: "geannuleerd" } as const);
}
// In de browser vallen deze terug op de downloads van Database Studio zelf.
const bewaarDatabaseUitvoer: DatabaseUitvoer | undefined = tauri
  ? (naam, inhoud) =>
      bewaarDatabaseNatief(naam, new TextEncoder().encode(inhoud))
  : undefined;
const bewaarDatabaseBinair: DatabaseBinaireUitvoer | undefined = tauri
  ? (naam, inhoud) => bewaarDatabaseNatief(naam, inhoud)
  : undefined;
const DatabaseStudio = import.meta.env.MODE === "hosted" ? null : lazy(async () => {
  const { DatabaseStudio } = await import("../packages/database/src/DatabaseStudio");
  return { default: DatabaseStudio };
});
const NotitiesStudio = lazy(() => import("./notities/NotitiesStudio"));
const EmailStudio = lazy(() => import("../packages/email/src/ui/EmailStudio"));
const VerzendAlsBijlage = lazy(
  () => import("../packages/email/src/ui/VerzendAlsBijlage"),
);
class EditorGrens extends Component<{ children: ReactNode }, { fout: string }> {
  state = { fout: "" };
  static getDerivedStateFromError(e: Error) {
    return { fout: e.message };
  }
  render() {
    return this.state.fout ? (
      <EditorFout fout={this.state.fout} />
    ) : (
      this.props.children
    );
  }
}
function EditorFout({ fout }: { fout: string }) {
  const { t } = useTranslation("shell");
  return (
    <div role="alert" className="office-editorfout">
      {t("errors.editorFailed", { error: fout })}
    </div>
  );
}
export function OfficeStudio() {
  const { t } = useTranslation(["shell", "common"]);
  const { thema, wisselThema } = useOfficeThema();
  const [voorstellingBijOpenen, zetVoorstellingBijOpenen] = useState<Set<number>>(
    () => new Set(),
  );
  const [bezig, setBezig] = useState(false),
    [opslaanBezig, setOpslaanBezig] = useState(false),
    [databaseGereed, setDatabaseGereed] = useState(false),
    // Tabblad waarvoor het venster Opslaan als openstaat.
    [opslaanAls, setOpslaanAls] = useState<number | null>(null),
    [emailOngelezen, setEmailOngelezen] = useState<number | null>(null),
    [verzending, setVerzending] = useState<{
      naam: string;
      bytes: Uint8Array;
    } | null>(null),
    [verzendingOnverzonden, setVerzendingOnverzonden] = useState(false),
    // Bestand dat Database Studio moet openen (bijlage of bestandskoppeling).
    [databaseStart, setDatabaseStart] = useState<File | null>(null),
    // .ics-bestanden die de agenda moet importeren (slepen, Openen, bestandskoppeling).
    [agendabestanden, setAgendabestanden] = useState<File[] | null>(null);
  const input = useRef<HTMLInputElement>(null),
    bezigRef = useRef(false);
  const databaseOpenen = useRef<(() => void) | null>(null);
  const notitieActies = useRef<NotitieActies | null>(null);
  const emailActies = useRef<EmailActies | null>(null);
  const verzendActies = useRef<EmailActies | null>(null);
  const ongelezenGeteld = useRef(0);
  /** Laatste keuze uit Opslaan als, per documenttabblad. */
  const opslaanKeuzes = useRef(new Map<number, OpslaanKeuze>());
  /**
   * Wachtwoord waarmee het werkbestand van een tabblad versleuteld wordt
   * bewaard (null: bewust zonder wachtwoord gekozen); alleen in het
   * geheugen, nooit opgeslagen of gelogd.
   */
  const wachtwoorden = useRef(new Map<number, string | null>());
  const vorigeFocus = useRef<HTMLElement | null>(null);
  const laatsteFocus = useRef(new Map<number, HTMLElement>());
  // Plek voor het lint van elk tabblad, boven de documentbalk (lintplek.tsx).
  const [lintPlekken, setLintPlekken] = useState<
    ReadonlyMap<number, HTMLElement>
  >(new Map());
  const registreerLintPlek = useCallback(
    (id: number, element: HTMLElement | null) =>
      setLintPlekken((plekken) => wijzigPlekken(plekken, id, element)),
    [],
  );

  const importvragen = useImportvragen();
  const tabs = useTabbladen({
    opslaan: (id) => opslaan(id),
    voorSluiten: (tabblad) => {
      if (tabblad.type === "module" && tabblad.module === "notities")
        notitieActies.current?.bewaren();
    },
  });
  const { toestand, actief, meld } = tabs;
  const agendaToegestaan = studio.module === null || studio.module === "email";
  const eigenInvoerformaten = invoerformaten
    .split(",")
    .filter((ext) => {
      if (ext === ".ifcx")
        return ["docx", "xlsx", "pptx"].some((s) =>
          staatDocumentToe(studio, s as Soort),
        );
      const soort = bestandssoort(ext.slice(1));
      return soort !== null && staatDocumentToe(studio, soort);
    })
    .concat(agendaToegestaan ? [".ics"] : [])
    .join(",");
  const studioGestart = useRef(false);
  useEffect(() => {
    // Eén start, ook bij StrictMode en bij het openen van een extra venster.
    if (studioGestart.current) return;
    studioGestart.current = true;
    if (studio.module === "email" || studio.module === "notities")
      tabs.openModule(studio.module);
  }, []);
  const meldActief = useCallback(
    (tekst: string, opties: MeldOpties = "info") =>
      meld(tekst, tabs.toestandRef.current.actief ?? undefined, opties),
    [meld, tabs.toestandRef],
  );
  useEffect(() => {
    if (!tauri) return;
    let actief = true;
    let stop: (() => void) | undefined;
    void import("@tauri-apps/api/event").then(async ({ listen }) => {
      const klaar = await listen<string>("office-native-dialog-error", (e) => {
        if (actief) meld(e.payload, null, "fout");
      });
      if (actief) stop = klaar;
      else klaar();
    });
    return () => {
      actief = false;
      stop?.();
    };
  }, [meld]);
  // Updates (#26): melding rechtsonder voor het hele venster; met knoppen blijft zij staan.
  useUpdateBijStart((tekst, toon, acties) =>
    meld(tekst, null, {
      toon,
      acties,
      duur: acties?.length ? null : undefined,
    }),
  );
  const actiefDocument = actief?.type === "document" ? actief : null;
  const documentGereed = !!actiefDocument?.gereed;
  useEffect(() => {
    // Opslaan mag niet afhangen van onderdelen die later van de server moeten komen.
    if (documentGereed) voorlaadExport();
  }, [documentGereed]);
  const actieveModule = actief?.type === "module" ? actief.module : null;
  const opStart = actief === null;
  const verlaatvraag = tabs.verlaatvraag !== null;

  const vensters = useVensters({
    tabs,
    voorOverdracht: (tabblad) => {
      if (tabblad.type === "module" && tabblad.module === "notities")
        notitieActies.current?.bewaren();
    },
  });

  const registreerNotities = useCallback((acties: NotitieActies | null) => {
    notitieActies.current = acties;
  }, []);
  const notitiesBewerkt = useCallback(
    (waarde: boolean) => tabs.moduleBewerkt("notities", waarde),
    [tabs.moduleBewerkt],
  );
  const emailBewerkt = useCallback(
    (waarde: boolean) => tabs.moduleBewerkt("email", waarde),
    [tabs.moduleBewerkt],
  );
  const registreerEmail = useCallback((acties: EmailActies | null) => {
    emailActies.current = acties;
  }, []);
  const registreerVerzending = useCallback((acties: EmailActies | null) => {
    verzendActies.current = acties;
  }, []);
  const databaseStartGelezen = useCallback(() => setDatabaseStart(null), []);
  const agendabestandenGelezen = useCallback(() => setAgendabestanden(null), []);
  const databaseBewerkt = useCallback(
    (waarde: boolean) => tabs.moduleBewerkt("database", waarde),
    [tabs.moduleBewerkt],
  );
  const registreerDatabaseOpenen = useCallback(
    (openen: (() => void) | null) => {
      databaseOpenen.current = openen;
      setDatabaseGereed(!!openen);
    },
    [],
  );

  const toonStart = () => tabs.verwerk({ type: "toonStart" });

  /** Openen: in een module de eigen invoer, anders het bestandsvenster. */
  function kiesBestand() {
    if (bezigRef.current) return;
    if (actieveModule === "notities") {
      notitieActies.current?.openen();
      return;
    }
    if (actieveModule === "database") {
      databaseOpenen.current?.();
      return;
    }
    kiesDocument();
  }

  /** Desktop: native kiezer, zodat Rust het pad onthoudt voor Ctrl+S. */
  const [docsLijst, setDocsLijst] = useState<{ id: string; name: string }[] | null>(null);
  function kiesDocument() {
    const host = docsHost();
    if (host) {
      void host.list().then(setDocsLijst).catch(e => meld(t("errors.openFailed", { error: String(e) }), null, "fout"));
      return;
    }
    if (!tauri) {
      input.current?.click();
      return;
    }
    kiesBestanden(eigenInvoerformaten.split(",")).catch((e) =>
      meld(t("errors.openFailed", { error: String(e) }), null, "fout"),
    );
  }

  // Een onverzonden bericht uit "Verzenden als bijlage" telt mee voor de sluitbeveiliging.
  const aantalGewijzigd =
    toestand.tabbladen.filter((t) => t.gewijzigd).length +
    (verzendingOnverzonden ? 1 : 0);
  const verzendingRef = useRef(verzendingOnverzonden);
  verzendingRef.current = verzendingOnverzonden;
  useEffect(() => {
    vensters.meldWijzigingen(aantalGewijzigd);
  }, [aantalGewijzigd]);
  useEffect(() => {
    const sluit = (e: BeforeUnloadEvent) => {
      notitieActies.current?.bewaren();
      if (tabs.gewijzigdeTabbladen().length || verzendingRef.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", sluit);
    return () => window.removeEventListener("beforeunload", sluit);
  }, [tabs.gewijzigdeTabbladen]);

  /**
   * Slaat een tabblad op; waar als het daarna gesloten mag worden. Ctrl+S
   * schrijft terug naar het werkbestand; zonder werkbestand en zonder eerdere
   * keuze opent eerst Opslaan als (zie `werkbestand.ts`). `als`: de keuze komt
   * net uit Opslaan als.
   */
  async function opslaan(id = actief?.id, als = false): Promise<boolean> {
    const tabblad = tabs.toestandRef.current.tabbladen.find((t) => t.id === id);
    if (!tabblad) return false;
    if (tabblad.type === "module") {
      if (tabblad.module === "notities") notitieActies.current?.bewaren();
      // In Email Studio bewaart Opslaan het concept van de open opstelling.
      if (tabblad.module === "email") emailActies.current?.bewaren();
      return !tabs.isGewijzigd(tabblad);
    }
    const opslag = tabs.opslag(tabblad.id);
    let ongewijzigd = !!opslag?.ongewijzigdSindsOpenen && !tabblad.gewijzigd;
    if (!als && (tabblad.docs?.readOnly || tabblad.kamerAlleenLezen)) return vraagOpslaanAls(tabblad.id);
    const plan = als
      ? ({ route: "keuze" } as const)
      : opslagplan({
          soort: tabblad.soort,
          werkbestand: tabblad.werkbestand,
          // Een document uit de host (SuperCloud-werkplek) gaat met Ctrl+S direct terug.
          heeftKeuze:
            opslaanKeuzes.current.has(tabblad.id) ||
            !!tabblad.docs ||
            (!docsHost() && !!officeHost() && hostBestandBekend(tabblad.naam)),
        });
    if (plan.route === "opslaanAls") return vraagOpslaanAls(tabblad.id);
    // Een versleuteld origineel nooit stil onversleuteld terugschrijven.
    if (
      plan.route === "terugschrijven" &&
      tabblad.bron?.versleuteling &&
      !wachtwoorden.current.has(tabblad.id) &&
      !(plan.ext === "ifcx" && ongewijzigd && tabblad.bron.ifcx)
    )
      return vraagOpslaanAls(tabblad.id);
    const keuze = huidigeKeuze(tabblad);
    if (plan.route === "keuze" && keuze.route === "afdrukken") {
      // PDF zonder kantoorruntime: het afdrukvenster van de zichtbare editor.
      if (tabblad.id === tabs.toestandRef.current.actief)
        await drukAfNaarPdf(tabblad.soort, tabblad.id);
      return false;
    }
    const werkbestand = tabblad.werkbestand;
    // Terugschrijven als DOCM/XLSM/PPTM met het eigen VBA-project is verliesvrij.
    const verliesvrij =
      !!tabblad.bron?.macro &&
      MACROUITVOER.has(plan.route === "terugschrijven" ? plan.ext : "");
    if (
      plan.route === "terugschrijven" &&
      plan.bevestigen &&
      !verliesvrij &&
      werkbestand
    ) {
      let antwoord: Awaited<ReturnType<typeof bevestigFormaat>>;
      try {
        antwoord = await bevestigFormaat(
          werkbestand.naam,
          verliesmeldingVoor(tabblad, plan.ext),
        );
      } catch (e) {
        meld(t("errors.saveFailed", { error: String(e) }), tabblad.id, "fout");
        return false;
      }
      if (antwoord === "annuleren") return false;
      if (antwoord === "opslaan-als") return vraagOpslaanAls(tabblad.id);
      tabs.werkBij(tabblad.id, {
        werkbestand: { ...werkbestand, bevestigd: true },
      });
    }
    const serialiseer = tabs.serialiseerder(tabblad.id);
    if (!serialiseer || !opslag || bezigRef.current) return false;
    bezigRef.current = true;
    setBezig(true);
    setOpslaanBezig(true);
    let alsNodig = false;
    try {
      const doelExt = plan.route === "terugschrijven" ? plan.ext : keuze.ext;
      // Laat de editor eerst wachtende invoer verwerken. Alleen wanneer ook
      // daarna niets sinds openen is bewerkt, mogen de bronbytes terug.
      const bronSerialiseer =
        doelExt === "ifcx" && ongewijzigd
          ? Object.assign(async () => {
              const bron = await serialiseerIfcxBron(
                serialiseer,
                tabblad.bytes,
                () =>
                  opslag.ongewijzigdSindsOpenen && !tabs.isGewijzigd(tabblad),
              );
              ongewijzigd = bron.ongewijzigd;
              return bron.bytes;
            }, { bereidVoor: serialiseer.bereidVoor })
          : serialiseer;
      const documentId = opslag.documentId;
      const resultaat = await opslag.opslaan(bronSerialiseer, (bytes) => {
        if (
          doelExt === "ifcx" &&
          tabblad.bron?.versleuteling &&
          !ongewijzigd &&
          !wachtwoorden.current.has(tabblad.id)
        )
          return Promise.resolve({ status: "opslaan-als" as const });
        return plan.route === "terugschrijven" && werkbestand
          ? schrijfTerug(tabblad.soort, werkbestand, plan.ext, bytes, {
              bron: tabblad.bron,
              wachtwoord: wachtwoorden.current.get(tabblad.id) ?? undefined,
              ongewijzigd,
            })
          : bewaarInFormaat(
              tabblad.soort,
              bytes,
              keuze,
              werkbestand?.token,
              tabblad.bron,
              { ongewijzigd: !als && ongewijzigd, docs: als ? undefined : tabblad.docs },
            );
      });
      if (resultaat.status === "mislukt") {
        if (resultaat.actueel) meld(
          t("errors.saveFailed", { error: resultaat.fout }),
          tabblad.id,
          {
            toon: "fout",
            groep: "opslag",
            acties: [{
              label: t("common:retry"),
              actie: () => {
                const huidig = tabs.opslag(tabblad.id);
                if (huidig === opslag && huidig.documentId === documentId)
                  void opslaan(tabblad.id, als);
              },
            }],
          },
        );
        return false;
      }
      if (resultaat.status !== "afgerond" || !resultaat.actueel) return false;
      const { uitkomst } = resultaat;
      if (uitkomst.ifcx) {
        const sleutel =
          plan.route === "terugschrijven"
            ? wachtwoorden.current.get(tabblad.id)
            : keuze.wachtwoord;
        tabs.werkBij(tabblad.id, {
          bron: {
            ...tabblad.bron,
            ifcx: uitkomst.ifcx,
            versleuteling:
              !als && ongewijzigd && tabblad.bron?.ifcx
                ? tabblad.bron.versleuteling
                : sleutel
                  ? "agile"
                  : undefined,
          },
        });
      }
      // Een toelichting (verlies bij omzetten, conflictkopie) blijft staan.
      meld(
        opslagMelding(uitkomst),
        tabblad.id,
        {
          toon: uitkomst.toelichting
            ? "waarschuwing"
            : uitkomst.status === "opgeslagen"
              ? "succes"
              : "info",
          groep: uitkomst.status === "opgeslagen" || uitkomst.status === "geëxporteerd" ||
            uitkomst.status === "download" ? "opslag" : undefined,
        },
      );
      if (uitkomst.status === "opslaan-als") {
        alsNodig = true;
        return false;
      }
      if (
        uitkomst.status === "opgeslagen" &&
        uitkomst.werkbestand
      )
        tabs.werkBij(tabblad.id, {
          werkbestand: uitkomst.werkbestand,
          naam: uitkomst.werkbestand.naam,
        });
      if (uitkomst.status === "opgeslagen" && uitkomst.docs) {
        tabs.werkBij(tabblad.id, { docs: uitkomst.docs, naam: uitkomst.docs.name, vingerafdruk: "docs:" + uitkomst.docs.id });
      }
      if (resultaat.schoon) tabs.werkBij(tabblad.id, { gewijzigd: false });
      // In de browser is een aangevraagde download het beste dat we weten.
      return resultaat.schoon || uitkomst.status === "download";
    } finally {
      bezigRef.current = false;
      setBezig(false);
      setOpslaanBezig(false);
      if (alsNodig) void vraagOpslaanAls(tabblad.id);
    }
  }

  function verliesmeldingVoor(
    tabblad: Extract<Tabblad, { type: "document" }>,
    ext: string,
  ) {
    const formaat = uitvoerformaat(tabblad.soort, ext);
    return formaat
      ? verliesmelding(tabblad.bytes, tabblad.soort, formaat, isNativeOdf(ext) ? "native-odf" : "runtime")
      : null;
  }

  /** Opent Opslaan als en wacht tot het opslaan is afgerond of geannuleerd. */
  const opslaanAlsAntwoord = useRef<((ok: boolean) => void) | null>(null);
  function vraagOpslaanAls(id: number) {
    opslaanAlsAntwoord.current?.(false);
    return new Promise<boolean>((resolve) => {
      opslaanAlsAntwoord.current = resolve;
      if (!openOpslaanAls(id)) {
        opslaanAlsAntwoord.current = null;
        resolve(false);
      }
    });
  }
  function beantwoordOpslaanAls(ok: boolean) {
    const antwoord = opslaanAlsAntwoord.current;
    opslaanAlsAntwoord.current = null;
    antwoord?.(ok);
  }

  /** Laatste keuze uit Opslaan als; zonder keuze het formaat van het tabblad. */
  function huidigeKeuze(tabblad: Extract<Tabblad, { type: "document" }>) {
    return (
      opslaanKeuzes.current.get(tabblad.id) ??
      standaardKeuze(tabblad.soort, tabblad.naam, tabblad.exportFormaat)
    );
  }

  async function drukAfNaarPdf(soort: Soort, id: number) {
    try {
      const { drukAf } = await import("./export");
      await drukAf(soort);
    } catch (e) {
      meld(t("errors.printFailed", { error: String(e) }), id, "fout");
    }
  }

  function openOpslaanAls(id = actief?.id) {
    const tabblad = tabs.toestandRef.current.tabbladen.find((t) => t.id === id);
    if (tabblad?.type !== "document" || !tabblad.gereed || bezigRef.current)
      return false;
    vorigeFocus.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    // De dialoog leest het actieve blad en de huidige dia van de zichtbare editor.
    tabs.verwerk({ type: "activeer", id: tabblad.id });
    setOpslaanAls(tabblad.id);
    return true;
  }

  /** Ctrl+S: in een opstelling het concept bewaren, anders het actieve tabblad. */
  function opslaanToets() {
    if (verzending) {
      verzendActies.current?.bewaren();
      return;
    }
    void opslaan();
  }

  async function verzendAlsBijlage(id: number) {
    const tabblad = tabs.toestandRef.current.tabbladen.find((t) => t.id === id);
    const serialiseer = tabs.serialiseerder(id);
    if (tabblad?.type !== "document" || !serialiseer || bezigRef.current)
      return;
    await bezigMet(async () => {
      try {
        setVerzending({ naam: tabblad.naam, bytes: await serialiseer() });
      } catch (error) {
        meld(
          t("errors.sendAsAttachmentFailed", { error: String(error) }),
          id,
          "fout",
        );
      }
    });
  }

  async function sluit(ids: number[]) {
    if (bezigRef.current) return;
    vorigeFocus.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    await tabs.sluit(ids);
    zetVoorstellingBijOpenen((vorige) => {
      const nieuw = new Set(
        [...vorige].filter((id) =>
          tabs.toestandRef.current.tabbladen.some((t) => t.id === id),
        ),
      );
      return nieuw.size === vorige.size ? vorige : nieuw;
    });
    for (const id of laatsteFocus.current.keys())
      if (!tabs.toestandRef.current.tabbladen.some((t) => t.id === id))
        laatsteFocus.current.delete(id);
    for (const id of wachtwoorden.current.keys())
      if (!tabs.toestandRef.current.tabbladen.some((t) => t.id === id))
        wachtwoorden.current.delete(id);
  }

  /** Activeert een tabblad en zet de focus terug waar die in dat tabblad was. */
  function wissel(id: number | null, focus = false) {
    tabs.verwerk(
      id === null ? { type: "toonStart" } : { type: "activeer", id },
    );
    if (focus) {
      // Ook een klik op het al actieve tabblad verplaatst de focus naar de balk.
      // Er volgt dan geen actiefId-effect; herstel zonder een verzoek te laten hangen.
      if (id === toestand.actief) focusTabInhoud(id);
      else herstelFocus();
    }
  }
  // Editors renderen hun invoerveld soms buiten het paneel (portal); daarom
  // onthouden we de focus per actief tabblad en halen die bij wisselen weg.
  const actiefId = toestand.actief;
  const actiefRef = useRef(actiefId);
  useEffect(() => {
    const vorige = actiefRef.current;
    actiefRef.current = actiefId;
    if (vorige === actiefId) return;
    const oud = vorige === null ? null : laatsteFocus.current.get(vorige);
    if (oud && document.activeElement === oud) oud.blur();
    if (!focusHerstellen.current) return;
    focusHerstellen.current = false;
    focusTabInhoud(actiefId);
  }, [actiefId]);
  function focusTabInhoud(id: number | null) {
    const element = id === null ? null : laatsteFocus.current.get(id);
    const paneel = document.getElementById(paneelId(id));
    // Bewaar editor-/invoerfocus (ook portals), maar geen lintknop die de
    // documentsneltoetsen blokkeert of bij het wisselen verwijderd is.
    if (
      element?.isConnected &&
      !element.closest("[hidden], [inert]") &&
      (paneel?.contains(element) ||
        element.matches("input, textarea, [contenteditable='true']"))
    ) {
      element.focus({ preventScroll: true });
      if (document.activeElement === element) return;
    }
    const tabblad = toestand.tabbladen.find((tab) => tab.id === id);
    const focus = tabblad?.type === "document"
      ? editorKoppeling(tabblad.soort)?.focus
      : undefined;
    if (focus) focus();
    else document.getElementById(tabId(id))?.focus();
  }
  useEffect(() => {
    const focus = (event: FocusEvent) => {
      const id = actiefRef.current;
      const doel = event.target;
      if (
        id === null ||
        !(doel instanceof HTMLElement) ||
        doel.closest(
          ".office-tabbalk, .office-titelbalk, .office-meldingen, .office-dialoogachtergrond",
        )
      )
        return;
      laatsteFocus.current.set(id, doel);
    };
    window.addEventListener("focusin", focus, true);
    return () => window.removeEventListener("focusin", focus, true);
  }, []);
  const focusHerstellen = useRef(false);
  function herstelFocus() {
    focusHerstellen.current = true;
  }

  // Bestanden op het venster slepen (browser; de desktopapp gaat via Rust).
  const neerzetzone = useNeerzetten({
    uit: verlaatvraag || opslaanAls !== null || importvragen.open,
    open: async (bestanden) => {
      for (const bestand of bestanden) {
        while (bezigRef.current) await new Promise((r) => setTimeout(r, 100));
        try {
          await openBestand(bestand);
        } catch (error) {
          meld(
            t("errors.openFileFailed", { name: bestand.name, error: String(error) }),
            null,
            "fout",
          );
        }
      }
    },
  });

  // Venster sluiten: een vraag per gewijzigd document; venstermenu over alle vensters.
  useVenstermenu({
    tabs,
    activeer: (id) => wissel(id, true),
    sluitAlles: async () => {
      while (bezigRef.current) await new Promise((r) => setTimeout(r, 100));
      if (
        !(await tabs.sluit(tabs.toestandRef.current.tabbladen.map((t) => t.id)))
      )
        return false;
      if (!verzendingRef.current) return true;
      const { invoke } = await import("@tauri-apps/api/core");
      return invoke<boolean>("bevestig_verlaten", { aantal: 1 }).catch((e) => {
        meld(String(e), null, "fout");
        return false;
      });
    },
  });

  const herstel = useHerstel({
    tabs,
    bezig: () => bezigRef.current,
    opslaanAls: (id) => void vraagOpslaanAls(id),
  });

  useTabSneltoetsen({
    uit:
      verlaatvraag || opslaanAls !== null || herstel.open || importvragen.open,
    actief,
    opStart,
    vorige: toestand.vorige,
    opslaan: opslaanToets,
    opslaanAls: () => openOpslaanAls(),
    openen: kiesBestand,
    nieuw: (soort) => void nieuw(soort),
    sluit: () => actief && void sluit([actief.id]),
    verwerk: (actie) => {
      tabs.verwerk(actie);
      herstelFocus();
    },
    terug: () => toestand.vorige !== null && wissel(toestand.vorige, true),
  });

  // Nieuw tekstdocument vanuit een editor (Versies vergelijken, #57): eigen
  // tabblad, als gewijzigd gemarkeerd zodat het niet ongemerkt verdwijnt.
  const openDocumentRef = useRef<typeof openDocument | null>(null);
  useEffect(
    () =>
      bijNieuwDocument(({ naam, bytes }) => {
        openDocumentRef.current?.("docx", naam, bytes, {
          gewijzigd: true,
          exportFormaat: "docx",
        });
      }),
    [],
  );

  function openDocument(
    soort: Soort,
    naam: string,
    bytes: Uint8Array,
    extra: {
      alsNieuw?: boolean;
      vingerafdruk?: string;
      werkbestand?: Werkbestand | null;
      docs?: DocsBestand;
      gewijzigd?: boolean;
      melding?: string;
      rapport?: import("./import/rapport").Rapport | null;
      bron?: import("./import/bron").Bronkenmerken | null;
      exportFormaat?: string;
    } = {},
  ) {
    if (!staatDocumentToe(studio, soort))
      throw new Error(t("errors.unsupportedFormat", { name: naam }));
    return tabs.openDocument({ soort, naam, bytes, ...extra });
  }
  openDocumentRef.current = openDocument;

  async function bezigMet(taak: () => Promise<void>) {
    if (bezigRef.current) return;
    bezigRef.current = true;
    setBezig(true);
    try {
      await taak();
    } catch (e) {
      meld(String(e), null, "fout");
    } finally {
      bezigRef.current = false;
      setBezig(false);
    }
  }

  const nieuw = (soort: Soort) =>
    bezigMet(async () => {
      const nieuw = await nieuwMetStandaard(soort);
      openDocument(
        soort,
        naamloos(tabs.toestandRef.current, soort),
        nieuw.bytes,
        // Standaardformaat uit de instellingen (OOXML of ODF).
        {
          exportFormaat: leesInstellingen().opslagformaat[soort],
          alsNieuw: nieuw.alsNieuw,
          melding: nieuw.fallback ? t(`defaultTemplates:fallback.${nieuw.fallback}`) : undefined,
        },
      );
    });

  /** Sjabloon (#27) als naamloos nieuw document, zonder werkbestand. */
  const openSjabloon = (soort: Soort, bytes: Uint8Array) =>
    bezigMet(async () => {
      const document = alsDocument(bytes, soort);
      controleerPakket(document, soort);
      openDocument(soort, naamloos(tabs.toestandRef.current, soort), document, {
        exportFormaat: leesInstellingen().opslagformaat[soort],
      });
    });

  const voorbeeld = (soort: Soort) =>
    bezigMet(async () => {
      const module = modules.find((module) => module.soort === soort)!;
      const naam = `${module.voorbeeld}.${soort}`;
      const resultaat = await fetch(
        `${import.meta.env.BASE_URL}voorbeelden/${naam}`,
      );
      if (!resultaat.ok) throw new Error(t("errors.exampleFailed"));
      const bytes = new Uint8Array(await resultaat.arrayBuffer());
      controleerPakket(bytes, soort);
      openDocument(soort, naam, bytes, {
        vingerafdruk: await vingerafdruk(naam, bytes),
      });
    });

  async function bevestigIfcx(naam: string, leesKop: () => Promise<Uint8Array>) {
    let akkoord = false;
    await bezigMet(async () => {
      akkoord = await importvragen.vraagIfcx(naam, leesSchemaversie(await leesKop()));
    });
    return akkoord;
  }

  async function openBestand(file: File, docs?: DocsBestand, toonDetails = false) {
    if (!file.size || file.size > 100 * 1024 * 1024) {
      meld(t("errors.fileSize"), null, "fout");
      return;
    }
    if (toonDetails && file.name.toLowerCase().endsWith(".ifcx") && !(await bevestigIfcx(
      file.name,
      async () => new Uint8Array(await file.slice(0, MAX_IFCX_KOP).arrayBuffer()),
    ))) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (kantoorModule(file.name) === "database") {
      openDatabaseBestand(file.name, bytes, "bestand");
      return;
    }
    if (isAgendabestand(file.name)) {
      openAgendabestand(file.name, bytes);
      return;
    }
    if (await importeer(file.name, bytes, null, docs)) noteerBrowser(file.name);
  }

  /**
   * Opent bytes in een nieuw tabblad; niet-eigen formaten gaan via conversie.
   * Waar als er een nieuw tabblad is geopend (met het werkbestand, als dat er is).
   */
  async function importeer(
    naam: string,
    bytes: Uint8Array,
    werkbestand: Werkbestand | null = null,
    docs?: DocsBestand,
  ) {
    const ext = naam.split(".").pop()?.toLowerCase();
    const soort = bestandssoort(ext ?? "");
    if (
      !ext ||
      (ext !== "ifcx" && (!soort || !staatDocumentToe(studio, soort)))
    ) {
      meld(
        neerzetMelding(naam) ?? t("errors.unsupportedFormat", { name: naam }),
        null,
        "fout",
      );
      return false;
    }
    let geopend = false;
    await bezigMet(async () => {
      try {
        const vinger = docs ? "docs:" + docs.id : await vingerafdruk(naam, bytes);
        // Hetzelfde document opnieuw openen activeert zijn tabblad; een sjabloon maakt telkens een kopie.
        if (!isSjabloon(naam) && tabs.openBestaand(vinger)) return;
        const resultaat = await bereidOpenen(naam, bytes, {
          converteer,
          runtimeBeschikbaar: async () =>
            tauri && (await conversieStatus()).gevonden,
          vraagCsv: importvragen.vraagCsv,
          vraagWachtwoord: importvragen.vraagWachtwoord,
          vraagGroot: importvragen.vraagGroot,
        });
        if (!resultaat) return;
        geopend = true;
        const { id } = openDocument(
          resultaat.soort,
          docs?.name ?? resultaat.naam,
          resultaat.bytes,
          {
            docs,
            alsNieuw: resultaat.alsNieuw,
            werkbestand,
            vingerafdruk: vinger,
            gewijzigd: resultaat.gewijzigd,
            rapport: resultaat.rapport,
            bron: resultaat.bron ?? null,
          },
        );
        if (resultaat.exportFormaat)
          tabs.werkBij(id, { exportFormaat: resultaat.exportFormaat });
        if (resultaat.voorstelling)
          zetVoorstellingBijOpenen((vorige) => new Set(vorige).add(id));
      } catch (error) {
        geopend = false;
        meld(t("errors.openFailed", { error: String(error) }), null, "fout");
      }
    });
    return geopend;
  }

  /** Bijlage uit Email Studio openen in een nieuw tabblad van de juiste module. */
  async function openUitEmail(naam: string, bytes: Uint8Array) {
    if (bezigRef.current) return;
    if (!bytes.length) {
      meld(t("errors.emptyAttachment"), null, "waarschuwing");
      return;
    }
    if (kantoorModule(naam) === "database") {
      openDatabaseBestand(naam, bytes, "bijlage");
      return;
    }
    await importeer(naam, bytes);
  }

  /** MDB/ACCDB in het Database-tabblad van dit venster (er is er hooguit één). */
  function openDatabaseBestand(
    naam: string,
    bytes: Uint8Array,
    wat: "bestand" | "bijlage",
  ) {
    if (!DatabaseStudio || (studio.module !== null && studio.module !== "email")) {
      meld(t("errors.unsupportedFormat", { name: naam }), null, "fout");
      return;
    }
    const bestaand = tabs.toestandRef.current.tabbladen.find(
      (t) => t.type === "module" && t.module === "database",
    );
    if (bestaand && tabs.isGewijzigd(bestaand)) {
      tabs.verwerk({ type: "activeer", id: bestaand.id });
      meld(
        t(
          wat === "bijlage"
            ? "errors.databaseModifiedAttachment"
            : "errors.databaseModifiedFile",
        ),
        bestaand.id,
        "waarschuwing",
      );
      return;
    }
    tabs.openModule("database");
    // Database Studio opent het zodra het paneel klaarstaat (prop startbestand).
    setDatabaseStart(new File([new Uint8Array(bytes)], naam));
  }

  /** Een .ics gaat naar de agenda in het E-mail-tabblad; die vraagt om bevestiging. */
  function openAgendabestand(naam: string, bytes: Uint8Array) {
    if (!agendaToegestaan) {
      meld(t("errors.unsupportedFormat", { name: naam }), null, "fout");
      return;
    }
    tabs.openModule("email");
    const bestand = new File([new Uint8Array(bytes)], naam);
    setAgendabestanden((lijst) => [...(lijst ?? []), bestand]);
  }

  /**
   * Bestand van het besturingssysteem (bestandskoppeling, "Openen met", tweede
   * start): een nieuw tabblad, of het bestaande tabblad als hetzelfde bestand
   * al openstaat; MDB/ACCDB gaan naar het Database-tabblad.
   */
  async function openSysteembestand(
    naam: string,
    lees: (alleenKop?: boolean) => Promise<Uint8Array>,
    werkbestand: Werkbestand | null,
    toonDetails: boolean,
  ) {
    // Wacht tot opslaan of een andere opening klaar is; niets valt weg.
    while (bezigRef.current) await new Promise((r) => setTimeout(r, 100));
    let bytes: Uint8Array;
    try {
      if (toonDetails && naam.toLowerCase().endsWith(".ifcx") && !(await bevestigIfcx(naam, () => lees(true)))) return false;
      // Een afbeelding die op een open document is gesleept, gaat dat document in (#17).
      if (await beeldNeerzetten.neem(naam, lees)) return false;
      bytes = await lees();
    } catch (error) {
      meld(
        t("errors.openFileFailed", { name: naam, error: String(error) }),
        null,
        "fout",
      );
      return false;
    }
    if (kantoorModule(naam) === "database") {
      // Database Studio werkt op een kopie; het pad is niet nodig.
      openDatabaseBestand(naam, bytes, "bestand");
      return false;
    }
    if (isAgendabestand(naam)) {
      // De agenda neemt de afspraken over; het pad is niet nodig.
      openAgendabestand(naam, bytes);
      return false;
    }
    return (
      (await importeer(naam, bytes, werkbestand)) &&
      !!werkbestand &&
      !isSjabloon(naam)
    );
  }
  // Gehoste bouw: het document dat de host (SuperCloud-werkplek) aanbiedt.
  useHostOpenen(openBestand, meldActief, () => openOpslaanAls());
  useNieuweWriterDocumenten((naam, bytes) => openDocument("docx", naam, bytes, { gewijzigd: true }));

  useSysteembestanden(openSysteembestand, (token) => {
    if (tabs.activeerWerkbestand(token)) herstelFocus();
  });

  // Ongelezen e-mail voor de vaste ingang op Start (hooguit eens per minuut).
  const emailTabblad = toestand.tabbladen.some(
    (t) => t.type === "module" && t.module === "email",
  );
  useEffect(() => {
    if (!opStart || emailTabblad) return;
    if (Date.now() - ongelezenGeteld.current < 60_000) return;
    ongelezenGeteld.current = Date.now();
    void import("../packages/email/src/backend")
      .then(({ ongelezenInInbox }) => ongelezenInInbox())
      .then(setEmailOngelezen)
      .catch(() => setEmailOngelezen(null));
  }, [opStart, emailTabblad]);

  const module = modules.find((item) => item.soort === actiefDocument?.soort);
  const vorigeTab = toestand.tabbladen.find((t) => t.id === toestand.vorige);
  const vorigDocument = vorigeTab?.type === "document" ? vorigeTab : null;
  const dialoogOpen =
    docsLijst !== null || verlaatvraag || opslaanAls !== null || herstel.open || importvragen.open;
  const editorInactief =
    dialoogOpen || !!verzending || (bezig && !opslaanBezig);
  const opslaanTabblad = toestand.tabbladen.find((t) => t.id === opslaanAls);
  const opslaanDocument =
    opslaanTabblad?.type === "document" ? opslaanTabblad : null;
  const titel = venstertitel(
    titelbron(actief),
    (sleutel, waarden) => t(sleutel, waarden),
    studio.module ? studio.naam : undefined,
  );
  useEffect(() => vensters.zetTitel(titel), [titel]);
  // Markdown als bewaarformaat: eenmalig per tabblad uitleg als melding.
  const markdownGemeld = useRef(new Set<number>());
  const markdownTabblad =
    actiefDocument?.soort === "docx" && actiefDocument.exportFormaat === "md"
      ? actiefDocument.id
      : null;
  useEffect(() => {
    if (markdownTabblad === null || markdownGemeld.current.has(markdownTabblad))
      return;
    markdownGemeld.current.add(markdownTabblad);
    meld(t("message.markdownNote"), markdownTabblad, "info");
  }, [markdownTabblad]);

  function paneel(tabblad: Tabblad, inhoud: ReactNode, klasse = "") {
    const zichtbaar = tabblad.id === actief?.id;
    return (
      <div
        key={tabblad.id}
        id={paneelId(tabblad.id)}
        role="tabpanel"
        aria-labelledby={tabId(tabblad.id)}
        className={"office-tabpaneel " + klasse}
        hidden={!zichtbaar}
        inert={!zichtbaar || editorInactief}
      >
        <LintPlek.Provider value={lintPlekken.get(tabblad.id) ?? null}>
          {inhoud}
        </LintPlek.Provider>
      </div>
    );
  }

  return (
    <>
      <div
        className="office"
        data-office-thema={thema}
        inert={dialoogOpen}
        data-module={actiefDocument?.soort ?? actieveModule ?? "start"}
      >
        <Titelbalk
          titel={titel}
          naarStart={toonStart}
          snel={
            <>
              <button
                type="button"
                className="office-snelknop"
                disabled={
                  bezig ||
                  (actiefDocument
                    ? !actiefDocument.gereed
                    : actieveModule !== "notities" && actieveModule !== "email")
                }
                onClick={opslaanToets}
                title={t("titleBar.saveTitle")}
                aria-label={t("common:save")}
              >
                <Save size={16} />
              </button>
              <button
                type="button"
                className="office-snelknop"
                disabled={
                  bezig || (actieveModule === "database" && !databaseGereed)
                }
                onClick={kiesBestand}
                title={
                  actieveModule === "notities"
                    ? t("header.openNotesBackupTitle")
                    : actieveModule === "database"
                      ? t("header.openDatabaseTitle")
                      : t("header.openFileTitle")
                }
                aria-label={
                  actieveModule === "notities"
                    ? t("header.addBackup")
                    : t("common:open")
                }
              >
                <FolderOpen size={16} />
              </button>
              <button
                type="button"
                className="office-snelknop"
                disabled={bezig || !actiefDocument?.gereed}
                onClick={() => openOpslaanAls()}
                title={t("header.saveAsTitle")}
                aria-label={
                  opslaanBezig ? t("header.busy") : t("header.saveAs")
                }
              >
                <SaveAll size={16} />
              </button>
            </>
          }
          rechts={
            <>
              <VensterMenu
                tabs={tabs}
                activeer={(id) => wissel(id, true)}
                nieuwVenster={vensters.nieuwVenster}
              />
              <ThemaKnop thema={thema} wissel={wisselThema} />
              <button
                type="button"
                className="office-iconknop"
                onClick={toonInstellingen}
                title={t("titleBar.settings")}
                aria-label={t("titleBar.settings")}
              >
                <SlidersHorizontal size={16} />
              </button>
            </>
          }
        />
        {/* Linten van alle tabbladen; alleen dat van het actieve tabblad is zichtbaar. */}
        <div className="office-lintvlak" hidden={opStart}>
          {[...toestand.tabbladen]
            .sort((a, b) => a.id - b.id)
            .map((tabblad) => (
              <LintSlot
                key={tabblad.id}
                id={tabblad.id}
                soort={
                  tabblad.type === "document" ? tabblad.soort : tabblad.module
                }
                zichtbaar={tabblad.id === actief?.id}
                inactief={editorInactief || (tabblad.type === "document" && (!!tabblad.docs?.readOnly || !!tabblad.kamerAlleenLezen))}
                registreer={registreerLintPlek}
              />
            ))}
        </div>
        <TabBalk
          tabbladen={toestand.tabbladen}
          actief={toestand.actief}
          activeer={(id, focus) => wissel(id, focus)}
          sluit={(ids) => void sluit(ids)}
          verplaats={(id, naar) =>
            tabs.verwerk({ type: "verplaats", id, naar })
          }
          nieuw={toonStart}
          extraMenu={vensters.menu}
          losgesleept={vensters.losgesleept}
        />
        <input
          hidden
          ref={input}
          type="file"
          accept={eigenInvoerformaten}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void openBestand(file, undefined, true);
          }}
        />
        <div className="office-werkvlak">
          {/* Vaste volgorde op id: herschikken mag de editors niet verplaatsen in de DOM. */}
          {[...toestand.tabbladen]
            .sort((a, b) => a.id - b.id)
            .map((tabblad) => {
              const zichtbaar = tabblad.id === actief?.id;
              if (tabblad.type === "document") {
                const koppeling = tabs.koppeling(tabblad.id);
                return paneel(
                  tabblad,
                  <EditorGrens>
                    <Suspense
                      fallback={
                        <p className="office-loading">{t("loading.editor")}</p>
                      }
                    >
                      <Editor
                        soort={tabblad.soort}
                        bytes={tabblad.bytes}
                        naam={tabblad.naam}
                        gewijzigd={koppeling.gewijzigd}
                        kamerRecht={alleenLezen => {
                          if (!!tabblad.kamerAlleenLezen !== alleenLezen)
                            tabs.werkBij(tabblad.id, { kamerAlleenLezen: alleenLezen });
                        }}
                        fout={koppeling.fout}
                        melding={koppeling.melding}
                        registreer={koppeling.registreer}
                        opslaan={async () => { await opslaan(tabblad.id); }}
                        bestandsmenu={toonStart}
                        inactief={!zichtbaar || editorInactief}
                        docs={tabblad.docs}
                        zichtbaar={zichtbaar}
                        voorstellingBijOpenen={voorstellingBijOpenen.has(tabblad.id)}
                        voorstellingKeuzeGedaan={() =>
                          zetVoorstellingBijOpenen((vorige) => {
                            if (!vorige.has(tabblad.id)) return vorige;
                            const nieuw = new Set(vorige);
                            nieuw.delete(tabblad.id);
                            return nieuw;
                          })
                        }
                        zoom={koppeling.zoom}
                        bestandKoppeling={async (adres) => {
                          if (!tauri) throw new Error("link-browser");
                          const { invoke } = await import("@tauri-apps/api/core");
                          await invoke("open_documentkoppeling", { adres, brontoken: tabblad.werkbestand?.token ?? null });
                        }}
                      />
                    </Suspense>
                  </EditorGrens>,
                  "office-editor",
                );
              }
              if (tabblad.module === "notities")
                return paneel(
                  tabblad,
                  <Suspense
                    fallback={
                      <p className="office-loading">{t("loading.notes")}</p>
                    }
                  >
                    <NotitiesStudio
                      bestandsmenu={toonStart}
                      inactief={!zichtbaar || dialoogOpen}
                      registreer={registreerNotities}
                      onOnopgeslagen={notitiesBewerkt}
                    />
                  </Suspense>,
                );
              if (tabblad.module === "database" && DatabaseStudio)
                return paneel(
                  tabblad,
                  <Suspense fallback={null}><DatabaseStudio
                    bestandsmenu={toonStart}
                    inactief={!zichtbaar || dialoogOpen}
                    registreerOpenen={registreerDatabaseOpenen}
                    bewaarUitvoer={bewaarDatabaseUitvoer}
                    bewaarBinair={bewaarDatabaseBinair}
                    gewijzigd={databaseBewerkt}
                    startbestand={databaseStart}
                    startbestandGelezen={databaseStartGelezen}
                  /></Suspense>,
                );
              return paneel(
                tabblad,
                <Suspense
                  fallback={
                    <p className="office-loading">{t("loading.email")}</p>
                  }
                >
                  <EmailStudio
                    bestandsmenu={toonStart}
                    inactief={!zichtbaar || dialoogOpen || !!verzending}
                    onOnverzonden={emailBewerkt}
                    openInKantoor={(naam, bytes) =>
                      void openUitEmail(naam, bytes)
                    }
                    melding={(tekst) =>
                      meld(tekst, tabblad.id, raadToon(tekst))
                    }
                    ongelezen={setEmailOngelezen}
                    registreer={registreerEmail}
                    agendabestanden={agendabestanden}
                    agendabestandenGelezen={agendabestandenGelezen}
                  />
                </Suspense>,
              );
            })}
          <div
            id={paneelId(null)}
            role="tabpanel"
            aria-labelledby={tabId(null)}
            className="office-tabpaneel office-backstage"
            hidden={!opStart}
            inert={!opStart}
          >
            {studio.module ? (
              <StudioStart
                studio={studio}
                bezig={bezig}
                terug={vorigeTab ? () => wissel(vorigeTab.id, true) : undefined}
                open={kiesDocument}
                nieuw={(soort) => void nieuw(soort)}
                voorbeeld={(soort) => void voorbeeld(soort)}
                openModule={(module) => tabs.openModule(module)}
                acties={
                  vorigDocument?.gereed ? (
                    <>
                      <button
                        disabled={bezig}
                        onClick={() => void opslaan(vorigDocument.id)}
                      >
                        <Save size={18} />
                        {t("common:save")}
                      </button>
                      <button
                        disabled={bezig}
                        onClick={() => openOpslaanAls(vorigDocument.id)}
                      >
                        <SaveAll size={18} />
                        {t("header.saveAs")}
                      </button>
                      <button
                        disabled={bezig}
                        onClick={() => {
                          wissel(vorigDocument.id, true);
                          requestAnimationFrame(() => vraagAfdrukvoorbeeld());
                        }}
                      >
                        {t("backstage:start.print")}
                      </button>
                      {vorigDocument.soort === "docx" && (
                        <button
                          disabled={bezig}
                          onClick={() =>
                            toonDocumentInfo(() =>
                              wissel(vorigDocument.id, true),
                            )
                          }
                        >
                          {t("backstage:start.info")}
                        </button>
                      )}
                      <button
                        disabled={bezig}
                        onClick={() => void verzendAlsBijlage(vorigDocument.id)}
                      >
                        {t("backstage:start.sendAsAttachment")}
                      </button>
                    </>
                  ) : undefined
                }
              />
            ) : (
              <StartScherm
                bezig={bezig}
                terug={vorigeTab ? () => wissel(vorigeTab.id, true) : undefined}
                open={kiesDocument}
                nieuw={(soort) => void nieuw(soort)}
                voorbeeld={(soort) => void voorbeeld(soort)}
                galerij={
                  <SjabloonGalerij
                    bezig={bezig}
                    open={(soort, _naam, bytes) => void openSjabloon(soort, bytes)}
                    huidig={(() => {
                      const serialiseer = vorigDocument?.gereed ? tabs.serialiseerder(vorigDocument.id) : null;
                      return vorigDocument && serialiseer
                        ? { naam: vorigDocument.naam, soort: vorigDocument.soort, bytes: serialiseer }
                        : undefined;
                    })()}
                    meld={(tekst, toon = "info") => meld(tekst, null, toon === "fout" ? "fout" : "succes")}
                  />
                }
                openNotities={() => tabs.openModule("notities")}
                openDatabase={DatabaseStudio ? () => tabs.openModule("database") : undefined}
                openEmail={() => tabs.openModule("email")}
                emailOngelezen={emailOngelezen}
                bewaar={
                  vorigDocument?.gereed
                    ? () => openOpslaanAls(vorigDocument.id)
                    : undefined
                }
                opslaan={
                  vorigDocument?.gereed
                    ? () => void opslaan(vorigDocument.id)
                    : undefined
                }
                afdrukken={
                  vorigDocument?.gereed
                    ? () => {
                        // Eerst terug naar het document: het voorbeeld drukt de zichtbare editor af.
                        wissel(vorigDocument.id, true);
                        requestAnimationFrame(() => vraagAfdrukvoorbeeld());
                      }
                    : undefined
                }
                info={
                  vorigDocument?.gereed && vorigDocument.soort === "docx"
                    ? () =>
                        toonDocumentInfo(() => wissel(vorigDocument.id, true))
                    : undefined
                }
                verzend={
                  vorigDocument?.gereed
                    ? () => void verzendAlsBijlage(vorigDocument.id)
                    : undefined
                }
              />
            )}
          </div>
        </div>
        <Statusbalk
          soort={actiefDocument?.soort ?? actieveModule}
          moduleNaam={
            (studio.module ? studio.naam : undefined) ??
            module?.naam ??
            (actieveModule === "notities"
              ? "Open Notities Studio"
              : actieveModule === "database"
                ? "Open Database Studio"
                : actieveModule === "email"
                  ? "OpenAEC Email Studio"
                  : "OpenAEC Office Studio")
          }
          document={actiefDocument}
          databaseGewijzigd={
            actief?.type === "module" && actief.module === "database"
              ? tabs.isGewijzigd(actief)
              : null
          }
          emailOngelezen={emailOngelezen}
          aantalGewijzigd={aantalGewijzigd}
          versieLabel={versie.label}
        />
        <Meldingen
          meldingen={zichtbareMeldingen(tabs.meldingen, toestand.actief)}
          sluit={tabs.sluitMelding}
        />
        {verzending && (
          <Suspense fallback={null}>
            <VerzendAlsBijlage
              naam={verzending.naam}
              bytes={verzending.bytes}
              sluit={() => {
                setVerzending(null);
                setVerzendingOnverzonden(false);
              }}
              melding={(tekst) => meld(tekst, null, raadToon(tekst))}
              onOnverzonden={setVerzendingOnverzonden}
              registreer={registreerVerzending}
            />
          </Suspense>
        )}
      </div>
      {importvragen.venster}
      {tabs.verlaatvraag && (
        <VerlaatDialoog
          naam={tabs.verlaatvraag.naam}
          kanOpslaan={tabs.verlaatvraag.kanOpslaan}
          overige={tabs.verlaatvraag.overige}
          antwoord={tabs.beantwoord}
          vorigeFocus={vorigeFocus.current}
        />
      )}
      <AfdrukvoorbeeldHost meld={meldActief} />
      <Werkruimtehulp soort={actiefDocument?.soort ?? actieveModule} />
      {herstel.dialoog}
      {neerzetzone}
      {docsLijst !== null && <DocsKiezer bestanden={docsLijst} sluit={() => setDocsLijst(null)} open={async id => {
        setDocsLijst(null);
        try {
          const bestand = await openDocsBestand(docsHost()!, id);
          await openBestand(bestand.file, bestand.docs, true);
        } catch (e) { meld(t("errors.openFailed", { error: String(e) }), null, "fout"); }
      }} />}
      {opslaanDocument && (
        <OpslaanAlsDialoog
          soort={opslaanDocument.soort}
          naam={
            opslaanKeuzes.current.get(opslaanDocument.id)?.naam ??
            opslaanDocument.naam
          }
          formaat={
            opslaanKeuzes.current.get(opslaanDocument.id)?.ext ??
            opslaanDocument.exportFormaat
          }
          verlies={(formaat, route, metWachtwoord) =>
            verliesrapport(
              opslaanDocument.bytes,
              opslaanDocument.soort,
              formaat,
              route,
              {
                versleuteld: !!opslaanDocument.bron?.versleuteling,
                wachtwoord: metWachtwoord,
                macros: !!opslaanDocument.bron?.macro?.heeftVba,
              },
            )
          }
          versleuteld={!!opslaanDocument.bron?.versleuteling}
          macros={!!opslaanDocument.bron?.macro}
          wachtwoord={wachtwoorden.current.get(opslaanDocument.id) ?? undefined}
          bladen={editorKoppeling(opslaanDocument.soort)?.bladen?.() ?? null}
          dias={editorKoppeling(opslaanDocument.soort)?.dias?.() ?? null}
          vorigeFocus={vorigeFocus.current}
          annuleer={() => {
            setOpslaanAls(null);
            beantwoordOpslaanAls(false);
          }}
          bevestig={(keuze) => {
            // Het wachtwoord geldt voor het werkbestand in het eigen formaat.
            if (keuze.ext === opslaanDocument.soort || keuze.ext === "ifcx")
              wachtwoorden.current.set(
                opslaanDocument.id,
                keuze.wachtwoord ?? null,
              );
            opslaanKeuzes.current.set(opslaanDocument.id, keuze);
            tabs.werkBij(opslaanDocument.id, { exportFormaat: keuze.ext });
            setOpslaanAls(null);
            void opslaan(opslaanDocument.id, true).then(beantwoordOpslaanAls);
          }}
        />
      )}
    </>
  );
}
