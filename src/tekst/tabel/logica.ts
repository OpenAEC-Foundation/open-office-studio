/**
 * Rekenwerk voor de tabelindeling (#48), los van de engine zodat het getest
 * kan worden: kolombreedtes verdelen en passend maken, sorteren en tekst ↔
 * tabel. Breedtes zijn in twips (1/20 punt, 1/1440 inch).
 */

export const TWIPS_PER_CM = 1440 / 2.54;
export const TWIPS_PER_PX = 15;
/** Kleinste kolombreedte die we instellen (ongeveer 0,4 cm). */
export const MIN_KOLOM = 230;

export const cmNaarTwips = (cm: number) => Math.round(cm * TWIPS_PER_CM);
export const twipsNaarCm = (twips: number) => Math.round((twips / TWIPS_PER_CM) * 100) / 100;

/** Kolommen `van`..`tot` (inclusief) krijgen samen dezelfde breedte, gelijk verdeeld. */
/** `aantal` gelijke kolommen (hele twips) die samen precies `breedte` zijn. */
export function gelijkeKolommen(breedte: number, aantal: number): number[] {
  const n = Math.max(1, Math.floor(aantal));
  const totaal = Math.max(Math.round(breedte), MIN_KOLOM * n);
  const elk = Math.floor(totaal / n);
  return Array.from({ length: n }, (_, i) => elk + (i === n - 1 ? totaal - elk * n : 0));
}

/** Pagina uit de indeling van de engine (maten in pixels). */
export interface IndelingPagina {
  size?: { w: number; h: number };
  margins?: { left: number; right: number };
  fragments: { kind: string; blockId?: string; pmStart?: number; pmEnd?: number }[];
}

/**
 * Tekstbreedte (twips) van de pagina waarop documentpositie `positie` staat,
 * of null als geen pagina die positie bevat. Zo krijgt een nieuwe tabel de
 * breedte van zijn eigen sectie (A4, Letter, smalle marges, liggend …).
 */
export function tekstbreedteOpPagina(paginas: readonly IndelingPagina[], positie: number | null | undefined): number | null {
  if (positie === null || positie === undefined) return null;
  for (const p of paginas) {
    if (!p.size || !p.margins) continue;
    if (p.fragments.some((f) => f.pmStart !== undefined && f.pmEnd !== undefined && f.pmStart <= positie && positie <= f.pmEnd))
      return Math.round((p.size.w - p.margins.left - p.margins.right) * TWIPS_PER_PX);
  }
  return null;
}

export function verdeelKolommen(breedtes: readonly number[], van = 0, tot = breedtes.length - 1): number[] {
  const a = Math.max(0, Math.min(van, tot));
  const b = Math.min(breedtes.length - 1, Math.max(van, tot));
  if (b <= a) {
    // Eén kolom geselecteerd: Word verdeelt dan de hele tabel.
    return breedtes.length > 1 && (a !== 0 || b !== breedtes.length - 1)
      ? verdeelKolommen(breedtes, 0, breedtes.length - 1)
      : [...breedtes];
  }
  const som = breedtes.slice(a, b + 1).reduce((x, y) => x + y, 0);
  const aantal = b - a + 1;
  const elk = Math.floor(som / aantal);
  const rest = som - elk * aantal;
  return breedtes.map((w, i) => (i < a || i > b ? w : elk + (i === b ? rest : 0)));
}

/** Schaalt de kolommen evenredig naar `beschikbaar` twips (passend in het venster). */
export function passendInVenster(breedtes: readonly number[], beschikbaar: number): number[] {
  if (!breedtes.length || beschikbaar <= 0) return [...breedtes];
  const totaal = Math.max(Math.round(beschikbaar), MIN_KOLOM * breedtes.length);
  const gewichten = breedtes.map(w => Math.max(w, 1));
  const uit = breedtes.map(() => MIN_KOLOM);
  let vrij = gewichten.map((_, i) => i);
  let ruimte = totaal;
  // Eerst te smalle kolommen vastzetten. Hun minimum mag niet uitsluitend
  // van de laatste kolom worden afgetrokken: die kan zelf al minimaal zijn.
  while (vrij.length) {
    const som = vrij.reduce((n, i) => n + gewichten[i], 0);
    const klein = vrij.filter(i => gewichten[i] / som * ruimte < MIN_KOLOM);
    if (klein.length) {
      ruimte -= klein.length * MIN_KOLOM;
      const vast = new Set(klein);
      vrij = vrij.filter(i => !vast.has(i));
      continue;
    }
    let rest = ruimte;
    for (const [positie, i] of vrij.entries()) {
      uit[i] = positie === vrij.length - 1 ? rest : Math.floor(gewichten[i] / som * ruimte);
      rest -= uit[i];
    }
    break;
  }
  return uit;
}

