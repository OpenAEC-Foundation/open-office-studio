/**
 * ODF-sjablonen (OTT, OTS, OTP) als sjablooninvoer (#27). Ze lopen door
 * dezelfde openroute als ODT, ODS en ODP; het resultaat wordt net als een
 * OOXML-sjabloon bewaard en opent daarna als naamloos nieuw document.
 */
import type { Soort } from "../editors";
import { bereidOpenen, type Openhulp } from "../import/openen";
import { alsSjabloon } from "./pakket";

export const ODF_SJABLONEN: Record<string, Soort> = { ott: "docx", ots: "xlsx", otp: "pptx" };

/** Zet een ODF-sjabloon om naar het sjabloonpakket van de bijbehorende module. */
export async function odfSjabloon(naam: string, bytes: Uint8Array, hulp: Pick<Openhulp, "converteer">) {
  const resultaat = (await bereidOpenen(naam, bytes, hulp))!;
  return { soort: resultaat.soort, bytes: alsSjabloon(resultaat.bytes, resultaat.soort) };
}
