import { plakTekstvak, platteAlineas, tekstvakAlineas } from "./plakTekstvak";
import { leesPlakTekst } from "../tekst/bewerken/plakopties";
import { useEffect, useRef } from "react";
import type { PptxEditorApi } from "@betteroffice/pptx-react";
import i18next from "../i18n/config";
import type { Herladen } from "../lint/editorApi";
import { bewerktDiaTekst, geselecteerdeVorm, huidigeIndex } from "../lint/presentatie-acties";
import { leesBeeld } from "../tekst/afbeelding/AfbeeldingGroepen";
import { beeldNaam, klembordBestanden, plakbareBeelden } from "../klembordBeelden";
import { zetBeeldenOpDia } from "./neerzetten";
import { diaTekstInvoer, plakTekst } from "./plakkenTekst";
import { schrijfTabel } from "./tabellen";
import { TabelFout } from "./tabelrooster";
import {
  celbereikUitKlembord,
  selectieNaarHtml,
  tekstvakNaarKlembord,
  vangTekstKopie,
  type TekstvakAlinea,
} from "./klembord";

/** Invoervelden van de app zelf (notities, vensters) plakken en kopiëren zelf. */
function eigenInvoer(doel: EventTarget | null) {
  if (!(doel instanceof Element)) return false;
  if (doel.closest("[role='dialog'], dialog, [contenteditable='true'], input, select")) return true;
  return doel instanceof HTMLTextAreaElement && !diaTekstInvoer(doel);
}

/**
 * Klembord in Presentatie (#20):
 * - een afbeelding uit een ander programma plakken zet haar op de huidige dia;
 * - een celbereik plakken terwijl geen tekst of tabel bewerkt wordt, maakt
 *   een nieuwe tabel op de dia;
 * - kopiëren zet naast platte tekst ook HTML met de opmaak op het klembord.
 */