/**
 * Passend bij de inhoud, zoals AutoAanpassen in Word: elke kolom krijgt zijn
 * langste regel (`maximum`); past dat niet, dan krijgt elke kolom minstens zijn
 * langste woord (`minimum`) en wordt de rest naar verhouding verdeeld.
 * `marge` is de linker- plus rechtercelmarge per kolom.
 */
export function passendBijInhoud(
  minimum: readonly number[],
  maximum: readonly number[],
  beschikbaar: number,
  marge = 216,
): number[] {
  const min = minimum.map((w, i) => Math.max(MIN_KOLOM, Math.ceil(w + marge), Math.ceil(Math.min(w, maximum[i] ?? w) + marge)));
  const max = maximum.map((w, i) => Math.max(min[i], Math.ceil(w + marge)));
  const somMax = max.reduce((x, y) => x + y, 0);
  if (somMax <= beschikbaar || beschikbaar <= 0) return max;
  const somMin = min.reduce((x, y) => x + y, 0);
  if (somMin >= beschikbaar) return passendInVenster(min, beschikbaar);
  const ruimte = beschikbaar - somMin;
  const extra = max.map((w, i) => w - min[i]);
  const somExtra = extra.reduce((x, y) => x + y, 0) || 1;
  const uit = min.map((w, i) => w + Math.floor((extra[i] / somExtra) * ruimte));
  uit[uit.length - 1] += beschikbaar - uit.reduce((x, y) => x + y, 0);
  return uit;
}

/** Gemiddelde hoogte in twips voor ‘Rijen gelijk verdelen’. */
export function gemiddeldeRijhoogte(totaalPx: number, rijen: number) {
  if (rijen <= 0 || !(totaalPx > 0)) return null;
  return Math.max(1, Math.round((totaalPx / rijen) * TWIPS_PER_PX));
}

// ---------------------------------------------------------------------------
// Sorteren

export type Sorteersoort = "tekst" | "getal" | "datum";
export interface Sorteersleutel {
  kolom: number;
  soort: Sorteersoort;
  aflopend?: boolean;
}

/** Getal in Nederlandse of Engelse schrijfwijze, ook met valutateken of procent. */
export function leesGetal(tekst: string): number | null {
  const delen = /^([€$£]?)\s*([+-]?(?:[\d.,]|[ \u00a0\u202f](?=\d))+)(e[+-]?\d+)?\s*([€$£%]?)$/i.exec(tekst.trim());
  if (!delen || (delen[1] && delen[4])) return null;
  let getal = delen[2];
  // Spaces between digits are meaningful only in complete groups of three.
  if (/[ \u00a0\u202f]/.test(getal)) {
    if (!/^[+-]?\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d+)?$/.test(getal)) return null;
    getal = getal.replace(/[ \u00a0\u202f]/g, "");
  }
  if (/^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)$/.test(getal) ||
      /^[+-]?\d{1,3}(?:,\d{3}){2,}$/.test(getal)) getal = getal.replace(/,/g, "");
  else if (/^[+-]?\d{1,3}(?:\.\d{3})+(?:,\d+)$/.test(getal) ||
      /^[+-]?\d{1,3}(?:\.\d{3}){2,}$/.test(getal)) getal = getal.replace(/\./g, "").replace(",", ".");
  else if (/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(getal)) getal = getal.replace(",", ".");
  else return null;
  const n = Number(getal + (delen[3] ?? ""));
  return Number.isFinite(n) ? n : null;
}

