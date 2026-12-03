import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  CalendarDays,
  CalendarPlus,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  PanelLeft,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Send,
  Trash2,
  Undo2,
  Upload,
  CalendarCheck,
  Columns3,
  Columns4,
  Grid3x3, ListTodo, Video } from "lucide-react";
import { useTranslation } from "react-i18next";
import { openExtern } from "../backend";
import { vindVergaderlink } from "./vergaderlink";
import { leesEigenschappen, zonderPriveDetails } from "./eigenschappen";
import { Actie, Groep, Ribbon } from "../../../../src/Ribbon";
import { formatDatum, formatTijd } from "../../../../src/i18n/opmaak";
import { intlLocale } from "../../../../src/i18n/config";
import { bewaarBestand } from "../backend";
import type { OpstelBegin } from "../citaat";
import { parseAdressen } from "../adressen";
import { useVraag } from "../ui/Dialoog";
import {
  beginVanDag,
  beginVanWeek,
  begintijdTekst,
  datumTekst,
  heleDagOp,
  isoWeek,
  kapReeksAf,
  leesTijd,
  nieuwId,
  openTaken,
  plaatsNaastElkaar,
  plusDagen,
  kaartPlek,
  eersteRegels,
  uurOpRaster,
  voorkomens,
  zelfdeDag,
  zetAfgerond,
  type Afspraak,
  type Voorkomen,
} from "./model";
import { agendaZone, leesIcs, lokaleZone, schrijfIcs, tijdzones } from "./ics";
import { afspraakNaarWeergave, afspraakUitWeergave, keerNaarWeergave, kerenInWeergave, naarWeergave, origineleKeer, rastertijdUit } from "./agendazone";
import {
  bewaarAfspraken,
  bewaarKalenders,
  bewaarStand,
  importVoorbeeld,
  begrensZijbreedte,
  inKalender,
  kalenderVan,
  leesAfspraken,
  leesKalenders,
  leesStand,
  zichtbareAfspraken,
  zonderKalender,
  ZIJBREEDTE,
  type Agendaweergave,
  type Kalender,
} from "./opslag";
import { aanDeBeurt, bewaarAbonnementen, kluisId, leesAbonnementen, leesTussenopslag, naamUitAdres, ververs, VERVERS_ELKE, wisTussenopslag, type Abonnement } from "./abonnement";
import { KalenderDialoog, type KalenderWaarden } from "./KalenderDialoog";
import { exportLijst, metZichtbaarheid, verplaatsVanaf, zoekAfspraken, zoekresultaten, type Kalendersoort } from "./overzicht";
import { bewaarCaldavAccounts, haalAfspraken, haalItem, leesCaldavAccounts, metBron, metItem, metKalender, schrijf, stuurViaSchil, syncBewerkingen, zonderVreemdeBron, type Bewerking as Serverbewerking, type CaldavAccount, type GevondenKalender } from "./caldav";
import { CaldavDialoog, caldavFoutTekst, wisCaldavWachtwoord } from "./CaldavDialoog";
import { isDesktop } from "./desktop";
import { AfspraakDialoog, Weblinks, type Bereik } from "./AfspraakDialoog";
import { TaakDialoog } from "./TaakDialoog";
import { afzegBijlage, alsKeer, isOrganisator, tijdOfPlaatsGewijzigd } from "./uitnodiging";
import "./agenda.css";

/** Extra klassen voor een afspraak die vrij laat of privé is. */
function kenmerk(v: Voorkomen, kleur: string | undefined) {
  const e = leesEigenschappen(v.afspraak);
  return `${e.vrij ? "is-vrij" : ""} ${e.afwezig ? "is-afwezig" : ""} ${e.prive ? "is-prive" : ""} ${kleur ? "heeft-kleur" : ""} ${v.afspraak.taak ? "is-taak" : ""} ${v.afspraak.afgerond ? "is-klaar" : ""}`;
}

/** De kleur van een afspraak als stijlvariabele; leeg zonder kleur. */
function kleurStijl(kleur: string | undefined): React.CSSProperties {
  return kleur ? { ["--ag-kleur" as string]: kleur } : {};
}

/** De kleur van de agenda van een afspraak (#99), voor de rasters. */
const Kalenderkleur = createContext<(a: Afspraak) => string | undefined>(() => undefined);
/** Het huidige tijdstip als wandklok in de agendazone (#101), voor de nu-lijn en vandaag. */
const Agendaklok = createContext<() => Date>(() => new Date());

/** De kleur waarin een afspraak getekend wordt: haar eigen kleur, anders die van haar agenda. */
function useKleur() {
  const vanKalender = useContext(Kalenderkleur);
  return (v: Voorkomen) => leesEigenschappen(v.afspraak).kleur ?? vanKalender(v.afspraak);
}

/** De herinneringen die tussen `van` (exclusief) en `tot` (inclusief) afgaan. */
export function herinneringenTussen(afspraken: Afspraak[], van: Date, tot: Date): Voorkomen[] {
  const uit: Voorkomen[] = [];
  for (const afspraak of afspraken) {
    const minuten = leesEigenschappen(afspraak).herinnering;
    if (minuten === null) continue;
    const marge = minuten * 60_000;
    for (const v of voorkomens([afspraak], new Date(van.getTime() + marge - 86_400_000), new Date(tot.getTime() + marge + 86_400_000))) {
      const moment = v.begin.getTime() - marge;
      if (moment > van.getTime() && moment <= tot.getTime()) uit.push(v);
    }
  }
  return uit;
}

const UUR = 44;
const KWARTIER = 15 * 60_000;

export interface AgendaProps {
  bestandsmenu: () => void;
  inactief: boolean;
  melding: (tekst: string) => void;
  /** Wissel E-mail/Agenda, onder in het zijpaneel. */
  navigatie: ReactNode;
  toonZijpaneel: boolean;
  wisselZijpaneel: () => void;
  /** Opent het opstelvenster (uitnodiging per e-mail); ontbreekt zonder account. */
  verstuur?: (begin: OpstelBegin) => void;
  /** Eigen adres als organisator van een uitnodiging. */
  eigenAdres?: string;
  /** Bij het openen meteen een nieuwe afspraak beginnen. */
  nieuwBijStart?: boolean;
  /** Bij het openen naar deze dag gaan ("2026-12-03"). */
  naarDatum?: string;
  /** Meldt een open afspraakvenster, zodat sneltoetsen van de schil wachten. */
  onModaal?: (open: boolean) => void;
  /** .ics-bestanden van buiten de agenda (slepen, Openen, bestandskoppeling): importeren met bevestiging. */
  importBestanden?: File[] | null;
  /** De bestanden zijn overgenomen; de host kan ze vergeten. */
  importGelezen?: () => void;
}

interface Bewerking {
  afspraak: Afspraak;
  nieuw: boolean;
  voorkomen?: Voorkomen;
}

function periode(weergave: Agendaweergave, datum: Date): { van: Date; tot: Date; dagen: Date[] } {
  if (weergave === "dag") return { van: beginVanDag(datum), tot: plusDagen(beginVanDag(datum), 1), dagen: [beginVanDag(datum)] };
  if (weergave === "maand") {
    const eerste = new Date(datum.getFullYear(), datum.getMonth(), 1);
    const van = beginVanWeek(eerste);
    return { van, tot: plusDagen(van, 42), dagen: Array.from({ length: 42 }, (_, i) => plusDagen(van, i)) };
  }
  const van = beginVanWeek(datum);
  const n = weergave === "werkweek" ? 5 : 7;
  return { van, tot: plusDagen(van, n), dagen: Array.from({ length: n }, (_, i) => plusDagen(van, i)) };
}

function verschuif(weergave: Agendaweergave, datum: Date, richting: 1 | -1) {
  if (weergave === "dag") return plusDagen(datum, richting);
  if (weergave === "maand") return new Date(datum.getFullYear(), datum.getMonth() + richting, 1);
  return plusDagen(datum, 7 * richting);
}

