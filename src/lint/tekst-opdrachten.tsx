import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { vraagAfdrukvoorbeeld } from "../afdrukken/openen";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { useOpmaak } from "../i18n/opmaak";
import {
  useDocxCommand,
  useDocxCommands,
  type DocxCommandArgs,
  type DocxCommandId,
  type DocxEditorRef,
} from "@betteroffice/docx-react";
import type { LucideIcon } from "lucide-react";
import { Actie, OpdrachtKnop, RibbonFout } from "../Ribbon";
import { useEditorApi, useEditorZichtbaar, zichtbaarElement } from "./editorApi";
import { publiceerStatus } from "../status/statusinfo";
import { useSneltoetsen, type Sneltoets } from "./sneltoetsen";
import { toetsInProfiel } from "./sneltoetsenlijst";
import { leesBewaardeInstellingen, useInstellingen } from "../instellingen";
import { leesAuteur, bewaarAuteur } from "../auteursprofiel";
import { noteerOpmerkingInitialen } from "../tekst/opmerkingen/initialen";
import { useProfielToets } from "../tekst/bewerken/profielToets";
import { useHerhaalbaar } from "../tekst/bewerken/herhaalmelding";
import { leesAlleAlineas } from "../tekst/gedeeld/engine";
import { ontbrekendeStijl } from "../tekst/stijlen/model";
import { metHeleAlinea } from "../tekst/stijlen/toepassen";
import { tabelInvoegen } from "../tekst/tabel/opdrachten";
import { leesPlakTekst } from "../tekst/bewerken/plakopties";
import { leesKlembordTekst } from "../klembord";
import { hoofdletterVervangingen } from "../tekst/bewerken/hoofdletters";
import { bouwsteenViaNaam } from "../tekst/bouwstenen/Bouwstenen";
import {
  selectieBegin,
  specialeTekens,
  tekenVervangingen,
  telTekst,
  volgendeHoofdletters,
  wijzigHoofdletters,
  type Hoofdlettersoort,
  type Telling,
} from "./tekst-logica";

import { gaNaarPagina } from "../tekst/zoeken/ganaar";

export type TekstDialoog = "woorden" | "teken" | "opmerking" | "pagina" | null;

/** Lintknop voor een engineopdracht met de sneltoets die wij afhandelen. */
export function WS<K extends DocxCommandId>({
  id,
  args,
  sneltoets,
  ...props
}: {
  id: K;
  args?: DocxCommandArgs[K];
  sneltoets?: string;
  naam: string;
  icoon: LucideIcon;
  groot?: boolean;
}) {
  const opdracht = useHerhaalbaar(id, useDocxCommand(id, args), args);
  const toets = useProfielToets()(sneltoets);
  return (
    <OpdrachtKnop
      {...props}
      opdracht={sneltoets ? { ...opdracht, shortcut: toets ?? null } : opdracht}
    />
  );
}

/** Lintknop voor een eigen opdracht, met sneltoets in de knopuitleg. */
export function EigenKnop({
  naam,
  sneltoets,
  uitleg,
  ...props
}: {
  naam: string;
  icoon: LucideIcon;
  groot?: boolean;
  actief?: boolean;
  disabled?: boolean;
  sneltoets?: string;
  uitleg?: string;
  onClick: () => void;
}) {
  const toets = useProfielToets()(sneltoets);
  return (
    <Actie
      {...props}
      naam={naam}
      title={[naam, uitleg, toets].filter(Boolean).join(" · ")}
      onMouseDown={(event) => event.preventDefault()}
    />
  );
}

function tekstVlak() {
  const tekst = zichtbaarElement<HTMLElement>(".office-tekst");
  if (!tekst) return null;
  // De invoer van de engine hangt direct onder <body>.
  const actief = document.activeElement;
  return actief instanceof HTMLElement &&
    actief.classList.contains("paged-editor__yrs-input")
    ? actief
    : tekst;
}

