import { useMemo } from "react";
import {
  Archive,
  ChevronDown,
  ChevronRight,
  FilePen,
  Folder,
  Inbox,
  Mail,
  Send,
  ShieldAlert,
  Star,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Account, Map } from "../contract";
import { vergelijkTekst } from "../../../../src/i18n/opmaak";

const ICONEN: Record<NonNullable<Map["speciaal"]>, LucideIcon> = {
  inbox: Inbox,
  verzonden: Send,
  concepten: FilePen,
  prullenbak: Trash2,
  ongewenst: ShieldAlert,
  archief: Archive,
  alle: Mail,
  gemarkeerd: Star,
};
const VOLGORDE: (Map["speciaal"] | undefined)[] = ["inbox", "concepten", "verzonden", "archief", "ongewenst", "prullenbak"];

/** Weergavenaam: de inbox in de taal van de interface, andere mappen zoals de server ze noemt. */
export function mapNaam(map: Pick<Map, "pad" | "naam" | "speciaal">, t: (sleutel: string) => string) {
  return map.speciaal === "inbox" || map.pad.toUpperCase() === "INBOX" ? t("folders.inbox") : map.naam;
}

export interface MapKeuze {
  accountId: string;
  map: string;
}

/** Sleutel van een map in de set met ingeklapte onderdelen (een account zelf is alleen het id). */
export function mapSleutel(accountId: string, pad: string) {
  return `${accountId}\u0000${pad}`;
}

export interface BoomRegel {
  map: Map;
  diepte: number;
  /** Paden van de bovenliggende mappen, van boven naar beneden. */
  ouders: string[];
  kinderen: number;
  /** Ongelezen in deze map en alle mappen eronder. */
  ongelezenTotaal: number;
}

/** Hiërarchie uit de paden met scheidingsteken; speciale mappen eerst. */
export function boom(mappen: Map[]): BoomRegel[] {
  const sorteer = (a: Map, b: Map) => {
    const va = a.speciaal ? VOLGORDE.indexOf(a.speciaal) : -1;
    const vb = b.speciaal ? VOLGORDE.indexOf(b.speciaal) : -1;
    if (va >= 0 || vb >= 0) return (va < 0 ? 99 : va) - (vb < 0 ? 99 : vb);
    return vergelijkTekst(a.naam, b.naam);
  };
  const bekend = new Set(mappen.map((m) => m.pad));
  const ouderVan = (m: Map) => {
    const deel = m.pad.lastIndexOf(m.scheiding || "/");
    const ouderPad = deel < 0 ? null : m.pad.slice(0, deel);
    // Een map waarvan de ouder niet bestaat hoort op het hoogste niveau.
    return ouderPad && bekend.has(ouderPad) ? ouderPad : null;
  };
  const uit: BoomRegel[] = [];
  const kinderen = (ouder: string | null, ouders: string[]): number => {
    let ongelezen = 0;
    for (const map of mappen.filter((m) => ouderVan(m) === ouder).sort(sorteer)) {
      const regel: BoomRegel = { map, diepte: ouders.length, ouders, kinderen: 0, ongelezenTotaal: 0 };
      uit.push(regel);
      const start = uit.length;
      const onder = kinderen(map.pad, [...ouders, map.pad]);
      regel.kinderen = uit.slice(start).filter((r) => r.diepte === ouders.length + 1).length;
      regel.ongelezenTotaal = (map.ongelezen ?? 0) + onder;
      ongelezen += regel.ongelezenTotaal;
    }
    return ongelezen;
  };
  kinderen(null, []);
  return uit;
}

/** Alleen de regels waarvan geen bovenliggende map is ingeklapt. */
export function zichtbareRegels(regels: BoomRegel[], accountId: string, ingeklapt: Set<string>) {
  return regels.filter((r) => !r.ouders.some((pad) => ingeklapt.has(mapSleutel(accountId, pad))));
}

