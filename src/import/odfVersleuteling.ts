/**
 * Wachtwoordbeveiligde ODF-bestanden (odt, ods, odp), met WebCrypto.
 *
 * In een versleuteld ODF-pakket is elk onderdeel eerst gecomprimeerd
 * (deflate) en daarna versleuteld; META-INF/manifest.xml beschrijft per
 * onderdeel het algoritme, de beginvector, het zout en de controlesom.
 * Ondersteund: AES-CBC met een sleutel uit PBKDF2 (HMAC-SHA-1) over de
 * SHA-256- of SHA-1-hash van het wachtwoord. Het oude Blowfish-schema en
 * andere schema's geven een duidelijke melding.
 *
 * Wachtwoorden worden alleen als argument doorgegeven; deze module bewaart
 * of logt ze nooit en foutmeldingen bevatten ze niet.
 */
import { inflateSync, strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import i18next from "../i18n/config";
import {
  VerkeerdWachtwoord,
  aesOntsleutel,
  gelijk,
  subtle,
} from "./versleuteling";

const MANIFEST = "META-INF/manifest.xml";

type Hash = "SHA-1" | "SHA-256";

interface Onderdeel {
  pad: string;
  iv: Uint8Array;
  zout: Uint8Array;
  rondes: number;
  sleutelgrootte: number;
  beginsleutel: Hash;
  /** Controlesom over de ontsleutelde, nog gecomprimeerde gegevens. */
  controle?: { hash: Hash; lengte: number; waarde: Uint8Array };
}

export interface OdfVersleuteling {
  bytes: Uint8Array;
  manifest: string;
  onderdelen: Onderdeel[];
}

const b64 = (tekst: string) =>
  Uint8Array.from(atob(tekst), (c) => c.charCodeAt(0));
const buffer = (b: Uint8Array) => b.slice().buffer as ArrayBuffer;
const attr = (element: string | undefined, naam: string) =>
  element
    ? new RegExp(`\\bmanifest:${naam}="([^"]*)"`).exec(element)?.[1]
    : undefined;
const element = (xml: string, naam: string) =>
  new RegExp(`<manifest:${naam}\\b[^>]*>`).exec(xml)?.[0];

function nietOndersteund(methode: string): never {
  throw new Error(
    i18next.t("import:errors.odfEncryptionNotSupported", { method: methode }),
  );
}

/** Naam zonder naamruimte: "…xmlenc#aes256-cbc" wordt "aes256-cbc". */
const kort = (naam: string) => naam.slice(naam.lastIndexOf("#") + 1);

function leesOnderdeel(pad: string, gegevens: string): Onderdeel {
  const algoritme = element(gegevens, "algorithm");
  const naam = attr(algoritme, "algorithm-name") ?? "";
  if (/blowfish/i.test(naam)) nietOndersteund("Blowfish CFB");
  const bits = /aes(128|192|256)-cbc$/i.exec(naam)?.[1];
  if (!bits) nietOndersteund(kort(naam) || "?");
  const afleiding = element(gegevens, "key-derivation");
  const afleidingsnaam = attr(afleiding, "key-derivation-name") ?? "";
  if (afleidingsnaam.toUpperCase() !== "PBKDF2")
    nietOndersteund(kort(afleidingsnaam) || "?");
  const begin =
    attr(
      element(gegevens, "start-key-generation"),
      "start-key-generation-name",
    ) ?? "SHA1";
  const beginnaam = kort(begin).toUpperCase();
  if (beginnaam !== "SHA1" && beginnaam !== "SHA256")
    nietOndersteund(kort(begin) || "?");
  const rondes = Number(attr(afleiding, "iteration-count") ?? 1024);
  if (!(rondes > 0) || rondes > 10_000_000)
    throw new Error(i18next.t("import:errors.tooManyHashRounds"));
  const kop = element(gegevens, "encryption-data");
  const som = attr(kop, "checksum");
  const soort = kort(attr(kop, "checksum-type") ?? "").toUpperCase();
  const controle: Onderdeel["controle"] = !som
    ? undefined
    : soort === "SHA256-1K"
      ? { hash: "SHA-256", lengte: 1024, waarde: b64(som) }
      : soort === "SHA1/1K"
        ? { hash: "SHA-1", lengte: 1024, waarde: b64(som) }
        : soort === "SHA1"
          ? { hash: "SHA-1", lengte: Infinity, waarde: b64(som) }
          : undefined;
  return {
    pad,
    iv: b64(attr(algoritme, "initialisation-vector") ?? ""),
    zout: b64(attr(afleiding, "salt") ?? ""),
    rondes,
    sleutelgrootte: Number(bits) / 8,
    beginsleutel: beginnaam === "SHA256" ? "SHA-256" : "SHA-1",
    controle,
  };
}

/**
 * Herkent een versleuteld ODF-pakket; null als het bestand geen zip is of
 * geen versleutelde onderdelen heeft. Gooit een fout met uitleg bij een
 * schema dat de app niet kan openen.
 */
export function herkenOdfVersleuteling(
  bytes: Uint8Array,
): OdfVersleuteling | null {
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) return null;
  let manifest: string;
  try {
    const gevonden = unzipSync(bytes, { filter: (f) => f.name === MANIFEST });
    if (!gevonden[MANIFEST]) return null;
    manifest = strFromU8(gevonden[MANIFEST]);
  } catch {
    return null;
  }
  if (!manifest.includes("manifest:encryption-data")) return null;
  const onderdelen: Onderdeel[] = [];
  const ingang =
    /<manifest:file-entry\b([^>]*?)(?:\/>|>([\s\S]*?)<\/manifest:file-entry>)/g;
  for (const [, kop, inhoud] of manifest.matchAll(ingang)) {
    if (!inhoud?.includes("manifest:encryption-data")) continue;
    const pad = (attr(kop, "full-path") ?? "")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&amp;/g, "&");
    onderdelen.push(leesOnderdeel(pad, inhoud));
  }
  return onderdelen.length ? { bytes, manifest, onderdelen } : null;
}

