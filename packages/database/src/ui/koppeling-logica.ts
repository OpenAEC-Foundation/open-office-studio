/**
 * Gekoppelde bestanden: een CSV- of rekenbladbestand inlezen volgens de
 * instellingen van de koppeling en de rijen in de tabel van de werkkopie
 * zetten. Naar het bestand wordt nooit geschreven.
 */
import i18next from "i18next";
import { WerkkopieFout, type BestandKoppeling, type TabelSchema, type VeldSchema, type Veldsoort, type Waarde, type Werkkopie } from "../werkkopie/contract.ts";
import { isLangeCsvCode, kiesScheiding, ontleedCsv, rijenNaarTabel, veldnamen, type CsvTabel } from "./csv-import.ts";
import { leesXlsx, type XlsxCel } from "./xlsx-lezen.ts";

export type KoppelInstellingen = Pick<BestandKoppeling, "soort" | "scheiding" | "kop" | "blad">;

/** Rekenblad of CSV, afgeleid uit de bestandsnaam. */
export function koppelingSoort(bestandsnaam: string): BestandKoppeling["soort"] {
  return /\.(?:xls[xm]|ods)$/i.test(bestandsnaam) ? "xlsx" : "csv";
}

/** Convert an ODS link each time it is read, keeping its original file as the refresh source. */
export async function leesKoppelbytes(naam: string, bytes: Uint8Array) {
  if (!/\.ods$/i.test(naam)) return bytes;
  const { invoke } = await import("@tauri-apps/api/core");
  return new Uint8Array(await invoke<ArrayBuffer>("database_lees_ods", bytes));
}

const alsTekst = (c: XlsxCel) => (c === null ? "" : typeof c === "object" ? c.datum : String(c));

function soortVan(cellen: XlsxCel[]): Veldsoort {
  const gevuld = cellen.filter((c) => c !== null);
  if (!gevuld.length) return "tekst";
  if (gevuld.every((c) => typeof c === "number")) return gevuld.every((c) => Number.isSafeInteger(c)) ? "geheel" : "getal";
  if (gevuld.every((c) => typeof c === "boolean")) return "jaNee";
  if (gevuld.every((c) => typeof c === "object")) return "datum";
  return gevuld.some((c) => alsTekst(c).length > 255) ? "memo" : "tekst";
}

/** Zet de cellen van een blad om naar velden en rijen; de celsoort bepaalt de veldsoort. Null als het blad leeg is. */
export function xlsxNaarTabel(rijen: XlsxCel[][], kop = true, leeg: (n: number) => string = (n) => `Veld${n}`): CsvTabel | null {
  if (!rijen.length) return null;
  const koprij = kop ? rijen[0] : [];
  const gegevens = kop ? rijen.slice(1) : rijen;
  const breedte = gegevens.reduce((b, r) => Math.max(b, r.length), koprij.length);
  const namen = veldnamen(Array.from({ length: breedte }, (_, i) => alsTekst(koprij[i] ?? null)), leeg);
  const velden = namen.map((naam, i): VeldSchema => {
    const soort = soortVan(gegevens.map((r) => r[i] ?? null));
    return soort === "tekst" ? { naam, soort, lengte: 255 } : { naam, soort };
  });
  const zetOm = (c: XlsxCel, soort: Veldsoort): Waarde =>
    c === null ? null : soort === "tekst" || soort === "memo" || typeof c === "object" ? alsTekst(c) : c;
  return { velden, rijen: gegevens.map((r) => velden.map((v, i) => zetOm(r[i] ?? null, v.soort))) };
}

/** Leest de bytes van een gekoppeld bestand volgens de instellingen; null als er geen gegevens in staan. */
export function leesGekoppeld(bytes: Uint8Array, instellingen: KoppelInstellingen, leeg?: (n: number) => string): CsvTabel | null {
  if (instellingen.soort === "xlsx") return xlsxNaarTabel(leesXlsx(bytes).rijen(instellingen.blad), instellingen.kop, leeg);
  const tekst = new TextDecoder().decode(bytes);
  return rijenNaarTabel(ontleedCsv(tekst, instellingen.scheiding || kiesScheiding(tekst)), instellingen.kop, leeg);
}