export function Mappenboom({
  accounts,
  mappen,
  actief,
  kies,
  ingeklapt,
  wisselInklap,
  ladenFout,
}: {
  accounts: Account[];
  mappen: Record<string, Map[]>;
  actief: MapKeuze | null;
  kies: (keuze: MapKeuze) => void;
  ingeklapt: Set<string>;
  /** Wisselt een account (id) of een map (mapSleutel) tussen in- en uitgeklapt. */
  wisselInklap: (sleutel: string) => void;
  ladenFout: Record<string, string>;
}) {
  const { t, i18n } = useTranslation("email");
  // Sorteren volgt de taal; daarom ook opnieuw bij een taalwissel.
  const bomen = useMemo(
    () => Object.fromEntries(accounts.map((a) => [a.id, boom(mappen[a.id] ?? [])])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [accounts, mappen, i18n.language],
  );
  return (
    <nav className="email-mappen" aria-label={t("folders.label")}>
      {accounts.map((account) => {
        const dicht = ingeklapt.has(account.id);
        const inbox = mappen[account.id]?.find((m) => m.speciaal === "inbox");
        return (
          <div key={account.id} className="email-account">
            <button className="email-accountkop" onClick={() => wisselInklap(account.id)} aria-expanded={!dicht} title={account.email}>
              {dicht ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
              <span>{account.naam}</span>
              {dicht && !!inbox?.ongelezen && <b className="email-teller">{inbox.ongelezen}</b>}
            </button>
            {!dicht && (
              <ul>
                {ladenFout[account.id] && (
                  <li className="email-mapfout" role="alert">
                    {ladenFout[account.id]}
                  </li>
                )}
                {!mappen[account.id] && !ladenFout[account.id] && <li className="email-mapladen">{t("folders.loading")}</li>}
                {zichtbareRegels(bomen[account.id] ?? [], account.id, ingeklapt).map(({ map, diepte, kinderen, ongelezenTotaal }) => {
                  const Icoon = map.speciaal ? ICONEN[map.speciaal] : Folder;
                  const gekozen = actief?.accountId === account.id && actief.map === map.pad;
                  const sleutel = mapSleutel(account.id, map.pad);
                  const mapDicht = kinderen > 0 && ingeklapt.has(sleutel);
                  // Ingeklapt telt het ongelezen aantal van de mappen eronder mee.
                  const teller = mapDicht ? ongelezenTotaal : (map.ongelezen ?? 0);
                  return (
                    <li key={map.pad} className="email-mapregel">
                      {kinderen > 0 && (
                        <button
                          className="email-mapklap"
                          style={{ insetInlineStart: diepte * 14 }}
                          aria-expanded={!mapDicht}
                          aria-label={t(mapDicht ? "folders.expand" : "folders.collapse", { folder: mapNaam(map, t) })}
                          title={t(mapDicht ? "folders.expand" : "folders.collapse", { folder: mapNaam(map, t) })}
                          tabIndex={-1}
                          onClick={() => wisselInklap(sleutel)}
                        >
                          {mapDicht ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                        </button>
                      )}
                      <button
                        className={`email-map ${gekozen ? "is-gekozen" : ""} ${teller ? "heeft-ongelezen" : ""}`}
                        style={{ paddingInlineStart: 18 + diepte * 14 }}
                        disabled={!map.selecteerbaar && kinderen === 0}
                        aria-current={gekozen ? "true" : undefined}
                        aria-expanded={kinderen > 0 ? !mapDicht : undefined}
                        onClick={() => (map.selecteerbaar ? kies({ accountId: account.id, map: map.pad }) : wisselInklap(sleutel))}
                        onKeyDown={(e) => {
                          // Pijl links/rechts klapt in en uit, zoals in een gangbare mappenboom.
                          if (kinderen === 0) return;
                          const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
                          const links = (e.key === "ArrowLeft") !== rtl;
                          if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && links !== mapDicht) {
                            e.preventDefault();
                            e.stopPropagation();
                            wisselInklap(sleutel);
                          }
                        }}
                        title={map.pad}
                      >
                        <Icoon size={15} strokeWidth={1.7} />
                        <span>{mapNaam(map, t)}</span>
                        {!!teller && (
                          <b className="email-teller" aria-label={t("folders.unread", { count: teller })}>
                            {teller}
                          </b>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );
}
