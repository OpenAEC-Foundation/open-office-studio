import { startWorker } from "../startWorker";
import inventarisUrl from "./document.worker.ts?worker&url";
/**
 * Lettertypen per geopend document (#22): welke zijn vervangen (voor de
 * melding), en de lettertypebestanden die de presentatie-engine en het
 * rekenblad-canvas nodig hebben onder de oorspronkelijke naam.
 */
import * as fonts from "@betteroffice/fonts";
import type { PptxFontFace } from "@betteroffice/pptx";
import { laadSysteemLettertypen, opSysteem, systeemLettertypeBytes } from "./systeem";
import { lettertypenInDocument } from "./inventaris";
import { vervangerVoor, type Vervanging } from "./vervanging";
import { ALLE_STIJLEN as STIJLEN, binnenTijd, extraFace, isExtraFamilie, laadExtraBytes, lettertypeBasis, registreerCss } from "./catalogus";

const basis = lettertypeBasis;
/** Komt mee met de app onder precies deze naam (meegeleverd of extra). */
export const gebundeldExact = (familie: string) =>
  fonts.BUNDLED_FONTS.some((f) => f.family.toLowerCase() === familie.toLowerCase()) ||
  isExtraFamilie(familie);

export interface DocumentLettertypen {
  namen: string[];
  vervangingen: Vervanging[];
  /**
   * False als de lijst met systeemlettertypen niet op tijd binnen was: de
   * vervangingen zijn dan een voorzichtige aanname en geen vaststelling.
   */
  systeemBekend?: boolean;
}

/** Zo lang wacht het openen op de lijst met systeemlettertypen (desktop: schijfscan). */
export const SYSTEEMLIJST_TIJDSLIMIET = 5_000;

/** Ook een klein gecomprimeerd bestand kan grote stijlonderdelen bevatten. Doorzoek het buiten de UI-thread; de editor houdt de oorspronkelijke bytes. */
async function documentNamen(bytes: Uint8Array, tijdslimiet: number): Promise<string[]> {
  if (typeof Worker === "undefined") return bytes.byteLength < 1024 * 1024 ? lettertypenInDocument(bytes) : [];
  let worker: Worker;
  try {
    worker = startWorker(inventarisUrl);
  } catch {
    return [];
  }
  try {
    const resultaat = new Promise<string[]>((klaar) => {
      worker.onmessage = (bericht: MessageEvent<string[]>) => klaar(bericht.data);
      worker.onerror = () => klaar([]);
      worker.onmessageerror = () => klaar([]);
      try { worker.postMessage(bytes); }
      catch { klaar([]); }
    });
    return await binnenTijd(resultaat, tijdslimiet, []);
  } finally {
    worker.terminate();
  }
}

/**
 * Lettertypen van het document en de vervangingen voor wat hier ontbreekt.
 * Het wachten op de systeemlijst is begrensd (#370): komt die niet op tijd,
 * dan gelden de meegeleverde vervangers, zodat het document toch juist meet.
 */
export async function documentLettertypen(
  bytes: Uint8Array,
  tijdslimiet = SYSTEEMLIJST_TIJDSLIMIET,
): Promise<DocumentLettertypen> {
  const [namen, systeemBekend] = await Promise.all([
    documentNamen(bytes, tijdslimiet),
    binnenTijd(laadSysteemLettertypen().then((families) => families.length > 0, () => false), tijdslimiet, false),
  ]);
  const vervangingen = namen
    .map((naam) =>
      vervangerVoor(
        naam,
        (f) => opSysteem(f) || gebundeldExact(f),
        (f) => fonts.resolveMetricCompatFamily(f),
      ),
    )
    .filter((v): v is Vervanging => !!v);
  return { namen, vervangingen, systeemBekend };
}

