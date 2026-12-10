/**
 * Iedere deelnemer aan een samenwerksessie een eigen kleur.
 *
 * De engines leiden de kleur af uit de willekeurige client-id en kennen acht kleuren, dus al bij drie deelnemers krijgen
 * er regelmatig twee dezelfde. Dat wordt hier rechtgezet waar de kleuren getoond worden: een deelnemer houdt de kleur
 * die hij meestuurt, tenzij een ander die al heeft; dan krijgt hij de eerste vrije. Wie een kleur heeft, houdt die zolang
 * hij er is, ook als er mensen bij komen. Bij een botsing kunnen twee schermen een andere kleur kiezen; op één scherm
 * zijn ze altijd verschillend.
 */

/** De acht kleuren van de engines, aangevuld met acht andere waarop witte tekst leesbaar is. */
export const SAMEN_KLEUREN = [
  "#0B57D0", "#B3261E", "#146C2E", "#6B4EFF", "#8E24AA", "#00639B", "#8E4E00", "#7D5260",
  "#AD1457", "#00696D", "#5B5F00", "#3949AB", "#BF360C", "#33691E", "#4A148C", "#37474F",
] as const;

/** Deelt kleuren uit. Geeft per client-id de kleur, en onthoudt die tot de deelnemer weg is. */
export function maakKleurverdeler() {
  const uitgedeeld = new Map<number, string>();
  return (deelnemers: readonly { clientId: number; kleur: string }[]): ReadonlyMap<number, string> => {
    const aanwezig = new Set(deelnemers.map(d => d.clientId));
    for (const id of uitgedeeld.keys()) if (!aanwezig.has(id)) uitgedeeld.delete(id);
    const bezet = new Set([...uitgedeeld.values()].map(k => k.toLowerCase()));
    for (const { clientId, kleur } of [...deelnemers].sort((a, b) => a.clientId - b.clientId)) {
      if (uitgedeeld.has(clientId)) continue;
      const vrij = bezet.has(kleur.toLowerCase())
        ? SAMEN_KLEUREN.find(k => !bezet.has(k.toLowerCase())) ?? kleur
        : kleur;
      uitgedeeld.set(clientId, vrij);
      bezet.add(vrij.toLowerCase());
    }
    return uitgedeeld;
  };
}

type MetGebruiker = { clientId: number; user: { color: string } };
/** Word en Excel geven de stand zelf; PowerPoint zet hem onder `state`. */
type Deelnemer = MetGebruiker | { state: MetGebruiker };
type Luister = "onPeers" | "onAwareness" | "onPresence";
type Aanwezigheid<L extends Luister, P extends Deelnemer, C extends unknown[]> = {
  readonly peers: readonly P[];
  setCursor(...argumenten: C): void;
} & Record<L, (luisteraar: (peers: readonly P[]) => void) => () => void>;

const standVan = (deelnemer: Deelnemer): MetGebruiker => "state" in deelnemer ? deelnemer.state : deelnemer;

function metKleur<P extends Deelnemer>(deelnemer: P, kleur: string): P {
  const stand = standVan(deelnemer);
  if (stand.user.color === kleur) return deelnemer;
  const nieuw = { ...stand, user: { ...stand.user, color: kleur } };
  return ("state" in deelnemer ? { ...deelnemer, state: nieuw } : nieuw) as P;
}

/** Dezelfde aanwezigheid als de provider geeft, maar met voor iedere deelnemer een eigen kleur. */
export function metEigenKleuren<L extends Luister, P extends Deelnemer, C extends unknown[]>(
  bron: Aanwezigheid<L, P, C>,
  luister: L,
): Aanwezigheid<L, P, C> {
  const verdeel = maakKleurverdeler();
  // Dezelfde lijst geeft dezelfde uitkomst: een editor die op verwijzing vergelijkt, tekent dan niet onnodig opnieuw.
  let vorige: { van: readonly P[]; naar: readonly P[] } | null = null;
  const kleur = (peers: readonly P[]): readonly P[] => {
    if (vorige?.van === peers) return vorige.naar;
    const kleuren = verdeel(peers.map(p => ({ clientId: standVan(p).clientId, kleur: standVan(p).user.color })));
    const naar = peers.map(p => metKleur(p, kleuren.get(standVan(p).clientId) ?? standVan(p).user.color));
    vorige = { van: peers, naar };
    return naar;
  };
  return {
    get peers() { return kleur(bron.peers); },
    setCursor: (...argumenten: C) => bron.setCursor(...argumenten),
    [luister]: (luisteraar: (peers: readonly P[]) => void) => bron[luister](peers => luisteraar(kleur(peers))),
  } as Aanwezigheid<L, P, C>;
}
