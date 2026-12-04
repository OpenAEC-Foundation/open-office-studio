import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { abonnementAdres, alsAbonnement, bewaarAbonnementen, haalAbonnement, leesAbonnementen, leesTussenopslag, naamUitAdres, ververs, wisTussenopslag, type Abonnement } from "./abonnement";
import { kalenderVan, zichtbareAfspraken } from "./opslag";

const ICS = ["BEGIN:VCALENDAR", "VERSION:2.0", "BEGIN:VEVENT", "UID:vrij@test", "DTSTAMP:20261201T080000Z", "DTSTART;VALUE=DATE:20261225", "DTEND;VALUE=DATE:20261226", "SUMMARY:Eerste kerstdag", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
const antwoord = (tekst: string, status = 200, url = "https://voorbeeld.test/vrij.ics") => ({ ok: status >= 200 && status < 300, status, url, text: async () => tekst });
const abo: Abonnement = { id: "abo1", naam: "Vrije dagen", kleur: "seagreen", adres: "https://voorbeeld.test/vrij.ics" };

describe("agenda's op abonnement (#102)", () => {
  beforeEach(() => {
    const opslag = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => opslag.get(k) ?? null,
      setItem: (k: string, v: string) => void opslag.set(k, v),
      removeItem: (k: string) => void opslag.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("maakt van webcal https en weigert http, inloggegevens en onzin", () => {
    expect(abonnementAdres(" webcal://voorbeeld.test/vrij.ics ")).toBe("https://voorbeeld.test/vrij.ics");
    expect(abonnementAdres("HTTPS://voorbeeld.test/a.ics?x=1")).toBe("https://voorbeeld.test/a.ics?x=1");
    expect(abonnementAdres("http://voorbeeld.test/vrij.ics")).toBeNull();
    expect(abonnementAdres("https://naam:geheim@voorbeeld.test/vrij.ics")).toBeNull();
    expect(abonnementAdres("voorbeeld.test/vrij.ics")).toBeNull();
    expect(abonnementAdres("https://")).toBeNull();
    expect(naamUitAdres("https://voorbeeld.test/vrij.ics")).toBe("voorbeeld.test");
  });

  it("haalt op zonder inloggegevens en leest de afspraken", async () => {
    const haal = vi.fn(async (_adres: string, _opties: RequestInit) => antwoord(ICS));
    const afspraken = await haalAbonnement(abo.adres, haal);
    expect(haal).toHaveBeenCalledWith(abo.adres, expect.objectContaining({ credentials: "omit" }));
    expect(afspraken.map((a) => a.titel)).toEqual(["Eerste kerstdag"]);
  });

  it("meldt geen verbinding, een HTTP-status, een antwoord zonder agenda en een doorverwijzing naar http", async () => {
    await expect(haalAbonnement(abo.adres, async () => Promise.reject(new TypeError("geen verbinding")))).rejects.toBe("netwerk");
    await expect(haalAbonnement(abo.adres, async () => antwoord("", 404))).rejects.toBe("status:404");
    await expect(haalAbonnement(abo.adres, async () => antwoord("<html>Aanmelden</html>"))).rejects.toBe("inhoud");
    await expect(haalAbonnement(abo.adres, async () => antwoord(ICS, 200, "http://voorbeeld.test/vrij.ics"))).rejects.toBe("netwerk");
  });

  it("bewaart de afspraken alleen-lezen in een eigen tussenopslag en onthoudt het tijdstip", async () => {
    const nu = new Date(Date.UTC(2026, 11, 3, 9, 0));
    const na = await ververs({ ...abo, fout: "netwerk" }, nu, async () => antwoord(ICS));
    expect(na.abonnement).toEqual({ ...abo, ververst: "2026-12-03T09:00:00.000Z" });
    expect(na.afspraken).toEqual([expect.objectContaining({ id: "abo1:vrij@test", kalender: "abo1", alleenLezen: true })]);
    // Zonder verbinding komt hetzelfde uit de tussenopslag.
    expect(leesTussenopslag("abo1")).toEqual(na.afspraken);
    expect(localStorage.getItem("openaec-agenda-lokaal")).toBeNull();
  });

  it("houdt bij een fout het laatste tijdstip en de tussenopslag", async () => {
    const eerst = await ververs(abo, new Date(Date.UTC(2026, 11, 3, 9, 0)), async () => antwoord(ICS));
    const daarna = await ververs(eerst.abonnement, new Date(Date.UTC(2026, 11, 3, 9, 30)), async () => antwoord("", 503));
    expect(daarna.afspraken).toBeNull();
    expect(daarna.abonnement).toEqual({ ...abo, ververst: "2026-12-03T09:00:00.000Z", fout: "status:503" });
    expect(leesTussenopslag("abo1")).toHaveLength(1);
  });

  it("onthoudt abonnementen en laat een bewaard adres dat geen https is vallen", () => {
    bewaarAbonnementen([{ ...abo, verborgen: true, ververst: "2026-12-03T09:00:00.000Z", fout: "status:503" }]);
    expect(leesAbonnementen()).toEqual([{ ...abo, verborgen: true, ververst: "2026-12-03T09:00:00.000Z", fout: "status:503" }]);
    localStorage.setItem("openaec-agenda-abonnementen", JSON.stringify([{ id: "x", naam: "X", adres: "http://voorbeeld.test/a.ics" }, null, { ...abo, kleur: "red;x", fout: "iets" }]));
    expect(leesAbonnementen()).toEqual([{ id: "abo1", naam: "Vrije dagen", adres: abo.adres }]);
  });

  it("wist de tussenopslag bij opzeggen", async () => {
    await ververs(abo, new Date(), async () => antwoord(ICS));
    wisTussenopslag("abo1");
    expect(leesTussenopslag("abo1")).toEqual([]);
  });

  it("toont de afspraken in de kleur van het abonnement en verbergt ze met het vinkje", () => {
    const lokaal = { id: "lokaal", naam: "" };
    const [a] = alsAbonnement("abo1", [{ id: "vrij@test", titel: "Vrij", heleDag: true, begin: "2026-12-25", eind: "2026-12-26", gewijzigd: "" }]);
    expect(kalenderVan(a, [lokaal, abo])).toBe(abo);
    expect(zichtbareAfspraken([a], [lokaal, { ...abo, verborgen: true }])).toEqual([]);
  });
});
