/**
 * Opdrachten voor paginanummers, kop- en voettekst, pagina-indeling,
 * kolommen, inhoudsopgave en noten. Waar de engine een opdracht heeft
 * (sectie-einde even/oneven) gaat het via de engine; de rest via de
 * pakketroute: document opslaan, OOXML bewerken en de editor herladen.
 */
import { useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useDocxCommand, useDocxCommands, type DocxEditorRef } from "@betteroffice/docx-react";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { RibbonFout } from "../../../Ribbon";
import { huidigeTaal } from "../../../i18n/config";
import { engineVertalingDirect } from "../../../i18n/engine";
import { meldWijziging, useEditorApi, useEditorZichtbaar, zichtbaarElement } from "../../../lint/editorApi";
import { meldOpdrachtAan } from "../../menu/opdrachten";
import { useSneltoetsen } from "../../../lint/sneltoetsen";
import { actieveSectie } from "../actieveSectie";
import {
  FORMATEN,
  MARGES,
  leesSecties,
  tekstbreedteVan,
  voegKolomeindeIn,
  voegSectieEindeIn,
  wijzigSecties,
  zetKolomVoorkeur,
  type Afdrukstand,
  type Formaat,
  type KolomVoorkeur,
  type Kolommen,
  type MargeVoorkeur,
  type Marges,
} from "../secties.ts";
import {
  koppelAanVorige,
  leesKopVoet,
  verwijderKopVoet,
  verwijderPaginanummers,
  voegPaginanummerIn,
  voegVeldInBijMarkering,
  zetEerstePaginaAnders,
  zetEvenOnevenAnders,
  zetKopVoetAfstand,
  zorgVoorKopVoet,
  type KopVoetSoort,
  type PaginanummerOpties,
} from "../kopvoet.ts";
import { STANDAARD_INHOUD, heeftBijschriftLijst, leesInhoudsopgave, verwijderInhoudsopgave, voegInhoudsopgaveIn, werkInhoudsopgaveBij, zetBijschriftLijst, type InhoudOpties } from "../inhoudsopgave.ts";
import { converteerNoten, leesNootInstellingen, voegNootIn, zetNootInstellingen, type NootSoort } from "../noten.ts";
import { bewerkKopVoet, haalAlineas, haalKoppen, haalNoten, herstelPlek, kopVoetActief, leesPlek, sectieStand, sluitKopVoet, volgKopVoetOpening, wachtOpIndeling, zetMarkering, type NootInfo } from "./engine.ts";
import { leesMelding, herladenBevestigd, neemBeurt, neemTaak, onthoudBevestiging, planNaHerladen, sluitMelding, toonMelding, volgMelding, type NaHerladen } from "./staat.ts";
import {
  AfstandDialoog,
  BevestigHerladen,
  BijwerkenDialoog,
  InhoudDialoog,
  KolommenDialoog,
  NootDialoog,
  NootInstellingenDialoog,
  NotenLijst,
  PaginanummerDialoog,
} from "./Dialogen.tsx";
import "./pagina.css";

const tekst = (e: unknown) => (e instanceof Error ? e.message : String(e));

interface Pakketopdracht {
  /** Voor meldingen, bijvoorbeeld "Paginanummers ingevoegd" (al vertaald). */
  klaar: string;
  /** Insert at the cursor, or use the section pinned before confirmation. */
  cursor?: "nodig" | "sectie";
  werk: (bytes: Uint8Array, plek: { markering: string | null; sectie: number }) => Uint8Array | null;
  /** Na herladen en indelen (bijvoorbeeld paginanummers van de inhoudsopgave nalopen). */
  na?: NaHerladen;
  /** Als `werk` niets hoefde te veranderen (null): in plaats van alleen de focus terug. */
  ongewijzigd?: (editor: DocxEditorRef) => void;
}

/** Het lint wordt bij herladen opnieuw gemount en springt dan naar Start; onthoud het tabblad. */
const actiefLintTab = () =>
  // Niet via zichtbaarElement: met een open venster is het lint `inert`.
  [...document.querySelectorAll<HTMLElement>(".ribbon-tabknoppen [role='tab'][aria-selected='true']")].find((t) => !t.closest("[hidden]") && t.getClientRects().length > 0)?.textContent ?? null;
