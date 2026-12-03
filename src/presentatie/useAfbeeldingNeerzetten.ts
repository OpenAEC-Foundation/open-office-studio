import { useEffect, useRef } from "react";
import type { PptxEditorApi } from "@betteroffice/pptx-react";
import i18next from "../i18n/config";
import { huidigeIndex } from "../lint/presentatie-acties";
import { leesBeeld } from "../tekst/afbeelding/AfbeeldingGroepen";
import { neergezetteBeelden } from "../tekst/afbeelding/neerzetten";
import { beeldNeerzetten } from "../neerzetBeelden";
import { alsRasterbeeld } from "../tekst/afbeelding/svgNaarPng";
import { zetBeeldenOpDia, type Vlak } from "./neerzetten";

/**
 * Een afbeelding op de presentatie slepen zet haar op de huidige dia, op de
 * plek van loslaten (#17); andere bestanden opent de werkruimte zoals altijd.
 */
export function useAfbeeldingNeerzetten(api: PptxEditorApi | null, zichtbaar: boolean, fout: (f: Error) => void) {
  const meld = useRef(fout);
  meld.current = fout;
  useEffect(() => {
    if (!api || !zichtbaar) return;
    const neemtAan = (doel: EventTarget | null) =>
      doel instanceof Element &&
      !!doel.closest(".office-presentatie") &&
      !doel.closest("[hidden], [inert]") &&
      api.commands.getState("insertImage").enabled;
    /** Het getekende dia-element bij het neerzetpunt, voor de omrekening naar de dia. */
    const diaVlak = (doel: Element | null): Vlak | null => {
      const canvas = doel?.closest(".office-presentatie")?.querySelector('[data-testid="pptx-slide-canvas"]');
      return canvas?.getBoundingClientRect() ?? null;
    };
    const zet = (punt: { x: number; y: number }, doel: Element | null, bestanden: File[]) => {
      const versie = api.handle.version();
      // Meet nu: tijdens het lezen kan de weergave verschuiven.
      const vlak = diaVlak(doel);
      void Promise.all(
        bestanden.map(async (bestand) => ({ naam: bestand.name, ...(await leesBeeld(await alsRasterbeeld(bestand))) })),
      )
        .then(async (beelden) => {
          await api.flushPendingInput();
          // Tijdens het lezen kan de presentatie zijn gewijzigd of op alleen-lezen gezet.
          if (api.handle.version() !== versie || !api.commands.getState("insertImage").enabled)
            throw new Error(i18next.t("ribbon:presentation.messages.cannotEdit"));
          zetBeeldenOpDia(api.handle, huidigeIndex(), beelden, vlak ? { punt, vlak } : null);
          api.refresh();
          api.focus();
        })
        .catch((error) => meld.current(error instanceof Error ? error : new Error(String(error))));
    };
    const los = (e: DragEvent) => {
      const bestanden = neemtAan(e.target) ? neergezetteBeelden([...(e.dataTransfer?.files ?? [])]) : null;
      if (!bestanden) return;
      // De werkruimte slaat een drop over die hier al is afgehandeld.
      e.preventDefault();
      zet({ x: e.clientX, y: e.clientY }, e.target as Element, bestanden);
    };
    document.addEventListener("drop", los, true);
    // Desktopapp: de schil meldt het punt, de beelden komen via de werkruimte.
    const meldAf = beeldNeerzetten.meldAan((punt) => {
      const doel = document.elementFromPoint(punt.x, punt.y);
      return neemtAan(doel) ? (bestanden: File[]) => zet(punt, doel, bestanden) : null;
    });
    return () => {
      document.removeEventListener("drop", los, true);
      meldAf();
    };
  }, [api, zichtbaar]);
}
