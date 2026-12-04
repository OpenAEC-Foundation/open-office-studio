/** Welk grafiekblad uit het bestand hoort bij een blad in de geopende werkmap. */

export interface BladStand {
  naam: string;
  /** Een grafiekblad is voor de rekenkern geen bewerkbaar werkblad. */
  bewerkbaar: boolean;
}

/**
 * Het grafiekblad (uit `geladen`, in bestandsvolgorde) voor het blad op
 * `index`. De naam is leidend, zodat verplaatsen van bladen niets uitmaakt.
 * Na hernoemen klopt de naam niet meer: dan worden de overgebleven
 * grafiekbladen op volgorde gekoppeld aan de niet-bewerkbare bladen met een
 * onbekende naam.
 */
export function kiesGrafiekblad<T extends { naam: string }>(geladen: T[], bladen: BladStand[], index: number): T | null {
  const blad = bladen[index];
  if (!blad || !geladen.length) return null;
  const gelijk = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const opNaam = geladen.find((g) => gelijk(g.naam, blad.naam));
  if (opNaam) return opNaam;
  if (blad.bewerkbaar) return null;
  const over = geladen.filter((g) => !bladen.some((b) => gelijk(b.naam, g.naam)));
  const onbekend = bladen.filter((b) => !b.bewerkbaar && !geladen.some((g) => gelijk(g.naam, b.naam)));
  return over[onbekend.indexOf(blad)] ?? null;
}