function herstelLintTab(naam: string | null) {
  if (!naam) return;
  const tabs = [...document.querySelectorAll<HTMLElement>(".ribbon-tabknoppen [role='tab']")].filter((t) => !t.closest("[inert], [hidden]") && t.getClientRects().length > 0);
  const tab = tabs.find((t) => t.textContent === naam);
  if (tab && tab.getAttribute("aria-selected") !== "true") tab.click();
}

/** Wacht na herladen tot het lint en de nieuwe editor gereed zijn en voert de geplande taak uit. */
function useNaHerladen() {
  const apis = useEditorApi();
  const fout = useContext(RibbonFout);
  const recent = useRef({ apis, fout });
  recent.current = { apis, fout };
  // Alleen bij het mounten: het lint wordt bij herladen opnieuw gemount.
  useEffect(() => {
    let gestopt = false;
    const probeer = (n: number) => {
      if (gestopt) return;
      const { apis, fout } = recent.current;
      const herlaad = apis.herlaad;
      const gepland = herlaad ? neemTaak(herlaad) : undefined;
      if (!herlaad || !gepland) return;
      const api = apis.tekst();
      if (api && api !== gepland.oud && api.getDocument()) {
        // Ook uitvoeren als dit lint intussen opnieuw gemount is: de taak werkt op de editor zelf.
        void wachtOpIndeling(api)
          .then(() => gepland.taak(api))
          .catch((e) => fout(tekst(e)));
        return;
      }
      // Nog niet gereed: terugleggen en straks opnieuw.
      planNaHerladen(herlaad, gepland.taak, gepland.oud);
      if (n > 0) setTimeout(() => probeer(n - 1), 200);
    };
    probeer(150);
    return () => {
      gestopt = true;
    };
  }, []);
}

/** De korte melding onderaan (overleeft het herladen van het lint). */
function Melding() {
  const m = useSyncExternalStore(volgMelding, leesMelding, leesMelding);
  const { t } = useTranslation("writer");
  if (!m) return null;
  return createPortal(
    <div className={`pagina-melding ${m.soort === "fout" ? "is-fout" : ""}`} role={m.soort === "fout" ? "alert" : "status"}>
      <span>{m.tekst}</span>
      <button type="button" aria-label={t("page.reload.closeNotice")} onClick={sluitMelding}>
        <X size={14} />
      </button>
    </div>,
    document.body,
  );
}

/** Begint de tekst van een open venster met de titel van het watermerkvenster van de engine? */
function isWatermerkVenster(tekst: string) {
  const titels = new Set(["Watermerk", "Watermark"]);
  const titel = engineVertalingDirect(huidigeTaal())?.tekst.dialogs?.watermark?.title;
  if (titel) titels.add(titel);
  const begin = tekst.trimStart();
  return [...titels].some((t) => begin.startsWith(t));
}