/** Date.UTC normaliseert ongeldige dagen/maanden en verschuift jaren 0–99. */
function kalenderdatum(jaar: number, maand: number, dag: number): number | null {
  if (jaar < 1 || maand < 1 || maand > 12 || dag < 1 || dag > 31) return null;
  const datum = new Date(0);
  datum.setUTCFullYear(jaar, maand - 1, dag);
  return datum.getUTCFullYear() === jaar && datum.getUTCMonth() === maand - 1 && datum.getUTCDate() === dag
    ? datum.getTime() : null;
}

/** Datum als dd-mm-jjjj, d/m/jj of jjjj-mm-dd; als tijdstip (ms) of null. */
export function leesDatum(tekst: string): number | null {
  const t = tekst.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (m) return kalenderdatum(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})([-/.])(\d{1,2})\2(\d{2}|\d{4})$/.exec(t);
  if (m) {
    const jaar = m[4].length === 2 ? 2000 + +m[4] : +m[4];
    return kalenderdatum(jaar, +m[3], +m[1]);
  }
  const maanden = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
  m = /^(\d{1,2})\s+([a-z]{3,})\.?\s+(\d{4})$/i.exec(t);
  if (m) {
    const naam = m[2].toLowerCase();
    const maand = maanden.findIndex((voluit) => naam === voluit || naam === voluit.slice(0, 3) || (naam === "mrt" && voluit === "maart"));
    if (maand >= 0) return kalenderdatum(+m[3], maand + 1, +m[1]);
  }
  return null;
}

const vergelijker = new Intl.Collator("nl", { numeric: true, sensitivity: "base" });

/**
 * Volgorde van de rijen na sorteren (indexen in `rijen`). Lege of onleesbare
 * waarden komen bij oplopend sorteren achteraan, zoals in Word. De sortering is
 * stabiel. `kopregels` rijen bovenaan blijven staan.
 */
export function sorteerVolgorde(rijen: readonly (readonly string[])[], sleutels: readonly Sorteersleutel[], kopregels = 0): number[] {
  const vast = rijen.slice(0, kopregels).map((_, i) => i);
  const rest = rijen.map((_, i) => i).slice(kopregels);
  const waarde = (rij: number, s: Sorteersleutel) => {
    const tekst = (rijen[rij][s.kolom] ?? "").trim();
    if (s.soort === "getal") return leesGetal(tekst);
    if (s.soort === "datum") return leesDatum(tekst);
    return tekst || null;
  };
  rest.sort((a, b) => {
    for (const s of sleutels) {
      const x = waarde(a, s),
        y = waarde(b, s);
      if (x === null && y === null) continue;
      if (x === null) return 1;
      if (y === null) return -1;
      const v = typeof x === "number" && typeof y === "number" ? x - y : vergelijker.compare(String(x), String(y));
      if (v !== 0) return s.aflopend ? -v : v;
    }
    return a - b;
  });
  return [...vast, ...rest];
}

/** Raadt het sorteertype van een kolom: getal of datum als bijna alles dat is. */
export function raadSoort(waarden: readonly string[]): Sorteersoort {
  const gevuld = waarden.map((w) => w.trim()).filter(Boolean);
  if (!gevuld.length) return "tekst";
  if (gevuld.every((w) => leesDatum(w) !== null)) return "datum";
  if (gevuld.every((w) => leesGetal(w) !== null && /^[-+€$£\s\d.,%]+$/.test(w))) return "getal";
  return "tekst";
}

// ---------------------------------------------------------------------------
// Tekst ↔ tabel

export type Scheiding = "tab" | "puntkomma" | "komma" | "alinea" | { teken: string };

export function scheidingsteken(scheiding: Scheiding) {
  if (typeof scheiding === "object") return scheiding.teken || "\t";
  return { tab: "\t", puntkomma: ";", komma: ",", alinea: "\n" }[scheiding];
}

/** Raadt het scheidingsteken in geselecteerde alinea's. */
export function raadScheiding(alineas: readonly string[]): Scheiding {
  const telling = (teken: string) => alineas.filter((a) => a.includes(teken)).length;
  if (telling("\t") >= Math.max(1, alineas.length / 2)) return "tab";
  if (telling(";") >= Math.max(1, alineas.length / 2)) return "puntkomma";
  if (telling(",") === alineas.length && alineas.length > 0) return "komma";
  return alineas.length > 1 && telling("\t") === 0 ? "alinea" : "tab";
}

