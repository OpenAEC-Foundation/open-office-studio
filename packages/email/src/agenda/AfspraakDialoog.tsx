import { useRef, useState } from "react";
import { Trash2, Video } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatDatum } from "../../../../src/i18n/opmaak";
import { openExtern } from "../backend";
import { Dialoog } from "../ui/Dialoog";
import { KLEUREN, leesEigenschappen, zetEigenschappen } from "./eigenschappen";
import { bewaarServer, jitsiLink, leesServer, ruimteVoorstel, vindVergaderlink, vindWeblinks } from "./vergaderlink";
import { begintijdTekst, datumTekst, leesTijd, plusDagen, type Afspraak, type Herhaling, type Voorkomen } from "./model";

export interface Bereik {
  begin: Date;
  eind: Date;
  heleDag: boolean;
}

type Keuze = "geen" | "dag" | "werkdagen" | "week" | "tweeweken" | "maand" | "maandNde" | "jaar" | "eigen";

/** Weblinks uit een veld als aanklikbare regels onder dat veld (#97). */
export function Weblinks({ tekst }: { tekst: string }) {
  const links = vindWeblinks(tekst);
  if (!links.length) return null;
  return (
    <span className="agenda-weblinks">
      {links.map((url) => (
        <a
          key={url}
          href={url}
          onClick={(e) => {
            e.preventDefault();
            void openExtern(url);
          }}
        >
          {url}
        </a>
      ))}
    </span>
  );
}

function keuzeVan(h: Herhaling | undefined, begin: Date): Keuze {
  if (!h) return "geen";
  if (h.bronregel) return "eigen";
  const dagen = h.dagen ?? [begin.getDay()];
  if (h.freq === "dag" && h.interval === 1) return "dag";
  if (h.freq === "week" && h.interval === 1 && dagen.length === 5 && [1, 2, 3, 4, 5].every((d) => dagen.includes(d))) return "werkdagen";
  if (h.freq === "week" && dagen.length === 1 && dagen[0] === begin.getDay()) return h.interval === 1 ? "week" : h.interval === 2 ? "tweeweken" : "eigen";
  if (h.freq === "maand" && h.interval === 1) return h.ndeWeekdag ? "maandNde" : "maand";
  if (h.freq === "jaar" && h.interval === 1) return "jaar";
  return "eigen";
}

function ndeVan(begin: Date) {
  const nde = Math.ceil(begin.getDate() / 7);
  const lengte = new Date(begin.getFullYear(), begin.getMonth() + 1, 0).getDate();
  return { nde: nde >= 4 && begin.getDate() + 7 > lengte ? -1 : nde, dag: begin.getDay() };
}

/** De velden van een eigen herhaalregel in het formulier. */
export interface EigenRegel {
  freq: Herhaling["freq"];
  interval: number;
  /** Weekdagen bij een wekelijkse regel, 0 = zondag. */
  dagen: number[];
  /** Aantal keren als tekst uit het invoerveld; leeg = geen aantal. */
  aantal: string;
  /** Bij een maandelijkse regel: de n-de weekdag; ontbreekt bij "op dag N van de maand". */
  ndeWeekdag?: { nde: number; dag: number };
}

export function eigenRegelVan(h: Herhaling | undefined, begin: Date): EigenRegel {
  return {
    freq: h && !h.bronregel ? h.freq : "week",
    interval: h && !h.bronregel ? Math.max(1, h.interval) : 1,
    dagen: h?.dagen?.length ? [...h.dagen] : [begin.getDay()],
    aantal: h?.aantal ? String(h.aantal) : "",
    ...(h && !h.bronregel && h.freq === "maand" && h.ndeWeekdag ? { ndeWeekdag: h.ndeWeekdag } : {}),
  };
}

/** Maakt van de formuliervelden een herhaling; een einddatum gaat voor een aantal keren. */
export function herhalingUitEigen(e: EigenRegel, begin: Date, tot: string): Herhaling {
  const aantal = Math.floor(Number(e.aantal));
  const dagen = [...new Set(e.dagen)].sort((a, b) => a - b);
  return {
    freq: e.freq,
    interval: Math.min(999, Math.max(1, Math.floor(e.interval) || 1)),
    ...(e.freq === "week" ? { dagen: dagen.length ? dagen : [begin.getDay()] } : {}),
    ...(e.freq === "maand" && e.ndeWeekdag ? { ndeWeekdag: e.ndeWeekdag } : {}),
    ...(tot ? { tot } : aantal >= 1 ? { aantal } : {}),
  };
}

