import { readFileSync } from "node:fs";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { strToU8, unzlibSync, zipSync } from "fflate";
import {
  initWasm,
  openPresentation,
  type PresentationHandle,
} from "@betteroffice/pptx";
import { Pakket } from "../grafieken/pakket";
import { attr, kind, leesXml, zoekAlle } from "../grafieken/xml";
import {
  leesOntwerp,
  leesOntwerpMetThema,
  leesThmx,
  pasThemaToe,
  schrijfAchtergrond,
  themaAchtergrond,
  KLEUREN,
  THEMAS,
  valideerThema,
} from "./ontwerp";
import {
  bewaardeOrganisatieThemas,
  themaBestanden,
  verwijderOrganisatieThema,
  voegOrganisatieThemaToe,
} from "./organisatieThemas";
import { patroonPng, PATRONEN } from "./patroon";
import { leesThemaBestand, schrijfThemaBestand } from "./themaBestand";
import {
  keuzesNaThema,
  onthoudThemakeuze,
  themakeuzes,
  voegKeuzesSamen,
  zetThemakeuzesOm,
} from "./themakeuzes";
import { leesThemakleuren } from "./themakleuren";

beforeAll(async () =>
  initWasm(
    readFileSync(
      "node_modules/@betteroffice/pptx/dist/generated/pptx_wasm_bg.wasm",
    ),
  ),
);
const handles: PresentationHandle[] = [];
afterEach(() => handles.splice(0).forEach((h) => h.dispose()));
const bron = () =>
  new Uint8Array(readFileSync("docs/voorbeelden/Ontwerpvisie.pptx"));