export default function Agenda(props: AgendaProps) {
  const { t, i18n } = useTranslation("email");
  const locale = intlLocale();
  const [afspraken, setAfspraken] = useState<Afspraak[]>(leesAfspraken);
  const stand = useMemo(leesStand, []);
  const [weergave, setWeergave] = useState<Agendaweergave>(stand?.weergave ?? "week");
  const [datum, setDatum] = useState<Date>(() => (props.naarDatum ? leesTijd(props.naarDatum) : stand ? leesTijd(stand.datum) : beginVanDag(new Date())));
  const [gekozen, setGekozen] = useState<{ id: string; sleutel: string } | null>(null);
  const [bewerking, setBewerking] = useState<Bewerking | null>(null);
  // De agenda's in het zijpaneel (#99) en het venster voor naam en kleur.
  const [kalenders, setKalenders] = useState<Kalender[]>(leesKalenders);
  const [kalenderBewerking, setKalenderBewerking] = useState<{ kalender?: Kalender; abonnement?: boolean } | null>(null);
  // Agenda's op abonnement (#102) met hun laatst opgehaalde afspraken, alleen om te lezen.
  const [abonnementen, setAbonnementen] = useState<Abonnement[]>(leesAbonnementen);
  const [vanAbonnement, setVanAbonnement] = useState<Record<string, Afspraak[]>>(() => Object.fromEntries(leesAbonnementen().map((a) => [a.id, leesTussenopslag(a.id)])));
  const [bezig, setBezig] = useState<string[]>([]);
  // De snelle kaart bij een enkele klik (#97): welke keer en waar er geklikt is.
  const [kaart, setKaart] = useState<{ id: string; sleutel: string; x: number; y: number } | null>(null);
  // Standaardtijdzone van de agenda (#101); leeg = die van dit systeem.
  const [zone, setZone] = useState(stand?.zone ?? "");
  // Zoektekst en breedte van het zijpaneel (#99).
  const [zoek, setZoek] = useState("");
  const [zijbreedte, setZijbreedte] = useState(stand?.zijbreedte ?? ZIJBREEDTE);
  const systeemZone = useMemo(lokaleZone, []);
  const zones = useMemo(tijdzones, []);
  const actieveZone = agendaZone(zone);
  const [vraagElement, vraag, vraagOpen] = useVraag();
  const [caldavOpen, setCaldavOpen] = useState(false);
  const modaal = !!bewerking || !!kalenderBewerking || caldavOpen || vraagOpen;
  const ongedaan = useRef<Afspraak[][]>([]);
  const bestandInvoer = useRef<HTMLInputElement>(null);
  const recent = useRef(props);
  recent.current = props;

  useEffect(() => bewaarStand({ weergave, datum: datumTekst(datum), ...(zone ? { zone } : {}), ...(zijbreedte !== ZIJBREEDTE ? { zijbreedte } : {}) }), [weergave, datum, zone, zijbreedte]);
  useEffect(() => {
    recent.current.onModaal?.(modaal);
  }, [modaal]);
  useEffect(() => () => recent.current.onModaal?.(false), []);

  // De lijst in een ref, zodat opeenvolgende wijzigingen op elkaar voortbouwen.
  const lijst = useRef(afspraken);
  // Wat een wijziging voor de agenda's op een server betekent (#103); verderop ingevuld.
  const naarServer = useRef<(oud: Afspraak[], nieuw: Afspraak[]) => void>(() => undefined);
  const wijzig = useCallback(
    (maak: (huidig: Afspraak[]) => Afspraak[]) => {
      const huidig = lijst.current;
      const gemaakt = maak(huidig);
      if (gemaakt === huidig) return;
      const nieuw = zonderVreemdeBron(huidig, gemaakt);
      ongedaan.current = [...ongedaan.current.slice(-49), huidig];
      lijst.current = nieuw;
      setAfspraken(nieuw);
      if (!bewaarAfspraken(nieuw)) recent.current.melding(t("agenda.saveFailed"));
      naarServer.current(huidig, nieuw);
    },
    [t],
  );
  function maakOngedaan() {
    const vorige = ongedaan.current.pop();
    if (!vorige) return;
    naarServer.current(lijst.current, vorige);
    lijst.current = vorige;
    setAfspraken(vorige);
    bewaarAfspraken(vorige);
  }

  // ---- Agenda's (#99) ----
  const kalendersRef = useRef(kalenders);
  kalendersRef.current = kalenders;
  function zetKalenders(nieuw: Kalender[]) {
    kalendersRef.current = nieuw;
    setKalenders(nieuw);
    if (!bewaarKalenders(nieuw)) props.melding(t("agenda.saveFailed"));
  }
  const kalenderNaam = (k: Kalender) => k.naam || t("agenda.localCalendar");
  const kalenderKeuzes = kalenders.map((k) => ({ id: k.id, naam: kalenderNaam(k) }));
  function bewaarKalender(waarden: { naam: string; kleur?: string }) {
    const oud = kalenderBewerking?.kalender;
    setKalenderBewerking(null);
    if (oud) zetKalenders(kalenders.map((k) => (k.id === oud.id ? { id: k.id, ...waarden, ...(k.verborgen ? { verborgen: true } : {}), ...(k.caldav ? { caldav: k.caldav } : {}) } : k)));
    else zetKalenders([...kalenders, { id: nieuwId(), ...waarden }]);
  }
  async function verwijderKalender(k: Kalender) {
    setKalenderBewerking(null);
    if (k.caldav) return void ontkoppel(k);
    const na = zonderKalender(lijst.current, kalenders, k.id);
    if (na.kalenders === kalenders) return;
    const keuze = await vraag({
      titel: t("agenda.calendar.deleteTitle"),
      tekst: t("agenda.calendar.deleteText", { name: kalenderNaam(k), n: na.verhuisd, target: kalenderNaam(na.kalenders[0]) }),
      knoppen: [
        { waarde: "nee", label: t("common:cancel") },
        { waarde: "ja", label: t("common:delete"), soort: "gevaar" },
      ],
      annuleer: "nee",
    });
    if (keuze !== "ja") return;
    wijzig((l) => zonderKalender(l, kalendersRef.current, k.id).afspraken);
    zetKalenders(kalendersRef.current.filter((x) => x.id !== k.id));
  }

  // ---- Agenda's op abonnement (#102) ----
  const abonnementenRef = useRef(abonnementen);
  /** Wanneer elk abonnement in deze sessie voor het laatst is opgehaald (ms); een mislukte keer telt ook. */
  const laatstePoging = useRef<Record<string, number>>({});
  /** Past de lijst aan op de laatste stand, zodat gelijktijdig verversen niets overschrijft. */
  function wijzigAbonnementen(maak: (huidig: Abonnement[]) => Abonnement[]) {
    const nieuw = maak(abonnementenRef.current);
    abonnementenRef.current = nieuw;
    setAbonnementen(nieuw);
    if (!bewaarAbonnementen(nieuw)) recent.current.melding(t("agenda.saveFailed"));
  }
  /** Haalt de afspraken van één abonnement op; een fout komt bij dat abonnement te staan en houdt de andere niet op. */
  async function ververs1(id: string) {
    const abonnement = abonnementenRef.current.find((a) => a.id === id);
    if (!abonnement) return;
    laatstePoging.current[id] = Date.now();
    setBezig((b) => [...b, id]);
    const na = await ververs(abonnement);
    setBezig((b) => b.filter((x) => x !== id));
    // Tijdens het ophalen opgezegd: niets terugzetten.
    if (!abonnementenRef.current.some((a) => a.id === id)) return wisTussenopslag(id);
    wijzigAbonnementen((l) => l.map((a) => (a.id === id ? { ...a, ververst: na.abonnement.ververst, fout: na.abonnement.fout } : a)));
    if (na.afspraken) setVanAbonnement((v) => ({ ...v, [id]: na.afspraken! }));
  }
  const ververs1Ref = useRef(ververs1);
  ververs1Ref.current = ververs1;
  // Bij het openen en daarna elk abonnement om zijn eigen tijd (#102), zolang de agenda open is.
  useEffect(() => {
    const kijk = () => {
      const nu = Date.now();
      for (const a of abonnementenRef.current) if (aanDeBeurt(a, laatstePoging.current[a.id], nu)) void ververs1Ref.current(a.id);
    };
    kijk();
    const klok = setInterval(kijk, 60_000);
    return () => clearInterval(klok);
  }, []);
  function abonneer(waarden: KalenderWaarden) {
    setKalenderBewerking(null);
    if (!waarden.adres) return;
    const id = waarden.id ?? nieuwId();
    wijzigAbonnementen((l) => [
      ...l,
      {
        id,
        naam: waarden.naam || naamUitAdres(waarden.adres!),
        adres: waarden.adres!,
        ...(waarden.kleur ? { kleur: waarden.kleur } : {}),
        ...(waarden.interval ? { interval: waarden.interval } : {}),
        ...(waarden.gebruiker ? { gebruiker: waarden.gebruiker } : {}),
      },
    ]);
    void ververs1(id);
  }
  async function zegOp(a: Abonnement) {
    const keuze = await vraag({
      titel: t("agenda.subscription.unsubscribe"),
      tekst: t("agenda.subscription.unsubscribeText", { name: a.naam }),
      knoppen: [
        { waarde: "nee", label: t("common:cancel") },
        { waarde: "ja", label: t("agenda.subscription.unsubscribe"), soort: "gevaar" },
      ],
      annuleer: "nee",
    });
    if (keuze !== "ja") return;
    wijzigAbonnementen((l) => l.filter((x) => x.id !== a.id));
    setVanAbonnement(({ [a.id]: _weg, ...rest }) => rest);
    wisTussenopslag(a.id);
    // Het wachtwoord van een besloten agenda gaat uit de sleutelhanger.
    if (a.gebruiker) void wisCaldavWachtwoord(kluisId(a.id));
  }
  const abonnementFout = (a: Abonnement) =>
    !a.fout
      ? ""
      : a.fout === "netwerk"
        ? t("agenda.subscription.errorNetwork")
        : a.fout === "inhoud"
          ? t("agenda.subscription.errorContent")
          : a.fout === "opslag"
            ? t("agenda.saveFailed")
            : a.fout === "status:401" && a.gebruiker
              ? t("agenda.caldav.errorAuth")
              : t("agenda.subscription.errorStatus", { status: a.fout.slice(7) });

  // ---- Agenda's op een CalDAV-server (#103) ----
  // De afspraken staan in de gewone lijst (dat is meteen de tussenopslag); elke
  // wijziging in zo'n agenda gaat daarna, één voor één, naar de server.
  const accounts = useRef<CaldavAccount[]>(leesCaldavAccounts());
  const rij = useRef<Promise<unknown>>(Promise.resolve());
  const inRij = (taak: () => Promise<unknown>) => (rij.current = rij.current.then(taak, taak));
  /** De laatst bekende versie per item op de server; "" als de server er geen gaf. */
  const versies = useRef(new Map<string, string>());
  const opgehaald = useRef<Record<string, { van: number; tot: number }>>({});
  /** Wijzigingen die nog naar de server moeten; zolang die er zijn, wacht ophalen op zijn beurt. */
  const wachtend = useRef(0);
  const getoond = useRef(periode(weergave, datum));
  getoond.current = periode(weergave, datum);
  const zoneRef = useRef(zone);
  zoneRef.current = zone;
  /** Zet wat van de server komt in de lijst: niet ongedaan te maken en niet terug naar de server. */
  function zetStil(maak: (huidig: Afspraak[]) => Afspraak[]) {
    const nieuw = maak(lijst.current);
    if (nieuw === lijst.current) return;
    lijst.current = nieuw;
    setAfspraken(nieuw);
    if (!bewaarAfspraken(nieuw)) recent.current.melding(t("agenda.saveFailed"));
  }
  const accountVan = (k: Kalender | undefined) => accounts.current.find((a) => a.id === k?.caldav?.account);
  /** Haalt één agenda op: een ruime periode rond wat getoond wordt, plus de taken. */
  async function haalKalender(id: string, luid: boolean) {
    const k = kalendersRef.current.find((x) => x.id === id);
    const account = accountVan(k);
    if (!k || !account) return;
    const bereik = { van: plusDagen(getoond.current.van, -183), tot: plusDagen(getoond.current.tot, 366) };
    setBezig((b) => [...b, id]);
    try {
      const vanServer = await haalAfspraken(stuurViaSchil, account, k, bereik);
      // Tijdens het ophalen ontkoppeld: niets terugzetten.
      if (!kalendersRef.current.some((x) => x.id === id)) return;
      // Intussen is er iets gewijzigd: eerst dat schrijven, dan opnieuw ophalen.
      if (wachtend.current) return void inRij(() => haalRef.current(id, luid));
      for (const a of vanServer) if (a.bron) versies.current.set(a.bron.href, a.bron.etag ?? "");
      opgehaald.current[id] = { van: bereik.van.getTime(), tot: bereik.tot.getTime() };
      zetStil((l) => metKalender(l, id, vanServer));
    } catch (fout) {
      if (luid) recent.current.melding(`${kalenderNaam(k)}: ${caldavFoutTekst(t, fout)}`);
    } finally {
      setBezig((b) => b.filter((x) => x !== id));
    }
  }
  /** Schrijft één wijziging naar de server; bij een conflict komt de versie van de server terug. */
  async function voerUit(b: Serverbewerking) {
    const k = kalendersRef.current.find((x) => x.id === b.kalender);
    const account = accountVan(k);
    if (!k || !account) return;
    // De versie van nu: een eerdere wijziging in de rij kan het item al hebben geschreven.
    const bekend = versies.current.get(b.href);
    if (b.soort === "wis" && b.nieuw && bekend === undefined) return;
    const nu: Serverbewerking = { ...b, nieuw: b.nieuw && bekend === undefined, etag: bekend ?? b.etag };
    if (!nu.etag) delete nu.etag;
    const titel = (b.afspraken[0]?.titel ?? "") || t("agenda.noTitle");
    try {
      const na = await schrijf(stuurViaSchil, account, nu, zoneRef.current || undefined);
      if (na.soort === "conflict" || (b.soort === "zet" && !na.etag)) {
        // Conflict, of de server gaf geen versie terug: het item opnieuw lezen.
        const vanServer = await haalItem(stuurViaSchil, account, b.kalender, b.href);
        const bron = vanServer?.[0]?.bron;
        if (bron) versies.current.set(bron.href, bron.etag ?? "");
        else versies.current.delete(b.href);
        zetStil((l) => metItem(l, b.kalender, b.uid, vanServer ?? []));
        if (na.soort === "conflict") recent.current.melding(t("agenda.caldav.conflict", { title: titel }));
      } else if (b.soort === "wis") versies.current.delete(b.href);
      else {
        versies.current.set(b.href, na.etag!);
        zetStil((l) => metBron(l, b.kalender, b.uid, { href: b.href, etag: na.etag }));
      }
    } catch (fout) {
      recent.current.melding(t("agenda.caldav.writeFailed", { title: titel, detail: caldavFoutTekst(t, fout) }));
      await haalKalender(b.kalender, false);
    }
  }
  naarServer.current = (oud, nieuw) => {
    for (const b of syncBewerkingen(oud, nieuw, kalendersRef.current)) {
      wachtend.current++;
      void inRij(() => voerUit(b).finally(() => wachtend.current--));
    }
  };
  const haalRef = useRef(haalKalender);
  haalRef.current = haalKalender;
  const caldavIds = kalenders.filter((k) => k.caldav).map((k) => k.id).join("|");
  // Bij het openen en daarna elk half uur, zolang de agenda open is.
  useEffect(() => {
    const alle = (luid: boolean) => kalendersRef.current.filter((k) => k.caldav).forEach((k) => void inRij(() => haalRef.current(k.id, luid)));
    alle(true);
    const klok = setInterval(() => alle(false), VERVERS_ELKE);
    return () => clearInterval(klok);
  }, []);
  // Bladert de gebruiker buiten wat is opgehaald, dan komt die periode erbij.
  const vanaf = getoond.current.van.getTime();
  const totEn = getoond.current.tot.getTime();
  useEffect(() => {
    for (const id of caldavIds ? caldavIds.split("|") : []) {
      const w = opgehaald.current[id];
      if (w && (vanaf < w.van || totEn > w.tot)) void inRij(() => haalRef.current(id, false));
    }
  }, [vanaf, totEn, caldavIds]);
  function koppelCaldav(account: CaldavAccount, gekozen: GevondenKalender[]) {
    setCaldavOpen(false);
    accounts.current = [...accounts.current, account];
    if (!bewaarCaldavAccounts(accounts.current)) recent.current.melding(t("agenda.saveFailed"));
    const erbij = gekozen.map((g) => ({ id: nieuwId(), naam: g.naam, ...(g.kleur ? { kleur: g.kleur } : {}), caldav: { account: account.id, href: g.href } }));
    zetKalenders([...kalendersRef.current, ...erbij]);
    for (const k of erbij) void inRij(() => haalRef.current(k.id, true));
  }
  /** Toont een agenda van een server niet meer; op de server verandert niets. */
  async function ontkoppel(k: Kalender) {
    const keuze = await vraag({
      titel: kalenderNaam(k),
      tekst: t("agenda.caldav.removeText", { name: kalenderNaam(k) }),
      knoppen: [
        { waarde: "nee", label: t("common:cancel") },
        { waarde: "ja", label: t("common:delete"), soort: "gevaar" },
      ],
      annuleer: "nee",
    });
    if (keuze !== "ja") return;
    const over = kalendersRef.current.filter((x) => x.id !== k.id);
    zetKalenders(over);
    // Eerdere standen bevatten deze afspraken nog: ongedaan maken zou ze als lokale afspraken terugzetten.
    ongedaan.current = [];
    zetStil((l) => l.filter((a) => a.kalender !== k.id));
    delete opgehaald.current[k.id];
    const account = k.caldav!.account;
    if (!over.some((x) => x.caldav?.account === account)) {
      accounts.current = accounts.current.filter((a) => a.id !== account);
      bewaarCaldavAccounts(accounts.current);
      void wisCaldavWachtwoord(account);
    }
  }

  const alleKalenders = useMemo(() => [...kalenders, ...abonnementen], [kalenders, abonnementen]);
  const alleAfspraken = useMemo(() => (abonnementen.length ? [...afspraken, ...abonnementen.flatMap((a) => vanAbonnement[a.id] ?? [])] : afspraken), [afspraken, abonnementen, vanAbonnement]);
  const kleurVanKalender = useCallback((a: Afspraak) => kalenderVan(a, alleKalenders).kleur, [alleKalenders]);
  const zichtbaar = useMemo(() => zichtbareAfspraken(alleAfspraken, alleKalenders), [alleAfspraken, alleKalenders]);
  const nietsGetoond = alleKalenders.every((k) => k.verborgen);

  const { van, tot, dagen } = periode(weergave, datum);
  // Met een zoektekst blijven in het raster alleen de afspraken over die erbij passen (#99).
  const zoekt = !!zoek.trim();
  const gevonden = useMemo(() => zoekAfspraken(zichtbaar, zoek), [zichtbaar, zoek]);
  const resultaten = useMemo(() => (zoekt ? zoekresultaten(gevonden, beginVanDag(new Date())) : []), [gevonden, zoekt]);
  // Het raster toont de tijden in de agendazone (#101); bij het opslaan gaan ze terug naar de systeemtijd.
  const keren = useMemo(() => kerenInWeergave(gevonden, van, tot, actieveZone), [gevonden, van.getTime(), tot.getTime(), actieveZone]);
  const nuInZone = useCallback(() => naarWeergave(new Date(), actieveZone), [actieveZone]);
  const gekozenKeer = gekozen ? keren.find((k) => k.afspraak.id === gekozen.id && k.sleutel === gekozen.sleutel) : undefined;
  const kaartKeer = kaart ? keren.find((k) => k.afspraak.id === kaart.id && k.sleutel === kaart.sleutel) : undefined;
  const toon = (v: Voorkomen, x: number, y: number) => setKaart({ id: v.afspraak.id, sleutel: v.sleutel, x, y });

  // ---- Nieuw en bewerken ----
  function nieuw(bereik?: Bereik) {
    const nu = nuInZone();
    const heleDag = bereik?.heleDag ?? false;
    // Het bereik en de getoonde dag zijn tijden in de agendazone; opgeslagen wordt de systeemtijd.
    const weergaveBegin = bereik?.begin ?? (zelfdeDag(datum, nu) ? new Date(Math.ceil(nu.getTime() / (30 * 60_000)) * 30 * 60_000) : new Date(datum.getFullYear(), datum.getMonth(), datum.getDate(), 9));
    const weergaveEind = bereik?.eind ?? (heleDag ? plusDagen(weergaveBegin, 1) : new Date(weergaveBegin.getTime() + 60 * 60_000));
    const basis = rastertijdUit(weergaveBegin, heleDag, actieveZone);
    const eind = rastertijdUit(weergaveEind, heleDag, actieveZone);
    setBewerking({
      nieuw: true,
      afspraak: {
        id: nieuwId(),
        titel: "",
        heleDag,
        begin: begintijdTekst(basis, heleDag),
        eind: begintijdTekst(eind, heleDag),
        gewijzigd: new Date().toISOString(),
        // Een nieuwe afspraak komt in een agenda die te zien is.
        ...(kalenders.length > 1 ? { kalender: (kalenders.find((k) => !k.verborgen) ?? kalenders[0]).id } : {}),
      },
    });
  }
  /** Een nieuwe taak (#96), met de getoonde dag als einddatum; die kan in het venster leeg. */
  function nieuweTaak() {
    setBewerking({
      nieuw: true,
      afspraak: {
        id: nieuwId(),
        titel: "",
        heleDag: true,
        begin: datumTekst(datum),
        eind: datumTekst(plusDagen(datum, 1)),
        gewijzigd: new Date().toISOString(),
        taak: true,
        ...(kalenders.length > 1 ? { kalender: (kalenders.find((k) => !k.verborgen) ?? kalenders[0]).id } : {}),
      },
    });
  }
  const vinkAf = (taak: Afspraak, klaar: boolean) => wijzig((l) => l.map((a) => (a.id === taak.id ? zetAfgerond(a, klaar) : a)));
  const taken = useMemo(() => openTaken(zichtbaar), [zichtbaar]);
  const nieuwRef = useRef(nieuw);
  nieuwRef.current = nieuw;
  useEffect(() => {
    if (props.nieuwBijStart) nieuwRef.current();
  }, [props.nieuwBijStart]);

  function open(v: Voorkomen) {
    setKaart(null);
    setGekozen({ id: v.afspraak.id, sleutel: v.sleutel });
    setBewerking({ afspraak: v.afspraak, nieuw: false, voorkomen: origineleKeer(v) });
  }

  /** Bewaart de afspraak uit het venster en geeft terug wat er nu in de agenda staat. Met `uitnodigen` volgt de uitnodiging meteen; dan komt er geen vraag over een bijgewerkte. */
  function bewaar(afspraak: Afspraak, bereik: "reeks" | "keer" | "vanaf", uitnodigen = false): Afspraak | undefined {
    const b = bewerking;
    setBewerking(null);
    if (!b) return;
    // Het venster toont de tijden in de agendazone (#101).
    const gewijzigd = { ...afspraakUitWeergave(afspraak, actieveZone), gewijzigd: new Date().toISOString() };
    let bewaard: Afspraak = gewijzigd;
    const alleenDezeKeer = bereik === "keer";
    const oud = bereik === "vanaf" && b.voorkomen ? kapReeksAf(b.afspraak, b.voorkomen.begin) : null;
    if (oud) {
      // Deze en volgende: de oude reeks stopt de dag ervoor, de gewijzigde gaat als nieuwe reeks verder.
      const nieuw: Afspraak = { ...gewijzigd, id: nieuwId(), uitzonderingen: undefined };
      wijzig((l) => [...l.map((a) => (a.id === b.afspraak.id ? { ...oud, gewijzigd: nieuw.gewijzigd } : a)), nieuw]);
      setGekozen({ id: nieuw.id, sleutel: nieuw.begin });
      bewaard = nieuw;
    } else if (alleenDezeKeer && b.voorkomen) {
      // Eén keer uit de reeks: uitzondering in de reeks plus een losse afspraak (RECURRENCE-ID).
      const sleutel = b.voorkomen.sleutel;
      const los: Afspraak = { ...gewijzigd, id: `${b.afspraak.id.split("#")[0]}#${sleutel}`, herhaling: undefined, uitzonderingen: undefined };
      wijzig((l) => [...l.map((a) => (a.id === b.afspraak.id ? { ...a, uitzonderingen: [...new Set([...(a.uitzonderingen ?? []), sleutel])], gewijzigd: los.gewijzigd } : a)), los]);
      setGekozen({ id: los.id, sleutel: los.begin });
      bewaard = los;
    } else if (b.nieuw) {
      wijzig((l) => [...l, gewijzigd]);
      setGekozen({ id: gewijzigd.id, sleutel: gewijzigd.begin });
    } else {
      wijzig((l) => l.map((a) => (a.id === gewijzigd.id ? gewijzigd : a)));
    }
    const dag = leesTijd(gewijzigd.begin);
    if (dag < van || dag >= tot) setDatum(beginVanDag(dag));
    // Tijd of plaats veranderd: de deelnemers kunnen een bijgewerkte uitnodiging krijgen (#104).
    const was = bereik !== "reeks" && b.voorkomen ? { ...b.afspraak, begin: b.voorkomen.sleutel, eind: begintijdTekst(b.voorkomen.eind, b.afspraak.heleDag) } : b.afspraak;
    if (!uitnodigen && !b.nieuw && !bewaard.taak && tijdOfPlaatsGewijzigd(was, bewaard)) void biedBijwerkingAan(bewaard);
    return bewaard;
  }

  async function verwijder(keer: Voorkomen | undefined = gekozenKeer) {
    if (!keer || keer.afspraak.alleenLezen) return;
    const v = origineleKeer(keer);
    setKaart(null);
    const a = v.afspraak;
    let keuze: string | null;
    if (a.herhaling) {
      keuze = await vraag({
        titel: t("agenda.delete.title"),
        tekst: t("agenda.delete.seriesText", { title: a.titel || t("agenda.noTitle") }),
        knoppen: [
          { waarde: "nee", label: t("common:cancel") },
          { waarde: "reeks", label: t("agenda.delete.series"), soort: "gevaar" },
          { waarde: "vanaf", label: t("agenda.delete.following") },
          { waarde: "keer", label: t("agenda.delete.occurrence") },
        ],
        annuleer: "nee",
      });
    } else {
      keuze = await vraag({
        titel: t("agenda.delete.title"),
        tekst: t("agenda.delete.text", { title: a.titel || t("agenda.noTitle") }),
        knoppen: [
          { waarde: "nee", label: t("common:cancel") },
          { waarde: "reeks", label: t("agenda.delete.confirm"), soort: "gevaar" },
        ],
        annuleer: "nee",
      });
    }
    if (keuze === "keer") wijzig((l) => l.map((x) => (x.id === a.id ? { ...x, uitzonderingen: [...new Set([...(x.uitzonderingen ?? []), v.sleutel])] } : x)));
    else if (keuze === "vanaf" && kapReeksAf(a, v.begin)) {
      const oud = kapReeksAf(a, v.begin)!;
      wijzig((l) => l.map((x) => (x.id === a.id ? oud : x)));
    } else if (keuze === "reeks" || keuze === "vanaf") {
      const uid = a.id.split("#")[0];
      // Een reeks gaat weg met de keren die eruit zijn losgemaakt.
      wijzig((l) => l.filter((x) => (a.herhaling ? x.id.split("#")[0] !== uid : x.id !== a.id)));
      // De hele afspraak is weg: de deelnemers kunnen een afzegging krijgen (#104).
      void biedAfzeggingAan(a);
    } else return;
    setBewerking(null);
    setGekozen(null);
  }

  /** Vraagt de organisator of de deelnemers een bijgewerkte uitnodiging krijgen en zet die klaar. */
  async function biedBijwerkingAan(a: Afspraak) {
    if (!props.verstuur || !a.deelnemers?.length || !isOrganisator(a, props.eigenAdres)) return;
    const keuze = await vraag({
      titel: a.titel || t("agenda.noTitle"),
      tekst: t("agenda.invitation.updateText"),
      knoppen: [
        { waarde: "nee", label: t("agenda.invitation.cancelSkip") },
        { waarde: "ja", label: t("agenda.invitation.updateSend"), soort: "primair" },
      ],
      annuleer: "nee",
    });
    if (keuze === "ja") void nodigUit(alsKeer(a), true);
  }

  /** Vraagt de organisator of de deelnemers een afzegging (METHOD:CANCEL) krijgen en zet die klaar. */
  async function biedAfzeggingAan(afgezegd: Afspraak) {
    // Van een privé-afspraak gaan alleen titel en tijd mee (#97).
    const a = zonderPriveDetails(afgezegd);
    if (!props.verstuur || !a.deelnemers?.length || !isOrganisator(a, props.eigenAdres)) return;
    const titel = a.titel || t("agenda.noTitle");
    const keuze = await vraag({
      titel,
      tekst: t("agenda.invitation.cancelText"),
      knoppen: [
        { waarde: "nee", label: t("agenda.invitation.cancelSkip") },
        { waarde: "ja", label: t("agenda.invitation.cancelSend"), soort: "primair" },
      ],
      annuleer: "nee",
    });
    if (keuze !== "ja") return;
    props.verstuur({
      aan: parseAdressen(a.deelnemers.join(", ")),
      onderwerp: t("agenda.invitation.cancelSubject", { title: titel }),
      tekst: [titel, formatDatum(leesTijd(a.begin), { dateStyle: "full" }), a.locatie].filter(Boolean).join("\n"),
      bijlagen: [afzegBijlage(a, props.eigenAdres, { zone: actieveZone })],
    });
  }

  async function verplaats(keer: Voorkomen, rasterBegin: Date, rasterEind: Date, heleDag = keer.afspraak.heleDag) {
    if (keer.afspraak.alleenLezen) return;
    // Het raster geeft tijden in de agendazone (#101); opgeslagen wordt de systeemtijd.
    const v = origineleKeer(keer);
    const begin = rastertijdUit(rasterBegin, heleDag, actieveZone);
    const eind = rastertijdUit(rasterEind, heleDag, actieveZone);
    const tijden = { heleDag, begin: begintijdTekst(begin, heleDag), eind: begintijdTekst(heleDag ? beginVanDag(eind) : eind, heleDag), gewijzigd: new Date().toISOString() };
    if (v.afspraak.herhaling) {
      // Bij een reeks eerst vragen: alleen deze keer, deze en volgende, of de hele reeks.
      const keuze = await vraag({
        titel: v.afspraak.titel || t("agenda.noTitle"),
        tekst: t("agenda.dialog.scope"),
        knoppen: [
          { waarde: "nee", label: t("common:cancel") },
          { waarde: "reeks", label: t("agenda.dialog.scopeSeries") },
          { waarde: "vanaf", label: t("agenda.dialog.scopeFollowing") },
          { waarde: "keer", label: t("agenda.delete.occurrence") },
        ],
        annuleer: "nee",
      });
      // Deze en volgende (#96): de reeks stopt de dag ervoor en gaat op de nieuwe tijd als nieuwe reeks verder.
      const vervolg = keuze === "vanaf" ? verplaatsVanaf(lijst.current, v, tijden) : null;
      if (vervolg) {
        wijzig((l) => verplaatsVanaf(l, v, tijden, vervolg.nieuw.id)?.lijst ?? l);
        setGekozen({ id: vervolg.nieuw.id, sleutel: vervolg.nieuw.begin });
        return;
      }
      // Vanaf de eerste keer is dat de hele reeks.
      if (keuze === "reeks" || keuze === "vanaf") {
        // De hele reeks schuift evenveel op als deze keer; oude uitzonderingen horen bij de oude tijden.
        const schuif = (tekst: string, ms: number) => begintijdTekst(new Date(leesTijd(tekst).getTime() + ms), heleDag);
        const [dBegin, dEind] = [begin.getTime() - v.begin.getTime(), eind.getTime() - v.eind.getTime()];
        wijzig((l) =>
          l.map((a) => (a.id === v.afspraak.id ? { ...a, heleDag, begin: schuif(a.begin, dBegin), eind: schuif(a.eind, dEind), uitzonderingen: undefined, gewijzigd: tijden.gewijzigd } : a)),
        );
        setGekozen(null);
        return;
      }
      if (keuze !== "keer") return;
      // Eén keer uit de reeks verslepen: de reeks slaat die keer over en er komt een losse afspraak voor in de plaats.
      const los: Afspraak = { ...v.afspraak, ...tijden, id: `${v.afspraak.id.split("#")[0]}#${v.sleutel}`, herhaling: undefined, uitzonderingen: undefined };
      wijzig((l) => [...l.map((a) => (a.id === v.afspraak.id ? { ...a, uitzonderingen: [...new Set([...(a.uitzonderingen ?? []), v.sleutel])], gewijzigd: los.gewijzigd } : a)), los]);
      setGekozen({ id: los.id, sleutel: los.begin });
      return;
    }
    wijzig((l) =>
      l.map((a) =>
        a.id === v.afspraak.id
          ? { ...a, heleDag, begin: begintijdTekst(begin, heleDag), eind: begintijdTekst(heleDag ? beginVanDag(eind) : eind, heleDag), gewijzigd: new Date().toISOString() }
          : a,
      ),
    );
    setGekozen({ id: v.afspraak.id, sleutel: begintijdTekst(begin, heleDag) });
  }

  function dupliceer(v: Voorkomen | undefined = gekozenKeer) {
    if (!v || v.afspraak.alleenLezen) return;
    const kopie: Afspraak = { ...v.afspraak, id: nieuwId(), extra: undefined, gewijzigd: new Date().toISOString() };
    wijzig((l) => [...l, kopie]);
    setGekozen({ id: kopie.id, sleutel: kopie.begin });
    setBewerking({ afspraak: kopie, nieuw: false });
  }

  // Ctrl+C onthoudt de gekozen afspraak; Ctrl+V zet een kopie op de getoonde dag, op dezelfde tijd.
  const gekopieerd = useRef<Voorkomen | null>(null);
  function plak() {
    const bron = gekopieerd.current;
    if (!bron) return;
    const heleDag = bron.afspraak.heleDag;
    // De getoonde dag en de tijd van de bron zijn in de agendazone (#101).
    const begin = rastertijdUit(new Date(datum.getFullYear(), datum.getMonth(), datum.getDate(), bron.begin.getHours(), bron.begin.getMinutes()), heleDag, actieveZone);
    const eind = new Date(begin.getTime() + (bron.eind.getTime() - bron.begin.getTime()));
    const kopie: Afspraak = {
      ...bron.afspraak,
      id: nieuwId(),
      herhaling: undefined,
      uitzonderingen: undefined,
      begin: begintijdTekst(begin, heleDag),
      eind: begintijdTekst(heleDag ? beginVanDag(eind) : eind, heleDag),
      gewijzigd: new Date().toISOString(),
      // Een kopie uit een abonnement wordt een gewone afspraak in de eigen agenda.
      ...(bron.afspraak.alleenLezen ? { alleenLezen: undefined, kalender: undefined, extra: undefined } : {}),
    };
    wijzig((l) => [...l, kopie]);
    setGekozen({ id: kopie.id, sleutel: kopie.begin });
  }

  // ---- Bestanden en e-mail ----
  async function importeer(bestanden: FileList | File[] | null) {
    if (!bestanden?.length) return;
    const gelezen: ReturnType<typeof leesIcs>[] = [];
    for (const bestand of [...bestanden]) {
      try {
        gelezen.push(leesIcs(await bestand.text()));
      } catch {
        props.melding(t("agenda.import.failed", { name: bestand.name }));
      }
    }
    if (!gelezen.length) return;
    const overgeslagen = gelezen.reduce((n, u) => n + u.overgeslagen, 0);
    // Eerst laten zien wat er verandert (#100); zonder wijziging valt er niets te bevestigen.
    const vooraf = importVoorbeeld(afspraken, gelezen);
    // In welke agenda nieuwe afspraken komen (#99): de eerste, tenzij de gebruiker een andere kiest.
    let doel = kalendersRef.current[0].id;
    if (vooraf.nieuw || vooraf.bijgewerkt || vooraf.verwijderd) {
      const keuze = await vraag({
        titel: t("agenda.import.action"),
        tekst: (
          <>
            <p>{t("agenda.import.previewText", { added: vooraf.nieuw, updated: vooraf.bijgewerkt, removed: vooraf.verwijderd })}</p>
            {vooraf.nieuw > 0 && kalenderKeuzes.length > 1 && (
              <label className="agenda-importdoel">
                {t("agenda.calendar.importInto")}
                <select defaultValue={doel} onChange={(e) => (doel = e.target.value)}>
                  {kalenderKeuzes.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.naam}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {vooraf.titels.length > 0 && (
              <ul className="agenda-importtitels">
                {vooraf.titels.map((titel, i) => (
                  <li key={i}>{titel || t("agenda.noTitle")}</li>
                ))}
                {vooraf.meer > 0 && <li>…</li>}
              </ul>
            )}
          </>
        ),
        knoppen: [
          { waarde: "nee", label: t("common:cancel") },
          { waarde: "ja", label: t("agenda.import.action"), soort: "primair" },
        ],
        annuleer: "nee",
      });
      if (keuze !== "ja") return;
    }
    let s = vooraf;
    wijzig((l) => {
      s = importVoorbeeld(l, gelezen.map((u) => ({ ...u, afspraken: inKalender(l, u.afspraken, doel) })));
      return s.nieuw || s.bijgewerkt || s.verwijderd ? s.lijst : l;
    });
    props.melding(t("agenda.import.done", { added: s.nieuw, updated: s.bijgewerkt, removed: s.verwijderd, skipped: overgeslagen }));
    const eerste = gelezen.find((u) => u.afspraken.length)?.afspraken[0].begin;
    if (eerste) setDatum(beginVanDag(leesTijd(eerste)));
  }
  // Bestanden van buiten: één voor één, zodat een open bevestiging niet wordt overschreven.
  const importeerRef = useRef(importeer);
  importeerRef.current = importeer;
  const importrij = useRef(Promise.resolve());
  const overgenomen = useRef<File[] | null>(null);
  useEffect(() => {
    const bestanden = props.importBestanden;
    if (!bestanden?.length || overgenomen.current === bestanden) return;
    overgenomen.current = bestanden;
    recent.current.importGelezen?.();
    importrij.current = importrij.current.then(() => importeerRef.current(bestanden)).catch(() => undefined);
  }, [props.importBestanden]);

  /** Drukt het zichtbare raster af; de klasse beperkt de afdrukregels tot de agenda. */
  function drukAf() {
    const wortel = document.documentElement;
    wortel.classList.add("agenda-afdruk");
    window.addEventListener("afterprint", () => wortel.classList.remove("agenda-afdruk"), { once: true });
    window.print();
  }

  async function exporteer() {
    if (!afspraken.length) {
      props.melding(t("agenda.export.empty"));
      return;
    }
    // Alles, één agenda of de gekozen afspraak (#100); zonder keus gaat alles meteen mee.
    let lijst = afspraken;
    const keer = gekozenKeer && !gekozenKeer.afspraak.alleenLezen ? gekozenKeer : undefined;
    const meerdere = kalenders.length > 1;
    if (keer || meerdere) {
      let uit = kalenderVan(keer?.afspraak ?? {}, kalenders).id;
      const keuze = await vraag({
        titel: t("agenda.export.action"),
        tekst: (
          <>
            {keer && <p>{keer.afspraak.titel || t("agenda.noTitle")}</p>}
            {meerdere && (
              <label className="agenda-importdoel">
                {t("agenda.calendar.field")}
                <select defaultValue={uit} onChange={(e) => (uit = e.target.value)}>
                  {kalenderKeuzes.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.naam}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </>
        ),
        knoppen: [
          { waarde: "nee", label: t("common:cancel") },
          { waarde: "alles", label: t(meerdere ? "agenda.export.everything" : "agenda.export.all") },
          ...(meerdere ? [{ waarde: "kalender", label: t("agenda.export.oneCalendar") }] : []),
          ...(keer ? [{ waarde: "keuze", label: t("agenda.export.selected") }] : []),
        ],
        annuleer: "nee",
      });
      if (keuze === "keuze" && keer) lijst = exportLijst(afspraken, kalenders, { soort: "afspraak", id: keer.afspraak.id });
      else if (keuze === "kalender") lijst = exportLijst(afspraken, kalenders, { soort: "kalender", id: uit });
      else if (keuze !== "alles") return;
      if (!lijst.length) {
        props.melding(t("agenda.export.empty"));
        return;
      }
    }
    const bytes = new TextEncoder().encode(schrijfIcs(lijst, { methode: "PUBLISH", zone: actieveZone }));
    props.melding(await bewaarBestand(`${t("agenda.export.fileName")}.ics`, bytes, "text/calendar"));
  }

  /**
   * Zet een uitnodiging (METHOD:REQUEST) klaar in het opstelvenster. Van een
   * privé-afspraak gaan alleen titel en tijd mee (#97), tenzij de organisator
   * zelf de deelnemers uitnodigt en ervoor kiest de rest mee te sturen.
   */
  async function nodigUit(v: Voorkomen | undefined = gekozenKeer, bijgewerkt = false) {
    if (!v || !props.verstuur || v.afspraak.alleenLezen) return;
    let a: Afspraak = { ...v.afspraak, organisator: v.afspraak.organisator ?? props.eigenAdres };
    if (leesEigenschappen(a).prive) {
      let metDetails = false;
      if (a.deelnemers?.length && isOrganisator(v.afspraak, props.eigenAdres) && (a.locatie || a.notitie)) {
        const keuze = await vraag({
          titel: a.titel || t("agenda.noTitle"),
          tekst: t("agenda.invitation.privateText"),
          knoppen: [
            { waarde: "nee", label: t("common:cancel") },
            { waarde: "zonder", label: t("agenda.invitation.privateOmit") },
            { waarde: "met", label: t("agenda.invitation.privateInclude"), soort: "primair" },
          ],
          annuleer: "nee",
        });
        if (keuze !== "met" && keuze !== "zonder") return;
        metDetails = keuze === "met";
      }
      if (!metDetails) a = zonderPriveDetails(a);
    }
    const ics = schrijfIcs([a], { methode: "REQUEST", zone: actieveZone });
    const wanneer = a.heleDag ? formatDatum(leesTijd(a.begin), { dateStyle: "full" }) : `${formatDatum(leesTijd(a.begin), { dateStyle: "full" })}, ${formatTijd(leesTijd(a.begin))}–${formatTijd(leesTijd(a.eind))}`;
    props.verstuur({
      aan: parseAdressen((a.deelnemers ?? []).join(", ")),
      onderwerp: bijgewerkt
        ? t("agenda.invitation.updateSubject", { title: a.titel || t("agenda.noTitle") })
        : t("agenda.inviteSubject", { title: a.titel || t("agenda.noTitle"), date: formatDatum(leesTijd(a.begin), { dateStyle: "medium" }) }),
      tekst: [a.titel, wanneer, a.locatie, a.notitie].filter(Boolean).join("\n"),
      bijlagen: [{ bestandsnaam: "uitnodiging.ics", inhoudstype: "text/calendar; method=REQUEST; charset=utf-8", bytes: new TextEncoder().encode(ics) }],
    });
  }

  // ---- Herinneringen: een melding in de app zolang de agenda open is ----
  const actueel = useRef(afspraken);
  actueel.current = afspraken;
  const laatstGekeken = useRef(Date.now());
  useEffect(() => {
    const kijk = () => {
      const nu = Date.now();
      // Na een slaapstand hooguit een kwartier terugkijken.
      const van = Math.max(laatstGekeken.current, nu - KWARTIER);
      laatstGekeken.current = nu;
      for (const v of herinneringenTussen(actueel.current, new Date(van), new Date(nu)))
        recent.current.melding(t("agenda.reminderDue", { title: v.afspraak.titel || t("agenda.noTitle"), time: v.afspraak.heleDag ? formatDatum(v.begin, { dateStyle: "medium" }) : formatTijd(v.begin) }));
    };
    const klok = setInterval(kijk, 20_000);
    return () => clearInterval(klok);
  }, [t]);

  // ---- Sneltoetsen ----
  const toetsen = useRef<(e: KeyboardEvent) => void>(() => {});
  toetsen.current = (e: KeyboardEvent) => {
    if (props.inactief || modaal || e.defaultPrevented) return;
    const doel = e.target as HTMLElement | null;
    const invoer = !!doel && (doel instanceof HTMLInputElement || doel instanceof HTMLTextAreaElement || doel instanceof HTMLSelectElement || doel.isContentEditable);
    const ctrl = e.ctrlKey || e.metaKey;
    const doe = (actie: () => void) => {
      e.preventDefault();
      actie();
    };
    const k = e.key.toLowerCase();
    if (ctrl && !e.shiftKey && !e.altKey && k === "n") return doe(() => nieuw());
    if (ctrl && e.altKey && ["1", "2", "3", "4"].includes(e.key)) return doe(() => setWeergave((["dag", "werkweek", "week", "maand"] as const)[+e.key - 1]));
    if (invoer) return;
    if (ctrl && !e.shiftKey && k === "z") return doe(maakOngedaan);
    if (ctrl && !e.shiftKey && !e.altKey && k === "c" && gekozenKeer && !window.getSelection()?.toString()) return doe(() => (gekopieerd.current = gekozenKeer));
    if (ctrl && !e.shiftKey && !e.altKey && k === "v" && gekopieerd.current) return doe(plak);
    if (ctrl || e.altKey) {
      if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) return doe(() => setDatum((d) => verschuif(weergave, d, e.key === "ArrowLeft" ? -1 : 1)));
      return;
    }
    if (e.key === "PageUp" || e.key === "PageDown") return doe(() => setDatum((d) => verschuif(weergave, d, e.key === "PageUp" ? -1 : 1)));
    if (k === "t") return doe(() => setDatum(beginVanDag(new Date())));
    if (e.key === "Delete" && gekozenKeer) return doe(() => void verwijder());
    // In de snelle kaart hoort Enter bij de knop die de focus heeft.
    if (e.key === "Enter" && gekozenKeer && !doel?.closest(".agenda-kaart")) return doe(() => open(gekozenKeer));
  };
  useEffect(() => {
    const luister = (e: KeyboardEvent) => toetsen.current(e);
    window.addEventListener("keydown", luister);
    return () => window.removeEventListener("keydown", luister);
  }, []);

  // ---- Titel ----
  const titel = (() => {
    if (weergave === "dag") return formatDatum(datum, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    if (weergave === "maand") return formatDatum(datum, { month: "long", year: "numeric" });
    const laatste = dagen[dagen.length - 1];
    const notatie = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" });
    return notatie.formatRange(dagen[0], laatste);
  })();
  const weekTekst = weergave === "maand" ? "" : t("agenda.weekNumber", { week: isoWeek(dagen[0]) });

  const heeftKeuze = !!gekozenKeer;
  // Een afspraak uit een abonnement is te openen, niet te wijzigen.
  const wijzigbaar = heeftKeuze && !gekozenKeer.afspraak.alleenLezen;
  const vergaderlink = gekozenKeer ? vindVergaderlink(gekozenKeer.afspraak) : null;
  const tabs = [
    {
      id: "start",
      naam: t("ribbon.tabs.start"),
      inhoud: (
        <>
          <Groep naam={t("ribbon.groups.new")}>
            <Actie icoon={CalendarPlus} naam={t("agenda.new")} groot title={t("ribbon.withShortcut", { action: t("agenda.new"), shortcut: "Ctrl+N" })} onClick={() => nieuw()} />
            <Actie icoon={ListTodo} naam={t("agenda.task.new")} groot onClick={nieuweTaak} />
          </Groep>
          <Groep naam={t("agenda.groups.goTo")}>
            <Actie icoon={CalendarCheck} naam={t("agenda.today")} groot title={t("ribbon.withShortcut", { action: t("agenda.today"), shortcut: "T" })} onClick={() => setDatum(beginVanDag(new Date()))} />
            <Actie icoon={ChevronLeft} naam={t("agenda.previous")} title={t("ribbon.withShortcut", { action: t("agenda.previous"), shortcut: "PageUp" })} onClick={() => setDatum((d) => verschuif(weergave, d, -1))} />
            <Actie icoon={ChevronRight} naam={t("agenda.next")} title={t("ribbon.withShortcut", { action: t("agenda.next"), shortcut: "PageDown" })} onClick={() => setDatum((d) => verschuif(weergave, d, 1))} />
          </Groep>
          <Groep naam={t("agenda.groups.arrange")}>
            <Actie icoon={CalendarDays} naam={t("agenda.views.day")} groot actief={weergave === "dag"} title={t("ribbon.withShortcut", { action: t("agenda.views.day"), shortcut: "Ctrl+Alt+1" })} onClick={() => setWeergave("dag")} />
            <Actie icoon={Columns4} naam={t("agenda.views.workWeek")} groot actief={weergave === "werkweek"} title={t("ribbon.withShortcut", { action: t("agenda.views.workWeek"), shortcut: "Ctrl+Alt+2" })} onClick={() => setWeergave("werkweek")} />
            <Actie icoon={Columns3} naam={t("agenda.views.week")} groot actief={weergave === "week"} title={t("ribbon.withShortcut", { action: t("agenda.views.week"), shortcut: "Ctrl+Alt+3" })} onClick={() => setWeergave("week")} />
            <Actie icoon={Grid3x3} naam={t("agenda.views.month")} groot actief={weergave === "maand"} title={t("ribbon.withShortcut", { action: t("agenda.views.month"), shortcut: "Ctrl+Alt+4" })} onClick={() => setWeergave("maand")} />
          </Groep>
          <Groep naam={t("agenda.groups.item")}>
            <Actie icoon={Pencil} naam={t("agenda.open")} groot disabled={!heeftKeuze} title={t("ribbon.withShortcut", { action: t("agenda.open"), shortcut: "Enter" })} onClick={() => gekozenKeer && open(gekozenKeer)} />
            <Actie icoon={Trash2} naam={t("reader.delete")} disabled={!wijzigbaar} title={t("ribbon.withShortcut", { action: t("reader.delete"), shortcut: "Del" })} onClick={() => void verwijder()} />
            <Actie icoon={Copy} naam={t("agenda.duplicate")} disabled={!wijzigbaar} onClick={() => dupliceer()} />
            <Actie icoon={Undo2} naam={t("agenda.undo")} title={t("ribbon.withShortcut", { action: t("agenda.undo"), shortcut: "Ctrl+Z" })} disabled={!ongedaan.current.length} onClick={maakOngedaan} />
          </Groep>
          <Groep naam={t("agenda.groups.share")}>
            <Actie icoon={Send} naam={t("agenda.invite")} groot disabled={!wijzigbaar || !props.verstuur || !!gekozenKeer?.afspraak.taak} title={t("agenda.inviteTitle")} onClick={() => nodigUit()} />
            <Actie icoon={Video} naam={t("agenda.meeting.join")} disabled={!vergaderlink} title={vergaderlink ? t("agenda.meeting.joinVia", { service: vergaderlink.dienst }) : t("agenda.meeting.none")} onClick={() => vergaderlink && void openExtern(vergaderlink.url)} />
            <Actie icoon={Upload} naam={t("agenda.import.action")} title={t("agenda.import.title")} onClick={() => bestandInvoer.current?.click()} />
            <Actie icoon={Download} naam={t("agenda.export.action")} title={t("agenda.export.title")} onClick={() => void exporteer()} />
            <Actie icoon={Printer} naam={t("agenda.print")} title={t("agenda.printTitle")} onClick={drukAf} />
          </Groep>
        </>
      ),
    },
    {
      id: "beeld",
      naam: t("ribbon.tabs.view"),
      inhoud: (
        <>
          <Groep naam={t("ribbon.groups.layout")}>
            <Actie icoon={PanelLeft} naam={t("agenda.sidePane")} actief={props.toonZijpaneel} onClick={props.wisselZijpaneel} />
          </Groep>
          <Groep naam={t("agenda.groups.arrange")}>
            <Actie icoon={CalendarRange} naam={t("agenda.views.workWeek")} actief={weergave === "werkweek"} onClick={() => setWeergave("werkweek")} />
          </Groep>
        </>
      ),
    },
  ];

  // ---- Zijpaneel: de agenda's per soort (#99) ----
  /** Kopje van een soort agenda's, met alles tonen en alles verbergen. */
  const groepskop = (soort: Kalendersoort) => (
    <div className="agenda-groepskop">
      <h4>{t(soort === "lokaal" ? "agenda.calendar.kindLocal" : soort === "abonnement" ? "agenda.calendar.kindSubscriptions" : "agenda.calendar.kindServer")}</h4>
      {[true, false].map((zichtbaar) => (
        <button
          key={String(zichtbaar)}
          type="button"
          className="agenda-tekstknop"
          onClick={() => (soort === "abonnement" ? wijzigAbonnementen((l) => metZichtbaarheid(l, soort, zichtbaar)) : zetKalenders(metZichtbaarheid(kalenders, soort, zichtbaar)))}
        >
          {t(zichtbaar ? "agenda.calendar.showAll" : "agenda.calendar.hideAll")}
        </button>
      ))}
    </div>
  );
  const kalenderRij = (k: Kalender) => (
    <li key={k.id} className="agenda-bron">
      <label>
        <input type="checkbox" checked={!k.verborgen} onChange={(e) => zetKalenders(kalenders.map((x) => (x.id === k.id ? { ...x, verborgen: e.target.checked ? undefined : true } : x)))} />
        <span className="agenda-bronkleur" style={k.kleur ? { background: k.kleur } : undefined} aria-hidden="true" />
        <span className="agenda-bronnaam">{kalenderNaam(k)}</span>
      </label>
      {k.caldav && (
        <button type="button" className="agenda-bronknop" disabled={bezig.includes(k.id)} title={t("agenda.subscription.refresh")} aria-label={`${t("agenda.subscription.refresh")}: ${kalenderNaam(k)}`} onClick={() => void inRij(() => haalKalender(k.id, true))}>
          <RefreshCw size={13} />
        </button>
      )}
      <button type="button" className="agenda-bronknop" title={t("agenda.calendar.edit")} aria-label={`${t("agenda.calendar.edit")}: ${kalenderNaam(k)}`} onClick={() => setKalenderBewerking({ kalender: k })}>
        <Pencil size={13} />
      </button>
    </li>
  );
  /** Het zijpaneel breder of smaller slepen; de breedte wordt met de stand onthouden. */
  function versleepZijpaneel(e: React.PointerEvent) {
    e.preventDefault();
    const start = e.clientX;
    const begin = zijbreedte;
    const doel = e.currentTarget as HTMLElement;
    const richting = getComputedStyle(doel).direction === "rtl" ? -1 : 1;
    doel.setPointerCapture(e.pointerId);
    const beweeg = (ev: PointerEvent) => setZijbreedte(begrensZijbreedte(begin + (ev.clientX - start) * richting));
    const los = () => {
      doel.removeEventListener("pointermove", beweeg);
      doel.removeEventListener("pointerup", los);
    };
    doel.addEventListener("pointermove", beweeg);
    doel.addEventListener("pointerup", los);
  }

  return (
    <div className="email-studio agenda-studio" inert={props.inactief}>
      <Ribbon tabs={tabs} bestand={props.bestandsmenu} />
      <input
        ref={bestandInvoer}
        type="file"
        accept=".ics,text/calendar"
        multiple
        hidden
        onChange={(e) => {
          void importeer(e.target.files);
          e.target.value = "";
        }}
      />
      <div className={`agenda-werkruimte ${props.toonZijpaneel ? "" : "zonder-zijpaneel"}`} style={props.toonZijpaneel ? { gridTemplateColumns: `${zijbreedte}px 4px minmax(0, 1fr)` } : undefined} inert={modaal}>
        {props.toonZijpaneel && (
          <aside className="email-zijkolom" aria-label={t("agenda.sidePane")}>
            <div className="agenda-zijinhoud">
              <MiniMaand datum={datum} kies={(d) => setDatum(d)} periode={{ van, tot }} afspraken={zichtbaar} />
              <div className="agenda-zoek">
                <input type="search" value={zoek} placeholder={t("agenda.search.label")} aria-label={t("agenda.search.label")} onChange={(e) => setZoek(e.target.value)} />
                {zoekt && !resultaten.length && (
                  <small className="email-hint" role="status">
                    {t("agenda.search.none")}
                  </small>
                )}
                {resultaten.length > 0 && (
                  <ul className="agenda-kalenders">
                    {resultaten.map((v) => (
                      <li key={v.afspraak.id} className="agenda-bron">
                        <button
                          type="button"
                          className="agenda-taakknop"
                          onClick={() => {
                            setDatum(beginVanDag(v.begin));
                            setGekozen({ id: v.afspraak.id, sleutel: v.sleutel });
                          }}
                        >
                          <span className="agenda-bronnaam">{v.afspraak.titel || t("agenda.noTitle")}</span>
                          <small>{formatDatum(v.begin, { dateStyle: "medium" })}</small>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="agenda-bronnen">
                <h3>{t("agenda.task.list")}</h3>
                {!taken.length && <small className="email-hint">{t("agenda.task.none")}</small>}
                <ul className="agenda-kalenders">
                  {taken.map((a) => (
                    <li key={a.id} className="agenda-bron">
                      <input type="checkbox" checked={false} aria-label={`${t("agenda.task.done")}: ${a.titel || t("agenda.noTitle")}`} onChange={() => vinkAf(a, true)} />
                      <button type="button" className="agenda-taakknop" onClick={() => setBewerking({ afspraak: a, nieuw: false })}>
                        <span className="agenda-bronnaam">{a.titel || t("agenda.noTitle")}</span>
                        {a.begin && <small>{formatDatum(leesTijd(a.begin), { dateStyle: "medium" })}</small>}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="agenda-bronnen">
                <h3>{t("agenda.calendars")}</h3>
                {kalenders.some((k) => !k.caldav) && groepskop("lokaal")}
                <ul className="agenda-kalenders">
                  {kalenders.filter((k) => !k.caldav).map(kalenderRij)}
                </ul>
                {abonnementen.length > 0 && groepskop("abonnement")}
                {abonnementen.length > 0 && (
                  <ul className="agenda-kalenders">
                    {abonnementen.map((a) => (
                      <li key={a.id} className="agenda-abonnement">
                        <div className="agenda-bron">
                          <label>
                            <input type="checkbox" checked={!a.verborgen} onChange={(e) => wijzigAbonnementen((l) => l.map((x) => (x.id === a.id ? { ...x, verborgen: !e.target.checked || undefined } : x)))} />
                            <span className="agenda-bronkleur" style={a.kleur ? { background: a.kleur } : undefined} aria-hidden="true" />
                            <span className="agenda-bronnaam" title={a.adres}>
                              {a.naam}
                            </span>
                          </label>
                          <button type="button" className="agenda-bronknop" disabled={bezig.includes(a.id)} title={t("agenda.subscription.refresh")} aria-label={`${t("agenda.subscription.refresh")}: ${a.naam}`} onClick={() => void ververs1(a.id)}>
                            <RefreshCw size={13} />
                          </button>
                          <button type="button" className="agenda-bronknop" title={t("agenda.subscription.unsubscribe")} aria-label={`${t("agenda.subscription.unsubscribe")}: ${a.naam}`} onClick={() => void zegOp(a)}>
                            <Trash2 size={13} />
                          </button>
                        </div>
                        <small className="email-hint">
                          {t("agenda.subscription.readOnly")} · {a.ververst ? t("agenda.subscription.refreshed", { time: formatDatum(new Date(a.ververst), { dateStyle: "medium", timeStyle: "short" }) }) : t("agenda.subscription.notYet")}
                        </small>
                        {a.fout && (
                          <small className="agenda-fout" role="status">
                            {abonnementFout(a)}
                          </small>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {kalenders.some((k) => k.caldav) && groepskop("server")}
                <ul className="agenda-kalenders">{kalenders.filter((k) => k.caldav).map(kalenderRij)}</ul>
                <div className="agenda-nieuwe-kalender">
                  <button type="button" className="email-knop" onClick={() => setKalenderBewerking({})}>
                    <Plus size={14} /> {t("agenda.calendar.new")}
                  </button>
                  <button type="button" className="email-knop" onClick={() => setKalenderBewerking({ abonnement: true })}>
                    <Plus size={14} /> {t("agenda.subscription.action")}
                  </button>
                  {isDesktop() && (
                    <button type="button" className="email-knop" onClick={() => setCaldavOpen(true)}>
                      <Plus size={14} /> {t("agenda.caldav.action")}
                    </button>
                  )}
                </div>
                <label className="agenda-zone">
                  <span>{t("agenda.timeZone.label")}</span>
                  <select value={zone} onChange={(e) => setZone(e.target.value)}>
                    <option value="">{t("agenda.timeZone.system", { zone: systeemZone ?? "–" })}</option>
                    {[...new Set(zone ? [zone, ...zones] : zones)].sort().map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>
                </label>
                {actieveZone && systeemZone && actieveZone !== systeemZone && <small className="email-hint">{t("agenda.timeZone.hint", { system: systeemZone, zone: actieveZone })}</small>}
              </div>
            </div>
            {alleKalenders.length > 1 && (
              <ul className="agenda-legenda" aria-label={t("agenda.calendar.legend")}>
                {alleKalenders
                  .filter((k) => !k.verborgen)
                  .map((k) => (
                    <li key={k.id}>
                      <span className="agenda-bronkleur" style={k.kleur ? { background: k.kleur } : undefined} aria-hidden="true" />
                      <span className="agenda-bronnaam">{kalenderNaam(k)}</span>
                    </li>
                  ))}
              </ul>
            )}
            {props.navigatie}
          </aside>
        )}
        {props.toonZijpaneel && (
          <div
            className="email-splitter"
            role="separator"
            aria-orientation="vertical"
            aria-label={t("agenda.sidePaneWidth")}
            aria-valuenow={zijbreedte}
            tabIndex={0}
            onPointerDown={versleepZijpaneel}
            onKeyDown={(e) => {
              if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
              e.preventDefault();
              e.stopPropagation();
              const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
              setZijbreedte(begrensZijbreedte(zijbreedte + ((e.key === "ArrowLeft") !== rtl ? -16 : 16)));
            }}
          />
        )}
        <section className="agenda-hoofd" aria-label={t("nav.calendar")}>
          <Kalenderkleur.Provider value={kleurVanKalender}>
          <Agendaklok.Provider value={nuInZone}>
          <h2 className="agenda-titel">
            <span>{titel}</span>
            {weekTekst && <small>{weekTekst}</small>}
          </h2>
          {weergave === "maand" ? (
            <MaandRaster
              key={i18n.language}
              maand={datum.getMonth()}
              dagen={dagen}
              keren={keren}
              gekozen={gekozen}
              kies={(v) => setGekozen(v ? { id: v.afspraak.id, sleutel: v.sleutel } : null)}
              open={open}
              toon={toon}
              vinkAf={vinkAf}
              verplaats={verplaats}
              naarDag={(d) => {
                setDatum(d);
                setWeergave("dag");
              }}
              nieuw={(d) => nieuw({ begin: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9), eind: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 10), heleDag: false })}
            />
          ) : (
            <TijdRaster
              dagen={dagen}
              keren={keren}
              gekozen={gekozen}
              kies={(v) => setGekozen(v ? { id: v.afspraak.id, sleutel: v.sleutel } : null)}
              open={open}
              toon={toon}
              vinkAf={vinkAf}
              nieuw={nieuw}
              verplaats={verplaats}
              naarDag={(d) => {
                setDatum(d);
                setWeergave("dag");
              }}
            />
          )}
          </Agendaklok.Provider>
          </Kalenderkleur.Provider>
          {!keren.length && <p className="agenda-leeg">{nietsGetoond ? t("agenda.calendar.noneShown") : t("agenda.empty")}</p>}
        </section>
      </div>
      {kaartKeer && kaart && !modaal && (
        <AfspraakKaart
          key={`${kaart.id}|${kaart.sleutel}|${kaart.x}|${kaart.y}`}
          v={kaartKeer}
          x={kaart.x}
          y={kaart.y}
          sluit={() => setKaart(null)}
          bewerk={() => open(kaartKeer)}
          verwijder={() => void verwijder(kaartKeer)}
        />
      )}
      {bewerking?.afspraak.taak && (
        <TaakDialoog
          taak={bewerking.afspraak}
          nieuw={bewerking.nieuw}
          sluit={() => setBewerking(null)}
          bewaar={(taak) => bewaar(taak, "reeks")}
          verwijder={bewerking.nieuw ? undefined : () => void verwijder({ afspraak: bewerking.afspraak, begin: leesTijd(bewerking.afspraak.begin), eind: leesTijd(bewerking.afspraak.eind), sleutel: bewerking.afspraak.begin })}
        />
      )}
      {bewerking && !bewerking.afspraak.taak && (
        <AfspraakDialoog
          afspraak={afspraakNaarWeergave(bewerking.afspraak, actieveZone)}
          nieuw={bewerking.nieuw}
          voorkomen={bewerking.voorkomen && keerNaarWeergave(bewerking.voorkomen, actieveZone)}
          sluit={() => setBewerking(null)}
          bewaar={bewaar}
          bewaarEnNodigUit={
            props.verstuur
              ? (a, bereik) => {
                  const bewaard = bewaar(a, bereik, true);
                  if (bewaard) void nodigUit(alsKeer(bewaard));
                }
              : undefined
          }
          kalenders={bewerking.afspraak.alleenLezen ? [] : kalenderKeuzes}
          agendazone={actieveZone}
          alleenLezen={bewerking.afspraak.alleenLezen}
          verwijder={bewerking.nieuw || bewerking.afspraak.alleenLezen ? undefined : () => void verwijder(bewerking.voorkomen ?? { afspraak: bewerking.afspraak, begin: leesTijd(bewerking.afspraak.begin), eind: leesTijd(bewerking.afspraak.eind), sleutel: bewerking.afspraak.begin })}
        />
      )}
      {kalenderBewerking && (
        <KalenderDialoog
          kalender={kalenderBewerking.kalender}
          abonnement={kalenderBewerking.abonnement}
          sluit={() => setKalenderBewerking(null)}
          bewaar={kalenderBewerking.abonnement ? abonneer : bewaarKalender}
          verwijder={kalenderBewerking.kalender && (kalenderBewerking.kalender.caldav || kalenders.filter((k) => !k.caldav).length > 1) ? () => void verwijderKalender(kalenderBewerking.kalender!) : undefined}
        />
      )}
      {caldavOpen && <CaldavDialoog sluit={() => setCaldavOpen(false)} koppel={koppelCaldav} />}
      {vraagElement}
    </div>
  );
}

// ------------------------------------------------------------------ snelle kaart

/** Kaart bij een enkele klik op een afspraak (#97): de kern, met Bewerken en Verwijderen. */
function AfspraakKaart({ v, x, y, sluit, bewerk, verwijder }: { v: Voorkomen; x: number; y: number; sluit: () => void; bewerk: () => void; verwijder: () => void }) {
  const { t } = useTranslation("email");
  const el = useRef<HTMLDivElement>(null);
  const [plek, setPlek] = useState<{ links: number; boven: number } | null>(null);
  const sluitRef = useRef(sluit);
  sluitRef.current = sluit;
  useLayoutEffect(() => {
    const r = el.current!.getBoundingClientRect();
    setPlek(kaartPlek(x, y, r.width, r.height, { breedte: window.innerWidth, hoogte: window.innerHeight }));
  }, [x, y]);
  useEffect(() => {
    // De focus gaat de kaart in en keert met Escape terug naar waar ze was.
    const vorige = document.activeElement as HTMLElement | null;
    el.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    const toets = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      vorige?.focus?.({ preventScroll: true });
      sluitRef.current();
    };
    const klik = (e: Event) => {
      if (!el.current?.contains(e.target as Node)) sluitRef.current();
    };
    window.addEventListener("keydown", toets, true);
    window.addEventListener("pointerdown", klik, true);
    return () => {
      window.removeEventListener("keydown", toets, true);
      window.removeEventListener("pointerdown", klik, true);
    };
  }, []);
  const a = v.afspraak;
  const titel = a.titel || t("agenda.noTitle");
  const laatsteDag = a.heleDag ? plusDagen(v.eind, -1) : v.eind;
  const dagen = zelfdeDag(v.begin, laatsteDag) || laatsteDag < v.begin ? formatDatum(v.begin, { dateStyle: "full" }) : `${formatDatum(v.begin, { dateStyle: "medium" })} – ${formatDatum(laatsteDag, { dateStyle: "medium" })}`;
  const notitie = a.notitie ? eersteRegels(a.notitie) : "";
  return (
    <div ref={el} className="agenda-kaart" role="dialog" aria-label={titel} style={plek ? { left: plek.links, top: plek.boven } : { visibility: "hidden" }}>
      <strong className="agenda-kaart-titel">{titel}</strong>
      <span className="agenda-kaart-tijd">
        {dagen} · {tijdBereik(v, t)}
      </span>
      {a.locatie && <span className="agenda-kaart-locatie">{a.locatie}</span>}
      {a.locatie && <Weblinks tekst={a.locatie} />}
      {notitie && <p className="agenda-kaart-notitie">{notitie}</p>}
      {notitie && <Weblinks tekst={notitie} />}
      {a.alleenLezen ? (
        <div className="agenda-kaart-knoppen">
          <button type="button" className="email-knop" onClick={bewerk}>
            {t("agenda.open")}
          </button>
          <small className="email-hint">{t("agenda.subscription.readOnly")}</small>
        </div>
      ) : (
        <div className="agenda-kaart-knoppen">
          <button type="button" className="email-knop is-primair" onClick={bewerk}>
            <Pencil size={14} /> {t("common:edit")}
          </button>
          <button type="button" className="email-knop is-gevaar" onClick={verwijder}>
            <Trash2 size={14} /> {t("common:delete")}
          </button>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ minimaand

function MiniMaand({ datum, kies, periode: p, afspraken }: { datum: Date; kies: (d: Date) => void; periode: { van: Date; tot: Date }; afspraken: Afspraak[] }) {
  const { t } = useTranslation("email");
  const [maand, setMaand] = useState(() => new Date(datum.getFullYear(), datum.getMonth(), 1));
  useEffect(() => setMaand(new Date(datum.getFullYear(), datum.getMonth(), 1)), [datum.getFullYear(), datum.getMonth()]);
  const van = beginVanWeek(maand);
  const dagen = Array.from({ length: 42 }, (_, i) => plusDagen(van, i));
  const bezet = useMemo(() => new Set(voorkomens(afspraken, van, plusDagen(van, 42)).flatMap((v) => {
    const uit: string[] = [];
    for (let d = beginVanDag(v.begin); d < v.eind; d = plusDagen(d, 1)) uit.push(datumTekst(d));
    return uit;
  })), [afspraken, van.getTime()]);
  const vandaag = new Date();
  const dagnamen = dagen.slice(0, 7).map((d) => formatDatum(d, { weekday: "narrow" }));
  return (
    <div className="agenda-mini">
      <div className="agenda-mini-kop">
        <button type="button" className="email-iconknop" aria-label={t("agenda.previous")} onClick={() => setMaand(new Date(maand.getFullYear(), maand.getMonth() - 1, 1))}>
          <ChevronLeft size={14} />
        </button>
        <strong>{formatDatum(maand, { month: "long", year: "numeric" })}</strong>
        <button type="button" className="email-iconknop" aria-label={t("agenda.next")} onClick={() => setMaand(new Date(maand.getFullYear(), maand.getMonth() + 1, 1))}>
          <ChevronRight size={14} />
        </button>
      </div>
      <div className="agenda-mini-raster" role="grid" aria-label={formatDatum(maand, { month: "long", year: "numeric" })}>
        <span className="agenda-mini-week" aria-hidden="true" />
        {dagnamen.map((n, i) => (
          <span key={i} className="agenda-mini-dagnaam" aria-hidden="true">
            {n}
          </span>
        ))}
        {dagen.map((d, i) => (
          <MiniDag key={i} d={d} i={i} maand={maand} p={p} vandaag={vandaag} bezet={bezet.has(datumTekst(d))} kies={kies} />
        ))}
      </div>
    </div>
  );
}

function MiniDag({ d, i, maand, p, vandaag, bezet, kies }: { d: Date; i: number; maand: Date; p: { van: Date; tot: Date }; vandaag: Date; bezet: boolean; kies: (d: Date) => void }) {
  return (
    <>
      {i % 7 === 0 && <span className="agenda-mini-week">{isoWeek(d)}</span>}
      <button
        type="button"
        className={[
          "agenda-mini-dag",
          d.getMonth() !== maand.getMonth() ? "is-buiten" : "",
          zelfdeDag(d, vandaag) ? "is-vandaag" : "",
          d >= p.van && d < p.tot ? "in-periode" : "",
          bezet ? "is-bezet" : "",
        ].join(" ")}
        aria-label={formatDatum(d, { dateStyle: "full" })}
        onClick={() => kies(d)}
      >
        {d.getDate()}
      </button>
    </>
  );
}

// ------------------------------------------------------------------ tijdraster

interface RasterProps {
  dagen: Date[];
  keren: Voorkomen[];
  gekozen: { id: string; sleutel: string } | null;
  kies: (v: Voorkomen | null) => void;
  open: (v: Voorkomen) => void;
  /** Toont de snelle kaart bij een enkele klik, op de plek van de aanwijzer. */
  toon: (v: Voorkomen, x: number, y: number) => void;
  /** Vinkt een taak af of zet haar weer open. */
  vinkAf: (taak: Afspraak, klaar: boolean) => void;
  naarDag: (d: Date) => void;
}

/** Het vinkje van een taak in het raster; een klik rondt af zonder de taak te openen. */
function Taakvinkje({ v, vinkAf }: { v: Voorkomen; vinkAf: RasterProps["vinkAf"] }) {
  const { t } = useTranslation("email");
  if (!v.afspraak.taak) return null;
  return (
    <span
      role="checkbox"
      aria-checked={!!v.afspraak.afgerond}
      aria-label={t("agenda.task.done")}
      className="agenda-taakvinkje"
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        vinkAf(v.afspraak, !v.afspraak.afgerond);
      }}
    />
  );
}

/** Klik op een knop: de plek van de aanwijzer, of bij het toetsenbord de onderkant van de knop. */
function klikPlek(e: React.MouseEvent): [number, number] {
  if (e.detail) return [e.clientX, e.clientY];
  const r = e.currentTarget.getBoundingClientRect();
  return [r.left, r.bottom];
}

const isGekozen = (v: Voorkomen, g: RasterProps["gekozen"]) => !!g && g.id === v.afspraak.id && g.sleutel === v.sleutel;
// Een taak staat altijd in de baan voor hele dagen, ook met een tijd.
const isBalk = (v: Voorkomen) => !!v.afspraak.taak || v.afspraak.heleDag || v.eind.getTime() - v.begin.getTime() >= 86_400_000;

function tijdBereik(v: Voorkomen, t: (k: string) => string) {
  if (v.afspraak.heleDag) return t("agenda.allDay");
  if (v.afspraak.taak) return formatTijd(v.begin);
  return `${formatTijd(v.begin)}–${formatTijd(v.eind)}`;
}

function TijdRaster({ dagen, keren, gekozen, kies, open, toon, vinkAf, naarDag, nieuw, verplaats }: RasterProps & { nieuw: (b: Bereik) => void; verplaats: (v: Voorkomen, begin: Date, eind: Date, heleDag?: boolean) => void }) {
  const { t } = useTranslation("email");
  const kleur = useKleur();
  const romp = useRef<HTMLDivElement>(null);
  const kolommen = useRef<HTMLDivElement>(null);
  const nuInZone = useContext(Agendaklok);
  const [nu, setNu] = useState(nuInZone);
  const [slepen, setSlepen] = useState<{ dag: number; van: number; tot: number } | null>(null);
  const [voorbeeld, setVoorbeeld] = useState<{ v: Voorkomen; begin: Date; eind: Date; heleDag?: boolean } | null>(null);

  useEffect(() => {
    setNu(nuInZone());
    const klok = setInterval(() => setNu(nuInZone()), 60_000);
    return () => clearInterval(klok);
  }, [nuInZone]);
  // Begin rond de werkdag (of net voor nu), niet om middernacht.
  useEffect(() => {
    const el = romp.current;
    if (!el) return;
    const vandaag = dagen.some((d) => zelfdeDag(d, nuInZone()));
    const uur = vandaag ? Math.max(0, nuInZone().getHours() - 2) : 7.5;
    el.scrollTop = uur * UUR;
    // Alleen bij een andere periode.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dagen[0].getTime(), dagen.length]);

  const balken = keren.filter(isBalk);
  const perDag = dagen.map((d) => {
    const eind = plusDagen(d, 1);
    const daarvan = keren
      .filter((v) => !isBalk(v) && v.eind > d && v.begin < eind)
      .map((v) => ({ ...v, begin: v.begin < d ? d : v.begin, eind: v.eind > eind ? eind : v.eind, origineel: v }));
    return plaatsNaastElkaar(daarvan);
  });

  // Balken over meerdere dagen in banen boven het raster.
  const banen: { v: Voorkomen; start: number; eind: number; baan: number }[] = [];
  for (const v of balken) {
    const start = Math.max(0, dagen.findIndex((d) => plusDagen(d, 1) > v.begin));
    let eind = dagen.findIndex((d) => d >= v.eind);
    if (eind < 0) eind = dagen.length;
    let baan = 0;
    while (banen.some((b) => b.baan === baan && b.start < eind && start < b.eind)) baan++;
    banen.push({ v, start, eind: Math.max(start + 1, eind), baan });
  }
  const aantalBanen = Math.max(1, ...banen.map((b) => b.baan + 1));

  function tijdOp(dagIndex: number, clientY: number) {
    const el = romp.current!;
    const y = clientY - el.getBoundingClientRect().top + el.scrollTop;
    const minuten = Math.max(0, Math.min(24 * 60, Math.round((y / UUR) * 4) * 15));
    const d = dagen[dagIndex];
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, minuten);
  }
  function dagOp(clientX: number) {
    const el = kolommen.current!;
    const r = el.getBoundingClientRect();
    const rtl = getComputedStyle(el).direction === "rtl";
    const x = rtl ? r.right - clientX : clientX - r.left;
    return Math.max(0, Math.min(dagen.length - 1, Math.floor((x / r.width) * dagen.length)));
  }

  function begin(e: React.PointerEvent, dagIndex: number) {
    if (e.button !== 0 || (e.target as HTMLElement).closest(".agenda-item")) return;
    const start = tijdOp(dagIndex, e.clientY);
    const doel = e.currentTarget as HTMLElement;
    doel.setPointerCapture(e.pointerId);
    let bewogen = false;
    const beweeg = (ev: PointerEvent) => {
      const nu = tijdOp(dagIndex, ev.clientY);
      if (Math.abs(nu.getTime() - start.getTime()) >= KWARTIER) bewogen = true;
      if (bewogen) setSlepen({ dag: dagIndex, van: Math.min(start.getTime(), nu.getTime()), tot: Math.max(start.getTime(), nu.getTime()) });
    };
    const los = (ev: PointerEvent) => {
      doel.removeEventListener("pointermove", beweeg);
      doel.removeEventListener("pointerup", los);
      setSlepen(null);
      if (!bewogen) {
        kies(null);
        return;
      }
      const eind = tijdOp(dagIndex, ev.clientY);
      const [a, b] = [start, eind].sort((x, y) => x.getTime() - y.getTime());
      nieuw({ begin: a, eind: b.getTime() - a.getTime() < KWARTIER ? new Date(a.getTime() + KWARTIER) : b, heleDag: false });
    };
    doel.addEventListener("pointermove", beweeg);
    doel.addEventListener("pointerup", los);
  }

  function pak(e: React.PointerEvent, v: Voorkomen, soort: "verplaats" | "rek" | "rekBoven") {
    if (e.button !== 0) return;
    e.stopPropagation();
    kies(v);
    const doel = e.currentTarget as HTMLElement;
    doel.setPointerCapture(e.pointerId);
    const startY = e.clientY;
    const startDag = dagOp(e.clientX);
    let bewogen = false;
    let uitkomst: { begin: Date; eind: Date; heleDag?: boolean } | null = null;
    const beweeg = (ev: PointerEvent) => {
      // Een afspraak uit een abonnement blijft staan (#102).
      if (v.afspraak.alleenLezen) return;
      // Boven het raster: de afspraak wordt een hele dag op die dag (#96).
      if (soort === "verplaats" && !v.afspraak.heleDag && ev.clientY < romp.current!.getBoundingClientRect().top) {
        bewogen = true;
        uitkomst = { ...heleDagOp(dagen[dagOp(ev.clientX)]), heleDag: true };
        setVoorbeeld({ v, ...uitkomst });
        return;
      }
      const kwartieren = Math.round((ev.clientY - startY) / (UUR / 4));
      const opgeschoven = soort === "verplaats" ? dagOp(ev.clientX) - startDag : 0;
      if (!kwartieren && !opgeschoven) return;
      bewogen = true;
      const verschil = kwartieren * KWARTIER;
      if (soort === "verplaats") {
        const begin = plusDagen(new Date(v.begin.getTime() + verschil), opgeschoven);
        uitkomst = { begin, eind: new Date(begin.getTime() + (v.eind.getTime() - v.begin.getTime())) };
      } else if (soort === "rekBoven") {
        uitkomst = { begin: new Date(Math.min(v.eind.getTime() - KWARTIER, v.begin.getTime() + verschil)), eind: v.eind };
      } else {
        uitkomst = { begin: v.begin, eind: new Date(Math.max(v.begin.getTime() + KWARTIER, v.eind.getTime() + verschil)) };
      }
      setVoorbeeld({ v, ...uitkomst });
    };
    const los = (ev: PointerEvent) => {
      doel.removeEventListener("pointermove", beweeg);
      doel.removeEventListener("pointerup", los);
      setVoorbeeld(null);
      if (bewogen && uitkomst) verplaats(v, uitkomst.begin, uitkomst.eind, uitkomst.heleDag ?? v.afspraak.heleDag);
      else if (!bewogen && soort === "verplaats") toon(v, ev.clientX, ev.clientY);
    };
    doel.addEventListener("pointermove", beweeg);
    doel.addEventListener("pointerup", los);
  }

  // Na het verslepen van een balk volgt nog een klik; die toont dan geen kaart.
  const balkVersleept = useRef(false);
  /** Een hele dag naar beneden slepen: op het raster wordt het een afspraak van een uur (#96). */
  function pakBalk(e: React.PointerEvent, v: Voorkomen) {
    balkVersleept.current = false;
    if (e.button !== 0 || !v.afspraak.heleDag || v.afspraak.alleenLezen) return;
    const doel = e.currentTarget as HTMLElement;
    doel.setPointerCapture(e.pointerId);
    let uitkomst: { begin: Date; eind: Date } | null = null;
    const beweeg = (ev: PointerEvent) => {
      uitkomst = ev.clientY > romp.current!.getBoundingClientRect().top ? uurOpRaster(tijdOp(dagOp(ev.clientX), ev.clientY)) : null;
      setVoorbeeld(uitkomst ? { v, ...uitkomst } : null);
    };
    const los = () => {
      doel.removeEventListener("pointermove", beweeg);
      doel.removeEventListener("pointerup", los);
      setVoorbeeld(null);
      balkVersleept.current = !!uitkomst;
      if (uitkomst) verplaats(v, uitkomst.begin, uitkomst.eind, false);
    };
    doel.addEventListener("pointermove", beweeg);
    doel.addEventListener("pointerup", los);
  }

  const vandaag = nu;
  const nuMinuten = nu.getHours() * 60 + nu.getMinutes();
  const kolomStijl = { gridTemplateColumns: `repeat(${dagen.length}, minmax(0, 1fr))` };

  return (
    <div className="agenda-tijd">
      <div className="agenda-dagkoppen">
        <span className="agenda-goot" />
        <div className="agenda-kolommen" style={kolomStijl}>
          {dagen.map((d, i) => (
            <button key={i} type="button" className={`agenda-dagkop ${zelfdeDag(d, vandaag) ? "is-vandaag" : ""}`} onClick={() => naarDag(d)} title={formatDatum(d, { dateStyle: "full" })}>
              <small>{formatDatum(d, { weekday: "short" })}</small>
              <strong>{d.getDate()}</strong>
            </button>
          ))}
        </div>
      </div>
      <div className="agenda-heledag">
        <span className="agenda-goot">{t("agenda.allDay")}</span>
        <div
          className="agenda-kolommen agenda-balken"
          style={{ ...kolomStijl, gridTemplateRows: `repeat(${aantalBanen}, 22px)` }}
          onDoubleClick={(e) => {
            if ((e.target as HTMLElement).closest(".agenda-item")) return;
            const d = dagen[dagOp(e.clientX)];
            nieuw({ begin: d, eind: plusDagen(d, 1), heleDag: true });
          }}
        >
          {banen.map(({ v, start, eind, baan }) => (
            <button
              key={`${v.afspraak.id}|${v.sleutel}`}
              type="button"
              className={`agenda-item agenda-balk ${kenmerk(v, kleur(v))} ${isGekozen(v, gekozen) ? "is-gekozen" : ""}`}
              style={{ gridColumn: `${start + 1} / ${eind + 1}`, gridRow: baan + 1, ...kleurStijl(kleur(v)) }}
              onPointerDown={(e) => pakBalk(e, v)}
              onClick={(e) => {
                kies(v);
                if (!balkVersleept.current) toon(v, ...klikPlek(e));
              }}
              onDoubleClick={() => open(v)}
              title={`${v.afspraak.titel || t("agenda.noTitle")} · ${tijdBereik(v, t)}`}
            >
              <Taakvinkje v={v} vinkAf={vinkAf} />
              {v.afspraak.titel || t("agenda.noTitle")}
            </button>
          ))}
          {voorbeeld?.heleDag && <span className="agenda-balkvoorbeeld" style={{ gridColumn: dagen.findIndex((d) => zelfdeDag(d, voorbeeld.begin)) + 1, gridRow: 1 }} aria-hidden="true" />}
        </div>
      </div>
      <div className="agenda-romp" ref={romp}>
        <div className="agenda-uren" style={{ height: 24 * UUR }}>
          {Array.from({ length: 24 }, (_, u) => (
            <span key={u} style={{ top: u * UUR }}>
              {u ? formatTijd(new Date(2000, 0, 1, u)) : ""}
            </span>
          ))}
        </div>
        <div className="agenda-kolommen agenda-dagen" ref={kolommen} style={{ ...kolomStijl, height: 24 * UUR }}>
          {dagen.map((d, i) => {
            const weekend = d.getDay() === 0 || d.getDay() === 6;
            return (
              <div
                key={i}
                className={`agenda-dag ${weekend ? "is-weekend" : ""}`}
                style={{ ["--uur" as string]: `${UUR}px` }}
                onPointerDown={(e) => begin(e, i)}
                onDoubleClick={(e) => {
                  if ((e.target as HTMLElement).closest(".agenda-item")) return;
                  const b = tijdOp(i, e.clientY);
                  const halfuur = new Date(Math.floor(b.getTime() / (30 * 60_000)) * 30 * 60_000);
                  nieuw({ begin: halfuur, eind: new Date(halfuur.getTime() + 60 * 60_000), heleDag: false });
                }}
              >
                <span className="agenda-werkuren" style={{ top: 8 * UUR, height: 10 * UUR }} aria-hidden="true" />
                {perDag[i].map(({ voorkomen: deel, kolom, kolommen: n }) => {
                  const v = (deel as Voorkomen & { origineel: Voorkomen }).origineel;
                  const boven = ((deel.begin.getTime() - d.getTime()) / 3_600_000) * UUR;
                  const hoogte = Math.max(UUR / 4, ((deel.eind.getTime() - deel.begin.getTime()) / 3_600_000) * UUR - 2);
                  const kort = hoogte < UUR * 0.75;
                  return (
                    <div
                      key={`${v.afspraak.id}|${v.sleutel}`}
                      role="button"
                      tabIndex={0}
                      className={`agenda-item agenda-blok ${kenmerk(v, kleur(v))} ${isGekozen(v, gekozen) ? "is-gekozen" : ""} ${v.afspraak.herhaling ? "is-reeks" : ""} ${kort ? "is-kort" : ""} ${voorbeeld?.v === v ? "is-gesleept" : ""}`}
                      style={{ top: boven, height: hoogte, insetInlineStart: `calc(${(kolom / n) * 100}% + 2px)`, width: `calc(${100 / n}% - 4px)`, ...kleurStijl(kleur(v)) }}
                      onPointerDown={(e) => pak(e, v, "verplaats")}
                      onDoubleClick={() => open(v)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          e.stopPropagation();
                          open(v);
                        }
                      }}
                      onFocus={() => kies(v)}
                      title={`${v.afspraak.titel || t("agenda.noTitle")} · ${tijdBereik(v, t)}${v.afspraak.locatie ? ` · ${v.afspraak.locatie}` : ""}`}
                    >
                      <strong>{v.afspraak.titel || t("agenda.noTitle")}</strong>
                      {!kort && <small>{tijdBereik(v, t)}</small>}
                      {!kort && v.afspraak.locatie && <small>{v.afspraak.locatie}</small>}
                      <span className="agenda-rek is-boven" onPointerDown={(e) => pak(e, v, "rekBoven")} aria-hidden="true" />
                      <span className="agenda-rek" onPointerDown={(e) => pak(e, v, "rek")} aria-hidden="true" />
                    </div>
                  );
                })}
                {voorbeeld && !voorbeeld.heleDag && zelfdeDag(voorbeeld.begin, d) && (
                  <div
                    className="agenda-voorbeeld"
                    style={{ top: ((voorbeeld.begin.getTime() - d.getTime()) / 3_600_000) * UUR, height: Math.max(UUR / 4, ((voorbeeld.eind.getTime() - voorbeeld.begin.getTime()) / 3_600_000) * UUR) }}
                  >
                    {formatTijd(voorbeeld.begin)}–{formatTijd(voorbeeld.eind)}
                  </div>
                )}
                {slepen && slepen.dag === i && (
                  <div className="agenda-voorbeeld" style={{ top: ((slepen.van - d.getTime()) / 3_600_000) * UUR, height: ((slepen.tot - slepen.van) / 3_600_000) * UUR }}>
                    {formatTijd(slepen.van)}–{formatTijd(slepen.tot)}
                  </div>
                )}
                {zelfdeDag(d, nu) && <span className="agenda-nu" style={{ top: (nuMinuten / 60) * UUR }} aria-hidden="true" />}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ maandraster

const PER_DAG = 3;

function MaandRaster({
  maand,
  dagen,
  keren,
  gekozen,
  kies,
  open,
  toon,
  vinkAf,
  naarDag,
  nieuw,
  verplaats,
}: RasterProps & { maand: number; nieuw: (d: Date) => void; verplaats: (v: Voorkomen, begin: Date, eind: Date, heleDag?: boolean) => void }) {
  const gesleept = useRef<{ v: Voorkomen; dag: Date } | null>(null);
  const [doeldag, setDoeldag] = useState<string | null>(null);
  const { t } = useTranslation("email");
  const kleur = useKleur();
  const vandaag = useContext(Agendaklok)();
  const dagnamen = dagen.slice(0, 7).map((d) => formatDatum(d, { weekday: "short" }));
  // De dag waarvan alle afspraken zijn uitgeklapt ("2026-12-03"), of null.
  const [uitgeklapt, setUitgeklapt] = useState<string | null>(null);
  useEffect(() => {
    if (!uitgeklapt) return;
    const sluit = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !(e.target as HTMLElement).closest(".agenda-maand-dag.is-uitgeklapt")) setUitgeklapt(null);
    };
    window.addEventListener("keydown", sluit);
    window.addEventListener("pointerdown", sluit);
    return () => {
      window.removeEventListener("keydown", sluit);
      window.removeEventListener("pointerdown", sluit);
    };
  }, [uitgeklapt]);
  return (
    <div className="agenda-maand">
      <div className="agenda-maand-koppen">
        <span />
        {dagnamen.map((n, i) => (
          <span key={i}>{n}</span>
        ))}
      </div>
      <div className="agenda-maand-raster">
        {Array.from({ length: 6 }, (_, w) => (
          <div key={w} className="agenda-maand-week">
            <span className="agenda-maand-weeknr" title={t("agenda.weekNumber", { week: isoWeek(dagen[w * 7]) })}>
              {isoWeek(dagen[w * 7])}
            </span>
            {dagen.slice(w * 7, w * 7 + 7).map((d) => {
              const eind = plusDagen(d, 1);
              // Balken over meer dagen eerst, zodat ze van dag tot dag op dezelfde regel blijven.
              const daarvan = keren
                .filter((v) => v.eind > d && v.begin < eind)
                .sort((a, b) => Number(isBalk(b)) - Number(isBalk(a)) || a.begin.getTime() - b.begin.getTime() || a.afspraak.id.localeCompare(b.afspraak.id));
              const open_ = uitgeklapt === datumTekst(d);
              const meer = open_ ? 0 : daarvan.length - PER_DAG;
              return (
                <div
                  key={datumTekst(d)}
                  className={`agenda-maand-dag ${d.getMonth() !== maand ? "is-buiten" : ""} ${zelfdeDag(d, vandaag) ? "is-vandaag" : ""} ${open_ ? "is-uitgeklapt" : ""}`}
                  onDoubleClick={(e) => {
                    if (!(e.target as HTMLElement).closest(".agenda-item, .agenda-maand-nummer, .agenda-meer")) nieuw(d);
                  }}
                  data-doel={doeldag === datumTekst(d) || undefined}
                  onDragOver={(e) => {
                    if (!gesleept.current) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    if (doeldag !== datumTekst(d)) setDoeldag(datumTekst(d));
                  }}
                  onDrop={(e) => {
                    const bron = gesleept.current;
                    gesleept.current = null;
                    setDoeldag(null);
                    if (!bron) return;
                    e.preventDefault();
                    // Verschuift met het aantal dagen tussen de dag waar de afspraak werd opgepakt en deze dag.
                    const dagen_ = Math.round((beginVanDag(d).getTime() - beginVanDag(bron.dag).getTime()) / 86_400_000);
                    if (dagen_) verplaats(bron.v, plusDagen(bron.v.begin, dagen_), plusDagen(bron.v.eind, dagen_));
                  }}
                >
                  <button type="button" className="agenda-maand-nummer" onClick={() => naarDag(d)} aria-label={formatDatum(d, { dateStyle: "full" })}>
                    {d.getDate() === 1 ? formatDatum(d, { day: "numeric", month: "short" }) : d.getDate()}
                  </button>
                  {(open_ ? daarvan : daarvan.slice(0, meer > 0 ? PER_DAG - 1 : PER_DAG)).map((v) => (
                    <button
                      key={`${v.afspraak.id}|${v.sleutel}`}
                      type="button"
                      className={`agenda-item agenda-maand-item ${kenmerk(v, kleur(v))} ${isBalk(v) ? "is-balk" : ""} ${isBalk(v) && v.begin < d && d.getDay() !== 1 ? "is-vervolg" : ""} ${isBalk(v) && v.eind > eind ? "loopt-door" : ""} ${isGekozen(v, gekozen) ? "is-gekozen" : ""}`}
                      style={kleurStijl(kleur(v))}
                      onClick={(e) => {
                        kies(v);
                        toon(v, ...klikPlek(e));
                      }}
                      onDoubleClick={() => open(v)}
                      draggable={!v.afspraak.alleenLezen}
                      onDragStart={(e) => {
                        gesleept.current = { v, dag: d };
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", v.afspraak.titel);
                        kies(v);
                      }}
                      onDragEnd={() => {
                        gesleept.current = null;
                        setDoeldag(null);
                      }}
                      title={`${v.afspraak.titel || t("agenda.noTitle")} · ${tijdBereik(v, t)}`}
                    >
                      <Taakvinkje v={v} vinkAf={vinkAf} />
                      {!isBalk(v) && <small>{formatTijd(v.begin)}</small>}
                      <span>{v.afspraak.titel || t("agenda.noTitle")}</span>
                    </button>
                  ))}
                  {meer > 0 && (
                    <button type="button" className="agenda-meer" aria-expanded={false} onClick={() => setUitgeklapt(datumTekst(d))}>
                      {t("agenda.more", { count: meer + 1 })}
                    </button>
                  )}
                  {open_ && (
                    <button type="button" className="agenda-meer" aria-expanded onClick={() => setUitgeklapt(null)}>
                      {t("common:close")}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

