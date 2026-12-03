/** Kleur per reeks kiezen: stalen uit het documentthema (of het eigen palet) en een vrije kleur. */
import { useTranslation } from "react-i18next";
import { PALET, type Reeks } from "../model.ts";

const HEX = /^[0-9A-Fa-f]{6}$/;

/** Stalen: eerst de themakleuren van het document, dan het eigen palet; zonder dubbele. */
export function kleurstalen(thema: readonly string[] = []): string[] {
  const uit: string[] = [];
  for (const k of [...thema, ...PALET]) {
    const kleur = k.toUpperCase();
    if (HEX.test(kleur) && !uit.includes(kleur)) uit.push(kleur);
  }
  return uit;
}

/**
 * De reekskleur na de keuzes in het venster: een keuze (ook ‘automatisch’ = undefined)
 * gaat voor de kleur die de reeks al had.
 */
export function gekozenKleur(
  keuzes: ReadonlyMap<string, string | undefined>,
  sleutel: string,
  bestaand: string | undefined,
): string | undefined {
  return keuzes.has(sleutel) ? keuzes.get(sleutel) : bestaand;
}

export function ReeksKleuren({
  reeksen,
  sleutel,
  kleurVan,
  thema,
  wijzig,
}: {
  reeksen: Reeks[];
  sleutel: (r: Reeks, i: number) => string;
  /** De getoonde kleur van reeks i (de gekozen of de automatische). */
  kleurVan: (i: number) => string;
  thema?: readonly string[];
  wijzig: (sleutel: string, kleur: string | undefined) => void;
}) {
  const { t } = useTranslation("charts");
  const stalen = kleurstalen(thema);
  return (
    <>
      {reeksen.map((r, i) => {
        const key = sleutel(r, i),
          huidig = kleurVan(i).toUpperCase();
        return (
          <div key={key} className="grafiek-reekskleur" role="group" aria-label={t("dialog.colorFor", { name: r.naam })}>
            <span className="grafiek-reekskleur-naam">{r.naam}</span>
            <div className="grafiek-stalen">
              {stalen.map((k, j) => (
                <button
                  key={k}
                  type="button"
                  className="grafiek-staal"
                  style={{ background: `#${k}` }}
                  aria-pressed={huidig === k}
                  aria-label={t(j < (thema?.length ?? 0) ? "dialog.themeColor" : "dialog.paletteColor", { color: `#${k}` })}
                  title={`#${k}`}
                  onClick={() => wijzig(key, k)}
                />
              ))}
              <input
                type="color"
                className="grafiek-staal-vrij"
                aria-label={t("dialog.customColor", { name: r.naam })}
                title={t("dialog.customColor", { name: r.naam })}
                value={`#${huidig.toLowerCase()}`}
                onChange={(e) => wijzig(key, e.target.value.slice(1).toUpperCase())}
              />
              <button type="button" className="grafiek-staal-auto" onClick={() => wijzig(key, undefined)} disabled={!r.kleur}>
                {t("dialog.colorAutomatic")}
              </button>
            </div>
          </div>
        );
      })}
    </>
  );
}
