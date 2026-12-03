import { useEffect, useRef } from "react";
import type { PptxEditorApi } from "@betteroffice/pptx-react";
import i18next from "../i18n/config";
import { huidigeIndex } from "../lint/presentatie-acties";
import { leesBeeld } from "../tekst/afbeelding/AfbeeldingGroepen";
import { neergezetteBeelden } from "../tekst/afbeelding/neerzetten";
import { beeldNeerzetten } from "../neerzetBeelden";
import { zetBeeldenOpDia } from "./neerzetten";

/**
 * Een afbeelding op de presentatie slepen zet haar op de huidige dia (#17);
 * andere bestanden opent de werkruimte zoals altijd.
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
    const zet = (bestanden: File[]) => {
      const versie = api.handle.version();
      void Promise.all(bestanden.map(async (bestand) => ({ naam: bestand.name, ...(await leesBeeld(bestand)) })))
        .then(async (beelden) => {
          await api.flushPendingInput();
          // Tijdens het lezen kan de presentatie zijn gewijzigd of op alleen-lezen gezet.
          if (api.handle.version() !== versie || !api.commands.getState("insertImage").enabled)
            throw new Error(i18next.t("ribbon:presentation.messages.cannotEdit"));
          zetBeeldenOpDia(api.handle, huidigeIndex(), beelden);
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
      zet(bestanden);
    };
    document.addEventListener("drop", los, true);
    // Desktopapp: de schil meldt het punt, de beelden komen via de werkruimte.
    const meldAf = beeldNeerzetten.meldAan((punt) => (neemtAan(document.elementFromPoint(punt.x, punt.y)) ? zet : null));
    return () => {
      document.removeEventListener("drop", los, true);
      meldAf();
    };
  }, [api, zichtbaar]);
}
