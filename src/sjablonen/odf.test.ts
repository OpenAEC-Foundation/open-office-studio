import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { controleerPakket } from "../pakketcontrole";
import { bestandssoort } from "../formaten";
import { ODF_SJABLONEN, odfSjabloon } from "./odf";
import { SJABLOON_INVOER, alsDocument, isSjabloon } from "./pakket";

describe("ODF-sjablonen als sjablooninvoer (#27)", () => {
  it("kent OTT, OTS en OTP met de module uit de formatencatalogus", () => {
    for (const [ext, soort] of Object.entries(ODF_SJABLONEN)) {
      expect(SJABLOON_INVOER.has(ext)).toBe(true);
      expect(bestandssoort(ext)).toBe(soort);
    }
  });

  it.each(Object.entries(ODF_SJABLONEN))("zet .%s via de openroute om naar een %s-sjabloon", async (ext, soort) => {
    const bron = new Uint8Array([1, 2, 3]);
    const converteer = vi.fn(async () => new Uint8Array(readFileSync(`public/templates/nieuw.${soort}`)));
    const uit = await odfSjabloon(`Huisstijl.${ext.toUpperCase()}`, bron, { converteer });
    expect(converteer).toHaveBeenCalledWith(bron, ext, soort, soort);
    expect(uit.soort).toBe(soort);
    expect(isSjabloon(uit.bytes, soort)).toBe(true);
    // De galerij opent het bewaarde sjabloon weer als gewoon document.
    const document = alsDocument(uit.bytes, soort);
    expect(isSjabloon(document, soort)).toBe(false);
    expect(controleerPakket(document, soort).strict).toBe(false);
  });

  it("geeft de fout van de omzetting door als die niet beschikbaar is", async () => {
    const converteer = async () => {
      throw new Error("Geen omzetting");
    };
    await expect(odfSjabloon("Huisstijl.ott", new Uint8Array([1]), { converteer })).rejects.toThrow("Geen omzetting");
  });
});
