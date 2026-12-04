import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { agendaHost, type HostAgenda, type HostBron } from "./hostagenda";
import type { Afspraak } from "./model";

function hostWijzigt(bijWerkplek: () => void) {
  window.addEventListener("openaec-host-ready", bijWerkplek);
  return () => window.removeEventListener("openaec-host-ready", bijWerkplek);
}
function leesHost() { return (window as Window & { openaecHost?: unknown }).openaecHost; }

const geenBronnen: HostBron[] = [];
type BronInhoud = Record<string, { afspraken: Afspraak[]; fout?: boolean }>;
const geenInhoud: BronInhoud = {};
type Keuze = { verborgen?: boolean; kleur?: string };
type Keuzen = Record<string, Keuze>;
export function useHostAgenda(van: string, tot: string, bezet: string) {
  const hostObject = useSyncExternalStore(hostWijzigt, leesHost);
  const host = useMemo(() => agendaHost(bezet), [hostObject, bezet]);
  const [ontdekt, setOntdekt] = useState<{ host?: HostAgenda; bronnen: HostBron[] }>({ bronnen: geenBronnen });
  const bronnen = ontdekt.host === host ? ontdekt.bronnen : geenBronnen;
  const [versie, zetVersie] = useState(0);
  const [ontdekFout, setOntdekFout] = useState(false);
  const scope = host?.preferenceScope;
  const [voorkeur, zetVoorkeur] = useState<{ scope?: string; keuzes: Keuzen }>({ keuzes: {} });
  const keuzes = useMemo(() => voorkeur.scope === scope ? voorkeur.keuzes : {}, [voorkeur, scope]);
  const [geladen, zetGeladen] = useState<{ host?: HostAgenda; inhoud: BronInhoud }>({ inhoud: geenInhoud });
  const inhoud = geladen.host === host ? geladen.inhoud : geenInhoud;
  useEffect(() => {
    const controller = new AbortController();
    setOntdekt({ host, bronnen: geenBronnen }); setOntdekFout(false);
    let opgeslagen: Keuzen = {};
    if (scope) {
      try { opgeslagen = JSON.parse(localStorage.getItem("openaec-hostagenda:" + scope) ?? "{}") ?? {}; } catch { /* Opslag is optioneel. */ }
    }
    zetVoorkeur({ scope, keuzes: opgeslagen });
    host?.sources(controller.signal).then(result => {
      if (!controller.signal.aborted) setOntdekt({ host, bronnen: result });
    }).catch(() => { if (!controller.signal.aborted) setOntdekFout(true); });
    return () => controller.abort();
  }, [host, scope]);
  const kalenders = useMemo(() => bronnen.map(bron => ({ ...bron, id: "host:" + bron.id,
    kleur: keuzes[bron.id]?.kleur ?? bron.kleur, verborgen: keuzes[bron.id]?.verborgen ?? bron.id.startsWith("mail:") })), [bronnen, keuzes]);
  const selectie = JSON.stringify(bronnen.filter((_, n) => !kalenders[n].verborgen).map(b => b.id));
  useEffect(() => {
    const controller = new AbortController();
    zetGeladen({ host, inhoud: geenInhoud });
    const ids = new Set<string>(JSON.parse(selectie));
    if (host) for (const bron of bronnen) if (ids.has(bron.id)) {
      const klaar = (afspraken: Afspraak[], fout = false) => {
        if (!controller.signal.aborted) zetGeladen(vorig => ({ host, inhoud: { ...vorig.inhoud, [bron.id]: { afspraken, fout } } }));
      };
      host.events(bron, van, tot, controller.signal).then(a => klaar(a), () => klaar([], true));
    }
    return () => controller.abort();
  }, [host, bronnen, selectie, van, tot, versie]);
  function wijzig(ids: string[], aanpassing: Keuze) {
    zetVoorkeur(vorig => {
      const volgende = { ...(vorig.scope === scope ? vorig.keuzes : {}) };
      for (const id of ids) volgende[id] = { ...volgende[id], ...aanpassing };
      if (scope) try { localStorage.setItem("openaec-hostagenda:" + scope, JSON.stringify(volgende)); } catch { /* Alleen deze sessie. */ }
      return { scope, keuzes: volgende };
    });
  }
  const afspraken = useMemo(() => Object.values(inhoud).flatMap(r => r.afspraken), [inhoud]);
  return { host, bronnen, kalenders, inhoud, ontdekFout, wijzig, ververs: () => zetVersie(v => v + 1), afspraken };
}