async function heeftIndexOfRelatie(werkkopie: Werkkopie, tabel: TabelSchema): Promise<boolean> {
  if (tabel.velden.some((v) => v.primair)) return true;
  const naam = tabel.naam.toLowerCase();
  if ((await werkkopie.relaties()).some((r) => r.tabel.toLowerCase() === naam || r.naarTabel.toLowerCase() === naam)) return true;
  // VeldSchema.index toont geen samengestelde indexen. Controleer ook native foreign keys.
  const resultaat = await werkkopie.query(
    "SELECT 1 FROM pragma_index_list(?) UNION ALL SELECT 1 FROM pragma_foreign_key_list(?) LIMIT 1",
    { dialect: "sqlite", parameters: [tabel.naam, tabel.naam] },
  );
  return resultaat.rijen.length > 0;
}

/**
 * Zet de ingelezen rijen in de tabel van de werkkopie, in één transactie. Bij
 * gelijke velden worden alleen de rijen vervangen (relaties en indexen blijven);
 * anders wordt de tabel opnieuw gemaakt.
 */
export async function laadInWerkkopie(werkkopie: Werkkopie, naam: string, tabel: CsvTabel, koppeling?: BestandKoppeling): Promise<void> {
  const bestaand = (await werkkopie.tabellen()).find((t) => t.naam.toLowerCase() === naam.toLowerCase());
  const gelijk =
    !!bestaand &&
    bestaand.velden.length === tabel.velden.length &&
    bestaand.velden.every((v, i) => v.naam === tabel.velden[i].naam && v.soort === tabel.velden[i].soort);
  // Een lange code kan het veldtype wijzigen zonder dat de CSV-kop verandert.
  // De gebruikelijke heraanmaak zou ook indexen en relaties op andere velden wissen.
  if (bestaand && !gelijk && koppeling?.soort === "csv") {
    const numeriek = new Set(bestaand.velden
      .filter((v) => ["geheel", "getal", "valuta", "autonummer"].includes(v.soort))
      .map((v) => v.naam.toLowerCase()));
    const code = tabel.velden.find((v, i) =>
      (v.soort === "tekst" || v.soort === "memo") &&
      numeriek.has(v.naam.toLowerCase()) &&
      tabel.rijen.some((rij) => isLangeCsvCode(rij[i])));
    if (code && (await heeftIndexOfRelatie(werkkopie, bestaand))) {
      throw new WerkkopieFout("beperking", i18next.t("database:studio.errors.csvCodeSchema", {
        table: bestaand.naam, field: code.naam,
      }));
    }
  }
  await werkkopie.begin();
  try {
    if (bestaand && gelijk) {
      // Vernieuwen verwijdert de oude bronrijen. Een cascade zou daarmee ook
      // gegevens uit een andere tabel kunnen wissen.
      const relatie = (await werkkopie.relaties()).find(r =>
        r.integriteit && r.trapsVerwijderen && r.naarTabel.toLowerCase() === bestaand.naam.toLowerCase());
      if (relatie) throw new WerkkopieFout("beperking", i18next.t("database:workingCopy.errors.tableReferenced", {
        table: bestaand.naam, relationship: relatie.naam, from: relatie.tabel,
      }));
      await werkkopie.query(`DELETE FROM [${bestaand.naam}]`);
    }
    else {
      if (bestaand) await werkkopie.verwijderTabel(bestaand.naam);
      await werkkopie.maakTabel({ naam, velden: tabel.velden });
    }
    for (const rij of tabel.rijen) await werkkopie.voegToe(naam, Object.fromEntries(tabel.velden.map((v, i) => [v.naam, rij[i]])));
    if (koppeling) {
      const lijst = await werkkopie.koppelingen();
      const index = lijst.findIndex((k) => k.id === koppeling.id);
      if (index < 0) lijst.push(koppeling);
      else lijst[index] = koppeling;
      await werkkopie.bewaarKoppelingen(lijst);
    }
    await werkkopie.bevestig();
  } catch (e) {
    await werkkopie.terugdraaien();
    throw e;
  }
}
