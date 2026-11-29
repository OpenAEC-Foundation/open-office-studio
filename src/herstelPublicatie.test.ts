import { describe, expect, it, vi } from "vitest";
import { publiceerHerstel } from "./herstelPublicatie";

function wacht() {
  let klaar!: () => void;
  const promise = new Promise<void>((resolve) => { klaar = resolve; });
  return { promise, klaar };
}

describe("publicatie van herstelkopieën", () => {
  it("schrijft geen oudere stand na een geslaagde handmatige opslag", async () => {
    let moment = 0;
    const vast = moment;
    const bewaar = vi.fn(async () => {}), verwijder = vi.fn(async () => {});
    // Nieuwere invoer kan nog steeds vuil zijn; het opslagmoment beslist.
    const gewijzigd = true;
    moment++;
    expect(await publiceerHerstel(() => gewijzigd && moment === vast, bewaar, verwijder)).toBe(false);
    expect(bewaar).not.toHaveBeenCalled();
    expect(verwijder).not.toHaveBeenCalled();
  });

  it("verwijdert een late schijfkopie nadat een handmatige opslag haar inhaalt", async () => {
    let moment = 0, bestand = "";
    const vast = moment, schijf = wacht();
    const taak = publiceerHerstel(
      () => moment === vast,
      async () => { await schijf.promise; bestand = "oude herstelstand"; },
      async () => { bestand = ""; },
    );
    moment++;
    bestand = ""; // Opruimen na de geslaagde gewone opslag.
    schijf.klaar();
    expect(await taak).toBe(false);
    expect(bestand).toBe("");
    // Een nieuwe herstelstand van de nog onopgeslagen invoer mag wel.
    const nieuw = moment;
    expect(await publiceerHerstel(() => moment === nieuw, async () => { bestand = "nieuwe invoer"; }, async () => { bestand = ""; })).toBe(true);
    expect(bestand).toBe("nieuwe invoer");
  });

  it("verwijdert ook een kopie bij sluiten tijdens de schijfopdracht", async () => {
    let open = true, bestand = "";
    const schijf = wacht();
    const taak = publiceerHerstel(() => open, async () => { await schijf.promise; bestand = "kopie"; }, async () => { bestand = ""; });
    open = false;
    schijf.klaar();
    expect(await taak).toBe(false);
    expect(bestand).toBe("");
  });

  it("laat een geldige kopie staan en geeft schrijffouten door", async () => {
    const verwijder = vi.fn(async () => {});
    expect(await publiceerHerstel(() => true, async () => {}, verwijder)).toBe(true);
    await expect(publiceerHerstel(() => true, async () => { throw Error("schijf vol"); }, verwijder)).rejects.toThrow("schijf vol");
    expect(verwijder).not.toHaveBeenCalled();
  });

  it("geeft een mislukte verwijdering door zodat zij niet als bewaard wordt geregistreerd", async () => {
    let geldig = true;
    await expect(publiceerHerstel(() => geldig, async () => { geldig = false; }, async () => { throw Error("verwijderen mislukt"); })).rejects.toThrow("verwijderen mislukt");
  });
});
