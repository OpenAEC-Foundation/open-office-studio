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
import { officeHost, type HostSamenKamer } from "../host";

export type SamenSoort = "docx" | "xlsx" | "pptx";

/** Zo lang mag binnenkomen duren; daarna opent het document gewoon alleen. */
export const KOM_WACHTTIJD_MS = 15_000;

export type SamenProvider = DocxProvider | XlsxProvider | PptxProvider;

export type SamenStand =
  | { status: "wachten" }
  | { status: "alleen" }
  | { status: "samen"; kamer: HostSamenKamer; clientId: number };

/** Een willekeurige Yrs-client-id per tab (32 bits, niet 0). */
export function nieuweClientId(): number {
  const getal = new Uint32Array(1);
  do crypto.getRandomValues(getal);
  while (getal[0] === 0);
  return getal[0];
}

/** Vraagt de host of dit document samen bewerkt wordt. Zonder host, of als het niet lukt: alleen. */
export function useSamen(naam: string, soort: SamenSoort): SamenStand {
  const [stand, setStand] = useState<SamenStand>(() => (officeHost()?.samen ? { status: "wachten" } : { status: "alleen" }));
  useEffect(() => {
    const samen = officeHost()?.samen;
    if (!samen) return;
    let actief = true;
    let kamer: HostSamenKamer | null = null;
    const opgegeven = new Promise<null>((klaar) => setTimeout(() => klaar(null), KOM_WACHTTIJD_MS));
    Promise.race([samen.kom(naam).catch(() => null), opgegeven]).then((gevonden) => {
      if (!actief) {
        gevonden?.stop();
        return;
      }
      kamer = gevonden;
      setStand(gevonden ? { status: "samen", kamer: gevonden, clientId: nieuweClientId() } : { status: "alleen" });
    });
    return () => {
      actief = false;
      kamer?.stop();
    };
  }, [naam, soort]);
  return stand;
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

  const ruimOp = useCallback(() => {
    huidig.current?.destroy();
    huidig.current = null;
    setProvider(null);
  }, []);

  const bijReplica = useCallback(
    (replica: unknown) => {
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
    setLeden(kamer.leden);
    const stopLeden = kamer.opLeden(setLeden);
    const stopVerbinding = kamer.opVerbinding((terug) => {
      setVerbonden(terug);
      // De host is de kamer al opnieuw binnen (na een onderbreking was de relay de deelnemer kwijt): synchroniseren.
      if (terug) huidig.current?.connect();
    });
    return () => {
      stopLeden();
      stopVerbinding();
      ruimOp();
    };
  }, [kamer, ruimOp]);

  return { bijReplica, provider, leden, verbonden };
}