export function usePagina() {
  // Ook voor de lintcomponent die usePagina gebruikt: een taalwissel tekent opnieuw (kopVoetTab, verwijzingenTab).
  const { t } = useTranslation("writer");
  const apis = useEditorApi();
  const opdrachten = useDocxCommands();
  const fout = useContext(RibbonFout);
  const bewerkbaar = useDocxCommand("insertPageBreak").state.enabled;
  const [venster, setVenster] = useState<ReactNode>(null);
  const [kopVoet, setKopVoet] = useState(false);
  useNaHerladen();

  // Volg of de engine in de bewerkmodus voor kop/voettekst staat.
  useEffect(() => {
    const vlak = zichtbaarElement<HTMLElement>(".office-tekst") ?? document.body;
    let wasActief = false;
    const kijk = () => {
      const actief = kopVoetActief();
      setKopVoet(actief);
      if (actief && !wasActief) herstelLintTab(t("page.headerFooter.tab"));
      wasActief = actief;
    };
    kijk();
    const waarnemer = new MutationObserver(kijk);
    waarnemer.observe(vlak, { childList: true, subtree: true });
    return () => waarnemer.disconnect();
  }, [t]);

  const api = () => apis.tekst();
  const sluit = () => {
    setVenster(null);
    api()?.focus();
  };
  const klaarVoor = () => {
    const herlaad = apis.herlaad;
    const editor = api();
    if (!herlaad || !editor?.getDocument()) throw new Error(t("page.errors.notReady"));
    return { herlaad, editor };
  };

  /** Vraagt (één keer) of herladen goed is. */
  function bevestigd(titel: string): Promise<boolean> {
    if (herladenBevestigd()) return Promise.resolve(true);
    return new Promise((klaar) => {
      setVenster(
        <BevestigHerladen
          titel={titel}
          sluit={() => {
            setVenster(null);
            klaar(false);
          }}
          bevestig={(altijd) => {
            onthoudBevestiging(altijd);
            setVenster(null);
            klaar(true);
          }}
        />,
      );
    });
  }

  /** De pakketroute: markering (optioneel), opslaan, bewerken, herladen. */
  async function pakket(o: Pakketopdracht) {
    // Eén bewerking tegelijk: een tweede klik wacht tot de vorige herladen is.
    const vrij = await neemBeurt();
    let doorgegeven = false;
    try {
      const { herlaad, editor } = klaarVoor();
      // Pin the section before confirmation moves focus. A shared header or
      // note marker cannot identify the visible section by package part alone.
      const gekozenSectie = o.cursor === "sectie" ? actieveSectie(editor)?.index : undefined;
      if (o.cursor === "sectie" && gekozenSectie === undefined) throw new Error(t("page.errors.cursorLost"));
      if (!(await bevestigd(t("page.reload.confirmTitle")))) {
        editor.focus();
        return;
      }
      // Vóór de markering: de plek telt vanaf het eind, de markering valt dan weg.
      const plek = await leesPlek(editor);
      let markering: Awaited<ReturnType<typeof zetMarkering>> = null;
      if (o.cursor === "nodig") {
        markering = bewerkbaar || kopVoetActief() ? await zetMarkering(editor) : null;
        if (!markering && o.cursor === "nodig") throw new Error(t("page.errors.cursorFirst"));
      }
      let bytes: Uint8Array;
      let uit: Uint8Array | null;
      try {
        bytes = await herlaad.bytes();
        let sectie = gekozenSectie ?? -1;
        if (sectie < 0) sectie = Math.max(0, leesSecties(bytes).length - 1);
        uit = o.werk(bytes, { markering: o.cursor === "nodig" ? markering!.markering : null, sectie });
      } catch (e) {
        markering?.ongedaan();
        throw e;
      }
      if (!uit) {
        markering?.ongedaan();
        if (o.ongewijzigd) o.ongewijzigd(editor);
        else editor.focus();
        return;
      }
      const lintTab = actiefLintTab();
      planNaHerladen(herlaad, async (nieuw) => {
        try {
          herstelLintTab(lintTab);
          await herstelPlek(nieuw, plek, "eind");
          toonMelding(t("page.reload.doneNotice", { done: o.klaar }));
          await o.na?.(nieuw);
        } finally {
          vrij();
        }
      }, editor);
      doorgegeven = true;
      setVenster(null);
      herlaad.vervang(uit);
    } catch (e) {
      fout(tekst(e));
      api()?.focus();
    } finally {
      if (!doorgegeven) vrij();
    }
  }

  // --- Paginanummers en kop/voet -------------------------------------------

  function paginanummer(opties: PaginanummerOpties) {
    if (opties.positie === "cursor")
      return void pakket({
        klaar: t("page.done.pageNumberInserted"),
        cursor: "nodig",
        werk: (b, { markering }) => voegVeldInBijMarkering(b, markering!, opties.vorm),
      });
    void pakket({
      klaar: t("page.done.pageNumbersInserted"),
      cursor: opties.doel === -1 ? "sectie" : undefined,
      werk: (b, { sectie }) => voegPaginanummerIn(b, { ...opties, doel: opties.doel === -1 ? sectie : (opties.doel ?? "alle") }),
    });
  }
  function paginanummerVenster(begin: Partial<PaginanummerOpties> = {}) {
    setVenster(<PaginanummerDialoog begin={begin} secties={sectieStand(api()).aantalSecties} sluit={sluit} bevestig={paginanummer} />);
  }
  const paginanummersWeg = () => void pakket({ klaar: t("page.done.pageNumbersRemoved"), werk: (b) => verwijderPaginanummers(b) });
  const eersteAnders = (aan: boolean) => void pakket({ klaar: t(aan ? "page.done.firstPageDifferent" : "page.done.firstPageSame"), cursor: "sectie", werk: (b, { sectie }) => zetEerstePaginaAnders(b, sectie, aan) });
  const evenOneven = (aan: boolean) => void pakket({ klaar: t(aan ? "page.done.evenOddDifferent" : "page.done.evenOddSame"), werk: (b) => zetEvenOnevenAnders(b, aan) });
  const koppel = (soort: KopVoetSoort, gekoppeld: boolean) =>
    void pakket({
      klaar: t(
        soort === "header"
          ? gekoppeld
            ? "page.done.headerLinked"
            : "page.done.headerUnlinked"
          : gekoppeld
            ? "page.done.footerLinked"
            : "page.done.footerUnlinked",
      ),
      cursor: "sectie",
      werk: (b, { sectie }) => koppelAanVorige(b, sectie, soort, gekoppeld),
    });
  const kopVoetWeg = (soort: KopVoetSoort) =>
    void pakket({ klaar: t(soort === "header" ? "page.done.headerRemoved" : "page.done.footerRemoved"), cursor: "sectie", werk: (b, { sectie }) => verwijderKopVoet(b, sectie, soort) });
  async function afstandVenster() {
    try {
      const { herlaad, editor } = klaarVoor();
      const actief = actieveSectie(editor);
      if (!actief) throw new Error(t("page.errors.cursorLost"));
      const stand = leesKopVoet(await herlaad.bytes());
      const s = stand.secties[actief.index];
      if (!s) throw new Error(t("page.errors.cursorLost"));
      setVenster(
        <AfstandDialoog
          koptekst={s.koptekst}
          voettekst={s.voettekst}
          sluit={sluit}
          bevestig={(a) => void pakket({ klaar: t("page.done.distanceChanged"), werk: (b) => zetKopVoetAfstand(b, actief.index, a) })}
        />,
      );
    } catch (e) {
      fout(tekst(e));
    }
  }
  function bewerk(soort: KopVoetSoort) {
    const editor = api();
    if (!editor) return;
    const actief = actieveSectie(editor);
    if (!actief) return fout(t("page.errors.cursorLost"));
    const sectie = actief.eigenschappen;
    const refs = soort === "header" ? sectie?.headerReferences : sectie?.footerReferences;
    const kop = soort === "header";
    const pagina = editor.getCurrentPage();
    const openen = (e: DocxEditorRef) => {
      const stop = volgKopVoetOpening(() => fout(t(kop ? "page.errors.headerNotOpened" : "page.errors.footerNotOpened")));
      if (!bewerkKopVoet(e, soort, pagina)) {
        stop();
        return fout(t(kop ? "page.errors.headerOpenFailed" : "page.errors.footerOpenFailed"));
      }
    };
    // Eerste pagina anders / even en oneven: die pagina's tonen een eigen onderdeel.
    const stand = sectieStand(editor);
    const nodig = ["default", ...(stand.titelpagina ? ["first"] : []), ...(stand.evenOneven ? ["even"] : [])];
    if (nodig.every((t) => refs?.some((r) => (r.type ?? "default") === t))) return openen(editor);
    // Nog geen (passende) kop/voettekst: eerst een lege toevoegen (pakketroute), daarna openen.
    void pakket({
      klaar: t(kop ? "page.done.headerAdded" : "page.done.footerAdded"),
      cursor: "sectie",
      werk: (b, { sectie: s }) => zorgVoorKopVoet(b, s, soort),
      na: (nieuw) => {
        setTimeout(() => openen(nieuw), 300);
      },
      ongewijzigd: openen,
    });
  }
  function sluitBewerken() {
    if (!sluitKopVoet()) {
      // Terugval: Esc in de editor.
      const doel = document.activeElement ?? document.body;
      doel.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    }
    api()?.focus();
  }

  // --- Pagina-indeling --------------------------------------------------------

  const sectieWijziging = (klaar: string, w: Parameters<typeof wijzigSecties>[2]) =>
    void pakket({ klaar, cursor: "sectie", werk: (b, { sectie }) => wijzigSecties(b, sectie, w) });
  // Marges slepen op de liniaal (#47): de sectie van de cursor, via de pakketroute.
  const zichtbaar = useEditorZichtbaar();
  const recentSectie = useRef(sectieWijziging);
  recentSectie.current = sectieWijziging;
  useEffect(() => {
    if (!zichtbaar) return;
    return meldOpdrachtAan("paginamarges", ({ gegevens }) => {
      const m = gegevens as Partial<Marges> | undefined;
      if (m && Object.keys(m).length) recentSectie.current(t("page.done.marginsChanged"), { marges: m });
    });
  }, [zichtbaar, t]);
  const marges = (v: MargeVoorkeur) =>
    sectieWijziging(t("page.done.marginsSet", { name: t(`page.layout.marginPresets.${MARGES[v].sleutel}`) }), { marges: MARGES[v].marges });
  const afdrukstand = (a: Afdrukstand) => sectieWijziging(t(a === "liggend" ? "page.done.landscape" : "page.done.portrait"), { afdrukstand: a });
  const formaat = (f: Formaat) => sectieWijziging(t("page.done.paperSize", { name: FORMATEN[f].naam }), { formaat: FORMATEN[f] });
  const kolommen = (v: KolomVoorkeur) =>
    void pakket({ klaar: t("page.done.columnsSet"), cursor: "sectie", werk: (b, { sectie }) => zetKolomVoorkeur(b, sectie, v) });
  async function kolommenVenster() {
    try {
      const { herlaad, editor } = klaarVoor();
      const actief = actieveSectie(editor);
      if (!actief) throw new Error(t("page.errors.cursorLost"));
      const bytes = await herlaad.bytes();
      const lijst = leesSecties(bytes);
      const s = lijst[actief.index];
      if (!s) throw new Error(t("page.errors.cursorLost"));
      setVenster(
        <KolommenDialoog
          begin={s.kolommen}
          breedte={tekstbreedteVan(s)}
          secties={sectieStand(editor).aantalSecties}
          sluit={sluit}
          bevestig={(k: Kolommen, doel) =>
            void pakket({ klaar: t("page.done.columnsSet"), werk: (b) => wijzigSecties(b, doel === "alle" ? "alle" : actief.index, { kolommen: k }) })
          }
        />,
      );
    } catch (e) {
      fout(tekst(e));
    }
  }
  const kolomeinde = () => void pakket({ klaar: t("page.done.columnBreakInserted"), cursor: "nodig", werk: (b, { markering }) => voegKolomeindeIn(b, markering!) });
  /**
   * Sectie-einde (volgende, even of oneven pagina, of doorlopend). Pakketroute:
   * de engine voegt het via `insertSectionBreak*` wel in, maar kan het daarna
   * niet tekenen ("unsupported embed"); zie engine-verzoeken.
   */
  const SECTIE_EINDE = {
    nextPage: "page.done.sectionBreakNextPage",
    continuous: "page.done.sectionBreakContinuous",
    evenPage: "page.done.sectionBreakEvenPage",
    oddPage: "page.done.sectionBreakOddPage",
  } as const;
  const sectieEinde = (soort: keyof typeof SECTIE_EINDE) =>
    void pakket({
      klaar: t(SECTIE_EINDE[soort]),
      cursor: "nodig",
      werk: (b, { markering }) => voegSectieEindeIn(b, markering!, soort),
    });
  const paginaInstelling = () => {
    void opdrachten.execute("pageSetup", null).then((r) => {
      if (!r.ok) fout(r.failure.message);
    });
  };
  /**
   * Watermerk via het venster van de engine. Die meldt het toepassen niet als
   * wijziging (geen onChange; engine-verzoek), waardoor het document als
   * opgeslagen gold. Zolang het venster open is kijken we of het document
   * verandert en melden dat dan zelf.
   */
  const watermerk = () => {
    const voor = api()?.getDocument();
    void opdrachten.execute("watermark", null).then((r) => {
      if (!r.ok) return fout(r.failure.message);
      let gezien = false;
      const klok = setInterval(() => {
        const open = [...document.querySelectorAll<HTMLElement>("[role='dialog']")].some((d) => d.getClientRects().length && isWatermerkVenster(d.textContent ?? ""));
        gezien ||= open;
        const nu = api()?.getDocument();
        if (nu && voor && nu !== voor && apis.herlaad) {
          meldWijziging(apis.herlaad);
          clearInterval(klok);
        } else if (gezien && !open) clearInterval(klok);
      }, 300);
      // Nooit eindeloos: na tien minuten stoppen.
      setTimeout(() => clearInterval(klok), 600000);
    });
  };

  // --- Inhoudsopgave ----------------------------------------------------------

  /** Na herladen: paginanummers nalopen met de nieuwe indeling (de inhoudsopgave zelf neemt ruimte in). */
  const nalopen = (werk: (bytes: Uint8Array, editor: DocxEditorRef) => Promise<{ bytes: Uint8Array; gewijzigd: boolean }>): NaHerladen => async (nieuw) => {
    const herlaad = apis.herlaad;
    if (!herlaad) return;
    const plek = await leesPlek(nieuw);
    const r = await werk(await herlaad.bytes(), nieuw);
    if (!r.gewijzigd) return;
    const lintTab = actiefLintTab();
    // Wachten tot ook dit herladen klaar is: pas dan mag een volgende bewerking.
    await new Promise<void>((klaar) => {
      planNaHerladen(
        herlaad,
        async (n) => {
          try {
            herstelLintTab(lintTab);
            await herstelPlek(n, plek, "eind");
          } finally {
            klaar();
          }
        },
        nieuw,
      );
      herlaad.vervang(r.bytes);
    });
  };
  const tocNalopen = nalopen(async (b, n) => werkInhoudsopgaveBij(b, await haalKoppen(n), "paginas"));
  /** Lijst met figuren of tabellen: invoegen bij de cursor, of de bestaande lijst op zijn plek bijwerken. */
  async function bijschriftLijst(label: string) {
    try {
      const { herlaad, editor } = klaarVoor();
      const bestaat = heeftBijschriftLijst(await herlaad.bytes(), label);
      const alineas = await haalAlineas(editor);
      void pakket({
        klaar: t(bestaat ? "page.done.captionListUpdated" : "page.done.captionListInserted"),
        cursor: bestaat ? undefined : "nodig",
        werk: (b, { markering }) => zetBijschriftLijst(b, markering, label, alineas).bytes,
        na: nalopen(async (b, n) => zetBijschriftLijst(b, null, label, await haalAlineas(n))),
      });
    } catch (e) {
      fout(tekst(e));
    }
  }
  async function inhoudInvoegen(opties: InhoudOpties) {
    try {
      const { herlaad, editor } = klaarVoor();
      const bestaand = leesInhoudsopgave(await herlaad.bytes());
      const koppen = await haalKoppen(editor);
      if (bestaand)
        return void pakket({
          klaar: t("page.done.tocReplaced"),
          werk: (b) => werkInhoudsopgaveBij(b, koppen, "alles", opties).bytes,
          na: tocNalopen,
        });
      void pakket({
        klaar: t(koppen.length ? "page.done.tocInserted" : "page.done.tocInsertedNoHeadings"),
        cursor: "nodig",
        werk: (b, { markering }) => voegInhoudsopgaveIn(b, markering, koppen, opties),
        na: tocNalopen,
      });
    } catch (e) {
      fout(tekst(e));
    }
  }
  async function inhoudVenster() {
    try {
      const { herlaad } = klaarVoor();
      const bestaand = leesInhoudsopgave(await herlaad.bytes());
      setVenster(<InhoudDialoog begin={bestaand ?? { ...STANDAARD_INHOUD }} bestaat={!!bestaand} sluit={sluit} bevestig={(o) => void inhoudInvoegen(o)} />);
    } catch (e) {
      fout(tekst(e));
    }
  }
  async function inhoudBijwerken(modus?: "paginas" | "alles") {
    if (!modus) {
      setVenster(<BijwerkenDialoog sluit={sluit} bevestig={(m) => void inhoudBijwerken(m)} />);
      return;
    }
    try {
      const { herlaad, editor } = klaarVoor();
      setVenster(null);
      const bytes = await herlaad.bytes();
      if (!leesInhoudsopgave(bytes)) throw new Error(t("page.errors.noTocInsertFirst"));
      const koppen = await haalKoppen(editor);
      const proef = werkInhoudsopgaveBij(bytes, koppen, modus);
      if (!proef.gewijzigd) {
        toonMelding(t("page.done.tocUpToDate"));
        editor.focus();
        return;
      }
      void pakket({ klaar: t(modus === "paginas" ? "page.done.tocPageNumbersUpdated" : "page.done.tocUpdated"), werk: (b) => werkInhoudsopgaveBij(b, koppen, modus).bytes, na: modus === "alles" ? tocNalopen : undefined });
    } catch (e) {
      fout(tekst(e));
    }
  }
  const inhoudWeg = () => void pakket({ klaar: t("page.done.tocRemoved"), werk: (b) => verwijderInhoudsopgave(b) });

  // --- Noten --------------------------------------------------------------------

  function noot(soort: NootSoort) {
    if (!bewerkbaar) return fout(t("page.errors.notEditable"));
    setVenster(
      <NootDialoog
        soort={soort}
        sluit={sluit}
        bevestig={(tekst) =>
          void pakket({
            klaar: t(soort === "voetnoot" ? "page.done.footnoteInserted" : "page.done.endnoteInserted"),
            cursor: "nodig",
            werk: (b, { markering }) => voegNootIn(b, markering!, soort, tekst).bytes,
          })
        }
      />,
    );
  }
  async function nootInstellingen(soort: NootSoort = "voetnoot") {
    try {
      const { herlaad, editor } = klaarVoor();
      const actief = actieveSectie(editor);
      if (!actief) throw new Error(t("page.errors.cursorLost"));
      const bytes = await herlaad.bytes();
      const lijst = leesSecties(bytes);
      if (!lijst[actief.index]) throw new Error(t("page.errors.cursorLost"));
      setVenster(
        <NootInstellingenDialoog
          begin={{ soort, instellingen: { voetnoot: leesNootInstellingen(bytes, "voetnoot", actief.index), eindnoot: leesNootInstellingen(bytes, "eindnoot", actief.index) } }}
          secties={lijst.length}
          sluit={sluit}
          bevestig={(s, w, doel) => void pakket({ klaar: t("page.done.noteFormatChanged"), werk: (b) => zetNootInstellingen(b, s, w, doel === "alle" ? "alle" : actief.index) })}
        />,
      );
    } catch (e) {
      fout(tekst(e));
    }
  }
  function gaNaarNoot(editor: DocxEditorRef, n: NootInfo, waar: "verwijzing" | "noot") {
    if (waar === "noot" && n.paginaNoot != null) {
      editor.scrollToPage(n.paginaNoot + 1);
      // Noten staan onderaan de pagina (of aan het eind): breng de onderkant in beeld.
      requestAnimationFrame(() => {
        const paginas = [...document.querySelectorAll<HTMLElement>(".office-tekst .canvas-page")].filter((p) => !p.closest("[inert], [hidden]"));
        paginas[n.paginaNoot!]?.scrollIntoView({ block: "end" });
      });
    } else if (n.paraId && editor.scrollToParaId(n.paraId)) {
      /* gescrold */
    } else if (n.paginaVerwijzing != null) editor.scrollToPage(n.paginaVerwijzing + 1);
  }
  async function notenLijst() {
    try {
      const { editor } = klaarVoor();
      const noten = await haalNoten(editor);
      setVenster(
        <NotenLijst
          noten={noten}
          sluit={sluit}
          omzetten={bewerkbaar ? (soort, id) => {
            void pakket({
              klaar: t("page.done.notesConverted"),
              werk: (bytes) => {
                const uit = converteerNoten(bytes, soort, id === undefined ? undefined : [id]);
                return uit.aantal ? uit.bytes : null;
              },
            });
          } : undefined}
          gaNaar={(n, waar) => {
            setVenster(null);
            gaNaarNoot(editor, n, waar);
          }}
        />,
      );
    } catch (e) {
      fout(tekst(e));
    }
  }
  /** Naar de volgende of vorige noot ten opzichte van de cursor (engine: paged export + scrollen). */
  async function volgendeNoot(richting: 1 | -1) {
    try {
      const { editor } = klaarVoor();
      const noten = await haalNoten(editor);
      if (!noten.length) return toonMelding(t("page.footnotes.list.none"));
      const hier = editor.getSelectionInfo()?.paraId ?? null;
      const alineas = (await editor.readParagraphs({ view: "accepted" })) as { ok: boolean; paragraphs?: { paraId: string }[];
      };
      const volgorde = new Map((alineas.paragraphs ?? []).map((p, i) => [p.paraId, i]));
      const positie = hier != null ? (volgorde.get(hier) ?? -1) : -1;
      const index = (n: NootInfo) =>
        n.paraId != null ? (volgorde.get(n.paraId) ?? -1) : -1;
      const doel =
        richting === 1
          ? (noten.find((n) => index(n) > positie) ?? noten[0])
          : ([...noten].reverse().find((n) => index(n) < positie && index(n) >= 0) ?? noten[noten.length - 1]);
      gaNaarNoot(editor, doel, "verwijzing");
      toonMelding(
        t(doel.soort === "voetnoot" ? "page.footnotes.jumpFootnote" : "page.footnotes.jumpEndnote", {
          number: doel.volgnummer,
          text: doel.tekst.slice(0, 80) || t("page.footnotes.list.empty"),
        }),
        "info",
        4000,
      );
    } catch (e) {
      fout(tekst(e));
    }
  }

  useSneltoetsen(
    () => {
      const tekstvlak = zichtbaarElement<HTMLElement>(".office-tekst");
      if (!tekstvlak) return null;
      // De invoer van de engine hangt direct onder <body> (zie tekst-opdrachten).
      const actief = document.activeElement;
      return actief instanceof HTMLElement && actief.classList.contains("paged-editor__yrs-input") ? actief : tekstvlak;
    },
    venster
      ? []
      : [
          { toets: "Ctrl+Alt+F", uitvoeren: () => noot("voetnoot"), beschikbaar: () => bewerkbaar, omschrijving: t("page.footnotes.insertFootnote") },
          { toets: "Ctrl+Alt+D", uitvoeren: () => noot("eindnoot"), beschikbaar: () => bewerkbaar, omschrijving: t("page.footnotes.insertEndnote") },
          { toets: "Ctrl+Shift+Enter", uitvoeren: kolomeinde, beschikbaar: () => bewerkbaar, omschrijving: t("page.layout.columnBreak") },
        ],
    "tekst",
  );

  return {
    venster: (
      <>
        {venster}
        <Melding />
      </>
    ),
    /** Vertaling (writer) voor de lintfuncties die geen component zijn. */
    t,
    bewerkbaar,
    beschikbaar: !!apis.herlaad,
    kopVoet,
    stand: () => sectieStand(api()),
    paginanummer,
    paginanummerVenster,
    paginanummersWeg,
    eersteAnders,
    evenOneven,
    koppel,
    kopVoetWeg,
    afstandVenster,
    bewerk,
    sluitBewerken,
    marges,
    afdrukstand,
    formaat,
    kolommen,
    kolommenVenster,
    kolomeinde,
    sectieEinde,
    paginaInstelling,
    watermerk,
    inhoudInvoegen,
    inhoudVenster,
    inhoudBijwerken,
    inhoudWeg,
    bijschriftLijst,
    noot,
    nootInstellingen,
    notenLijst,
    volgendeNoot,
  };
}
export type PaginaFuncties = ReturnType<typeof usePagina>;