const opent = (bytes: Uint8Array) => {
  const h = openPresentation(bytes);
  handles.push(h);
  return h;
};
const bgVan = (bytes: Uint8Array, dia = 0) => {
  const p = new Pakket(bytes);
  return kind(
    kind(leesXml(p.lees(leesOntwerp(bytes).dias[dia].pad)), "cSld"),
    "bg",
  );
};
/** Een themabestand (.thmx) met het themaonderdeel van de voorbeeldpresentatie. */
function maakThmx(naam = "Huisstijl") {
  const p = new Pakket(bron());
  const theme = p.namen().find((n) => /^ppt\/theme\/theme\d+\.xml$/.test(n))!;
  const xml = p
    .lees(theme)
    .replace(/(<a:theme\b[^>]*\bname=")[^"]*"/, `$1${naam}"`);
  return zipSync({
    "[Content_Types].xml": strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/theme/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/></Types>',
    ),
    "_rels/.rels": strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="theme/theme/theme1.xml"/></Relationships>',
    ),
    "theme/theme/theme1.xml": strToU8(xml),
  });
}

describe("themakleuren blijven aan het thema gekoppeld (#78a)", () => {
  it.each(["hlink", "folHlink"] as const)("bewaart de gekozen koppelingkleur %s als themaverwijzing", (naam) => {
    const bytes = pasThemaToe(bron(), [0], THEMAS[0]);
    const vak = leesThemakleuren(bytes, 0).find(kleur => kleur.naam === naam)!;
    const dia = leesOntwerp(bytes).dias[0].pad;
    const aangepast = schrijfAchtergrond(bytes, [dia], { soort: "kleur", kleur: vak.kleur, thema: naam });
    expect(attr(zoekAlle(bgVan(aangepast)!, "schemeClr")[0], "val")).toBe(naam);
    opent(aangepast);
  });
  it("schrijft een als themakleur gekozen achtergrond als themaverwijzing", () => {
    const b = pasThemaToe(bron(), [0], THEMAS[0]),
      dia = leesOntwerp(b).dias[0].pad;
    const effen = schrijfAchtergrond(b, [dia], {
      soort: "kleur",
      kleur: THEMAS[0].kleuren[4],
      thema: "accent1",
    });
    const bg = bgVan(effen)!;
    expect(attr(zoekAlle(bg, "schemeClr")[0], "val")).toBe("accent1");
    expect(zoekAlle(bg, "srgbClr")).toHaveLength(0);
    // De themakleuren blijven leesbaar en de achtergrond volgt het thema.
    expect(leesOntwerpMetThema(effen, 0).thema?.achtergrond).toBe(
      THEMAS[0].kleuren[4],
    );
    expect(leesThemakleuren(effen, 0).map(k => k.naam)).toEqual(KLEUREN);
    opent(effen);

    // Licht en donker worden de diaverwijzingen bg1/tx1; een verloop kan vast en thema mengen.
    const verloop = schrijfAchtergrond(b, [dia], {
      soort: "verloop",
      kleur: "#FFFFFF",
      tweede: "#000000",
      hoek: 45,
      thema: "lt1",
    });
    const stappen = zoekAlle(bgVan(verloop)!, "gs");
    expect(attr(kind(stappen[0], "schemeClr"), "val")).toBe("bg1");
    expect(attr(kind(stappen[1], "srgbClr"), "val")).toBe("000000");
    opent(verloop);
    expect(() =>
      schrijfAchtergrond(b, [dia], {
        soort: "kleur",
        kleur: "#FFFFFF",
        thema: "onzin",
      }),
    ).toThrow();
  });

  it("volgt een themawissel: de themaverwijzing krijgt de waarde van het nieuwe thema", () => {
    const b = pasThemaToe(bron(), [0, 1], THEMAS[0]),
      info = leesOntwerp(b);
    const layout = info.layouts.find((l) => l.pad === info.dias[0].layout)!;
    // Achtergrond op het diamodel, de dia's erven die (eigen achtergrond eraf).
    let met = schrijfAchtergrond(b, [layout.master], {
      soort: "kleur",
      kleur: THEMAS[0].kleuren[5],
      thema: "accent2",
    });
    met = schrijfAchtergrond(met, [info.dias[0].pad], { soort: "erven" });
    expect(leesOntwerpMetThema(met, 0).thema?.achtergrond).toBe(
      THEMAS[0].kleuren[5],
    );
    // Het thema van datzelfde diamodel wijzigen: de verwijzing volgt mee.
    const p = new Pakket(met),
      themaPad = p
        .relaties(layout.master)
        .map((r) => Pakket.doelPad(layout.master, r.target))
        .find((n) => n.includes("/theme/"))!;
    p.schrijf(
      themaPad,
      p.lees(themaPad).replace(
        /(<a:accent2>\s*<a:srgbClr val=")[0-9A-F]{6}"/i,
        '$1ABCDEF"',
      ),
    );
    expect(leesOntwerpMetThema(p.inpakken(), 0).thema?.achtergrond).toBe(
      "#ABCDEF",
    );
  });

  it("zet vaste kleuren die als themakleur gekozen waren om, en laat de rest staan", () => {
    const xml =
      '<p:sld xmlns:p="p" xmlns:a="a"><a:solidFill><a:srgbClr val="356bc4"/></a:solidFill>' +
      '<a:ln><a:solidFill><a:srgbClr val="356BC4"><a:lumMod val="75000"/></a:srgbClr></a:solidFill></a:ln>' +
      '<a:solidFill><a:srgbClr val="123456"/></a:solidFill></p:sld>';
    const uit = zetThemakeuzesOm(
      xml,
      [{ naam: "accent1", kleur: "#356bc4" }],
      THEMAS[1].kleuren,
    );
    const waarden = zoekAlle(leesXml(uit), "srgbClr").map((e) => attr(e, "val"));
    expect(waarden).toEqual(["007F8B", "007F8B", "123456"]);
    expect(uit).toContain('<a:lumMod val="75000"/>');
    expect(zetThemakeuzesOm(xml, [], THEMAS[1].kleuren)).toBe(xml);
  });

  it("past bij een themawissel de gekozen themakleuren in de dia aan", () => {
    const b = bron(),
      p = new Pakket(b),
      dia = leesOntwerp(b).dias[0].pad;
    const xml = p.lees(dia),
      eind = xml.lastIndexOf("</p:spTree>");
    const vorm = (id: number, kleur: string) =>
      `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Vorm ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="914400" cy="914400"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="${kleur}"/></a:solidFill></p:spPr></p:sp>`;
    p.schrijf(
      dia,
      xml.slice(0, eind) +
        vorm(9001, THEMAS[0].kleuren[4].slice(1)) +
        vorm(9002, "123456") +
        xml.slice(eind),
    );
    const keuzes = [{ naam: "accent1" as const, kleur: "#356bc4" }];
    const nieuw = pasThemaToe(p.inpakken(), [0], THEMAS[1], keuzes);
    const tekst = new Pakket(nieuw).lees(dia);
    expect(tekst).toContain(`val="${THEMAS[1].kleuren[4].slice(1)}"`);
    expect(tekst).not.toContain('val="356BC4"');
    expect(tekst).toContain('val="123456"');
    opent(nieuw);
    // De lijst onthoudt de nieuwe waarde, zodat een volgende wissel hem ook vindt.
    expect(keuzesNaThema(keuzes, THEMAS[1].kleuren)).toEqual([
      { naam: "accent1", kleur: "#356bc4" },
      { naam: "accent1", kleur: "#007f8b" },
    ]);
  });

  it("houdt de keuzes per document bij, zonder dubbele of ongeldige", () => {
    const doc = {};
    onthoudThemakeuze(doc, { naam: "accent2", kleur: "#ABCDEF" });
    onthoudThemakeuze(doc, { naam: "accent2", kleur: "#abcdef" });
    onthoudThemakeuze(doc, { naam: "onzin" as never, kleur: "#abcdef" });
    expect(themakeuzes(doc)).toEqual([{ naam: "accent2", kleur: "#abcdef" }]);
    expect(themakeuzes({})).toEqual([]);
    const veel = Array.from({ length: 80 }, (_, i) => ({
      naam: "dk1" as const,
      kleur: `#0000${i.toString(16).padStart(2, "0")}`,
    }));
    expect(voegKeuzesSamen([], veel)).toHaveLength(60);
  });
});