export function usePresentatieKlembord(
  api: PptxEditorApi | null,
  herlaad: Herladen | null | undefined,
  zichtbaar: boolean,
  fout: (f: Error) => void,
) {
  const meld = useRef(fout);
  meld.current = fout;
  useEffect(() => {
    if (!api || !zichtbaar) return;
    const binnen = (doel: EventTarget | null) =>
      doel instanceof Element ? !!doel.closest(".office-presentatie") : doel === document.body;
    const melding = (error: unknown) =>
      meld.current(
        error instanceof TabelFout
          ? new Error(i18next.t(`presentation:tables.errors.${error.code}`))
          : error instanceof Error
            ? error
            : new Error(String(error)),
      );
    const kanBewerken = () => api.commands.getState("insertImage").enabled;

    const beeldenPlakken = (bestanden: File[]) => {
      const versie = api.handle.version();
      void Promise.all(bestanden.map(async (b) => ({ naam: beeldNaam(b), ...(await leesBeeld(b)) })))
        .then(async (beelden) => {
          await api.flushPendingInput();
          if (api.handle.version() !== versie || !kanBewerken())
            throw new Error(i18next.t("ribbon:presentation.messages.cannotEdit"));
          zetBeeldenOpDia(api.handle, huidigeIndex(), beelden);
          api.refresh();
          api.focus();
        })
        .catch(melding);
    };

    const tabelPlakken = (rooster: NonNullable<ReturnType<typeof celbereikUitKlembord>>) => {
      if (!herlaad) return;
      const versie = api.handle.version(),
        dia = huidigeIndex();
      void (async () => {
        const bytes = await herlaad.bytes();
        if (api.handle.version() !== versie || !kanBewerken()) throw new TabelFout("missing");
        herlaad.vervang(schrijfTabel(bytes, dia, rooster), { dia });
      })().catch(melding);
    };

    const plakken = (e: ClipboardEvent) => {
      if (e.defaultPrevented || !binnen(e.target) || eigenInvoer(e.target) || !kanBewerken()) return;
      const { tekst, html } = leesPlakTekst((soort) => e.clipboardData?.getData(soort));
      const invoer = e.target instanceof HTMLElement ? diaTekstInvoer(e.target) : null;
      if (invoer && bewerktDiaTekst() && tekst && !e.clipboardData?.getData("text/plain")) {
        e.preventDefault();
        e.stopImmediatePropagation();
        plakTekst(invoer, tekst);
        return;
      }
      const beelden = plakbareBeelden(klembordBestanden(e.clipboardData), tekst, html);
      if (beelden) {
        e.preventDefault();
        e.stopImmediatePropagation();
        beeldenPlakken(beelden);
        return;
      }
      // Een celbereik wordt een tabel als er geen tekst wordt bewerkt en geen
      // tabel (of ander kaderobject) is geselecteerd; anders plakt de engine.
      if (!herlaad || bewerktDiaTekst() || geselecteerdeVorm(api)?.vorm.kind === "graphicFrame") return;
      let rooster;
      try {
        rooster = celbereikUitKlembord(tekst, html);
      } catch (error) {
        e.preventDefault();
        e.stopImmediatePropagation();
        melding(error);
        return;
      }
      if (!rooster) {
        if (geselecteerdeVorm(api) || !tekst.trim()) return;
        const alineas = tekstvakAlineas(tekst, html) ?? platteAlineas(tekst);
        e.preventDefault();
        e.stopImmediatePropagation();
        const dia = huidigeIndex(), versie = api.handle.version();
        void api.flushPendingInput().then(() => {
          if (!kanBewerken() || api.handle.version() !== versie || huidigeIndex() !== dia)
            throw new Error(i18next.t("ribbon:presentation.messages.cannotEdit"));
          if (plakTekstvak(api.handle, dia, i18next.t("ribbon:presentation.commands.textBox"), alineas)) {
            api.refresh();
            api.focus();
          }
        }).catch(melding);
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      tabelPlakken(rooster);
    };

    /** Opmaak van de tekstselectie volgens de opdrachtenstatus van de engine. */
    const selectieHtml = (tekst: string) => {
      const staat = api.commands;
      const aan = (id: "bold" | "italic" | "underline") => staat.getState(id).active === true;
      return selectieNaarHtml(
        tekst,
        {
          vet: aan("bold"),
          cursief: aan("italic"),
          onderstreept: aan("underline"),
          lettertype: staat.getState("fontFamily").value,
          grootte: staat.getState("fontSize").value,
          kleur: staat.getState("textColor").value,
        },
        staat.getState("alignment").value,
      );
    };
    let stopVangen: (() => void) | null = null;
    /** Tekst in bewerking: de engine schrijft hem zelf, wij voegen de HTML toe. */
    const vangTekst = () => {
      if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) return;
      stopVangen?.();
      stopVangen = vangTekstKopie(
        navigator.clipboard,
        selectieHtml,
        typeof ClipboardItem !== "undefined" ? (data) => new ClipboardItem(data) : null,
      );
    };
    /** Een geselecteerde vorm: de tekst van het hele tekstvak met opmaak. */
    const vormKopie = () => {
      const keuze = geselecteerdeVorm(api);
      if (!keuze) return null;
      const primitief = api.handle
        .layoutSlide(huidigeIndex())
        .primitives.find(
          (p) => p.kind === "textBox" && (p.shapeId === keuze.vorm.id || p.objectId === keuze.vorm.sourceId),
        );
      if (!primitief || primitief.kind !== "textBox") return null;
      const kopie = tekstvakNaarKlembord(primitief.paragraphs as readonly TekstvakAlinea[]);
      return kopie.tekst.trim() ? kopie : null;
    };

    const toets = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      const letter = /^Key([A-Z])$/.exec(e.code)?.[1] ?? e.key.toUpperCase();
      if (letter !== "C" && letter !== "X") return;
      if (!binnen(e.target) || eigenInvoer(e.target)) return;
      if (bewerktDiaTekst()) {
        if (diaTekstInvoer(e.target as HTMLElement | null)) vangTekst();
        return;
      }
      // Een vorm kopieert de engine niet; de kopieergebeurtenis hieronder doet dat.
      if (letter === "C" && vormKopie()) {
        e.preventDefault();
        e.stopImmediatePropagation();
        document.execCommand("copy");
      }
    };
    const kopieer = (e: ClipboardEvent) => {
      // Bij een vormselectie richt Chromium het copy-event op body, terwijl het diavlak de focus houdt.
      const doel = e.target === document.body ? document.activeElement : e.target;
      if (e.defaultPrevented || !binnen(doel) || eigenInvoer(doel)) return;
      if (diaTekstInvoer(doel as HTMLElement | null) && bewerktDiaTekst()) {
        vangTekst();
        return;
      }
      if (e.type !== "copy" || bewerktDiaTekst() || !e.clipboardData) return;
      const kopie = vormKopie();
      if (!kopie) return;
      e.clipboardData.setData("text/plain", kopie.tekst);
      e.clipboardData.setData("text/html", kopie.html);
      e.preventDefault();
      e.stopImmediatePropagation();
    };

    window.addEventListener("paste", plakken, true);
    window.addEventListener("keydown", toets, true);
    window.addEventListener("copy", kopieer, true);
    window.addEventListener("cut", kopieer, true);
    return () => {
      stopVangen?.();
      window.removeEventListener("paste", plakken, true);
      window.removeEventListener("keydown", toets, true);
      window.removeEventListener("copy", kopieer, true);
      window.removeEventListener("cut", kopieer, true);
    };
  }, [api, herlaad, zichtbaar]);
}
