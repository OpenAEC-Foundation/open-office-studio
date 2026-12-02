import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Dialoog } from "../ui/Dialoog";
import { KLEUREN } from "./eigenschappen";
import type { Kalender } from "./opslag";

/** Naam en kleur van een agenda (#99); zonder `kalender` gaat het om een nieuwe. */
export function KalenderDialoog({
  kalender,
  sluit,
  bewaar,
  verwijder,
}: {
  kalender?: Kalender;
  sluit: () => void;
  bewaar: (waarden: { naam: string; kleur?: string }) => void;
  /** Ontbreekt bij een nieuwe agenda en bij de laatste die er is. */
  verwijder?: () => void;
}) {
  const { t } = useTranslation("email");
  const [naam, setNaam] = useState(kalender?.naam ?? "");
  const [kleur, setKleur] = useState(kalender?.kleur);
  const opslaan = () => bewaar({ naam: naam.trim(), ...(kleur ? { kleur } : {}) });
  return (
    <Dialoog
      titel={kalender ? t("agenda.calendar.edit") : t("agenda.calendar.new")}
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
          {t("agenda.calendar.name")}
          <input autoFocus value={naam} onChange={(e) => setNaam(e.target.value)} placeholder={t("agenda.localCalendar")} />
        </label>
        <fieldset className="agenda-kleuren">
          <legend>{t("agenda.dialog.color")}</legend>
          {[["none", undefined] as const, ...KLEUREN].map(([sleutel, k]) => (
            <button
              key={sleutel}
              type="button"
              className="agenda-kleurvak"
              style={{ background: k }}
              title={t(`agenda.dialog.colors.${sleutel}`)}
              aria-label={t(`agenda.dialog.colors.${sleutel}`)}
              aria-pressed={kleur === k}
              onClick={() => setKleur(k)}
            />
          ))}
        </fieldset>
      </form>
    </Dialoog>
  );
}