/**
 * Cellen uit alinea's. Bij ‘alinea’ wordt elke alinea één cel, gevuld per rij
 * van `kolommen` breed. Anders is elke alinea een rij; korte rijen worden
 * aangevuld tot het grootste aantal kolommen.
 */
export function tekstNaarCellen(alineas: readonly string[], scheiding: Scheiding, kolommen?: number): string[][] {
  if (!alineas.length) return [];
  if (scheiding === "alinea") {
    const breed = Math.max(1, kolommen ?? 1);
    const rijen: string[][] = [];
    for (let i = 0; i < alineas.length; i += breed) {
      const rij = alineas.slice(i, i + breed).map(String);
      while (rij.length < breed) rij.push("");
      rijen.push(rij);
    }
    return rijen;
  }
  const teken = scheidingsteken(scheiding);
  const rijen = alineas.map((a) => a.split(teken));
  const breed = kolommen ?? Math.max(...rijen.map((r) => r.length));
  return rijen.map((r) => {
    const rij = r.slice(0, breed);
    if (r.length > breed) rij[breed - 1] = r.slice(breed - 1).join(teken);
    while (rij.length < breed) rij.push("");
    return rij;
  });
}

/** Tabel naar alinea's: per rij de cellen met het scheidingsteken ertussen. */
export function cellenNaarTekst(rijen: readonly (readonly string[])[], scheiding: Scheiding): string[] {
  if (scheiding === "alinea") return rijen.flatMap((r) => r.map((c) => c));
  const teken = scheidingsteken(scheiding);
  return rijen.map((r) => r.map((c) => c.replace(/\n/g, " ")).join(teken));
}

// ---------------------------------------------------------------------------
// Celgegevens uit de engine (Yrs-tabelpayload)

export interface TabelCelPayload {
  story: string;
  tcPr?: Record<string, unknown>;
}
export interface TabelRijPayload {
  cells: TabelCelPayload[];
  trPr?: Record<string, unknown>;
}
export interface TabelPayload {
  grid?: number[];
  rows: TabelRijPayload[];
  tblPr?: Record<string, unknown>;
}

/** Rij-eigenschappen bijwerken; `cantSplit` leeft in `_originalFormatting`. */
export function rijMet(tr: Record<string, unknown> | undefined, wijziging: {
  kopregel?: boolean;
  nietAfbreken?: boolean;
  hoogte?: number | null;
  regel?: "auto" | "atLeast" | "exact";
}) {
  const uit: Record<string, unknown> = { ...(tr ?? {}) };
  const origineel: Record<string, unknown> = { ...((uit._originalFormatting as Record<string, unknown>) ?? {}) };
  if (wijziging.kopregel !== undefined) {
    uit.isHeader = wijziging.kopregel;
    if (wijziging.kopregel) origineel.header = true;
    else delete origineel.header;
  }
  if (wijziging.nietAfbreken !== undefined) {
    if (wijziging.nietAfbreken) origineel.cantSplit = true;
    else delete origineel.cantSplit;
    delete uit.cantSplit;
  }
  if (wijziging.hoogte !== undefined) {
    if (wijziging.hoogte === null || wijziging.regel === "auto") {
      delete uit.height;
      delete uit.heightRule;
      delete origineel.height;
      delete origineel.heightRule;
    } else {
      uit.height = Math.round(wijziging.hoogte);
      uit.heightRule = wijziging.regel ?? "atLeast";
      origineel.height = { type: "dxa", value: Math.round(wijziging.hoogte) };
      origineel.heightRule = wijziging.regel ?? "atLeast";
    }
  }
  if (Object.keys(origineel).length) uit._originalFormatting = origineel;
  else delete uit._originalFormatting;
  return uit;
}

export function rijNietAfbreken(tr: Record<string, unknown> | undefined) {
  const o = tr?._originalFormatting as Record<string, unknown> | undefined;
  return o?.cantSplit === true || tr?.cantSplit === true;
}

// ---------------------------------------------------------------------------
// Formule: som van de cellen boven, links, onder of rechts (zoals =SUM(ABOVE))

export type SomRichting = "boven" | "links" | "onder" | "rechts";