export function useTekstOpdrachten({
  wijzigLiniaal,
  wijzigNavigatie,
}: {
  wijzigLiniaal: () => void;
  wijzigNavigatie: () => void;
}) {
  const { t } = useTranslation("ribbon");
  const api = useEditorApi().tekst;
  const opdrachten = useDocxCommands();
  const meld = useContext(RibbonFout);
  const [dialoog, setDialoog] = useState<TekstDialoog>(null);
  const bewerkbaar = useDocxCommand("insertPageBreak").state.enabled;
  const modus = useDocxCommand("editingMode");
  const opnemen = modus.state.value === "suggesting";
  /** Tekst invoegen en opmerkingen plaatsen kan ook bij wijzigingen bijhouden. */
  const invoerbaar = bewerkbaar || opnemen;

  function fout(error: unknown) {
    meld(error instanceof Error ? error.message : String(error));
  }
  function voerUit<K extends DocxCommandId>(id: K, args: DocxCommandArgs[K]) {
    opdrachten
      .execute(id, args)
      .then((resultaat) => {
        if (!resultaat.ok) meld(resultaat.failure.message);
      })
      .catch(fout);
  }
  function editor() {
    const ref = api();
    if (!ref) throw new Error(t("writer.errors.documentNotReady"));
    return ref;
  }

  function voegIn(tekst: string) {
    try {
      const ref = editor();
      const invoer = ref.getEditorRef();
      if (!invoer) throw new Error(t("writer.errors.documentNotReady"));
      ref.focus();
      invoer.insertText(tekst);
    } catch (error) {
      fout(error);
    }
  }

  function klembord(soort: "copy" | "cut") {
    try {
      const ref = editor();
      ref.focus();
      const selectie = ref.getSelectionInfo()?.selectedText ?? "";
      // De engine vult het klembord bij 'copy' (met opmaak); knippen = kopiëren + wissen.
      if (document.execCommand("copy")) {
        if (soort === "cut" && selectie) ref.getEditorRef()?.deleteSelection();
        return;
      }
      if (!selectie) return;
      void navigator.clipboard
        .writeText(selectie)
        .then(() => {
          if (soort === "cut") ref.getEditorRef()?.deleteSelection();
        })
        .catch(() => meld(t("writer.errors.clipboardUnavailable", { shortcut: "Ctrl+C" })));
    } catch (error) {
      fout(error);
    }
  }
  /**
   * Plakken met opmaak, zoals Ctrl+V: de inhoud van het klembord gaat als
   * plakgebeurtenis naar de invoer van de engine (die ook de plakopties
   * toont). Zonder leesrecht op het klembord: als tekst.
   */
  function plakkenMetOpmaak() {
    if (!navigator.clipboard?.read) return plakken();
    navigator.clipboard
      .read()
      .then(async (items) => {
        const data = new DataTransfer();
        for (const item of items)
          for (const soort of item.types) {
            if (["text/plain", "text/html", "text/rtf", "application/rtf"].includes(soort))
              data.setData(soort, await (await item.getType(soort)).text());
            else if (soort.startsWith("image/"))
              data.items.add(new File([await item.getType(soort)], `afbeelding.${soort.slice(6)}`, { type: soort }));
          }
        const { tekst, html } = leesPlakTekst((soort) => data.getData(soort));
        if (tekst) data.setData("text/plain", tekst);
        if (html) data.setData("text/html", html);
        if (!data.types.length) return plakken();
        editor().focus();
        const invoer = tekstVlak();
        const gebeurtenis = new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true });
        if (!invoer?.classList.contains("paged-editor__yrs-input") || invoer.dispatchEvent(gebeurtenis)) {
          // De engine nam de plakgebeurtenis niet af: dan de tekst invoegen.
          const tekst = data.getData("text/plain");
          if (tekst) voegIn(tekst);
        }
      })
      .catch(() => plakken());
  }
  function plakken() {
    void leesKlembordTekst()
      .then((tekst) => tekst && voegIn(tekst))
      .catch(() =>
        meld(t("writer.errors.pasteNotAllowed", { shortcut: "Ctrl+V" })),
      );
  }

  async function selectieInAlinea() {
    const ref = editor();
    await ref.flushPendingInput();
    const info = ref.getSelectionInfo();
    const tekst = info?.selectedText ?? "";
    if (!info?.paraId || !tekst)
      throw new Error(t("writer.errors.selectTextFirst"));
    if (/[\n\r\uFFFC]/u.test(tekst))
      throw new Error(t("writer.errors.selectWithinParagraph"));
    const gelezen = await ref.readParagraphs({
      view: "accepted",
      story: ref.getEditorRef()?.getYrsSession()?.selection()?.head.story,
      paraIds: [info.paraId],
    });
    const alinea = gelezen.ok ? gelezen.paragraphs[0] : undefined;
    if (!gelezen.ok || !alinea)
      throw new Error(t("writer.errors.cannotChangeHere"));
    const begin = selectieBegin(alinea.text, tekst, info.before);
    if (begin === null)
      throw new Error(t("writer.errors.ambiguousSelection"));
    return { ref, tekst, begin, alinea, versie: gelezen.version };
  }

  async function hoofdletters(soort: Hoofdlettersoort | "rouleren") {
    try {
      const { ref, tekst, begin, alinea, versie } = await selectieInAlinea();
      const nieuw =
        soort === "rouleren"
          ? volgendeHoofdletters(tekst)
          : wijzigHoofdletters(tekst, soort);
      if (nieuw === tekst) return;
      const sessie = ref.getEditorRef()?.getYrsSession();
      const vervangingen = (sessie && hoofdletterVervangingen(sessie, alinea.story, alinea.paraId, alinea.text, begin, tekst, nieuw))
        ?? tekenVervangingen(tekst, nieuw, begin);
      if (!vervangingen) throw new Error(t("writer.errors.cannotChangeHere"));
      const voorstel = opnemen
        ? {
            suggest: {
              author: leesAuteur() || t("writer.comment.unknownAuthor"),
              date: new Date().toISOString(),
            },
          }
        : {};
      const resultaat = await ref.applyEdits({
        expectVersion: versie,
        steps: vervangingen.map((v) => ({
          op: "replaceText" as const,
          target: {
            kind: "range" as const,
            story: alinea.story,
            start: { paraId: alinea.paraId, offset: v.begin },
            end: { paraId: alinea.paraId, offset: v.eind },
            view: "accepted" as const,
          },
          text: v.tekst,
          expect: { text: alinea.text.slice(v.begin, v.eind) },
          ...voorstel,
        })),
      });
      if (!resultaat.ok)
        throw new Error(t("writer.errors.caseFailed"));
      ref.focus();
    } catch (error) {
      fout(error);
    }
  }

  async function dubbelOnderstrepen() {
    try {
      const onderstreept = opdrachten.getState("underline").active === true;
      if (onderstreept) {
        voerUit("underline", null);
        return;
      }
      const { ref, tekst, alinea } = await selectieInAlinea();
      const gelukt = ref.applyFormatting({
        paraId: alinea.paraId,
        search: tekst === alinea.text ? undefined : tekst,
        marks: { underline: { style: "double" } },
      });
      if (!gelukt)
        throw new Error(t("writer.errors.doubleUnderlineFailed"));
      ref.focus();
    } catch (error) {
      fout(error);
    }
  }

  function wisselOpnemen() {
    voerUit("editingMode", { mode: opnemen ? "editing" : "suggesting" });
  }

  function stijl(styleId: string) {
    const ontbreekt = ontbrekendeStijl(api()?.getDocument()?.package.styles, styleId);
    if (ontbreekt) return meld(ontbreekt);
    metHeleAlinea(api(), () => opdrachten.execute("paragraphStyle", { styleId }))
      .then((resultaat) => {
        if (!resultaat.ok) meld(resultaat.failure.message);
      })
      .catch(fout);
  }

  function toonStijlen() {
    const lint = zichtbaarElement(".office-lintplek[data-soort=\"docx\"] .ribbon, .office-tekst .ribbon");
    if (!lint) return;
    const inhoud = lint.querySelector<HTMLElement>(".ribbon-inhoud");
    if (inhoud?.hidden)
      lint.querySelector<HTMLButtonElement>(".ribbon-inklap")?.click();
    // De keuzelijst heet in elke taal anders; het tabblad vinden we op zijn vaste id.
    const alleStijlen = t("writer.commands.allStyles");
    const stijlKeuze = () =>
      [...lint.querySelectorAll<HTMLSelectElement>("select")].find(
        (keuze) => keuze.getAttribute("aria-label") === alleStijlen,
      );
    if (!stijlKeuze())
      lint.querySelector<HTMLButtonElement>("[role='tab'][id$='-stijlen']")?.click();
    let pogingen = 0;
    const focus = () => {
      const keuze = stijlKeuze();
      if (keuze) keuze.focus();
      else if (pogingen++ < 10) requestAnimationFrame(focus);
    };
    requestAnimationFrame(focus);
  }

  const kanBewerken = () => bewerkbaar;
  // Reactievelden staan binnen het editorvlak, maar krijgen hun eigen
  // native plakgebeurtenis. De desktoproute focust anders de hoofdtekst.
  const kanDocumentPlakken = () =>
    invoerbaar && "__TAURI_INTERNALS__" in window &&
    document.activeElement?.matches(".paged-editor__yrs-input, .paged-editor__input") === true;
  const sneltoetsen: Sneltoets[] = [
    // Op desktop dezelfde plakroute als het lint; de browser behoudt zijn
    // eigen paste-gebeurtenis met de door de webview geleverde gegevens.
    {
      toets: "Ctrl+V",
      uitvoeren: plakkenMetOpmaak,
      beschikbaar: kanDocumentPlakken,
    },
    {
      toets: "Ctrl+Shift+V",
      uitvoeren: plakken,
      beschikbaar: kanDocumentPlakken,
    },
    {
      toets: "Ctrl+1",
      uitvoeren: () => stijl("Heading1"),
      beschikbaar: kanBewerken,
    },
    {
      toets: "Ctrl+2",
      uitvoeren: () => stijl("Heading2"),
      beschikbaar: kanBewerken,
    },
    {
      toets: "Ctrl+3",
      uitvoeren: () => stijl("Heading3"),
      beschikbaar: kanBewerken,
    },
    {
      toets: "Ctrl+Shift+P",
      uitvoeren: () => voerUit("superscript", null),
      beschikbaar: kanBewerken,
    },
    {
      toets: "Ctrl+Shift+B",
      uitvoeren: () => voerUit("subscript", null),
      beschikbaar: kanBewerken,
    },
    {
      toets: "Ctrl+D",
      uitvoeren: () => void dubbelOnderstrepen(),
      beschikbaar: kanBewerken,
    },
    {
      toets: "Ctrl+M",
      uitvoeren: () => voerUit("clearFormatting", null),
      beschikbaar: kanBewerken,
    },
    {
      toets: "F3",
      uitvoeren: () => void bouwsteenViaNaam(api).catch(fout),
      beschikbaar: kanBewerken,
    },
    {
      toets: "Shift+F3",
      uitvoeren: () => void hoofdletters("rouleren"),
      beschikbaar: kanBewerken,
    },
    {
      toets: "Ctrl+Enter",
      uitvoeren: () => voerUit("insertPageBreak", null),
      beschikbaar: kanBewerken,
    },
    {
      toets: "Ctrl+F12",
      uitvoeren: () => void tabelInvoegen(api(), 2, 2).catch(fout),
      beschikbaar: kanBewerken,
    },
    {
      toets: "Ctrl+Alt+C",
      uitvoeren: () => setDialoog("opmerking"),
      beschikbaar: () => invoerbaar,
    },
    {
      toets: "Ctrl+Shift+C",
      uitvoeren: wisselOpnemen,
      beschikbaar: () => modus.state.enabled,
    },
    { toets: "Ctrl+P", uitvoeren: () => vraagAfdrukvoorbeeld() },
    { toets: "Ctrl+Shift+O", uitvoeren: () => vraagAfdrukvoorbeeld() },
    { toets: "F5", uitvoeren: wijzigNavigatie },
    { toets: "Ctrl+Shift+R", uitvoeren: wijzigLiniaal },
    { toets: "F11", uitvoeren: toonStijlen },
  ];
  // Het Word-profiel (src/tekst/bewerken) neemt een deel van deze toetsen over.
  const profiel = useInstellingen().tekst.sneltoetsprofiel;
  useSneltoetsen(
    tekstVlak,
    dialoog ? [] : sneltoetsen.filter((s) => toetsInProfiel("tekst", s.toets, profiel)),
    "tekst",
  );

  return {
    api,
    bewerkbaar,
    invoerbaar,
    opnemen,
    dialoog,
    setDialoog,
    voegIn,
    klembord,
    plakken,
    plakkenMetOpmaak,
    hoofdletters,
    dubbelOnderstrepen,
    wisselOpnemen,
    fout,
  };
}