/**
 * Ontsleutelt alle onderdelen en geeft een gewoon, onversleuteld ODF-pakket
 * terug; gooit VerkeerdWachtwoord bij een fout wachtwoord.
 */
export async function ontsleutelOdf(
  versleuteling: OdfVersleuteling,
  wachtwoord: string,
): Promise<Uint8Array> {
  const bestanden = unzipSync(versleuteling.bytes);
  const beginsleutels = new Map<Hash, CryptoKey>();
  for (const deel of versleuteling.onderdelen) {
    const data = bestanden[deel.pad];
    if (!data) continue;
    let begin = beginsleutels.get(deel.beginsleutel);
    if (!begin) {
      begin = await subtle().importKey(
        "raw",
        await subtle().digest(deel.beginsleutel, buffer(strToU8(wachtwoord))),
        "PBKDF2",
        false,
        ["deriveBits"],
      );
      beginsleutels.set(deel.beginsleutel, begin);
    }
    const sleutel = new Uint8Array(
      await subtle().deriveBits(
        {
          name: "PBKDF2",
          hash: "SHA-1",
          salt: buffer(deel.zout),
          iterations: deel.rondes,
        },
        begin,
        deel.sleutelgrootte * 8,
      ),
    );
    const ruw = await aesOntsleutel(sleutel, deel.iv, data);
    // Opvulling: de laatste byte geeft het aantal opvulbytes (1–16).
    const opvulling = ruw[ruw.length - 1];
    if (!opvulling || opvulling > 16 || opvulling > ruw.length)
      throw new VerkeerdWachtwoord();
    const gecomprimeerd = ruw.subarray(0, ruw.length - opvulling);
    if (deel.controle) {
      const som = new Uint8Array(
        await subtle().digest(
          deel.controle.hash,
          buffer(gecomprimeerd.subarray(0, deel.controle.lengte)),
        ),
      );
      if (!gelijk(som, deel.controle.waarde)) throw new VerkeerdWachtwoord();
    }
    try {
      bestanden[deel.pad] = inflateSync(gecomprimeerd);
    } catch (oorzaak) {
      // Zonder controlesom blijkt een fout wachtwoord pas bij het uitpakken.
      if (!deel.controle) throw new VerkeerdWachtwoord();
      throw oorzaak;
    }
  }
  bestanden[MANIFEST] = strToU8(
    versleuteling.manifest.replace(
      /<manifest:encryption-data\b[\s\S]*?<\/manifest:encryption-data>\s*/g,
      "",
    ),
  );
  // Het mimetype hoort als eerste en ongecomprimeerd in het pakket.
  const { mimetype, ...rest } = bestanden;
  return zipSync({
    ...(mimetype && { mimetype: [mimetype, { level: 0 as const }] }),
    ...rest,
  });
}
