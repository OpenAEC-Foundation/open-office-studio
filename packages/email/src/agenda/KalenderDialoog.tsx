import { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Dialoog } from "../ui/Dialoog";
import { abonnementAdres, INTERVALLEN, kluisId, testAbonnement, type AbonnementFout } from "./abonnement";
import { isDesktop, roep } from "./desktop";
import { KLEUREN } from "./eigenschappen";
import { nieuwId } from "./model";
import type { Kalender } from "./opslag";

/** Wat het venster teruggeeft; bij een abonnement ook het adres, het interval en (besloten) de gebruikersnaam. */
export interface KalenderWaarden {
  naam: string;
  kleur?: string;
  adres?: string;
  /** Het id van het nieuwe abonnement; onder dit id staat een wachtwoord al in de sleutelhanger. */
  id?: string;
  interval?: number;
  gebruiker?: string;
}

const INTERVALNAAM: Record<number, string> = { 15: "m15", 30: "m30", 60: "h1", 360: "h6", 1440: "d1" };

/**
 * Naam en kleur van een agenda (#99); zonder `kalender` gaat het om een nieuwe.
 * Met `abonnement` vraagt het venster ook het adres van een agenda om te volgen (#102),
 * hoe vaak ze ververst wordt en, in de desktopapp, de aanmelding voor een besloten
 * agenda. Het wachtwoord gaat meteen naar de sleutelhanger van het besturingssysteem
 * en blijft nergens anders staan.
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
  bewaar: (waarden: KalenderWaarden) => void;
  /** Ontbreekt bij een nieuwe agenda en bij de laatste die er is. */
  verwijder?: () => void;
}) {
  const { t } = useTranslation("email");
  const [naam, setNaam] = useState(kalender?.naam ?? "");
  const [kleur, setKleur] = useState(kalender?.kleur);
  const [adres, setAdres] = useState("");
  const [geprobeerd, setGeprobeerd] = useState(false);
  const [elke, setElke] = useState(30);
  const [besloten, setBesloten] = useState(false);
  const [gebruiker, setGebruiker] = useState("");
  const [wachtwoord, setWachtwoord] = useState("");
  const [bezig, setBezig] = useState(false);
  const [proef, setProef] = useState<{ aantal: number } | { fout: string } | null>(null);
  const geldig = abonnement ? abonnementAdres(adres) : null;
  // Het id staat vast zodra het venster opent: onder dat id gaat het wachtwoord de sleutelhanger in.
  const id = useRef(nieuwId());
  const inKluis = useRef(false);
  const geabonneerd = useRef(false);
  useEffect(
    () => () => {
      // Zonder abonnement gaat een al bewaard wachtwoord weer weg.
      if (inKluis.current && !geabonneerd.current) void roep("agenda_caldav_wis_wachtwoord", { account: kluisId(id.current) }).catch(() => undefined);
    },
    [],
  );
  const foutTekst = (fout: unknown) => {
    const code = typeof fout === "string" ? (fout as AbonnementFout | "sleutelhanger") : "netwerk";
    if (code === "sleutelhanger") return t("agenda.caldav.errorKeychain");
    if (code === "status:401") return t("agenda.caldav.errorAuth");
    if (code === "inhoud") return t("agenda.subscription.errorContent");
    if (code.startsWith("status:")) return t("agenda.subscription.errorStatus", { status: code.slice(7) });
    return t("agenda.subscription.errorNetwork");
  };
  /** Zet bij een besloten agenda het wachtwoord in de sleutelhanger en geeft de aanmelding; gooit "sleutelhanger" of "netwerk". */
  async function aanmelding(url: string) {
    if (!besloten) return undefined;
    const account = kluisId(id.current);
    await roep("agenda_caldav_bewaar_wachtwoord", { account, url, wachtwoord }).catch((f) => {
      throw f === "sleutelhanger" ? f : "netwerk";
    });
    inKluis.current = true;
    return { account, gebruiker: gebruiker.trim() };
  }
  const compleet = !!geldig && (!besloten || (!!gebruiker.trim() && !!wachtwoord));
  async function test() {
    setGeprobeerd(true);
    if (!geldig || !compleet) return;
    setBezig(true);
    setProef(null);
    try {
      setProef({ aantal: await testAbonnement(geldig, await aanmelding(geldig)) });
    } catch (fout) {
      setProef({ fout: foutTekst(fout) });
    } finally {
      setBezig(false);
    }
  }
  const opslaan = async () => {
    setGeprobeerd(true);
    if (!abonnement) return bewaar({ naam: naam.trim(), ...(kleur ? { kleur } : {}) });
    if (!geldig || !compleet || bezig) return;
    setBezig(true);
    try {
      const metNaam = await aanmelding(geldig);
      // Toch openbaar na een proef met aanmelding: het wachtwoord gaat weer weg (bij het sluiten).
      geabonneerd.current = !!metNaam;
      bewaar({ naam: naam.trim(), ...(kleur ? { kleur } : {}), adres: geldig, id: id.current, interval: elke, ...(metNaam ? { gebruiker: metNaam.gebruiker } : {}) });
    } catch (fout) {
      setProef({ fout: foutTekst(fout) });
      setBezig(false);
    }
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
          {abonnement && (
            <button type="button" className="email-knop" disabled={bezig} onClick={() => void test()}>
              {t("agenda.subscription.test")}
            </button>
          )}
          <button type="button" className="email-knop is-primair" disabled={bezig} onClick={() => void opslaan()}>
            {abonnement ? t("agenda.subscription.confirm") : t("common:save")}
          </button>
        </>
      }
    >
      <form
        className="email-formulier agenda-formulier"
        onSubmit={(e) => {
          e.preventDefault();
          void opslaan();
        }}
      >
        {abonnement && (
          <label>
            {t("agenda.subscription.address")}
            <input autoFocus inputMode="url" spellCheck={false} value={adres} onChange={(e) => setAdres(e.target.value)} placeholder="https://… / webcal://…" aria-invalid={geprobeerd && !geldig} />
            {geprobeerd && !geldig ? <small className="agenda-fout">{t("agenda.subscription.invalidAddress")}</small> : <small className="email-hint">{t("agenda.subscription.addressHint")}</small>}
            {proef && (
              <small className={"fout" in proef ? "agenda-fout" : "email-hint"} role="status">
                {"fout" in proef ? proef.fout : t("agenda.subscription.testResult", { count: proef.aantal })}
              </small>
            )}
          </label>
        )}
        {abonnement && isDesktop() && (
          <label>
            {t("agenda.subscription.auth")}
            <select value={besloten ? "basis" : "geen"} onChange={(e) => setBesloten(e.target.value === "basis")}>
              <option value="geen">{t("agenda.subscription.authNone")}</option>
              <option value="basis">{t("agenda.subscription.authBasic")}</option>
            </select>
          </label>
        )}
        {abonnement && besloten && (
          <>
            <label>
              {t("agenda.caldav.user")}
              <input autoComplete="username" spellCheck={false} value={gebruiker} onChange={(e) => setGebruiker(e.target.value)} aria-invalid={geprobeerd && !gebruiker.trim()} />
            </label>
            <label>
              {t("agenda.caldav.password")}
              <input type="password" autoComplete="off" value={wachtwoord} onChange={(e) => setWachtwoord(e.target.value)} aria-invalid={geprobeerd && !wachtwoord} />
              <small className="email-hint">{t("agenda.caldav.passwordHint")}</small>
            </label>
          </>
        )}
        {abonnement && (
          <label>
            {t("agenda.subscription.interval")}
            <select value={elke} onChange={(e) => setElke(Number(e.target.value))}>
              {INTERVALLEN.map((m) => (
                <option key={m} value={m}>
                  {t(`agenda.subscription.intervals.${INTERVALNAAM[m]}`)}
                </option>
              ))}
            </select>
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
