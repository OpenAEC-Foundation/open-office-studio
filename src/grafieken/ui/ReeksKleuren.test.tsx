import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { strToU8, unzipSync, zipSync } from "fflate";
import i18next from "../../i18n/config";
import { PALET, kleurVan, standaardModel } from "../model.ts";
import { leesGrafiek, leesThemakleuren, voegGrafiekToeDocx } from "../documenten.ts";
import { ReeksKleuren, gekozenKleur, kleurstalen } from "./ReeksKleuren.tsx";

const lees = (pad: string) => new Uint8Array(readFileSync(pad));
const model = () =>
  standaardModel({
    categorieen: ["2025", "2026"],
    reeksen: [
      { naam: "Beton", waarden: [1, 2], kleur: "112233" },
      { naam: "Staal", waarden: [3, 4] },
    ],
  });

describe("kleur per reeks in het grafiekvenster (#66)", () => {
  it("leest de accentkleuren uit het thema van een document", () => {
    const bytes = lees("public/templates/nieuw.xlsx");
    const delen = unzipSync(bytes);
    const thema =
      '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:themeElements><a:clrScheme name="Proef">' +
      '<a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1>' +
      '<a:accent1><a:srgbClr val="aa0000"/></a:accent1><a:accent2><a:srgbClr val="00AA00"/></a:accent2>' +
      '<a:accent3><a:sysClr val="window" lastClr="0000AA"/></a:accent3><a:accent4><a:srgbClr val="fout"/></a:accent4>' +
      "</a:clrScheme></a:themeElements></a:theme>";
    const metThema = zipSync({ ...delen, "xl/theme/theme1.xml": strToU8(thema) });
    expect(leesThemakleuren(metThema)).toEqual(["AA0000", "00AA00", "0000AA"]);
    // Zonder thema of met een onleesbaar pakket: geen stalen uit het thema.
    const zonder = { ...delen };
    delete zonder["xl/theme/theme1.xml"];
    expect(leesThemakleuren(zipSync(zonder))).toEqual([]);
    expect(leesThemakleuren(new Uint8Array([1, 2, 3]))).toEqual([]);
  });
  it("leest het thema van de voorbeelddocumenten", () => {
    for (const pad of ["docs/voorbeelden/Ontwerpnotitie.docx", "docs/voorbeelden/Ontwerpvisie.pptx"]) {
      const kleuren = leesThemakleuren(lees(pad));
      expect(kleuren.every((k) => /^[0-9A-F]{6}$/.test(k))).toBe(true);
    }
  });
  it("zet de themakleuren vóór het eigen palet, zonder dubbele", () => {
    expect(kleurstalen()).toEqual(PALET);
    expect(kleurstalen(["d97706", "ABCDEF"])).toEqual(["D97706", "ABCDEF", ...PALET.slice(1)]);
  });
  it("een keuze, ook ‘automatisch’, gaat voor de bestaande kleur", () => {
    const keuzes = new Map<string, string | undefined>([["a", "445566"], ["b", undefined]]);
    expect(gekozenKleur(keuzes, "a", "112233")).toBe("445566");
    expect(gekozenKleur(keuzes, "b", "112233")).toBeUndefined();
    expect(gekozenKleur(keuzes, "c", "112233")).toBe("112233");
  });
  it("toont per reeks stalen, de huidige kleur als gekozen en een vrije kleur", () => {
    const m = model();
    const html = renderToStaticMarkup(
      <ReeksKleuren
        reeksen={m.reeksen}
        sleutel={(_r, i) => String(i)}
        kleurVan={(i) => kleurVan(m, i)}
        thema={["112233"]}
        wijzig={() => {}}
      />,
    );
    expect(html).toContain(i18next.t("charts:dialog.colorFor", { name: "Beton" }));
    expect(html).toContain(i18next.t("charts:dialog.themeColor", { color: "#112233" }));
    expect(html).toContain(i18next.t("charts:dialog.paletteColor", { color: `#${PALET[0]}` }));
    // Beton heeft de themakleur, Staal de tweede paletkleur.
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(2);
    expect(html).toContain('value="#112233"');
    expect(html).toContain(`value="#${PALET[1].toLowerCase()}"`);
    // ‘Automatisch’ kan alleen bij een reeks met een eigen kleur.
    expect(html.match(/disabled=""/g)).toHaveLength(1);
  });
  it("de gekozen kleur komt in de grafiek-XML en blijft na opnieuw lezen", () => {
    const m = model();
    m.reeksen[1].kleur = gekozenKleur(new Map([["1", "0E7490"]]), "1", undefined);
    const r = voegGrafiekToeDocx(lees("docs/voorbeelden/Ontwerpnotitie.docx"), m);
    expect(leesGrafiek(r.bytes, r.chartPad).model.reeksen.map((x) => x.kleur)).toEqual(["112233", "0E7490"]);
  });
});
