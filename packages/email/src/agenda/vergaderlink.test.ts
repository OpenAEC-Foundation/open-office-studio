import { describe, expect, it } from "vitest";
import { jitsiLink, ruimteVoorstel, ruimtenaam, vindVergaderlink, vindWeblinks } from "./vergaderlink";

const server = "https://meet.jit.si";

describe("vergaderlinks", () => {
  it("herkent gangbare diensten in locatie en beschrijving", () => {
    expect(vindVergaderlink({ locatie: "https://meet.jit.si/overleg-abc" }, server)).toEqual({ url: "https://meet.jit.si/overleg-abc", dienst: "Jitsi" });
    expect(vindVergaderlink({ notitie: "Deelnemen: https://teams.microsoft.com/l/meetup-join/19%3ameeting." }, server)?.dienst).toBe("Teams");
    expect(vindVergaderlink({ notitie: "Zie (https://bedrijf.zoom.us/j/123456789)" }, server)).toEqual({ url: "https://bedrijf.zoom.us/j/123456789", dienst: "Zoom" });
    expect(vindVergaderlink({ locatie: "https://meet.google.com/abc-defg-hij" }, server)?.dienst).toBe("Google Meet");
  });

  it("herkent de eigen server en negeert andere links", () => {
    expect(vindVergaderlink({ locatie: "https://video.voorbeeld.nl/team" }, "https://video.voorbeeld.nl")?.dienst).toBe("Jitsi");
    expect(vindVergaderlink({ locatie: "Kantoor", notitie: "Agenda: https://voorbeeld.nl/stukken.pdf" }, server)).toBeNull();
    expect(vindVergaderlink({ locatie: "http://meet.jit.si/onveilig" }, server)).toBeNull();
    expect(vindVergaderlink({ locatie: "https://meet.jit.si/" }, server)).toBeNull();
  });

  it("maakt een ruimtenaam zonder spaties, accenten of leestekens", () => {
    expect(ruimtenaam("  Overleg: café & planning!  ")).toBe("Overleg-cafe-planning");
    expect(ruimteVoorstel("Bouwteam", () => 0)).toBe("Bouwteam-aaaaaa");
    expect(ruimteVoorstel("", () => 0)).toBe("overleg-aaaaaa");
  });

  it("bouwt een link en weigert een ongeldige server of lege ruimte", () => {
    expect(jitsiLink("https://meet.jit.si", "Bouwteam week 12")).toBe("https://meet.jit.si/Bouwteam-week-12");
    expect(jitsiLink("video.voorbeeld.nl/", "team")).toBe("https://video.voorbeeld.nl/team");
    expect(jitsiLink("http://video.voorbeeld.nl", "team")).toBeNull();
    expect(jitsiLink("https://meet.jit.si", "  ")).toBeNull();
    expect(jitsiLink("geen server", "team")).toBeNull();
  });

  it("vindt weblinks met http en https, elk één keer en zonder leesteken erachter", () => {
    expect(vindWeblinks("Kantoor (https://voorbeeld.nl/route), zie http://intranet.test/zaal?nr=2. En https://voorbeeld.nl/route!")).toEqual(["https://voorbeeld.nl/route", "http://intranet.test/zaal?nr=2"]);
    expect(vindWeblinks("Zaal 3, ftp://voorbeeld.nl/x en www.voorbeeld.nl")).toEqual([]);
  });
});