async function bundelBytes(familie: string, vet: boolean, cursief: boolean) {
  const extra = extraFace(familie, vet, cursief) ?? extraFace(familie, vet, false) ?? extraFace(familie, false, false);
  if (extra) return new Uint8Array(await laadExtraBytes(extra));
  const face =
    fonts.resolveBundledFamilyFace(familie, vet, cursief) ??
    fonts.resolveBundledFamilyFace(familie, false, false);
  return face ? new Uint8Array(await fonts.loadBundledFontBytes(face, { baseUrl: basis() })) : null;
}

/**
 * Lettertypebestanden voor de presentatie-engine: van deze computer als het
 * lettertype er staat, anders de vervanger onder de oorspronkelijke naam.
 * Calibri (→ Carlito) staat er altijd bij, zoals PowerPoint terugvalt.
 */
export async function presentatieLettertypen(info: DocumentLettertypen): Promise<PptxFontFace[]> {
  const uit: PptxFontFace[] = [];
  const families = new Map<string, string | null>([["calibri", null]]);
  for (const naam of info.namen) families.set(naam.toLowerCase(), null);
  const vervanger = new Map(info.vervangingen.map((v) => [v.origineel.toLowerCase(), v.vervanger]));
  const naamVan = new Map(info.namen.map((n) => [n.toLowerCase(), n]));
  naamVan.set("calibri", naamVan.get("calibri") ?? "Calibri");
  await Promise.all(
    [...families.keys()].slice(0, 24).map(async (sleutel) => {
      const naam = naamVan.get(sleutel)!;
      const systeem = opSysteem(naam) && !gebundeldExact(naam);
      const bron = vervanger.get(sleutel) ?? (gebundeldExact(naam) ? naam : sleutel === "calibri" ? "Carlito" : null);
      for (const [vet, cursief] of STIJLEN) {
        let data: Uint8Array | null = null;
        if (systeem) {
          const b = await systeemLettertypeBytes(naam, vet, cursief);
          data = b ? new Uint8Array(b) : null;
        }
        if (!data && bron) data = await bundelBytes(bron, vet, cursief).catch(() => null);
        if (data) uit.push({ family: naam, bold: vet, italic: cursief, bytes: data });
      }
    }),
  );
  return uit;
}

/**
 * Registreert de vervangers als CSS-lettertype onder de oorspronkelijke naam,
 * zodat canvas-tekst (rekenblad) met de juiste tekenbreedtes wordt getekend.
 */
export async function registreerVervangers(info: DocumentLettertypen) {
  const vervangen = new Set(info.vervangingen.map((v) => v.origineel.toLowerCase()));
  await Promise.all([
    ...info.vervangingen.map((v) => registreerCss(v.vervanger, v.origineel)),
    // Extra lettertypen die het document bij naam noemt.
    ...info.namen
      .filter((n) => !vervangen.has(n.toLowerCase()) && isExtraFamilie(n) && !opSysteem(n))
      .map((n) => registreerCss(n)),
  ]);
}

/**
 * Een lettertype dat de gebruiker kiest bruikbaar maken voor de engine die
 * het niet zelf ophaalt: het rekenblad tekent met CSS-lettertypen, de
 * presentatie-engine krijgt de bestanden via `registerFont`.
 */
export async function presentatieFaces(familie: string): Promise<PptxFontFace[]> {
  const uit: PptxFontFace[] = [];
  const systeem = opSysteem(familie) && !gebundeldExact(familie);
  await Promise.all(
    STIJLEN.map(async ([vet, cursief]) => {
      let data: Uint8Array | null = null;
      if (systeem) {
        const b = await systeemLettertypeBytes(familie, vet, cursief);
        data = b ? new Uint8Array(b) : null;
      } else if (isExtraFamilie(familie) || fonts.resolveBundledFamilyFace(familie, false, false))
        data = await bundelBytes(familie, vet, cursief).catch(() => null);
      if (data) uit.push({ family: familie, bold: vet, italic: cursief, bytes: data });
    }),
  );
  return uit;
}
