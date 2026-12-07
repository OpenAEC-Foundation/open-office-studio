import { Cloud, HardDrive, Maximize2, Minus, Plus } from "lucide-react";
import type { KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { useInstellingen } from "../instellingen";
import { stap } from "../documentzoom";
import { useOpmaak } from "../i18n/opmaak";
import { useModuleStatus, useZoomBediening } from "./statusinfo";
import { getal, schuifNaarZoom, zoomNaarSchuif } from "./berekening";
import { focusbare, houdtPijltjes, volgendeIndex } from "../openaec-lint/focus";
import { TekstStatusExtra, TekstWeergaveKnoppen, useStatusbalkMenu } from "../tekst/info/StatusbalkItems";
import { PresentatieWeergaveKnoppen } from "../presentatie/WeergaveKnoppen";
import { StatusbalkSpelling } from "../spelling/gedeeld/StatusbalkSpelling";
import { RasterStatusKnop } from "../rekenblad/RasterWeergaveUi";
import "./statusbalk.css";

export interface StatusbalkProps {
  /** docx, xlsx, pptx, database, email, notities of null (Start). */
  soort: string | null;
  moduleNaam: string;
  /** Het actieve document, of null in een module of op Start. */
  document: { gereed: boolean; gewijzigd: boolean; zoom: number | null; docs?: { name: string; version: string | number } } | null;
  /** Of de werkkopie van Database Studio gewijzigd is; null zonder database. */
  databaseGewijzigd: boolean | null;
  emailOngelezen: number | null;
  aantalGewijzigd: number;
  versieLabel: string;
}

function ModuleInfo({ soort }: { soort: string | null }) {
  const info = useModuleStatus();
  const { statusbalk } = useInstellingen();
  const { t } = useTranslation("statusbar");
  const { taal } = useOpmaak();
  const g = (n: number) => getal(n, taal);
  if (!info) return null;
  if (info.soort === "tekst" && soort === "docx") {
    // "1 woord", "4.613 woorden"; met selectie "12 van 4.613 woorden".
    const woorden =
      info.woorden === null
        ? ""
        : info.selectie
          ? t("text.selectedWords", {
              count: info.woorden,
              selected: g(info.selectie.woorden),
              words: g(info.woorden),
            })
          : t("text.words", { count: info.woorden, words: g(info.woorden) });
    const tekensAantal = info.selectie ? info.selectie.tekens : info.tekens;
    return (
      <span className="statusbalk-module">
        {statusbalk.tekst && (
          <button type="button" onClick={info.naarPagina} title={t("text.goToPage")}>
            {info.paginas
              ? t("text.pageOf", { page: g(info.pagina), pages: g(info.paginas) })
              : t("text.page", { page: g(info.pagina) })}
          </button>
        )}
        {statusbalk.tekst && info.woorden !== null && (
          <button type="button" onClick={info.woordenTellen} title={t("text.wordCount")}>
            {tekensAantal !== null
              ? t("text.wordsAndCharacters", {
                  words: woorden,
                  characters: t("text.characters", {
                    count: tekensAantal,
                    characters: g(tekensAantal),
                  }),
                })
              : woorden}
          </button>
        )}
        <TekstStatusExtra />
      </span>
    );
  }
  // Taal en spelfouten (#21) naast de gegevens van Rekenblad en Presentatie.
  if ((info.soort === "rekenblad" && soort === "xlsx") || (info.soort === "presentatie" && soort === "pptx"))
    return (
      <>
        <ModuleGegevens soort={soort} />
        <StatusbalkSpelling />
      </>
    );
  return null;
}

function ModuleGegevens({ soort }: { soort: string | null }) {
  const info = useModuleStatus();
  const { statusbalk, rekenbladStatistiek } = useInstellingen();
  const { t } = useTranslation("statusbar");
  const { taal } = useOpmaak();
  const g = (n: number) => getal(n, taal);
  if (!info) return null;
  if (info.soort === "rekenblad" && soort === "xlsx" && statusbalk.rekenblad) {
    const s = info.statistiek;
    const f = info.filter;
    const filter = f ? (
      <span title={t("spreadsheet.filterTitle")}>
        {t("spreadsheet.filter", { visible: g(f.zichtbaar), total: g(f.totaal) })}
      </span>
    ) : null;
    if (!s || s.aantal === 0) return filter ? <span className="statusbalk-module">{filter}</span> : null;
    return (
      <span
        className="statusbalk-module"
        title={
          s.minimum !== null && s.maximum !== null
            ? t("spreadsheet.summary", {
                count: s.getallen,
                min: g(s.minimum),
                max: g(s.maximum),
                numbers: g(s.getallen),
              })
            : undefined
        }
      >
        {rekenbladStatistiek.gemiddelde && s.gemiddelde !== null && <span>{t("spreadsheet.average", { value: g(s.gemiddelde) })}</span>}
        {rekenbladStatistiek.aantal && <span>{t("spreadsheet.count", { value: g(s.aantal) })}</span>}
        {rekenbladStatistiek.som && s.getallen > 0 && <span>{t("spreadsheet.sum", { value: g(s.som) })}</span>}
        {rekenbladStatistiek.minimum && s.minimum !== null && <span>{t("spreadsheet.minimum", { value: g(s.minimum) })}</span>}
        {rekenbladStatistiek.maximum && s.maximum !== null && <span>{t("spreadsheet.maximum", { value: g(s.maximum) })}</span>}
        {filter}
      </span>
    );
  }
  if (info.soort === "presentatie" && soort === "pptx" && statusbalk.presentatie)
    return (
      <span className="statusbalk-module">
        <span>{t("presentation.slideOf", { slide: g(info.dia), slides: g(info.dias) })}</span>
      </span>
    );
  return null;
}

function DiaAankondiging({ actief }: { actief: boolean }) {
  const info = useModuleStatus();
  const { t } = useTranslation(["statusbar", "presentation"]);
  const { taal } = useOpmaak();
  const dia = actief && info?.soort === "presentatie" && info.dias > 0 ? info : null;
  return (
    <span className="visueel-verborgen" role="status" aria-atomic="true" data-testid="pptx-slide-status">
      {dia && (dia.titel
        ? t("presentation:print.slideWithTitle", { number: getal(dia.dia, taal), title: dia.titel })
        : t("statusbar:presentation.slideOf", { slide: getal(dia.dia, taal), slides: getal(dia.dias, taal) }))}
    </span>
  );
}

/** Knoppen ondersteunen de werkbalkpijlen; de schuif houdt zijn eigen toetsen. */
function zoomWerkbalkToets(event: KeyboardEvent<HTMLSpanElement>) {
  const doel = event.target;
  if (!(doel instanceof HTMLElement) || event.defaultPrevented ||
      event.altKey || event.ctrlKey || event.metaKey || houdtPijltjes(doel)) return;
  const lijst = focusbare(event.currentTarget);
  const volgende = volgendeIndex(event.key, lijst.indexOf(doel), lijst.length);
  if (volgende === null) return;
  event.preventDefault();
  lijst[volgende].focus();
}

function Zoomschuif({ zoom }: { zoom: number }) {
  const bediening = useZoomBediening();
  const { t } = useTranslation("statusbar");
  const opmaak = useOpmaak();
  if (!bediening) return null;
  const procent = opmaak.procent(Math.round(zoom * 100) / 100, { maximumFractionDigits: 0 });
  return (
    <span className="statusbalk-zoom" role="toolbar" aria-label={t("zoom.label")} onKeyDown={zoomWerkbalkToets}>
      <button
        type="button"
        className="statusbalk-icoon"
        aria-label={t("zoom.out")}
        title={t("zoom.outTitle")}
        onClick={() => bediening.zet(stap(zoom, -1))}
      >
        <Minus size={12} />
      </button>
      <input
        type="range"
        min={0}
        max={100}
        step={0.5}
        value={zoomNaarSchuif(zoom)}
        aria-label={t("zoom.label")}
        aria-valuetext={procent}
        title={t("zoom.sliderTitle")}
        onKeyDown={(event) => {
          if (event.altKey || event.ctrlKey || event.metaKey) return;
          const richting = ["ArrowRight", "ArrowUp"].includes(event.key) ? 1
            : ["ArrowLeft", "ArrowDown"].includes(event.key) ? -1 : null;
          if (richting === null) return;
          // De muisschuif klikt vast bij 100%; toetsen moeten daar voorbij kunnen.
          event.preventDefault();
          bediening.zet(stap(zoom, richting));
        }}
        onChange={(event) => bediening.zet(schuifNaarZoom(Number(event.target.value)))}
      />
      <button
        type="button"
        className="statusbalk-icoon"
        aria-label={t("zoom.in")}
        title={t("zoom.inTitle")}
        onClick={() => bediening.zet(stap(zoom, 1))}
      >
        <Plus size={12} />
      </button>
      <button
        type="button"
        className="statusbalk-procent"
        aria-label={t("zoom.resetLabel", { percent: procent })}
        title={t("zoom.resetTitle")}
        onClick={() => bediening.zet(1)}
      >
        {procent}
      </button>
      <button
        type="button"
        className="statusbalk-icoon"
        aria-label={t("zoom.fit")}
        title={bediening.passend ? t("zoom.fitTitle") : t("zoom.fitUnavailable")}
        disabled={!bediening.passend}
        onClick={() => bediening.passend?.()}
      >
        <Maximize2 size={12} />
      </button>
    </span>
  );
}

/** De statusbalk onderaan de werkruimte: module-informatie, zoom en status. */
export function Statusbalk({
  soort,
  moduleNaam,
  document,
  databaseGewijzigd,
  emailOngelezen,
  aantalGewijzigd,
  versieLabel,
}: StatusbalkProps) {
  const { statusbalk } = useInstellingen();
  const { t } = useTranslation("statusbar");
  const { taal } = useOpmaak();
  const status = document
    ? !document.gereed
      ? t("common:loading")
      : document.gewijzigd
        ? t("status.unsaved")
        : t("status.ready")
    : soort === "database" && databaseGewijzigd !== null && statusbalk.database
      ? databaseGewijzigd
        ? t("status.workingCopyUnsaved")
        : t("status.workingCopyUnchanged")
      : soort === "email" && emailOngelezen
        ? t("status.unreadInbox", { count: emailOngelezen, unread: getal(emailOngelezen, taal) })
        : aantalGewijzigd
          ? t("status.unsavedTabs", { count: aantalGewijzigd, tabs: getal(aantalGewijzigd, taal) })
          : t("status.devVersion", { version: versieLabel });
  // Rechtermuisknop: statusbalk-items aan of uit (src/tekst/info).
  const menu = useStatusbalkMenu(soort);
  return (
    <footer className="office-statusbalk" aria-label={t("label")} onContextMenu={menu.onContextMenu}>
      {menu.element}
      <DiaAankondiging actief={soort === "pptx" && !!document?.gereed} />
      <span>
        {document?.docs ? <Cloud size={12} aria-hidden="true" /> : <HardDrive size={12} aria-hidden="true" />}
        <i aria-hidden="true" />
        {document?.docs ? `Docs · ${document.docs.name} · v${document.docs.version}` : t("storage.local")}
      </span>
      <span className="statusbalk-naam">{moduleNaam}</span>
      {document?.gereed && <ModuleInfo soort={soort} />}
      <span className="office-statusrechts">
        {soort === "docx" && document?.gereed && <TekstWeergaveKnoppen />}
        {soort === "pptx" && document?.gereed && <PresentatieWeergaveKnoppen />}
        {soort === "xlsx" && document?.gereed && <RasterStatusKnop />}
        {document && document.zoom !== null && statusbalk.zoom && (
          <Zoomschuif zoom={document.zoom} />
        )}
        <span role="status" className="statusbalk-status">
          {status}
        </span>
        {document && <kbd>Ctrl+S</kbd>}
      </span>
    </footer>
  );
}
