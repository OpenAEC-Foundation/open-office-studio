/**
 * Een grafiekblad (een blad met alleen een grafiek) in het rekenblad. De
 * engine toont zo'n blad als tab met een leeg raster; deze laag legt de
 * grafiek eroverheen, getekend door de eigen grafiekweergave.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import type { WorkbookHandle } from "@betteroffice/xlsx";
import type { XlsxEditorApi } from "@betteroffice/xlsx-react";
import { grafiekbladen, leesGrafiek } from "../documenten.ts";
import { kiesGrafiekblad } from "../grafiekblad.ts";
import { actueleGrafiek } from "../kopie.ts";
import type { GrafiekModel } from "../model.ts";
import { Voorvertoning } from "./Voorvertoning.tsx";
import "./grafieken.css";

interface GeladenGrafiekblad {
  naam: string;
  model: GrafiekModel | null;
}
const geladen = new WeakMap<WorkbookHandle, GeladenGrafiekblad[]>();

/** Leest bij het openen de grafiekbladen uit het bestand. */
export function laadGrafiekbladen(h: WorkbookHandle, bytes: Uint8Array) {
  try {
    geladen.set(
      h,
      grafiekbladen(bytes).map((g) => {
        let model: GrafiekModel | null = null;
        try {
          if (g.chartPad) model = leesGrafiek(bytes, g.chartPad).model;
        } catch {
          // Een onleesbare grafiek blijft in het bestand; het blad meldt dat er geen weergave is.
        }
        return { naam: g.naam, model };
      }),
    );
  } catch {
    // Zonder leesbare bladenlijst toont de engine het blad zoals voorheen.
  }
}

function grafiekbladVan(h: WorkbookHandle, blad: number) {
  const lijst = geladen.get(h);
  if (!lijst?.length) return null;
  const info = h.sheetInfo();
  const catalogus = h.readCells({ ranges: [] });
  const bewerkbaar = new Map(catalogus.ok ? catalogus.sheets.map((b) => [b.sheetId, b.editable !== false]) : []);
  return kiesGrafiekblad(
    lijst,
    info.sheetNames.map((naam, i) => ({ naam, bewerkbaar: bewerkbaar.get(info.sheetIds[i]) ?? true })),
    blad,
  );
}

/** Dekt het raster af met de grafiek zolang het actieve blad een grafiekblad is. */
export function GrafiekbladLaag({ api, blad }: { api: XlsxEditorApi; blad: number }) {
  const { t } = useTranslation("charts");
  const element = useRef<HTMLSpanElement>(null);
  const [houder, zetHouder] = useState<HTMLElement | null>(null);
  const grafiekblad = grafiekbladVan(api.handle, blad);
  const model = grafiekblad?.model ?? null;
  const [actueel, zetActueel] = useState<GrafiekModel | null>(null);
  useEffect(() => {
    zetHouder(grafiekblad ? (element.current?.closest<HTMLElement>('[data-testid="xlsx-scroll"]')?.parentElement ?? null) : null);
  }, [grafiekblad]);
  useEffect(() => {
    zetActueel(model);
    if (!model) return;
    let actief = true;
    let versie: string | undefined;
    let volgnummer = 0;
    const ververs = () => {
      const nieuw = api.handle.version();
      if (nieuw === versie) return;
      versie = nieuw;
      const verzoek = ++volgnummer;
      // De waarden in het onderdeel zijn een momentopname. Een latere
      // celbewerking kan binnenkomen terwijl deze aanvraag nog loopt.
      void actueleGrafiek(api, model)
        .then(m => {
          if (actief && verzoek === volgnummer) zetActueel(m);
        })
        .catch(() => {
          // Bij een onleesbare bron blijft de laatste geldige weergave staan.
        });
    };
    ververs();
    const stop = api.handle.onUpdate(ververs);
    return () => {
      actief = false;
      stop();
    };
  }, [api, model]);
  return (
    <>
      <span ref={element} hidden aria-hidden="true" />
      {grafiekblad &&
        houder &&
        createPortal(
          <div className="grafiekblad" data-testid="grafiekblad" onMouseDown={(e) => e.preventDefault()}>
            {actueel ?? model ? <Voorvertoning model={(actueel ?? model)!} /> : <p>{t("chartSheet.noPreview")}</p>}
          </div>,
          houder,
        )}
    </>
  );
}
