import { KLEUREN, leesOntwerpMetThema, type Thema } from "./ontwerp";

export interface Themakleur {
  naam: (typeof KLEUREN)[number];
  /** `#rrggbb`, zoals een kleurveld de waarde geeft. */
  kleur: string;
}

/** De donker/licht-paren en de zes accenten; de hyperlinkkleuren blijven weg. */
export function themakleuren(thema?: Thema): Themakleur[] {
  if (!thema) return [];
  return KLEUREN.flatMap((naam, i) => {
    const kleur = thema.kleuren[i] ?? "";
    return /^(dk|lt|accent)\d$/.test(naam) && /^#[0-9a-f]{6}$/i.test(kleur)
      ? [{ naam, kleur: kleur.toLowerCase() }]
      : [];
  });
}

/** Themakleuren van de dia op `index`; leeg wanneer het thema niet leesbaar is. */
export function leesThemakleuren(bytes: Uint8Array, index: number) {
  try {
    return themakleuren(leesOntwerpMetThema(bytes, index).thema);
  } catch {
    return [];
  }
}
