import { useEffect, useRef, useState } from "react";
import { projectTaken, bewaarProjectTaak } from "./projecttaken";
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
  bewaarHostTaak,
}: {
  taak: Afspraak;
  nieuw: boolean;
  sluit: () => void;
  bewaar: (taak: Afspraak) => void;
  verwijder?: () => void;
  bewaarHostTaak?: (taak: Afspraak) => Promise<void>;
}) {
  const { t } = useTranslation("email");
  const [titel, setTitel] = useState(taak.titel);
  const [datum, setDatum] = useState(taak.begin.slice(0, 10));
  const [tijd, setTijd] = useState(taak.heleDag ? "" : taak.begin.slice(11, 16));
  const [notitie, setNotitie] = useState(taak.notitie ?? "");
  const [klaar, setKlaar] = useState(!!taak.afgerond);
  const [geprobeerd, setGeprobeerd] = useState(false);
  const titelOntbreekt = !titel.trim();
  const host = nieuw ? projectTaken() : undefined;
  const [projecten, zetProjecten] = useState<{ id: string; title: string }[]>([]);
  const [inErp, zetInErp] = useState(false);
  const [project, zetProject] = useState("");
  const [fout, zetFout] = useState("");
  const [bezig, zetBezig] = useState(false);
  const onderweg = useRef(false);
  useEffect(() => {
    let actief = true;
    if (host) void host.projects().then(lijst => { if (actief) zetProjecten(lijst); })
      .catch(e => { if (actief) zetFout(String(e)); });
    return () => { actief = false; };
  }, [host]);
  const opslaan = async () => {
    setGeprobeerd(true);
    if (titelOntbreekt || onderweg.current) return;
    const gewijzigd = taakMet(taak, { titel, datum, tijd, notitie, klaar });
    onderweg.current = true;
    zetBezig(true);
    try {
      if (inErp && bewaarHostTaak) {
        await bewaarHostTaak(gewijzigd);
        sluit();
        return;
      }
      if (project && host) await bewaarProjectTaak(host, project, gewijzigd);
      bewaar(gewijzigd);
    } catch (e) { zetFout(String(e)); }
    finally { onderweg.current = false; zetBezig(false); }
  };
  return (
    <Dialoog
      titel={nieuw ? t("agenda.task.new") : t("agenda.task.edit")}
      sluit={() => { if (!onderweg.current) sluit(); }}
      acties={
        <>
          {verwijder && (
            <button type="button" className="email-knop is-gevaar agenda-verwijderknop" onClick={verwijder}>
              <Trash2 size={14} /> {t("common:delete")}
            </button>
          )}
          <button type="button" className="email-knop" onClick={sluit} disabled={bezig}>
            {t("common:cancel")}
          </button>
          <button type="button" className="email-knop is-primair" onClick={opslaan} disabled={bezig}>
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
        {bewaarHostTaak && <label className="email-vinkje">
          <input type="checkbox" checked={inErp} disabled={bezig}
            onChange={e => zetInErp(e.target.checked)} />ERPNext
        </label>}
        {!inErp && projecten.length > 0 && <label>ERPNext
          <select value={project} disabled={bezig} onChange={e => zetProject(e.target.value)}>
            <option value="">{t("agenda.calendar.kindLocal")}</option>
            {projecten.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </label>}
        {fout && <p role="alert">{fout}</p>}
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