/**
 * Som van de getallen naast cel (`rij`, `kolom`) in een richting, zoals
 * Word `=SUM(ABOVE)`: aaneengesloten cellen met een getal; een cel zonder
 * getal (zoals een kopregel) sluit de reeks af, lege cellen direct naast de
 * cel worden overgeslagen. Null zonder getallen.
 */
export function somVan(teksten: readonly (readonly string[])[], rij: number, kolom: number, richting: SomRichting) {
  const [dr, dk] = richting === "boven" ? [-1, 0] : richting === "onder" ? [1, 0] : richting === "links" ? [0, -1] : [0, 1];
  let som = 0;
  let aantal = 0;
  for (let r = rij + dr, k = kolom + dk; r >= 0 && r < teksten.length && k >= 0 && k < (teksten[r]?.length ?? 0); r += dr, k += dk) {
    const tekst = teksten[r][k]?.trim() ?? "";
    if (!tekst) {
      if (aantal) break;
      continue;
    }
    const n = leesGetal(tekst);
    if (n === null) break;
    som += n;
    aantal++;
  }
  return aantal ? { som: Math.round(som * 1e9) / 1e9, aantal } : null;
}

// ---------------------------------------------------------------------------
// Tekstterugloop rond de tabel (`w:tblpPr`, in de payload `tblPr.floating`)

export type OmloopPositie = "left" | "center" | "right";
export type Omloop = { soort: "geen" } | { soort: "rondom"; positie: OmloopPositie; afstand: number };

/** Grootste afstand tot de omringende tekst die het bestandsformaat toelaat (twips). */
export const MAX_OMLOOP_AFSTAND = 31680;

/**
 * Terugloop uit de tabeleigenschappen. Een tabel met een vaste horizontale
 * plek (geen links/midden/rechts) leest als ‘links’. De afstand is die aan de
 * linkerkant, anders die aan de rechterkant (twips).
 */
export function leesOmloop(tblPr: Record<string, unknown> | undefined): Omloop {
  const zwevend = tblPr?.floating;
  if (!zwevend || typeof zwevend !== "object") return { soort: "geen" };
  const { tblpXSpec, leftFromText, rightFromText } = zwevend as Record<string, unknown>;
  const afstand = Number(leftFromText ?? rightFromText ?? 0);
  return {
    soort: "rondom",
    positie: tblpXSpec === "center" || tblpXSpec === "right" ? tblpXSpec : "left",
    afstand: Number.isFinite(afstand) ? afstand : 0,
  };
}

/**
 * Tabeleigenschappen met de terugloop bijgewerkt. ‘Rondom’ zet de tabel links,
 * midden of rechts ten opzichte van de marge, met links en rechts dezelfde
 * afstand tot de tekst; de verticale plek en de afstand boven en onder
 * blijven. ‘Geen’ haalt de zwevende plaatsing weg. De kopie in
 * `_originalFormatting` (van een geopend bestand) gaat mee, zodat opslaan
 * niet de oude stand terugzet.
 */
export function tabelMetOmloop(tblPr: Record<string, unknown> | undefined, omloop: Omloop) {
  const uit: Record<string, unknown> = { ...(tblPr ?? {}) };
  const origineel = uit._originalFormatting ? { ...(uit._originalFormatting as Record<string, unknown>) } : null;
  if (omloop.soort === "geen") {
    delete uit.floating;
    delete origineel?.floating;
    delete origineel?.overlap;
  } else {
    const afstand = Math.max(0, Math.min(MAX_OMLOOP_AFSTAND, Math.round(omloop.afstand)));
    // Nieuw: 1 twip onder de ankeralinea, zodat de tabel op zijn plaats in de tekst blijft.
    const zwevend: Record<string, unknown> = { ...((uit.floating as Record<string, unknown> | undefined) ?? { vertAnchor: "text", tblpY: 1 }) };
    delete zwevend.tblpX;
    Object.assign(zwevend, { horzAnchor: "margin", tblpXSpec: omloop.positie, leftFromText: afstand, rightFromText: afstand });
    uit.floating = zwevend;
    if (origineel) origineel.floating = { ...zwevend };
  }
  if (origineel) uit._originalFormatting = origineel;
  return uit;
}