function herhalingVan(keuze: Keuze, begin: Date, tot: string, oud: Herhaling | undefined, eigen: EigenRegel): Herhaling | undefined {
  const eind = tot ? { tot } : {};
  switch (keuze) {
    case "geen":
      return undefined;
    case "dag":
      return { freq: "dag", interval: 1, ...eind };
    case "werkdagen":
      return { freq: "week", interval: 1, dagen: [1, 2, 3, 4, 5], ...eind };
    case "week":
      return { freq: "week", interval: 1, dagen: [begin.getDay()], ...eind };
    case "tweeweken":
      return { freq: "week", interval: 2, dagen: [begin.getDay()], ...eind };
    case "maand":
      return { freq: "maand", interval: 1, ...eind };
    case "maandNde":
      return { freq: "maand", interval: 1, ndeWeekdag: ndeVan(begin), ...eind };
    case "jaar":
      return { freq: "jaar", interval: 1, ...eind };
    case "eigen":
      return oud?.bronregel ? oud : herhalingUitEigen(eigen, begin, tot);
  }
}

const tijdDeel = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

/**
 * Of de tijden van een afspraak uit een andere zone komen dan die van de agenda
 * (#101): de gekozen standaardzone, en zonder keuze die van het systeem.
 */
export function andereZone(tijdzone: string | undefined, agendazone?: string | null): boolean {
  return !!tijdzone && tijdzone !== (agendazone || Intl.DateTimeFormat().resolvedOptions().timeZone);
}

