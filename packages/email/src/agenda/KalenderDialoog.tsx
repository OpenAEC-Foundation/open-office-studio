import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Dialoog } from "../ui/Dialoog";
import { abonnementAdres } from "./abonnement";
import { KLEUREN } from "./eigenschappen";
import type { Kalender } from "./opslag";

/**
 * Naam en kleur van een agenda (#99); zonder `kalender` gaat het om een nieuwe.
 * Met `abonnement` vraagt het venster ook het adres van een agenda om te volgen (#102).
 */
export function KalenderDialoog({
  kalender,
  abonnement,
  sluit,
  bewaar,
  verwijder,
}: {
  kalender?: Kalender;
  abonnement?: boolean;
  sluit: () => void;
  bewaar: (waarden: { naam: string; kleur?: string; adres?: string }) => void;
  /** Ontbreekt bij een nieuwe agenda en bij de laatste die er is. */
  verwijder?: () => void;
}) {
  const { t } = useTranslation("email");
  const [naam, setNaam] = useState(kalender?.naam ?? "");
  const [kleur, setKleur] = useState(kalender?.kleur);
  const [adres, setAdres] = useState("");
  const [geprobeerd, setGeprobeerd] = useState(false);
  const geldig = abonnement ? abonnementAdres(adres) : null;
  const opslaan = () => {
    setGeprobeerd(true);
    if (abonnement && !geldig) return;
    bewaar({ naam: naam.trim(), ...(kleur ? { kleur } : {}), ...(geldig ? { adres: geldig } : {}) });
  };
  return (
    <Dialoog
      titel={abonnement ? t("agenda.subscription.title") : kalender ? t("agenda.calendar.edit") : t("agenda.calendar.new")}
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
            {abonnement ? t("agenda.subscription.confirm") : t("common:save")}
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
        {abonnement && (
          <label>
            {t("agenda.subscription.address")}
            <input autoFocus inputMode="url" spellCheck={false} value={adres} onChange={(e) => setAdres(e.target.value)} placeholder="https://… / webcal://…" aria-invalid={geprobeerd && !geldig} />
            {geprobeerd && !geldig ? <small className="agenda-fout">{t("agenda.subscription.invalidAddress")}</small> : <small className="email-hint">{t("agenda.subscription.addressHint")}</small>}
          </label>
        )}
        <label>
          {t("agenda.calendar.name")}
          <input autoFocus={!abonnement} value={naam} onChange={(e) => setNaam(e.target.value)} placeholder={abonnement ? undefined : t("agenda.localCalendar")} />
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