describe("meer ingebouwde thema's (#78b)", () => {
  it("biedt minstens acht geldige thema's, ook met verloop en afbeelding", () => {
    expect(THEMAS.length).toBeGreaterThanOrEqual(8);
    expect(new Set(THEMAS.map((t) => t.naam)).size).toBe(THEMAS.length);
    for (const t of THEMAS) expect(() => valideerThema(t)).not.toThrow();
    expect(THEMAS.filter((t) => t.verloop).length).toBeGreaterThanOrEqual(2);
    expect(THEMAS.filter((t) => t.patroon).length).toBeGreaterThanOrEqual(2);
  });

  it("zet een verloopthema als verloop en een patroonthema als PNG-achtergrond", () => {
    const verloop = THEMAS.find((t) => t.verloop)!,
      patroon = THEMAS.find((t) => t.patroon)!;
    const a = pasThemaToe(bron(), [0], verloop);
    expect(zoekAlle(bgVan(a)!, "gs")).toHaveLength(2);
    // Teruglezen geeft weer het verloop van het thema.
    expect(leesOntwerpMetThema(a, 0).thema).toMatchObject({
      achtergrond: verloop.achtergrond,
      verloop: verloop.verloop,
    });
    opent(a);

    const b = pasThemaToe(bron(), [0], patroon);
    expect(kind(kind(bgVan(b), "bgPr"), "blipFill")).toBeTruthy();
    expect(
      new Pakket(b).namen().some((n) => /oosBackground\d+\.png$/.test(n)),
    ).toBe(true);
    // De themakleuren blijven ook met een afbeeldingsachtergrond leesbaar.
    expect(leesThemakleuren(b, 0).map(k => k.naam)).toEqual(KLEUREN);
    opent(b);
    expect(themaAchtergrond(THEMAS[0])).toEqual({
      soort: "kleur",
      kleur: THEMAS[0].achtergrond,
    });
  });

  it("maakt een geldige PNG per patroon", () => {
    for (const soort of PATRONEN) {
      const png = patroonPng(soort, "#FFFFFF", "#000000", 64);
      expect([...png.slice(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
      const zicht = new DataView(png.buffer);
      expect(zicht.getUint32(16)).toBe(64);
      expect(zicht.getUint32(20)).toBe(36);
      const lengte = zicht.getUint32(33);
      const ruw = unzlibSync(png.slice(41, 41 + lengte));
      expect(ruw.length).toBe((64 * 3 + 1) * 36);
      // Er staan zowel grond- als patroonpunten in.
      expect(ruw.includes(0)).toBe(true);
      expect(ruw.includes(255)).toBe(true);
    }
  });

  it("weigert een ongeldig verloop of patroon en neemt ze mee in een themabestand", () => {
    const basis = THEMAS[0];
    expect(() =>
      valideerThema({ ...basis, verloop: { kleur: "#FFF", hoek: 90 } }),
    ).toThrow();
    expect(() =>
      valideerThema({ ...basis, verloop: { kleur: "#FFFFFF", hoek: 400 } }),
    ).toThrow();
    expect(() =>
      valideerThema({
        ...basis,
        patroon: { soort: "ruit" as never, kleur: "#FFFFFF" },
      }),
    ).toThrow();
    expect(() =>
      valideerThema({
        ...basis,
        verloop: { kleur: "#FFFFFF", hoek: 0 },
        patroon: { soort: "raster", kleur: "#FFFFFF" },
      }),
    ).toThrow();
    for (const t of THEMAS.filter((t) => t.verloop || t.patroon))
      expect(leesThemaBestand(schrijfThemaBestand(t))).toEqual(t);
  });
});

describe("organisatiethema's in de browser (#78c)", () => {
  let opslag: Map<string, string>;
  beforeEach(() => {
    opslag = new Map();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => opslag.get(k) ?? null,
      setItem: (k: string, v: string) => void opslag.set(k, v),
      removeItem: (k: string) => void opslag.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("leest het thema uit een .thmx-bestand", () => {
    const t = leesThmx(maakThmx("Huisstijl 2027"));
    expect(t.naam).toBe("Huisstijl 2027");
    expect(t.kleuren).toHaveLength(12);
    expect(t.achtergrond).toBe(t.kleuren[1]);
    expect(() => leesThmx(strToU8("geen zip"))).toThrow();
    expect(
      themaBestanden([{ naam: "Huis.thmx", grootte: 4000, gewijzigd: 1 }]),
    ).toEqual(["Huis.thmx"]);
  });

  it("bewaart gekozen themabestanden in de lijst, vervangt op naam en verwijdert", () => {
    expect(bewaardeOrganisatieThemas()).toEqual([]);
    let lijst = voegOrganisatieThemaToe("Huis.thmx", maakThmx("Huis"))!;
    expect(lijst.map((t) => t.naam)).toEqual(["Huis"]);
    lijst = voegOrganisatieThemaToe(
      "accent.oos-theme",
      schrijfThemaBestand({ ...THEMAS[3], naam: "Accent" }),
    )!;
    lijst = voegOrganisatieThemaToe(
      "Sjabloon.potx",
      pasThemaToe(bron(), [0], THEMAS[1]),
    )!;
    expect(lijst.map((t) => t.naam)).toEqual(["Huis", "Accent", "Sjabloon"]);
    // Opnieuw toevoegen onder dezelfde naam vervangt het oude thema.
    lijst = voegOrganisatieThemaToe(
      "ander.oos-theme",
      schrijfThemaBestand({ ...THEMAS[0], naam: "huis" }),
    )!;
    expect(lijst.map((t) => t.naam)).toEqual(["Accent", "Sjabloon", "huis"]);
    // Na herladen uit de opslag dezelfde lijst, met verloop.
    expect(bewaardeOrganisatieThemas()).toEqual(lijst);
    expect(bewaardeOrganisatieThemas()[0].verloop).toEqual(THEMAS[3].verloop);
    expect(verwijderOrganisatieThema("Accent").map((t) => t.naam)).toEqual([
      "Sjabloon",
      "huis",
    ]);
    expect(voegOrganisatieThemaToe("kapot.thmx", strToU8("x"))).toBeUndefined();
  });

  it("slaat ongeldige of onleesbare opslag over", () => {
    opslag.set(
      "oos.presentatie.organisatiethemas.v1",
      JSON.stringify([{ naam: "kapot" }, THEMAS[4]]),
    );
    expect(bewaardeOrganisatieThemas()).toEqual([THEMAS[4]]);
    opslag.set("oos.presentatie.organisatiethemas.v1", "{");
    expect(bewaardeOrganisatieThemas()).toEqual([]);
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("geblokkeerd");
      },
    });
    expect(bewaardeOrganisatieThemas()).toEqual([]);
  });
});
