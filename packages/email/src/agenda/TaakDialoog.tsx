import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Dialoog } from "../ui/Dialoog";
import { taakMet, type Afspraak } from "./model";

/** Een taak (#96, #97): titel, einddatum (met of zonder tijd), beschrijving en afgerond. */
export function TaakDialoog({
  taak,
  nieuw,
  sluit,
  bewaar,
  verwijder,
}: {
  taak: Afspraak;
  nieuw: boolean;
  sluit: () => void;
  bewaar: (taak: Afspraak) => void;
  verwijder?: () => void;
}) {
  const { t } = useTranslation("email");
  const [titel, setTitel] = useState(taak.titel);
  const [datum, setDatum] = useState(taak.begin.slice(0, 10));
  const [tijd, setTijd] = useState(taak.heleDag ? "" : taak.begin.slice(11, 16));
  const [notitie, setNotitie] = useState(taak.notitie ?? "");
  const [klaar, setKlaar] = useState(!!taak.afgerond);
  const [geprobeerd, setGeprobeerd] = useState(false);
  const titelOntbreekt = !titel.trim();
  const opslaan = () => {
    setGeprobeerd(true);
    if (!titelOntbreekt) bewaar(taakMet(taak, { titel, datum, tijd, notitie, klaar }));
  };
  return (
    <Dialoog
      titel={nieuw ? t("agenda.task.new") : t("agenda.task.edit")}
      sluit={sluit}
      acties={
        <>
          {verwijder && (
            <button type="button" className="email-knop is-gevaar agenda-verwijderknop" onClick={verwijder}>
              <Trash2 size={14} /> {t("common:delete")}
            </button>
          )}
          <button type="button" className="email-knop" onClick={sluit}>
            {t("common:cancel")}
          </button>
          <button type="button" className="email-knop is-primair" onClick={opslaan}>
            {t("common:save")}
          </button>
        </>
      }
    >
      <form
        className="email-formulier agenda-formulier"
        onSubmit={(e) => {
          e.preventDefault();
          opslaan();
        }}
      >
        <label>
          {t("agenda.dialog.title")}
          <input autoFocus value={titel} onChange={(e) => setTitel(e.target.value)} aria-invalid={geprobeerd && titelOntbreekt} />
          {geprobeerd && titelOntbreekt && <small className="agenda-fout">{t("agenda.dialog.titleRequired")}</small>}
        </label>
        <label>
          {t("agenda.task.due")}
          <span className="agenda-tijdregel">
            <input type="date" value={datum} onChange={(e) => setDatum(e.target.value)} />
            {datum && <input type="time" step={900} value={tijd} onChange={(e) => setTijd(e.target.value)} />}
          </span>
        </label>
        <label className="email-vinkje">
          <input type="checkbox" checked={klaar} onChange={(e) => setKlaar(e.target.checked)} />
          <span>{t("agenda.task.done")}</span>
        </label>
        <label>
          {t("agenda.dialog.description")}
          <textarea rows={4} value={notitie} onChange={(e) => setNotitie(e.target.value)} />
        </label>
      </form>
    </Dialoog>
  );
}
