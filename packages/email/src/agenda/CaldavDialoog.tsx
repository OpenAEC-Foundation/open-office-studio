import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { Dialoog } from "../ui/Dialoog";
import { caldavAdres, ontdek, stuurViaSchil, type CaldavAccount, type CaldavFout, type GevondenKalender } from "./caldav";
import { roep } from "./desktop";
import { nieuwId } from "./model";

/** De melding bij een fout van de server of de sleutelhanger. */
export function caldavFoutTekst(t: TFunction<"email">, fout: unknown): string {
  const code = typeof fout === "string" ? (fout as CaldavFout) : "netwerk";
  if (code === "aanmelden") return t("agenda.caldav.errorAuth");
  if (code === "sleutelhanger") return t("agenda.caldav.errorKeychain");
  if (code.startsWith("status:")) return t("agenda.subscription.errorStatus", { status: code.slice(7) });
  return t("agenda.caldav.errorNetwork");
}

/** Haalt het wachtwoord van een account uit de sleutelhanger. */
export function wisCaldavWachtwoord(account: string) {
  return roep("agenda_caldav_wis_wachtwoord", { account }).catch(() => undefined);
}

/**
 * Een CalDAV-agenda koppelen (#103): serveradres, gebruikersnaam en wachtwoord,
 * daarna kiezen welke agenda's van het account getoond worden. Het wachtwoord
 * gaat meteen naar de sleutelhanger van het besturingssysteem en blijft nergens
 * anders staan.
 */
export function CaldavDialoog({ sluit, koppel }: { sluit: () => void; koppel: (account: CaldavAccount, gekozen: GevondenKalender[]) => void }) {
  const { t } = useTranslation("email");
  const [adres, setAdres] = useState("");
  const [gebruiker, setGebruiker] = useState("");
  const [wachtwoord, setWachtwoord] = useState("");
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");
  const [gevonden, setGevonden] = useState<GevondenKalender[] | null>(null);
  const [gekozen, setGekozen] = useState<string[]>([]);
  // Het account waarvan het wachtwoord al bewaard is; zonder koppeling gaat het weer weg.
  const bewaard = useRef<CaldavAccount | null>(null);
  const gekoppeld = useRef(false);
  const actief = useRef(false);
  const zoekt = useRef(false);
  const eersteKalender = useRef<HTMLInputElement>(null);
  useEffect(() => {
    actief.current = true;
    return () => {
      actief.current = false;
      if (bewaard.current && !gekoppeld.current) void wisCaldavWachtwoord(bewaard.current.id);
      bewaard.current = null;
    };
  }, []);
  useEffect(() => { if (gevonden) eersteKalender.current?.focus(); }, [gevonden]);

  async function zoek() {
    if (zoekt.current) return;
    const url = caldavAdres(adres);
    if (!url || !gebruiker.trim() || !wachtwoord) return setFout(t("agenda.caldav.invalidAddress"));
    zoekt.current = true;
    setFout("");
    setBezig(true);
    const account: CaldavAccount = { id: nieuwId().split("@")[0], url, gebruiker: gebruiker.trim() };
    try {
      await roep("agenda_caldav_bewaar_wachtwoord", { account: account.id, url, wachtwoord }).catch((f) => {
        throw f === "sleutelhanger" ? f : "netwerk";
      });
      if (!actief.current) {
        await wisCaldavWachtwoord(account.id);
        return;
      }
      bewaard.current = account;
      setWachtwoord("");
      const lijst = await ontdek(stuurViaSchil, account);
      if (!actief.current) return;
      if (!lijst.length) throw "geen";
      setGevonden(lijst);
      setGekozen(lijst.map((k) => k.href));
    } catch (f) {
      if (!actief.current) return;
      if (bewaard.current) void wisCaldavWachtwoord(bewaard.current.id);
      bewaard.current = null;
      setFout(f === "geen" ? t("agenda.caldav.none") : caldavFoutTekst(t, f));
    } finally {
      zoekt.current = false;
      if (actief.current) setBezig(false);
    }
  }

  function bevestig() {
    if (!gevonden) return void zoek();
    const keuze = gevonden.filter((k) => gekozen.includes(k.href));
    if (!bewaard.current || !keuze.length) return;
    gekoppeld.current = true;
    koppel(bewaard.current, keuze);
  }

  return (
    <Dialoog
      titel={t("agenda.caldav.title")}
      sluit={sluit}
      acties={
        <>
          <button type="button" className="email-knop" onClick={sluit}>
            {t("common:cancel")}
          </button>
          <button type="button" className="email-knop is-primair" disabled={bezig || (!!gevonden && !gekozen.length)} onClick={bevestig}>
            {gevonden ? t("agenda.caldav.connect") : t("agenda.caldav.find")}
          </button>
        </>
      }
    >
      <form
        className="email-formulier agenda-formulier"
        onSubmit={(e) => {
          e.preventDefault();
          if (!bezig) bevestig();
        }}
      >
        {!gevonden ? (
          <>
            <label>
              {t("agenda.caldav.server")}
              <input autoFocus inputMode="url" spellCheck={false} value={adres} onChange={(e) => setAdres(e.target.value)} placeholder="https://…" />
            </label>
            <label>
              {t("agenda.caldav.user")}
              <input spellCheck={false} autoComplete="off" value={gebruiker} onChange={(e) => setGebruiker(e.target.value)} />
            </label>
            <label>
              {t("agenda.caldav.password")}
              <input type="password" autoComplete="off" value={wachtwoord} onChange={(e) => setWachtwoord(e.target.value)} />
              <small className="email-hint">{t("agenda.caldav.passwordHint")}</small>
            </label>
            {/* Een onzichtbare knop, zodat Enter in een veld het formulier verstuurt. */}
            <button type="submit" hidden />
          </>
        ) : (
          <fieldset className="agenda-caldavkeuze">
            <legend>{t("agenda.caldav.choose")}</legend>
            {gevonden.map((k, index) => (
              <label key={k.href} className="agenda-bron">
                <input ref={index === 0 ? eersteKalender : undefined} type="checkbox" checked={gekozen.includes(k.href)} onChange={(e) => setGekozen((g) => (e.target.checked ? [...g, k.href] : g.filter((x) => x !== k.href)))} />
                <span className="agenda-bronkleur" style={k.kleur ? { background: k.kleur } : undefined} aria-hidden="true" />
                <span className="agenda-bronnaam" title={k.href}>
                  {k.naam}
                </span>
              </label>
            ))}
          </fieldset>
        )}
        {fout && (
          <small className="agenda-fout" role="alert">
            {fout}
          </small>
        )}
      </form>
    </Dialoog>
  );
}
