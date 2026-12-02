import { useEffect, useRef } from "react";
import type { PptxEditorApi } from "@betteroffice/pptx-react";
import i18next from "../i18n/config";
import { huidigeIndex } from "../lint/presentatie-acties";
import { leesBeeld } from "../tekst/afbeelding/AfbeeldingGroepen";
import { neergezetteBeelden } from "../tekst/afbeelding/neerzetten";
import { zetBeeldenOpDia } from "./neerzetten";

/**
 * Een afbeelding op de presentatie slepen zet haar op de huidige dia (#17,
 * browser); andere bestanden opent de werkruimte zoals altijd.
 */
export function useAfbeeldingNeerzetten(api: PptxEditorApi | null, zichtbaar: boolean, fout: (f: Error) => void) {
  const meld = useRef(fout);
  meld.current = fout;
  useEffect(() => {
    if (!api || !zichtbaar) return;
    const los = (e: DragEvent) => {
      const doel = e.target;
      if (!(doel instanceof Element) || !doel.closest(".office-presentatie") || doel.closest("[hidden], [inert]")) return;
      const bestanden = neergezetteBeelden([...(e.dataTransfer?.files ?? [])]);
      if (!bestanden || !api.commands.getState("insertImage").enabled) return;
      // De werkruimte slaat een drop over die hier al is afgehandeld.
      e.preventDefault();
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
    document.addEventListener("drop", los, true);
    return () => document.removeEventListener("drop", los, true);
  }, [api, zichtbaar]);
}
