/**
 * Afbeeldingen die in de desktopapp op een open document worden gesleept (#17).
 * De schil meldt alleen paden en een schermpunt; de inhoud komt daarna bestand
 * voor bestand binnen via de route van de systeembestanden. Dit houdt de
 * neerzetting bij tot alle beelden gelezen zijn en geeft ze dan aan de editor
 * onder het punt, dezelfde ontvanger als bij slepen in de browser.
 */

const SOORTEN: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  bmp: "image/bmp",
  webp: "image/webp",
  // Wordt bij het invoegen omgezet naar PNG.
  svg: "image/svg+xml",
};

/** Zo lang mag de inhoud na het loslaten op zich laten wachten. */
const GELDIG_MS = 30_000;

export interface Punt {
  x: number;
  y: number;
}

/** Neemt de editor beelden aan op dit punt? Dan de functie die ze invoegt. */
export type Beeldontvanger = (punt: Punt) => ((bestanden: File[]) => void) | null;

/** Mediatype van een beeldbestand dat een document kan opnemen; anders null. */
export function beeldsoort(naam: string): string | null {
  return SOORTEN[/\.([^.\\/]+)$/.exec(naam)?.[1]?.toLowerCase() ?? ""] ?? null;
}

/** Schermpunt van de schil (fysieke pixels) als punt in CSS-pixels. */
export function cssPunt(positie: Punt, pixelverhouding: number): Punt {
  const deler = pixelverhouding > 0 ? pixelverhouding : 1;
  return { x: positie.x / deler, y: positie.y / deler };
}

export function maakBeeldNeerzetten() {
  const ontvangers = new Set<Beeldontvanger>();
  let wachtend: {
    punt: Punt;
    namen: string[];
    tot: number;
    bestanden: File[];
    zet: ((bestanden: File[]) => void) | null;
  } | null = null;

  return {
    /** Een zichtbare editor meldt zich aan; de teruggegeven functie meldt hem af. */
    meldAan(ontvanger: Beeldontvanger) {
      ontvangers.add(ontvanger);
      return () => void ontvangers.delete(ontvanger);
    },

    /** De schil meldt een neerzetting; alleen als alles een afbeelding is, wacht ze op haar inhoud. */
    noteer(paden: readonly string[], positie: Punt, pixelverhouding: number, nu = Date.now()) {
      const namen = paden.map((pad) => pad.split(/[\\/]/).pop() ?? "");
      wachtend =
        namen.length && namen.every(beeldsoort)
          ? { punt: cssPunt(positie, pixelverhouding), namen, tot: nu + GELDIG_MS, bestanden: [], zet: null }
          : null;
    },

    /**
     * Hoort dit bestand bij een neerzetting op een document? Dan wordt het
     * gelezen en ingevoegd zodra het laatste beeld binnen is, en is het
     * antwoord waar. Anders opent de app het zoals altijd.
     */
    async neem(naam: string, lees: () => Promise<Uint8Array>, nu = Date.now()) {
      const groep = wachtend;
      const plaats = groep?.namen.indexOf(naam) ?? -1;
      if (!groep || plaats < 0) return false;
      if (!groep.zet) {
        // Het eerste beeld beslist: ligt het punt op een document dat beelden aanneemt?
        if (nu <= groep.tot)
          for (const ontvanger of ontvangers) if ((groep.zet = ontvanger(groep.punt))) break;
        if (!groep.zet) {
          wachtend = null;
          return false;
        }
      }
      const zet = groep.zet;
      groep.namen.splice(plaats, 1);
      try {
        const bytes = await lees();
        groep.bestanden.push(new File([bytes as BlobPart], naam, { type: beeldsoort(naam) ?? "" }));
      } finally {
        // Ook na een leesfout gaan de overige beelden het document in.
        if (!groep.namen.length) {
          if (wachtend === groep) wachtend = null;
          if (groep.bestanden.length) zet(groep.bestanden);
        }
      }
      return true;
    },
  };
}

/** De neerzetting van dit venster. */
export const beeldNeerzetten = maakBeeldNeerzetten();