export function AfspraakDialoog({
  afspraak,
  nieuw,
  voorkomen,
  sluit,
  bewaar,
  bewaarEnNodigUit,
  hostOpslaan,
  verwijder,
  kalenders = [],
  alleenLezen,
  agendazone,
}: {
  /** De standaardtijdzone van de agenda (#101); zonder geldt die van het systeem. */
  agendazone?: string | null;
  /** Bewaren en meteen de uitnodiging klaarzetten (#104); ontbreekt zonder e-mailaccount. */
  bewaarEnNodigUit?: (afspraak: Afspraak, bereik: "reeks" | "keer" | "vanaf") => void;
  /** Een afspraak uit een abonnement (#102): alles te zien, niets te bewaren. */
  hostOpslaan?: (doel: "erpnext" | "mail", afspraak: Afspraak, iedereen: boolean) => Promise<void>;
  alleenLezen?: boolean;
  afspraak: Afspraak;
  nieuw: boolean;
  voorkomen?: Voorkomen;
  sluit: () => void;
  bewaar: (afspraak: Afspraak, bereik: "reeks" | "keer" | "vanaf") => void;
  verwijder?: () => void;
  /** De agenda's om uit te kiezen (#99); het veld verschijnt vanaf twee. */
  kalenders?: { id: string; naam: string }[];
}) {
  const { t } = useTranslation("email");
  const [kalender, setKalender] = useState(() => (kalenders.find((k) => k.id === afspraak.kalender) ?? kalenders[0])?.id);
  const hostDoel = hostOpslaan && (kalender === "host:create:mail" || kalender === "host:create:erpnext") ? kalender : null;
  const [iedereen, zetIedereen] = useState(false);
  const [hostBezig, zetHostBezig] = useState(false);
  const [hostFout, zetHostFout] = useState("");
  const wachtOpHost = useRef(false);
  const reeks = !!afspraak.herhaling && !!voorkomen;
  const [bereik, setBereik] = useState<"reeks" | "keer" | "vanaf">("reeks");
  const bron = (b: "reeks" | "keer" | "vanaf") =>
    b !== "reeks" && voorkomen ? { begin: voorkomen.begin, eind: voorkomen.eind } : { begin: leesTijd(afspraak.begin), eind: leesTijd(afspraak.eind) };
  const start = bron("reeks");
  const [titel, setTitel] = useState(afspraak.titel);
  const [locatie, setLocatie] = useState(afspraak.locatie ?? "");
  const [notitie, setNotitie] = useState(afspraak.notitie ?? "");
  const [deelnemers, setDeelnemers] = useState((afspraak.deelnemers ?? []).join(", "));
  const [heleDag, setHeleDag] = useState(afspraak.heleDag);
  // Bij een hele dag toont het formulier de laatste dag, niet de exclusieve einddatum.
  const velden = (b: { begin: Date; eind: Date }) => ({
    beginDatum: datumTekst(b.begin),
    beginTijd: tijdDeel(b.begin),
    eindDatum: datumTekst(afspraak.heleDag ? plusDagen(b.eind, -1) : b.eind),
    eindTijd: tijdDeel(b.eind),
  });
  const [tijden, setTijden] = useState(() => velden(start));
  const [keuze, setKeuze] = useState<Keuze>(() => keuzeVan(afspraak.herhaling, start.begin));
  const [tot, setTot] = useState(afspraak.herhaling?.tot ?? "");
  const [eigen, setEigen] = useState(() => eigenRegelVan(afspraak.herhaling, start.begin));
  const uitBestand = !!afspraak.herhaling?.bronregel;
  const [geprobeerd, setGeprobeerd] = useState(false);
  const [kenmerken, setKenmerken] = useState(() => leesEigenschappen(afspraak));
  // Videovergadering: de velden verschijnen pas op verzoek.
  const [vergadering, setVergadering] = useState<{ server: string; ruimte: string } | null>(null);
  const vergaderlink = vindVergaderlink({ locatie, notitie }, vergadering?.server || undefined);
  const nieuweLink = vergadering ? jitsiLink(vergadering.server, vergadering.ruimte) : null;
  function voegVergaderingToe() {
    if (!vergadering || !nieuweLink) return;
    bewaarServer(vergadering.server);
    if (locatie.trim()) setNotitie([notitie.trim(), nieuweLink].filter(Boolean).join("\n"));
    else setLocatie(nieuweLink);
    setVergadering(null);
  }

  const begin = leesTijd(heleDag ? tijden.beginDatum : `${tijden.beginDatum}T${tijden.beginTijd}`);
  let eind = leesTijd(heleDag ? tijden.eindDatum : `${tijden.eindDatum}T${tijden.eindTijd}`);
  if (heleDag) eind = plusDagen(eind, 1);
  const geldig = !Number.isNaN(begin.getTime()) && !Number.isNaN(eind.getTime());
  const eindVoorBegin = geldig && eind <= begin && !(heleDag && eind > begin);
  const titelOntbreekt = !titel.trim();

  function wisselBereik(b: "reeks" | "keer" | "vanaf") {
    setBereik(b);
    setTijden(velden(bron(b)));
  }

  const adressen = deelnemers.split(/[,;\s]+/).map((x) => x.trim()).filter((x) => x.includes("@"));

  function opslaan(uitnodigen = false) {
    setGeprobeerd(true);
    if (titelOntbreekt || !geldig || eindVoorBegin) return;
    const alleenDezeKeer = reeks && bereik === "keer";
    const nieuwBegin = begintijdTekst(begin, heleDag);
    const gewijzigdeStart = nieuwBegin !== afspraak.begin;
    const regel = alleenDezeKeer ? undefined : herhalingVan(keuze, begin, tot, afspraak.herhaling, eigen);
    const invoer: Afspraak = {
        ...afspraak,
        titel: titel.trim(),
        locatie: locatie.trim() || undefined,
        notitie: notitie.trim() || undefined,
        deelnemers: adressen,
        heleDag,
        begin: nieuwBegin,
        eind: begintijdTekst(eind, heleDag),
        extra: zetEigenschappen(afspraak.extra, kenmerken),
        ...(kalenders.length > 1 && kalender ? { kalender } : {}),
        // Onbekende delen van de regel uit een bestand (WKST, X-…) blijven erbij (#98).
        herhaling: regel && !regel.rest && afspraak.herhaling?.rest ? { ...regel, rest: afspraak.herhaling.rest } : regel,
        // Een verschoven reeks laat oude uitzonderingen los; die horen bij de oude tijden.
        uitzonderingen: alleenDezeKeer || gewijzigdeStart ? undefined : afspraak.uitzonderingen,
    };
    if (hostDoel && hostOpslaan) {
      if (wachtOpHost.current) return;
      wachtOpHost.current = true;
      zetHostBezig(true); zetHostFout("");
      void hostOpslaan(hostDoel === "host:create:mail" ? "mail" : "erpnext", invoer, iedereen)
        .catch(e => zetHostFout(t("agenda.caldav.writeFailed", { title: invoer.titel, detail: String(e) })))
        .finally(() => { wachtOpHost.current = false; zetHostBezig(false); });
      return;
    }
    (uitnodigen && bewaarEnNodigUit ? bewaarEnNodigUit : bewaar)(invoer, reeks ? bereik : "reeks");
  }

  const dagnaam = formatDatum(begin, { weekday: "long" });
  const nde = ndeVan(begin);
  const ndeNaam = t(`agenda.repeat.nth.${nde.nde === -1 ? "last" : nde.nde}`);

  return (
    <Dialoog
      titel={alleenLezen ? `${afspraak.titel || t("agenda.noTitle")} · ${t("agenda.subscription.readOnly")}` : nieuw ? t("agenda.dialog.newTitle") : t("agenda.dialog.editTitle")}
      breed
      sluit={() => { if (!wachtOpHost.current) sluit(); }}
      acties={
        alleenLezen ? (
          <button type="button" className="email-knop is-primair" disabled={hostBezig} onClick={sluit}>
            {t("common:close")}
          </button>
        ) : (
          <>
            {verwijder && (
              <button type="button" className="email-knop is-gevaar agenda-verwijderknop" onClick={verwijder}>
                <Trash2 size={14} /> {t("reader.delete")}
              </button>
            )}
            <button type="button" className="email-knop" disabled={hostBezig} onClick={sluit}>
              {t("common:cancel")}
            </button>
            <button type="button" className="email-knop is-primair" disabled={hostBezig} onClick={() => opslaan()}>
              {t("common:save")}
            </button>
            {!hostDoel && bewaarEnNodigUit && adressen.length > 0 && (
              <button type="button" className="email-knop is-primair" onClick={() => opslaan(true)}>
                {t("agenda.dialog.saveAndInvite")}
              </button>
            )}
          </>
        )
      }
    >
      <form
        className="email-formulier agenda-formulier"
        inert={alleenLezen || hostBezig}
        onSubmit={(e) => {
          e.preventDefault();
          if (!alleenLezen) opslaan();
        }}
      >
        {hostFout && <p role="alert" className="agenda-fout">{hostFout}</p>}
        {hostDoel === "host:create:mail" && adressen.length > 0 && <label>
          <input type="checkbox" checked={iedereen} onChange={e => zetIedereen(e.target.checked)} />
          {t("agenda.participantCalendars")}
        </label>}
        {reeks && (
          <fieldset className="agenda-bereik">
            <legend>{t("agenda.dialog.scope")}</legend>
            <label className="email-vinkje">
              <input type="radio" name="bereik" checked={bereik === "reeks"} onChange={() => wisselBereik("reeks")} />
              <span>{t("agenda.dialog.scopeSeries")}</span>
            </label>
            <label className="email-vinkje">
              <input type="radio" name="bereik" checked={bereik === "keer"} onChange={() => wisselBereik("keer")} />
              <span>{t("agenda.dialog.scopeOccurrence", { date: voorkomen ? formatDatum(voorkomen.begin, { dateStyle: "medium" }) : "" })}</span>
            </label>
            <label className="email-vinkje">
              <input type="radio" name="bereik" checked={bereik === "vanaf"} onChange={() => wisselBereik("vanaf")} />
              <span>{t("agenda.dialog.scopeFollowing")}</span>
            </label>
          </fieldset>
        )}
        <label>
          {t("agenda.dialog.title")}
          <input autoFocus value={titel} onChange={(e) => setTitel(e.target.value)} aria-invalid={geprobeerd && titelOntbreekt} />
          {geprobeerd && titelOntbreekt && <small className="agenda-fout">{t("agenda.dialog.titleRequired")}</small>}
        </label>
        {kalenders.length > 1 && (
          <label>
            {t("agenda.calendar.field")}
            <select value={kalender} onChange={(e) => setKalender(e.target.value)}>
              {kalenders.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.naam}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          {t("agenda.dialog.location")}
          <input value={locatie} onChange={(e) => setLocatie(e.target.value)} />
        </label>
        <Weblinks tekst={locatie} />
        <div className="agenda-vergadering">
          {vergaderlink && (
            <button type="button" className="email-knop is-primair" onClick={() => void openExtern(vergaderlink.url)} title={vergaderlink.url}>
              <Video size={14} /> {t("agenda.meeting.joinVia", { service: vergaderlink.dienst })}
            </button>
          )}
          {!vergadering && (
            <button type="button" className="email-knop" onClick={() => setVergadering({ server: leesServer(), ruimte: ruimteVoorstel(titel) })}>
              <Video size={14} /> {t("agenda.meeting.add")}
            </button>
          )}
        </div>
        {vergadering && (
          <div className="agenda-tijdvelden agenda-vergadervelden">
            <label>
              {t("agenda.meeting.server")}
              <input value={vergadering.server} onChange={(e) => setVergadering({ ...vergadering, server: e.target.value })} aria-invalid={!nieuweLink} />
            </label>
            <label>
              {t("agenda.meeting.room")}
              <input value={vergadering.ruimte} onChange={(e) => setVergadering({ ...vergadering, ruimte: e.target.value })} aria-invalid={!nieuweLink} />
            </label>
            <small className="email-hint">{nieuweLink ?? t("agenda.meeting.invalid")}</small>
            <span className="agenda-tijdregel">
              <button type="button" className="email-knop is-primair" disabled={!nieuweLink} onClick={voegVergaderingToe}>
                {t("agenda.meeting.insert")}
              </button>
              <button type="button" className="email-knop" onClick={() => setVergadering(null)}>
                {t("common:cancel")}
              </button>
            </span>
          </div>
        )}
        <label className="email-vinkje">
          <input type="checkbox" checked={heleDag} onChange={(e) => setHeleDag(e.target.checked)} />
          <span>{t("agenda.allDay")}</span>
        </label>
        <div className="agenda-tijdvelden">
          <label>
            {t("agenda.dialog.start")}
            <span className="agenda-tijdregel">
              <input type="date" value={tijden.beginDatum} onChange={(e) => {
                // De einddatum schuift mee, zodat de duur gelijk blijft.
                const oud = leesTijd(tijden.beginDatum);
                const nw = leesTijd(e.target.value);
                const dagen = Math.round((nw.getTime() - oud.getTime()) / 86_400_000);
                setTijden({ ...tijden, beginDatum: e.target.value, eindDatum: Number.isFinite(dagen) ? datumTekst(plusDagen(leesTijd(tijden.eindDatum), dagen)) : tijden.eindDatum });
              }} required />
              {!heleDag && <input type="time" step={900} value={tijden.beginTijd} onChange={(e) => setTijden({ ...tijden, beginTijd: e.target.value })} required />}
            </span>
          </label>
          <label>
            {t("agenda.dialog.end")}
            <span className="agenda-tijdregel">
              <input type="date" value={tijden.eindDatum} onChange={(e) => setTijden({ ...tijden, eindDatum: e.target.value })} required />
              {!heleDag && <input type="time" step={900} value={tijden.eindTijd} onChange={(e) => setTijden({ ...tijden, eindTijd: e.target.value })} required />}
            </span>
          </label>
        </div>
        {geprobeerd && eindVoorBegin && <small className="agenda-fout">{t("agenda.dialog.endBeforeStart")}</small>}
        {andereZone(afspraak.tijdzone, agendazone) && <small className="email-hint">{t("agenda.dialog.timeZone", { zone: afspraak.tijdzone })}</small>}
        {!(reeks && bereik === "keer") && (
          <div className="agenda-tijdvelden">
            <label>
              {t("agenda.repeat.label")}
              <select value={keuze} onChange={(e) => setKeuze(e.target.value as Keuze)}>
                <option value="geen">{t("agenda.repeat.none")}</option>
                <option value="dag">{t("agenda.repeat.daily")}</option>
                <option value="werkdagen">{t("agenda.repeat.weekdays")}</option>
                <option value="week">{t("agenda.repeat.weekly", { day: dagnaam })}</option>
                <option value="tweeweken">{t("agenda.repeat.biweekly", { day: dagnaam })}</option>
                <option value="maand">{t("agenda.repeat.monthly", { date: begin.getDate() })}</option>
                <option value="maandNde">{t("agenda.repeat.monthlyNth", { nth: ndeNaam, day: dagnaam })}</option>
                <option value="jaar">{t("agenda.repeat.yearly")}</option>
                <option value="eigen">{t("agenda.repeat.custom")}</option>
              </select>
            </label>
            {keuze !== "geen" && (
              <label>
                {t("agenda.repeat.until")}
                <input type="date" value={tot} min={tijden.beginDatum} onChange={(e) => setTot(e.target.value)} />
                <small className="email-hint">{t("agenda.repeat.untilHint")}</small>
              </label>
            )}
          </div>
        )}
        {!(reeks && bereik === "keer") && keuze === "eigen" && !uitBestand && (
          <div className="agenda-eigenregel">
            <label>
              {t("agenda.repeat.every")}
              <span className="agenda-tijdregel">
                <input type="number" min={1} max={999} value={eigen.interval} onChange={(e) => setEigen({ ...eigen, interval: Number(e.target.value) })} />
                <select value={eigen.freq} onChange={(e) => setEigen({ ...eigen, freq: e.target.value as EigenRegel["freq"] })}>
                  {(["dag", "week", "maand", "jaar"] as const).map((f) => (
                    <option key={f} value={f}>{t(`agenda.repeat.units.${f}`)}</option>
                  ))}
                </select>
              </span>
            </label>
            <label>
              {t("agenda.repeat.count")}
              <input type="number" min={1} max={999} value={eigen.aantal} disabled={!!tot} onChange={(e) => setEigen({ ...eigen, aantal: e.target.value })} />
            </label>
            {eigen.freq === "week" && (
              <fieldset className="agenda-weekdagen">
                <legend>{t("agenda.repeat.onDays")}</legend>
                {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                  <label key={d} className="email-vinkje">
                    <input
                      type="checkbox"
                      checked={eigen.dagen.includes(d)}
                      onChange={(e) => setEigen({ ...eigen, dagen: e.target.checked ? [...eigen.dagen, d] : eigen.dagen.filter((x) => x !== d) })}
                    />
                    <span>{formatDatum(new Date(2024, 0, 7 + d), { weekday: "short" })}</span>
                  </label>
                ))}
              </fieldset>
            )}
            {eigen.freq === "maand" && (
              <label className="agenda-maanddag">
                {t("agenda.repeat.monthDay")}
                <span className="agenda-tijdregel">
                  <select
                    value={eigen.ndeWeekdag?.nde ?? ""}
                    onChange={(e) => {
                      const { ndeWeekdag: oud, ...rest } = eigen;
                      setEigen(e.target.value === "" ? rest : { ...rest, ndeWeekdag: { nde: Number(e.target.value), dag: oud?.dag ?? begin.getDay() } });
                    }}
                  >
                    <option value="">{t("agenda.repeat.onDate", { date: begin.getDate() })}</option>
                    {[1, 2, 3, 4, -1].map((n) => (
                      <option key={n} value={n}>{t(`agenda.repeat.nth.${n === -1 ? "last" : n}`)}</option>
                    ))}
                  </select>
                  {eigen.ndeWeekdag && (
                    <select value={eigen.ndeWeekdag.dag} onChange={(e) => setEigen({ ...eigen, ndeWeekdag: { nde: eigen.ndeWeekdag!.nde, dag: Number(e.target.value) } })}>
                      {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                        <option key={d} value={d}>{formatDatum(new Date(2024, 0, 7 + d), { weekday: "long" })}</option>
                      ))}
                    </select>
                  )}
                </span>
              </label>
            )}
          </div>
        )}
        {uitBestand && keuze === "eigen" && <small className="email-hint">{t(afspraak.herhaling?.delen ? "agenda.repeat.fromFileCalculated" : "agenda.repeat.fromFile")}</small>}
        <div className="agenda-tijdvelden">
          <label>
            {t("agenda.dialog.reminder")}
            <select value={kenmerken.herinnering ?? ""} onChange={(e) => setKenmerken({ ...kenmerken, herinnering: e.target.value === "" ? null : Number(e.target.value) })}>
              <option value="">{t("agenda.dialog.reminderNone")}</option>
              <option value={0}>{t("agenda.dialog.reminderAtStart")}</option>
              {[5, 15, 30].map((n) => (
                <option key={n} value={n}>{t("agenda.dialog.reminderMinutes", { n })}</option>
              ))}
              {[1, 2].map((n) => (
                <option key={n} value={n * 60}>{t("agenda.dialog.reminderHours", { n })}</option>
              ))}
              <option value={1440}>{t("agenda.dialog.reminderDay")}</option>
              {kenmerken.herinnering !== null && ![0, 5, 15, 30, 60, 120, 1440].includes(kenmerken.herinnering) && (
                <option value={kenmerken.herinnering}>{t("agenda.dialog.reminderMinutes", { n: kenmerken.herinnering })}</option>
              )}
            </select>
          </label>
          <label>
            {t("agenda.dialog.showAs")}
            <select
              value={kenmerken.vrij ? "vrij" : kenmerken.afwezig ? "afwezig" : kenmerken.voorlopig ? "voorlopig" : "bezet"}
              onChange={(e) => setKenmerken({ ...kenmerken, vrij: e.target.value === "vrij", voorlopig: e.target.value === "voorlopig", afwezig: e.target.value === "afwezig" })}
            >
              <option value="bezet">{t("agenda.dialog.busy")}</option>
              <option value="voorlopig">{t("agenda.dialog.tentative")}</option>
              <option value="vrij">{t("agenda.dialog.free")}</option>
              <option value="afwezig">{t("agenda.dialog.away")}</option>
            </select>
          </label>
        </div>
        <fieldset className="agenda-kleuren">
          <legend>{t("agenda.dialog.color")}</legend>
          {[["none", undefined] as const, ...KLEUREN].map(([sleutel, kleur]) => (
            <button
              key={sleutel}
              type="button"
              className="agenda-kleurvak"
              style={{ background: kleur }}
              title={t(`agenda.dialog.colors.${sleutel}`)}
              aria-label={t(`agenda.dialog.colors.${sleutel}`)}
              aria-pressed={kenmerken.kleur === kleur}
              onClick={() => setKenmerken({ ...kenmerken, kleur })}
            />
          ))}
          {kenmerken.kleur && !KLEUREN.some(([, k]) => k === kenmerken.kleur) && <span className="agenda-kleurvak" style={{ background: kenmerken.kleur }} title={kenmerken.kleur} aria-hidden="true" />}
        </fieldset>
        <label className="email-vinkje">
          <input type="checkbox" checked={kenmerken.prive} onChange={(e) => setKenmerken({ ...kenmerken, prive: e.target.checked })} />
          <span>{t("agenda.dialog.private")}</span>
        </label>
        <label>
          {t("agenda.dialog.attendees")}
          <input value={deelnemers} onChange={(e) => setDeelnemers(e.target.value)} placeholder="naam@voorbeeld.nl" />
        </label>
        {(afspraak.deelnemers?.length ?? 0) > 0 && (
          <ul className="agenda-deelnemers" aria-label={t("agenda.dialog.attendees")}>
            {afspraak.deelnemers!.map((adres) => (
              <li key={adres}>
                <span>{adres}</span>
                <small>{t(`agenda.invitation.status.${afspraak.deelnemerstatus?.[adres.toLowerCase()] ?? "NONE"}`)}</small>
              </li>
            ))}
          </ul>
        )}
        {afspraak.organisator && <small className="email-hint">{t("agenda.dialog.organizer", { email: afspraak.organisator })}</small>}
        <label>
          {t("agenda.dialog.description")}
          <textarea rows={4} value={notitie} onChange={(e) => setNotitie(e.target.value)} />
        </label>
        <Weblinks tekst={notitie} />
      </form>
    </Dialoog>
  );
}