function Dialoog({
  titel,
  sluit,
  children,
  acties,
  breed,
}: {
  titel: string;
  sluit: () => void;
  children: ReactNode;
  acties?: ReactNode;
  breed?: boolean;
}) {
  const { t } = useTranslation("common");
  const vak = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const eerste = vak.current?.querySelector<HTMLElement>(
      "input, textarea, button.tekst-teken, .office-dialoogacties button",
    );
    eerste?.focus();
  }, []);
  return createPortal(
    <div
      className="office-dialoogachtergrond"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) sluit();
      }}
    >
      <div
        ref={vak}
        className={`office-dialoog tekst-dialoog ${breed ? "tekst-dialoog-breed" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={titel}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            sluit();
          }
        }}
      >
        <h2>{titel}</h2>
        {children}
        <div className="office-dialoogacties">
          {acties}
          <button type="button" onClick={sluit}>
            {acties ? t("cancel") : t("close")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function WoordenTellen({
  api,
  sluit,
}: {
  api: () => DocxEditorRef | null;
  sluit: () => void;
}) {
  const { t } = useTranslation("ribbon");
  const { getal } = useOpmaak();
  const [geheel, setGeheel] = useState<Telling | null>(null);
  const [selectie, setSelectie] = useState<Telling | null>(null);
  const [paginas, setPaginas] = useState(0);
  const [fout, setFout] = useState("");
  useEffect(() => {
    const ref = api();
    if (!ref) return;
    let actief = true;
    leesAlleAlineas(ref)
      .then((alineas) => {
        if (!actief) return;
        setGeheel(telTekst(alineas.map((a) => a.text)));
        setPaginas(ref.getTotalPages() || ref.getCurrentPage());
        const geselecteerd = ref.getSelectionInfo()?.selectedText ?? "";
        setSelectie(
          geselecteerd ? telTekst(geselecteerd.split(/\r?\n/)) : null,
        );
      })
      .catch((error) => actief && setFout(String(error?.message ?? error)));
    return () => {
      actief = false;
    };
  }, [api]);
  const rijen: [string, (telling: Telling) => number][] = [
    ["words", (telling) => telling.woorden],
    ["charactersWithSpaces", (telling) => telling.tekens],
    ["charactersNoSpaces", (telling) => telling.tekensZonderSpaties],
    ["paragraphs", (telling) => telling.alineas],
  ];
  return (
    <Dialoog titel={t("writer.wordCount.title")} sluit={sluit}>
      {fout ? (
        <p>{fout}</p>
      ) : !geheel ? (
        <p>{t("writer.wordCount.counting")}</p>
      ) : (
        <table className="tekst-telling">
          <thead>
            <tr>
              <th />
              {selectie && <th>{t("writer.wordCount.selection")}</th>}
              <th>{t("writer.wordCount.document")}</th>
            </tr>
          </thead>
          <tbody>
            {rijen.map(([sleutel, waarde]) => (
              <tr key={sleutel}>
                <th scope="row">{t(`writer.wordCount.${sleutel}`)}</th>
                {selectie && <td>{getal(waarde(selectie))}</td>}
                <td>{getal(waarde(geheel))}</td>
              </tr>
            ))}
            <tr>
              <th scope="row">{t("writer.wordCount.pages")}</th>
              {selectie && <td />}
              <td>{paginas ? getal(paginas) : "—"}</td>
            </tr>
          </tbody>
        </table>
      )}
    </Dialoog>
  );
}

function SpeciaalTeken({
  sluit,
  voegIn,
}: {
  sluit: () => void;
  voegIn: (teken: string) => void;
}) {
  const { t } = useTranslation("ribbon");
  const [gekozen, setGekozen] = useState(specialeTekens[0].tekens[0]);
  const naamVan = (teken: { id: string }) =>
    t(`writer.specialCharacter.characters.${teken.id}`);
  return (
    <Dialoog
      titel={t("writer.specialCharacter.title")}
      sluit={sluit}
      breed
      acties={
        <button
          type="button"
          className="office-dialoogdoorgaan"
          onClick={() => {
            sluit();
            voegIn(gekozen.teken);
          }}
        >
          {t("writer.dialogs.insert")}
        </button>
      }
    >
      <div className="tekst-tekens">
        {specialeTekens.map((groep) => (
          <section key={groep.groep} aria-label={t(`writer.specialCharacter.groups.${groep.groep}`)}>
            <h3>{t(`writer.specialCharacter.groups.${groep.groep}`)}</h3>
            <div>
              {groep.tekens.map((teken) => (
                <button
                  key={teken.id}
                  type="button"
                  className="tekst-teken"
                  title={naamVan(teken)}
                  aria-label={naamVan(teken)}
                  aria-pressed={teken === gekozen}
                  onClick={() => setGekozen(teken)}
                  onDoubleClick={() => {
                    sluit();
                    voegIn(teken.teken);
                  }}
                >
                  {/^\s$|\u00ad|\u2011/u.test(teken.teken)
                    ? "\u2423"
                    : teken.teken}
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
      <p className="tekst-teken-naam">
        {naamVan(gekozen)} · U+
        {gekozen.teken
          .codePointAt(0)!
          .toString(16)
          .toUpperCase()
          .padStart(4, "0")}
      </p>
    </Dialoog>
  );
}

function OpmerkingInvoegen({
  api,
  sluit,
  fout,
}: {
  api: () => DocxEditorRef | null;
  sluit: () => void;
  fout: (error: unknown) => void;
}) {
  const handle = useEditorApi().herlaad;
  const { t } = useTranslation("ribbon");
  const zijbalk = useDocxCommand("commentsSidebar");
  const [tekst, setTekst] = useState("");
  const [auteur, setAuteur] = useState(leesAuteur);
  const [bezig, setBezig] = useState(false);
  const [selectie] = useState(() => api()?.getSelectionInfo() ?? null);
  async function invoegen() {
    if (bezig) return;
    setBezig(true);
    try {
      const ref = api();
      if (!ref || !selectie?.paraId)
        throw new Error(t("writer.errors.placeCursorFirst"));
      const naam = auteur.trim() || t("writer.comment.unknownAuthor");
      const initialen = leesBewaardeInstellingen().gebruiker.initialen;
      const gekozen = selectie.selectedText;
      const id = ref.addComment({
        paraId: selectie.paraId,
        text: tekst.trim(),
        author: naam,
        search:
          gekozen && gekozen !== selectie.paragraphText && !/\n/.test(gekozen)
            ? gekozen
            : undefined,
      });
      if (id === null)
        throw new Error(t("writer.errors.commentFailed"));
      // getComments is een React-projectie: pas na de volgende render bevat
      // de actuele ref de net ingevoegde opmerking met haar engine-tijdstip.
      await new Promise<void>(klaar => requestAnimationFrame(() => klaar()));
      const actueel = api();
      if (handle && actueel) noteerOpmerkingInitialen(handle, actueel, id, initialen);
      bewaarAuteur(auteur.trim());
      sluit();
      if (!zijbalk.state.active) void zijbalk.execute();
    } catch (error) {
      fout(error);
      setBezig(false);
    }
  }
  return (
    <Dialoog
      titel={t("writer.comment.title")}
      sluit={sluit}
      acties={
        <button
          type="button"
          className="office-dialoogdoorgaan"
          disabled={bezig || !tekst.trim()}
          onClick={invoegen}
        >
          {t("writer.dialogs.insert")}
        </button>
      }
    >
      <p>
        {selectie?.selectedText
          ? t("writer.comment.onSelection", {
              text: `${selectie.selectedText.slice(0, 80)}${selectie.selectedText.length > 80 ? "…" : ""}`,
            })
          : t("writer.comment.onParagraph")}
      </p>
      <label className="tekst-veld">
        <span>{t("writer.comment.text")}</span>
        <textarea
          rows={4}
          value={tekst}
          onChange={(event) => setTekst(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.ctrlKey || event.metaKey))
              invoegen();
          }}
        />
      </label>
      <label className="tekst-veld">
        <span>{t("writer.comment.author")}</span>
        <input
          value={auteur}
          placeholder={t("writer.comment.unknownAuthor")}
          onChange={(event) => setAuteur(event.target.value)}
        />
      </label>
    </Dialoog>
  );
}

function GaNaarPagina({
  api,
  sluit,
}: {
  api: () => DocxEditorRef | null;
  sluit: () => void;
}) {
  const { t } = useTranslation("ribbon");
  const { getal } = useOpmaak();
  const ref = api();
  const totaal = ref?.getTotalPages() ?? 0;
  const [pagina, setPagina] = useState(String(ref?.getCurrentPage() || 1));
  const nummer = Number(pagina);
  const geldig =
    Number.isInteger(nummer) && nummer >= 1 && (!totaal || nummer <= totaal);
  function ga() {
    if (!geldig) return;
    sluit();
    const ref = api();
    if (ref) gaNaarPagina(ref, nummer);
  }
  return (
    <Dialoog
      titel={t("writer.goToPage.title")}
      sluit={sluit}
      acties={
        <button
          type="button"
          className="office-dialoogdoorgaan"
          disabled={!geldig}
          onClick={ga}
        >
          {t("writer.goToPage.go")}
        </button>
      }
    >
      <label className="tekst-veld">
        <span>
          {totaal
            ? t("writer.goToPage.pageNumberRange", { first: getal(1), last: getal(totaal) })
            : t("writer.goToPage.pageNumber")}
        </span>
        <input
          type="number"
          min={1}
          max={totaal || undefined}
          value={pagina}
          // Typen vervangt het huidige nummer (zoals Word), in plaats van erachter te komen.
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => setPagina(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") ga();
          }}
        />
      </label>
    </Dialoog>
  );
}

export function TekstDialogen({
  opdrachten,
}: {
  opdrachten: ReturnType<typeof useTekstOpdrachten>;
}) {
  const { dialoog, setDialoog, api, voegIn, fout } = opdrachten;
  const sluit = () => {
    setDialoog(null);
    requestAnimationFrame(() => api()?.focus());
  };
  if (dialoog === "woorden") return <WoordenTellen api={api} sluit={sluit} />;
  if (dialoog === "teken")
    return <SpeciaalTeken sluit={sluit} voegIn={voegIn} />;
  if (dialoog === "opmerking")
    return <OpmerkingInvoegen api={api} sluit={sluit} fout={fout} />;
  if (dialoog === "pagina") return <GaNaarPagina api={api} sluit={sluit} />;
  return null;
}

/** Pagina- en woordinformatie zoals de statusbalk van een tekstverwerker. */
export function TekstStatus({
  opdrachten,
}: {
  opdrachten: ReturnType<typeof useTekstOpdrachten>;
}) {
  const { api, setDialoog } = opdrachten;
  const [doel, setDoel] = useState<HTMLElement | null>(null);
  const [pagina, setPagina] = useState({ huidig: 0, totaal: 0 });
  const [telling, setTelling] = useState<Telling | null>(null);
  const [selectie, setSelectie] = useState<Telling | null>(null);
  useEffect(() => {
    let actief = true;
    let opruimen: (() => void)[] = [];
    let wachten: ReturnType<typeof setTimeout> | undefined;
    let frame = 0;
    let selectieFrame = 0;
    let gekoppeld: HTMLElement | null = null;
    // Het totaal dat de engine na een volledige indeling meldt. De gewone
    // teller kan na een grote plakactie op het oude aantal blijven staan
    // zolang alleen de zichtbare pagina's zijn opgebouwd (#366).
    let bevestigd: number | undefined;
    let ronde = 0;
    const paginas = (ref: DocxEditorRef) => {
      const huidig = ref.getCurrentPage(),
        totaal = bevestigd ?? ref.getTotalPages();
      setPagina((oud) =>
        oud.huidig === huidig && oud.totaal === totaal
          ? oud
          : { huidig, totaal },
      );
    };
    const tel = (ref: DocxEditorRef) => {
      clearTimeout(wachten);
      const dezeRonde = ++ronde;
      bevestigd = undefined;
      ref
        .whenLayoutComplete({ timeoutMs: 120_000 })
        .then((totaal) => {
          if (!actief || dezeRonde !== ronde || !(totaal > 0)) return;
          bevestigd = totaal;
          paginas(ref);
        })
        .catch(() => {});
      wachten = setTimeout(() => {
        leesAlleAlineas(ref)
          .then((alineas) => {
            if (!actief) return;
            setTelling(telTekst(alineas.map((a) => a.text)));
            paginas(ref);
          })
          .catch(() => {});
      }, 600);
    };
    const koppel = () => {
      const ref = api();
      const vlak = zichtbaarElement<HTMLElement>(
        ".office-tekst .docx-editor__viewport",
      );
      const scroll = vlak?.querySelector(".docx-editor__scroll-container");
      if (!ref || !vlak || !scroll || !ref.getDocument()) return;
      gekoppeld = vlak;
      setDoel(vlak);
      tel(ref);
      const opScroll = () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => paginas(ref));
      };
      scroll.addEventListener("scroll", opScroll, { passive: true });
      opruimen = [
        () => scroll.removeEventListener("scroll", opScroll),
        ref.onContentChange(() => tel(ref)),
        ref.onSelectionChange(() => {
          opScroll();
          // De selectietekst loopt bij Shift+pijl en dubbelklikken één stap
          // achter op de melding; pas in het volgende frame lezen.
          cancelAnimationFrame(selectieFrame);
          selectieFrame = requestAnimationFrame(() => {
            const tekst = ref.getSelectionInfo()?.selectedText ?? "";
            setSelectie(tekst ? telTekst(tekst.split(/\r?\n/)) : null);
          });
        }),
        () => cancelAnimationFrame(selectieFrame),
      ];
    };
    // Het weergavevlak wordt opnieuw opgebouwd, bijvoorbeeld bij de navigator.
    const poging = setInterval(() => {
      const ref = api();
      if (gekoppeld?.isConnected) {
        if (ref) paginas(ref);
        return;
      }
      opruimen.forEach((weg) => weg());
      opruimen = [];
      gekoppeld = null;
      setDoel(null);
      koppel();
    }, 500);
    return () => {
      actief = false;
      clearInterval(poging);
      clearTimeout(wachten);
      cancelAnimationFrame(frame);
      opruimen.forEach((weg) => weg());
    };
  }, [api]);
  // De algemene statusbalk (src/status/Statusbalk.tsx) toont dit.
  const zichtbaar = useEditorZichtbaar();
  const eigenaar = useRef({}).current;
  useEffect(() => {
    if (!zichtbaar || !doel) {
      publiceerStatus(eigenaar, null);
      return;
    }
    publiceerStatus(eigenaar, {
      soort: "tekst",
      pagina: pagina.huidig || 1,
      paginas: pagina.totaal,
      woorden: telling?.woorden ?? null,
      tekens: telling?.tekens ?? null,
      selectie: selectie ? { woorden: selectie.woorden, tekens: selectie.tekens } : null,
      naarPagina: () => setDialoog("pagina"),
      woordenTellen: () => setDialoog("woorden"),
    });
  }, [zichtbaar, doel, pagina, telling, selectie]);
  useEffect(() => () => publiceerStatus(eigenaar, null), []);
  return null;
}
