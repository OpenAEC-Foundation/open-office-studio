/** Vensters voor bladen (#61): verwijderen met bevestiging, verplaatsen of kopiëren. */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { XlsxEditorApi } from "@betteroffice/xlsx-react";
import { Paneel, tekstVan } from "../lint/rekenblad-dialogen";
import { bladVerwijderen, Melding } from "../lint/rekenblad-opdrachten";
import {
  bladenLijst,
  bladKopieren,
  bladVerplaatsen,
  kopieNaam,
} from "./bladen";
import { bladgroep } from "./bladgroep";
import {
  andereWerkmappen,
  bladNaarWerkmap,
  naamInDoel,
} from "./bladNaarWerkmap";
import { useEditorApi } from "../lint/editorApi";

export function BladVerwijderen({
  api,
  sluiten,
}: {
  api: XlsxEditorApi;
  sluiten: () => void;
}) {
  const { t } = useTranslation("spreadsheet");
  const info = api.handle.sheetInfo();
  const [groep] = useState(() => bladgroep(api.handle));
  const weg = groep.length ? groep : [info.activeSheet];
  const houdtZichtbaarBlad = bladenLijst(api).some(
    (b) => !b.verborgen && !weg.includes(b.index),
  );
  const naam = info.sheetNames[info.activeSheet] ?? "";
  const [status, setStatus] = useState("");
  return (
    <Paneel titel={t("sheets.deleteTitle")} sluiten={sluiten}>
      <form
        className="rekenblad-formulier"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await bladVerwijderen(api, weg);
            sluiten();
          } catch (fout) {
            setStatus(tekstVan(fout));
          }
        }}
      >
        <p>
          {groep.length
            ? t("sheets.deleteQuestionGroup", { number: groep.length })
            : t("sheets.deleteQuestion", { name: naam })}
        </p>
        <p className="rekenblad-hint">{t("sheets.deleteUndo")}</p>
        <div className="rekenblad-knoppen">
          <button type="button" onClick={sluiten} autoFocus>
            {t("common:cancel")}
          </button>
          <button
            type="submit"
            className="rekenblad-primair"
            disabled={!houdtZichtbaarBlad}
          >
            {t("common:delete")}
          </button>
        </div>
        <p role="status" className="rekenblad-status">
          {!houdtZichtbaarBlad ? t("sheets.keepOne") : status}
        </p>
      </form>
    </Paneel>
  );
}

export function BladVerplaatsen({
  api,
  sluiten,
  beginPositie,
  beginKopie = false,
}: {
  api: XlsxEditorApi;
  sluiten: () => void;
  beginPositie?: number;
  beginKopie?: boolean;
}) {
  const { t } = useTranslation("spreadsheet");
  const [bladen] = useState(() => bladenLijst(api));
  const [info] = useState(() => api.handle.sheetInfo());
  const [versie] = useState(() => api.handle.version());
  const herlaad = useEditorApi().herlaad;
  const annuleren = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    annuleren.current = controller;
    return () => controller.abort();
  }, []);
  const [positie, setPositie] = useState(beginPositie ?? info.activeSheet + 1);
  const [naam, setNaam] = useState(() =>
    kopieNaam(info.sheetNames[info.activeSheet] ?? "", info.sheetNames),
  );
  const [status, setStatus] = useState("");
  const [bezig, setBezig] = useState(false);
  const [kopie, setKopie] = useState(beginKopie);
  // Andere open werkmappen als doel van de kopie; -1 is deze werkmap.
  const [werkmappen] = useState(() => andereWerkmappen(api));
  const [doel, setDoel] = useState(-1);
  const ander = kopie ? werkmappen[doel] : undefined;
  const bladnaam = info.sheetNames[info.activeSheet] ?? "";
  return (
    <Paneel titel={t("sheets.moveCopyTitle")} sluiten={sluiten}>
      <form
        className="rekenblad-formulier"
        onSubmit={async (e) => {
          e.preventDefault();
          if (bezig) return;
          setBezig(true);
          try {
            if (ander) {
              if (api.handle.version() !== versie)
                throw new Melding(
                  t("ribbon:spreadsheet.messages.staleVersion"),
                );
              await bladNaarWerkmap(api, info.activeSheet, ander.api, naam);
              sluiten();
            } else if (kopie)
              await bladKopieren(api, positie, naam, {
                herlaad,
                bron: info.activeSheet,
                versie,
                voorVervangen: sluiten,
                signal: annuleren.current?.signal,
              });
            else {
              await bladVerplaatsen(api, positie, info.activeSheet, versie);
              sluiten();
            }
          } catch (fout) {
            setStatus(tekstVan(fout));
          } finally {
            setBezig(false);
          }
        }}
      >
        {kopie && (
          <label>
            {t("sheets.copyName")}
            <input
              value={naam}
              maxLength={31}
              onChange={(e) => setNaam(e.target.value)}
            />
          </label>
        )}
        {kopie && werkmappen.length > 0 && (
          <label>
            {t("sheets.targetWorkbook")}
            <select
              value={doel}
              onChange={(e) => {
                const keuze = Number(e.target.value);
                setDoel(keuze);
                const andere = werkmappen[keuze];
                setNaam(
                  andere
                    ? naamInDoel(
                        bladnaam,
                        andere.api.handle.sheetInfo().sheetNames,
                      )
                    : kopieNaam(bladnaam, info.sheetNames),
                );
              }}
            >
              <option value={-1}>{t("sheets.thisWorkbook")}</option>
              {werkmappen.map((w, i) => (
                <option key={i} value={i}>
                  {w.naam}
                </option>
              ))}
            </select>
          </label>
        )}
        {!ander && (
          <label>
            {t("sheets.beforeSheet")}
            <select
              value={positie}
              onChange={(e) => setPositie(Number(e.target.value))}
            >
              {bladen.map((b) => (
                <option key={b.index} value={b.index}>
                  {b.naam}
                </option>
              ))}
              <option value={bladen.length}>{t("sheets.toEnd")}</option>
            </select>
          </label>
        )}
        <label className="rekenblad-vinkje">
          <input
            type="checkbox"
            checked={kopie}
            onChange={(e) => setKopie(e.target.checked)}
            aria-describedby={kopie ? "rekenblad-kopie-uitleg" : undefined}
          />
          {t("sheets.makeCopy")}
        </label>
        {kopie && (
          <p id="rekenblad-kopie-uitleg" className="rekenblad-hint">
            {t(ander ? "sheets.copyOtherScope" : "sheets.copyScope")}
          </p>
        )}
        <div className="rekenblad-knoppen">
          <button type="button" onClick={sluiten}>
            {t("common:cancel")}
          </button>
          <button
            type="submit"
            className="rekenblad-primair"
            disabled={
              bezig || (kopie && (!naam.trim() || (!ander && !herlaad)))
            }
          >
            {kopie ? t("sheets.copy") : t("common:ok")}
          </button>
        </div>
        <p role="status" className="rekenblad-status">
          {status ||
            (kopie && !ander && !herlaad ? t("sheets.copyUnavailable") : "")}
        </p>
      </form>
    </Paneel>
  );
}
