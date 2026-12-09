import { schrijfIcs } from "./ics";
import { tekstNaarWeergave, tekstUitWeergave } from "./agendazone";
import { begintijdTekst, datumTekst, leesTijd, plusDagen, type Afspraak, type Herhaling } from "./model";

export interface HostBron {
  id: string;
  naam: string;
  kleur: string;
}

export interface HostAgenda {
  /** Door de host gekozen sleutel voor de zichtbaarheid en kleuren van deze gebruiker in deze omgeving. */
  preferenceScope?: string;
  sources(signal: AbortSignal): Promise<HostBron[]>;
  events(bron: HostBron, van: string, tot: string, signal: AbortSignal): Promise<Afspraak[]>;
  openRecord?(doctype: string, id: string): void;
  createTask?(taak: Afspraak): Promise<void>;
  create?: { targets: ("erpnext" | "mail")[]; save(target: "erpnext" | "mail", afspraak: Afspraak, iedereen: boolean): Promise<{ partial: number }> };
}

export interface YappAgendaOpties {
  transport(pad: string, init: RequestInit): Promise<Response>;
  preferenceScope?: string;
  siteTimeZone?: string;
  ownEmail?: string;
  csrfToken?: () => string | Promise<string>;
  openRecord?(doctype: string, id: string): void;
}

type Velden = Record<string, unknown>;
// Standaard ERPNext/Frappe-doctypes. Elk verzoek wordt met de bestaande hostsessie uitgevoerd.
const soorten = [
  { type: "Event", id: "events", titel: "subject", begin: "starts_on", eind: "ends_on", kleur: "#3071ac" },
  { type: "Event", id: "meetings", titel: "subject", begin: "starts_on", eind: "ends_on", kleur: "#8a509f" },
  { type: "Task", id: "tasks", titel: "subject", begin: "exp_start_date", eind: "exp_end_date", kleur: "#167d66" },
  { type: "Leave Application", id: "leave", titel: "leave_type", begin: "from_date", eind: "to_date", kleur: "#b35b1b" },
  { type: "Timesheet", id: "timesheets", titel: "employee_name", begin: "start_date", eind: "end_date", kleur: "#756429" },
];

const frequenties: Record<string, Herhaling["freq"]> = { daily: "dag", weekly: "week", monthly: "maand", yearly: "jaar" };
const dagen = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const;

function erpReeks(row: Velden): Herhaling | undefined {
  const freq = frequenties[String(row.repeat_on).toLowerCase()];
  if (!Number(row.repeat_this_event) || !freq) return undefined;
  const gekozen = dagen.flatMap((dag, n) => Number(row[dag]) ? [n] : []);
  return { freq, interval: 1, ...(freq === "week" && gekozen.length ? { dagen: gekozen } : {}),
    ...(typeof row.repeat_till === "string" && row.repeat_till ? { tot: row.repeat_till } : {}) };
}

function mailReeks(waarde: unknown): Herhaling | undefined {
  const r = Array.isArray(waarde) ? waarde[0] : waarde;
  if (!r || typeof r !== "object") return undefined;
  const freq = frequenties[String(r.frequency).toLowerCase()];
  if (!freq) return undefined;
  const weekdagen = Array.isArray(r.byDay) ? r.byDay.map((v: { day?: string }) => dagen.findIndex(d => d.slice(0, 2) === v.day?.toLowerCase())).filter((v: number) => v >= 0) : [];
  return { freq, interval: Math.max(1, Number(r.interval) || 1), ...(Number(r.count) > 0 ? { aantal: Number(r.count) } : {}),
    ...(typeof r.until === "string" ? { tot: r.until.slice(0, 10) } : {}), ...(weekdagen.length ? { dagen: weekdagen } : {}) };
}

function duurInMs(duur: unknown) {
  const match = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(String(duur));
  if (!match) return 0;
  const [weken, dagen, uren, minuten, seconden] = match.slice(1).map(x => Number(x ?? 0));
  return ((((weken * 7 + dagen) * 24 + uren) * 60 + minuten) * 60 + seconden) * 1000;
}

