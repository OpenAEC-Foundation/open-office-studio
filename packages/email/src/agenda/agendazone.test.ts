import { describe, expect, it } from "vitest";
import {
  afspraakNaarWeergave,
  afspraakUitWeergave,
  kerenInWeergave,
  naarWeergave,
  origineleKeer,
  procesZone,
  rastertijdUit,
  rekentOm,
  tekstNaarWeergave,
  uitWeergave,
} from "./agendazone";
import { tijdTekst, type Afspraak } from "./model";

// Een agendazone die zeker van de zone van dit proces afwijkt; TZ blijft ongemoeid.
const zone = procesZone() === "Asia/Tokyo" ? "Pacific/Auckland" : "Asia/Tokyo";
const tokio = zone === "Asia/Tokyo";

/** De wandklok van tijdstip `d` in `z`, als "2026-12-03T09:00". */
function wandklok(d: Date, z: string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: z, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

const afspraak = (begin: string, eind: string, extra: Partial<Afspraak> = {}): Afspraak => ({
  id: "a",
  titel: "Overleg",
  heleDag: false,
  begin,
  eind,
  gewijzigd: "2026-12-01T00:00:00.000Z",
  ...extra,
});

describe("agendazone: weergave en invoer (#101)", () => {
  it("rekent alleen om bij een geldige zone die van het systeem afwijkt", () => {
    expect(rekentOm(zone)).toBe(true);
    expect(rekentOm(procesZone())).toBe(false);
    expect(rekentOm(null)).toBe(false);
    expect(rekentOm("Nergens/Onbekend")).toBe(false);
    const d = new Date(2026, 11, 3, 10, 0);
    expect(naarWeergave(d, procesZone())).toBe(d);
    expect(uitWeergave(d, null)).toBe(d);
  });

  it("toont een tijdstip met de wandklok van de agendazone", () => {
    const tijdstip = new Date(Date.UTC(2026, 11, 3, 0, 30));
    const w = naarWeergave(tijdstip, zone);
    expect(tijdTekst(w)).toBe(wandklok(tijdstip, zone));
    expect(tijdTekst(w)).toBe(tokio ? "2026-12-03T09:30" : "2026-12-03T13:30");
  });

  it("zet invoer in de agendazone terug naar het juiste tijdstip, ook rond zomertijd", () => {
    for (const z of [zone, "America/New_York", "Europe/Amsterdam"]) {
      for (const ms of [Date.UTC(2026, 2, 8, 6, 59), Date.UTC(2026, 2, 8, 7, 0), Date.UTC(2026, 9, 25, 0, 30), Date.UTC(2026, 11, 3, 15, 45)]) {
        const tijdstip = new Date(ms);
        expect(uitWeergave(naarWeergave(tijdstip, z), z).getTime()).toBe(ms);
      }
    }
    // 09:00 ingetypt in de agendazone is 09:00 op de klok van die zone.
    const ingetypt = new Date(2026, 11, 3, 9, 0);
    expect(wandklok(uitWeergave(ingetypt, zone), zone)).toBe("2026-12-03T09:00");
  });

  it("het afspraakvenster toont en bewaart tijden in de agendazone; een hele dag blijft staan", () => {
    // Opgeslagen als systeemtijd van 09:00 in de agendazone.
    const opgeslagen = tijdTekst(uitWeergave(new Date(2026, 11, 3, 9, 0), zone));
    const eind = tijdTekst(uitWeergave(new Date(2026, 11, 3, 10, 15), zone));
    const a = afspraak(opgeslagen, eind);
    const getoond = afspraakNaarWeergave(a, zone);
    expect(getoond.begin).toBe("2026-12-03T09:00");
    expect(getoond.eind).toBe("2026-12-03T10:15");
    expect(afspraakUitWeergave(getoond, zone)).toEqual(a);
    // Een verschoven begin in het venster komt als systeemtijd terug.
    const terug = afspraakUitWeergave({ ...getoond, begin: "2026-12-03T11:00" }, zone);
    expect(wandklok(new Date(+terug.begin.slice(0, 4), +terug.begin.slice(5, 7) - 1, +terug.begin.slice(8, 10), +terug.begin.slice(11, 13), +terug.begin.slice(14, 16)), zone)).toBe("2026-12-03T11:00");

    const dag = afspraak("2026-12-03", "2026-12-04", { heleDag: true });
    expect(afspraakNaarWeergave(dag, zone)).toBe(dag);
    expect(tekstNaarWeergave("2026-12-03", true, zone)).toBe("2026-12-03");
    const d = new Date(2026, 11, 3);
    expect(rastertijdUit(d, true, zone)).toBe(d);
  });

  it("het raster krijgt de keren in de agendazone, met de sleutel uit de opslag", () => {
    const begin = tijdTekst(uitWeergave(new Date(2026, 11, 3, 9, 0), zone));
    const eind = tijdTekst(uitWeergave(new Date(2026, 11, 3, 10, 0), zone));
    const reeks = afspraak(begin, eind, { herhaling: { freq: "dag", interval: 1, aantal: 3 } });
    const dag = afspraak("2026-12-04", "2026-12-05", { id: "d", heleDag: true });
    const keren = kerenInWeergave([reeks, dag], new Date(2026, 11, 3), new Date(2026, 11, 6), zone);
    const getimed = keren.filter((k) => !k.afspraak.heleDag);
    expect(getimed.map((k) => tijdTekst(k.begin))).toEqual(["2026-12-03T09:00", "2026-12-04T09:00", "2026-12-05T09:00"]);
    expect(getimed.map((k) => tijdTekst(k.eind).slice(11))).toEqual(["10:00", "10:00", "10:00"]);
    // De sleutel blijft de opgeslagen begintijd, zodat uitzonderingen blijven kloppen.
    expect(getimed[0].sleutel).toBe(begin);
    expect(origineleKeer(getimed[0]).begin.getTime()).toBe(new Date(+begin.slice(0, 4), +begin.slice(5, 7) - 1, +begin.slice(8, 10), +begin.slice(11, 13), +begin.slice(14, 16)).getTime());
    // Een hele dag verschuift niet.
    const heel = keren.find((k) => k.afspraak.heleDag)!;
    expect(tijdTekst(heel.begin)).toBe("2026-12-04T00:00");
    expect(origineleKeer(heel)).toBe(heel);
  });

  it("buiten de getoonde periode in de agendazone valt een keer weg", () => {
    // 23:30 in de agendazone op 2 december hoort niet bij 3 december, ook als de systeemtijd dat wel zou zeggen.
    const begin = tijdTekst(uitWeergave(new Date(2026, 11, 2, 23, 0), zone));
    const eind = tijdTekst(uitWeergave(new Date(2026, 11, 2, 23, 30), zone));
    const keren = kerenInWeergave([afspraak(begin, eind)], new Date(2026, 11, 3), new Date(2026, 11, 4), zone);
    expect(keren).toEqual([]);
  });
});

it("kiest bij een halfuur-overlap de eerste tijd en schuift een ontbrekende tijd vooruit", () => {
  const zone = "Australia/Lord_Howe";
  expect(uitWeergave(new Date(2026, 3, 5, 1, 45, 0, 123), zone).toISOString()).toBe("2026-04-04T14:45:00.123Z");
  expect(uitWeergave(new Date(2026, 9, 4, 2, 15), zone).toISOString()).toBe("2026-10-03T15:45:00.000Z");
});
