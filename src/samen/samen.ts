/**
 * Samen bewerken: als de host (de SuperCloud-werkplek) een document samen laat bewerken, opent de editor het als
 * Yrs-replica van de engine en verbindt een CollaborationProvider die met het transport van de host. De host houdt de
 * verbinding met de relay; Office Studio zelf heeft daar geen netwerk voor nodig.
 *
 * Wie als eerste binnenkomt, opent uit de bytes van het bestand; wie later komt, opent uit de gedeelde stand
 * (`initialUpdate`), anders zou het document dubbel in de kamer komen. Opslaan blijft gewoon opslaan: de editor bewaart
 * het samengevoegde document.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { CollaborationProvider as DocxProvider } from "@betteroffice/docx/collaboration";
import { CollaborationProvider as XlsxProvider } from "@betteroffice/xlsx/collaboration";
import { CollaborationProvider as PptxProvider } from "@betteroffice/pptx/collaboration";
import { dependencies } from "../../package.json";
import { docsHost } from "../docsHost";
import { officeHost, type HostSamen, type HostSamenKamer } from "../host";

export type SamenSoort = "docx" | "xlsx" | "pptx";

/** Zo lang mag binnenkomen duren; daarna krijgt de gebruiker een melding en blijft het gedeelde document beschermd. */
export const KOM_WACHTTIJD_MS = 15_000;

export type SamenProvider = DocxProvider | XlsxProvider | PptxProvider;

export type SamenStand =
  | { status: "wachten" }
  | { status: "alleen" }
  | { status: "geweigerd"; reden: "version" | "unavailable" }
  | { status: "samen"; kamer: HostSamenKamer; clientId: number };

/** Een willekeurige Yrs-client-id per tab (32 bits, niet 0). */
export function nieuweClientId(): number {
  const getal = new Uint32Array(1);
  do crypto.getRandomValues(getal);
  while (getal[0] === 0);
  return getal[0];
}

/** Meld late kamers altijd af. Alleen een expliciet antwoord 'geen kamer' opent lokaal. */
export function verbindKamer(
  samen: HostSamen,
  naam: string, soort: SamenSoort, id: string | undefined, meld: (stand: SamenStand) => void,
) {
  let actief = true;
  let kamer: HostSamenKamer | null = null;
  const engineVersion = dependencies[`@betteroffice/${soort}`];
  const timer = setTimeout(() => {
    actief = false;
    meld({ status: "geweigerd", reden: "unavailable" });
  }, KOM_WACHTTIJD_MS);
  void Promise.resolve().then(() => actief ? samen.kom(naam, { id, soort, engineVersion }) : null)
    .then(gevonden => {
      clearTimeout(timer);
      if (!actief) { gevonden?.stop(); return; }
      // Docs-kamers moeten de overeengekomen versie bevestigen voordat hun stand wordt geladen.
      if (gevonden && (id || gevonden.engineVersion) && gevonden.engineVersion !== engineVersion) {
        gevonden.stop();
        meld({ status: "geweigerd", reden: "version" });
        return;
      }
      if (gevonden && gevonden.recht !== "lezen" && gevonden.recht !== "schrijven") {
        gevonden.stop();
        meld({ status: "geweigerd", reden: "unavailable" });
        return;
      }
      kamer = gevonden;
      meld(kamer ? { status: "samen", kamer, clientId: nieuweClientId() } : { status: "alleen" });
    }).catch(() => {
      clearTimeout(timer);
      if (actief) meld({ status: "geweigerd", reden: "unavailable" });
    });
  return () => { actief = false; clearTimeout(timer); kamer?.stop(); };
}

export function useSamen(naam: string, soort: SamenSoort, id?: string): SamenStand {
  const host = docsHost();
  const samen = host ? (id ? host.samen : undefined) : officeHost()?.samen;
  const [antwoord, zet] = useState<{
    samen: HostSamen; naam: string; soort: SamenSoort; id?: string; stand: SamenStand;
  } | null>(null);
  useEffect(() => {
    if (!samen) return;
    return verbindKamer(samen, naam, soort, id, stand => zet({ samen, naam, soort, id, stand }));
  }, [samen, naam, id, soort]);
  if (!samen) return { status: "alleen" };
  return antwoord?.samen === samen && antwoord.naam === naam && antwoord.soort === soort && antwoord.id === id
    ? antwoord.stand : { status: "wachten" };
}

/** De host kan nog een eerder ingeplande melding afleveren na afmelden. */
export function volgKamer(
  kamer: Pick<HostSamenKamer, "opLeden" | "opVerbinding">,
  deelnemers: (aantal: number) => void,
  verbinding: (verbonden: boolean) => void,
): () => void {
  let actief = true;
  const stopLeden = kamer.opLeden(aantal => { if (actief) deelnemers(aantal); });
  const stopVerbinding = kamer.opVerbinding(stand => { if (actief) verbinding(stand); });
  return () => {
    actief = false;
    stopLeden();
    stopVerbinding();
  };
}

export interface SamenVerbinding {
  /** Voor `collaboration.onReplica` van de editor. */
  bijReplica: (replica: unknown) => void;
  provider: SamenProvider | null;
  leden: number;
  verbonden: boolean;
}

/**
 * Verbindt de replica van de editor met de kamer: een provider van de juiste engine, opnieuw verbinden als de host de
 * relay terug heeft, en opruimen als de replica of de kamer verdwijnt.
 */
export function useSamenVerbinding(stand: SamenStand, soort: SamenSoort): SamenVerbinding {
  const kamer = stand.status === "samen" ? stand.kamer : null;
  const [provider, setProvider] = useState<SamenProvider | null>(null);
  const [leden, setLeden] = useState(kamer?.leden ?? 1);
  const [verbonden, setVerbonden] = useState(true);
  const huidig = useRef<SamenProvider | null>(null);
  const huidigeKamer = useRef(kamer);
  huidigeKamer.current = kamer;

  const ruimOp = useCallback(() => {
    huidig.current?.destroy();
    huidig.current = null;
    setProvider(null);
  }, []);

  const bijReplica = useCallback(
    (replica: unknown) => {
      if (huidigeKamer.current !== kamer) return;
      ruimOp();
      if (!replica || !kamer) return;
      const opties = { user: { name: kamer.gebruiker.naam || "?" } };
      // Elke engine heeft zijn eigen provider; het transport van de host past op alle drie.
      const nieuw =
        soort === "xlsx"
          ? new XlsxProvider(replica as ConstructorParameters<typeof XlsxProvider>[0], kamer.transport, opties)
          : soort === "pptx"
            ? new PptxProvider(replica as ConstructorParameters<typeof PptxProvider>[0], kamer.transport, opties)
            : new DocxProvider(replica as ConstructorParameters<typeof DocxProvider>[0], kamer.transport, opties);
      huidig.current = nieuw;
      setProvider(nieuw);
      nieuw.connect();
    },
    [kamer, soort, ruimOp],
  );

  useEffect(() => {
    if (!kamer) return;
    setVerbonden(true);
    setLeden(kamer.leden);
    const stop = volgKamer(kamer, setLeden, (terug) => {
      setVerbonden(terug);
      // De host is de kamer al opnieuw binnen (na een onderbreking was de relay de deelnemer kwijt): synchroniseren.
      if (terug) huidig.current?.connect();
    });
    return () => {
      stop();
      ruimOp();
    };
  }, [kamer, ruimOp]);

  return { bijReplica, provider, leden, verbonden };
}