export function yappAgenda(host: YappAgendaOpties, bezet: string): HostAgenda {
  async function vraag(methode: string, args: Record<string, string>, signal: AbortSignal) {
    const r = await host.transport("/api/method/" + methode + "?" + new URLSearchParams(args), { method: "GET", signal });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return (await r.json()).message;
  }
  async function schrijf(method: string, data: object) {
    const csrf = await host.csrfToken?.();
    const r = await host.transport("/api/method/" + method, { method: "POST",
      headers: { "Content-Type": "application/json", ...(csrf ? { "X-Frappe-CSRF-Token": csrf } : {}) },
      body: JSON.stringify(data) });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return (await r.json()).message;
  }
  const colleagues = "y_next.api.agenda.agenda_collegas";
  return {
    preferenceScope: host.preferenceScope, openRecord: host.openRecord,
    async createTask(taak) {
      const dag = taak.begin.slice(0, 10);
      const r = await schrijf("frappe.client.insert", { doc: { doctype: "Task", subject: taak.titel,
        description: taak.notitie ?? "", exp_start_date: dag || undefined, exp_end_date: dag || undefined,
        status: taak.afgerond ? "Completed" : "Open", progress: taak.afgerond ? 100 : 0 } });
      if (r?.doctype !== "Task" || !r.name) throw new Error("Unconfirmed ERPNext task");
    },
    create: {
      targets: host.ownEmail ? ["erpnext", "mail"] : ["erpnext"],
      async save(target, afspraak, iedereen) {
        if (target === "mail") {
          if (!host.ownEmail) throw new Error("Mail account unavailable");
          const ics = schrijfIcs([{ ...afspraak, organisator: host.ownEmail }]);
          const adressen = [...new Set([host.ownEmail, ...(iedereen ? afspraak.deelnemers ?? [] : [])].map(a => a.trim().toLowerCase()).filter(Boolean))];
          const r = await schrijf("y_next.api.mailserver.agenda.agenda_schrijven", { actie: "opslaan", uid: afspraak.id, ics, agendas: adressen.join(",") });
          if (r?.uid !== afspraak.id || r.actie !== "opslaan" || !Array.isArray(r.geschreven) || !Array.isArray(r.mislukt))
            throw new Error("Unconfirmed calendar write");
          const bevestigd = new Set(r.geschreven.filter((a: unknown): a is string => typeof a === "string").map((a: string) => a.toLowerCase()));
          const mislukt = new Set(r.mislukt.map((f: { agenda?: string } | null) => f?.agenda?.toLowerCase()));
          const partial = adressen.filter(a => !bevestigd.has(a) || mislukt.has(a)).length;
          if (partial === adressen.length) throw new Error("Unconfirmed calendar write");
          return { partial };
        }
        // Recurrence and invitee delivery belong to the mail server; do not silently flatten them into one Event.
        if (afspraak.herhaling || afspraak.deelnemers?.length) throw new Error("Choose the mail server for recurrence or attendees");
        const tijd = (v: string) => tekstNaarWeergave(v, afspraak.heleDag, host.siteTimeZone).replace("T", " ");
        const eind = afspraak.heleDag ? datumTekst(plusDagen(leesTijd(afspraak.eind), -1)) : afspraak.eind;
        const r = await schrijf("frappe.client.insert", { doc: { doctype: "Event", event_type: "Private", event_category: "Event",
          subject: afspraak.titel, starts_on: tijd(afspraak.begin), ends_on: tijd(eind), all_day: Number(afspraak.heleDag),
          description: afspraak.notitie, location: afspraak.locatie } });
        if (r?.doctype !== "Event" || !r.name) throw new Error("Unconfirmed ERPNext event");
        return { partial: 0 };
      },
    },
    async sources(signal) {
      const bronnen = soorten.map(s => ({ id: s.id, naam: s.id === "meetings" ? "Meeting" : s.type, kleur: s.kleur }));
      // Ontdek collega's apart: ontbrekende mailrechten laten de ERPNext-bronnen beschikbaar.
      try {
        const people = await vraag(colleagues, {}, signal);
        for (const p of people.collegas) if (p.email && p.naam)
          bronnen.push({ id: "mail:" + p.email, naam: p.naam, kleur: "#556fa0" });
      } catch (e) {
        if (signal.aborted) throw e;
        bronnen.push({ id: "colleagues-unavailable", naam: "Y-app · Mail", kleur: "#556fa0" });
      }
      return bronnen;
    },
    async events(bron, van, tot, signal) {
      const kalender = "host:" + bron.id;
      if (bron.id.startsWith("mail:")) {
        const email = bron.id.slice(5);
        const grens = (dag: string) => leesTijd(tekstUitWeergave(dag + "T00:00", false, host.siteTimeZone)).toISOString();
        const result = await vraag("y_next.api.mailserver.agenda.agenda_ophalen", { van: grens(van), tot: grens(tot), gebruikers: email }, signal);
        if (!Array.isArray(result?.afspraken) || result.mislukt?.length) throw new Error("Calendar unavailable");
        const adres = email.toLowerCase();
        const eigen = host.ownEmail?.toLowerCase() === adres;
        return result.afspraken.filter((r: Velden) =>
          typeof r.gebruiker === "string" && r.gebruiker.toLowerCase() === adres && r.id && r.start,
        ).map((r: Velden) => {
          const heleDag = Boolean(r.hele_dag);
          const tijdzone = typeof r.tijdzone === "string" ? r.tijdzone : host.siteTimeZone;
          const begin = tekstUitWeergave(String(r.start).slice(0, heleDag ? 10 : 16), heleDag, tijdzone);
          const duur = duurInMs(r.duur);
          const eind = heleDag ? datumTekst(plusDagen(leesTijd(begin), Math.max(1, Math.round(duur / 86400000))))
            : begintijdTekst(new Date(leesTijd(begin).getTime() + duur), false);
          const privaat = !eigen && r.privacy !== "public";
          return { id: kalender + ":" + String(r.id), kalender, titel: privaat ? bezet : String(r.titel || bezet),
            locatie: privaat ? undefined : String(r.locatie || ""), notitie: privaat ? undefined : String(r.omschrijving || ""),
            begin, eind, heleDag, tijdzone, herhaling: mailReeks(r.herhaling),
            uitzonderingen: Object.entries((r.uitzonderingen ?? {}) as Record<string, { weg?: boolean }>).filter(([, u]) => u.weg).map(([v]) => tekstUitWeergave(v.slice(0, heleDag ? 10 : 16), heleDag, tijdzone)),
            gewijzigd: "", alleenLezen: true };
        });
      }
      const s = soorten.find(s => s.id === bron.id);
      if (!s) throw new Error("Unknown calendar source");
      const event = s.type === "Event";
      const fields = ["name", s.titel, s.begin, s.eind, ...(event ? ["all_day", "owner", "event_type", "repeat_this_event", "repeat_on", "repeat_till", ...dagen] : [])];
      const filters = [[s.begin, "<", tot.slice(0, 10)], ...(event ? [["event_category", s.id === "meetings" ? "=" : "!=", "Meeting"]] : []),
        ...(s.type === "Leave Application" ? [["status", "=", "Approved"]] : [])];
      const or = [[s.eind, ">=", van], [s.begin, ">=", van], ...(event ? [["repeat_this_event", "=", "1"]] : [])];
      const afspraken: Afspraak[] = [];
      const gezien = new Set<string>();
      for (let start = 0; ; start += 100) {
        const rows = await vraag("frappe.client.get_list", { doctype: s.type, fields: JSON.stringify(fields),
          filters: JSON.stringify(filters), or_filters: JSON.stringify(or), order_by: "name asc",
          limit_page_length: "100", limit_start: String(start) }, signal);
        if (!Array.isArray(rows)) throw new Error("Invalid calendar response");
        for (const row of rows) {
          if (typeof row.name !== "string" || gezien.has(row.name)) throw new Error("Unstable calendar page");
          gezien.add(row.name);
          if (!row[s.begin]) continue;
          const heleDag = !event || Boolean(Number(row.all_day));
          const local = (v: string) => tekstUitWeergave(v.replace(" ", "T").slice(0, heleDag ? 10 : 16), heleDag, host.siteTimeZone);
          const begin = local(row[s.begin]);
          const last = local(row[s.eind] || row[s.begin]);
          const privaat = event && row.event_type === "Private" && (!host.ownEmail || String(row.owner).toLowerCase() !== host.ownEmail.toLowerCase());
          afspraken.push({ id: kalender + ":" + row.name, kalender, titel: privaat ? bezet : String(row[s.titel] || row.name), herhaling: event ? erpReeks(row) : undefined,
            begin, eind: heleDag ? datumTekst(plusDagen(leesTijd(last), 1)) : last, heleDag, gewijzigd: "",
            alleenLezen: true, hostRecord: privaat ? undefined : { doctype: s.type, id: row.name } });
        }
        if (rows.length < 100) return afspraken;
      }
    },
  };
}

export function agendaHost(bezet: string): HostAgenda | undefined {
  const host = (window as Window & { openaecHost?: { agenda?: HostAgenda; yapp?: YappAgendaOpties } }).openaecHost;
  return host?.agenda ?? (host?.yapp?.transport ? yappAgenda(host.yapp, bezet) : undefined);
}
