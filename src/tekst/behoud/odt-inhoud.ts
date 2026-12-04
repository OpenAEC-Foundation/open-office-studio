import {
  attr,
  attrNs,
  elementen,
  kind,
  kinderen,
  leesXml,
  namespaceVan,
  ontsnap,
  tekstVan,
  vervang,
  zoekAlle,
  type Vervanging,
  type XmlElement,
} from "../../grafieken/xml";
import { alineaTekst, hoogsteId, openDocument, Pakket, NS_W } from "../pagina/ooxml";
import {
  vindInhoudsopgave,
  voegInhoudsopgaveIn,
  type InhoudOpties,
  type Kop,
} from "../pagina/inhoudsopgave";

const T = "urn:oasis:names:tc:opendocument:xmlns:text:1.0";
const OFFICE = "urn:oasis:names:tc:opendocument:xmlns:office:1.0";
const STYLE = "urn:oasis:names:tc:opendocument:xmlns:style:1.0";
const LINK = "http://www.w3.org/1999/xlink";
const leiders = { punt: ".", streep: "-", lijn: "_", geen: "" };

export interface InhoudOverdracht {
  marker: string;
  ankers?: string[];
  importDoelen?: { marker: string; naam: string }[];
  naam?: string;
  opties: InhoudOpties;
  regels: (Kop & { anker?: string })[];
}

function nieuweMarker(xml: string) {
  let marker: string;
  do marker = "OOSTOC" + crypto.randomUUID().replaceAll("-", "");
  while (xml.includes(marker));
  return marker;
}

/** Replace the editable field with a unique, ordinary paragraph that survives the native filter. */
export function bereidDocxInhoud(z: Pakket): InhoudOverdracht | undefined {
  const d = openDocument(z);
  const toc = vindInhoudsopgave(d);
  if (!toc || (toc.sdt ?? toc.alineas[0])?.ouder !== d.body) return;
  const marker = nieuweMarker(d.xml);
  const regels = toc.alineas
    .filter(
      (p) => !toc.titelXml || d.xml.slice(p.start, p.eind) !== toc.titelXml,
    )
    .map((p) => {
      const stijl = attr(kind(kind(p, "pPr"), "pStyle"), "val") ?? "";
      const niveau = Number(/^TOC([1-9])$/i.exec(stijl)?.[1] ?? 1);
      const delen: string[] = [""];
      function lees(e: XmlElement) {
        if (e.lokaal === "t") delen[delen.length - 1] += tekstVan(e);
        else if (e.lokaal === "tab") delen.push("");
        else if (e.lokaal !== "pPr") elementen(e).forEach(lees);
      }
      lees(p);
      let pagina = delen.length > 1 ? delen.pop()! : null;
      if (
        pagina === null &&
        toc.opties.paginanummers &&
        !toc.opties.rechtsUitlijnen
      ) {
        const label = tekstVan(zoekAlle(p, "t").at(-1));
        if (
          label.startsWith(" ") &&
          delen[0].length > label.length &&
          delen[0].endsWith(label)
        ) {
          pagina = label.trimStart();
          delen[0] = delen[0].slice(0, -label.length);
        }
      }
      const anker = attr(kind(p, "hyperlink"), "anchor");
      return { tekst: delen.join("\t"), niveau, pagina, anker };
    });
  const tekst = `<w:p xmlns:w="${NS_W}"><w:r><w:t>${marker}</w:t></w:r></w:p>`;
  const wijzigingen: Vervanging[] = [
    { start: toc.start, eind: toc.eind, tekst },
  ];
  const gebruikt = new Set(regels.map((r) => r.anker).filter(Boolean));
  const ankers: string[] = [];
  for (const bm of zoekAlle(d.body, "bookmarkStart")) {
    const naam = attr(bm, "name");
    if (
      !naam ||
      !gebruikt.has(naam) ||
      bm.ouder?.lokaal !== "p" ||
      (bm.start >= toc.start && bm.start < toc.eind)
    )
      continue;
    if (ankers.includes(naam))
      throw new Error("Ambiguous table of contents destination");
    wijzigingen.push({
      start: bm.start,
      eind: bm.start,
      tekst: `<w:r xmlns:w="${NS_W}"><w:t>${marker}B${ankers.length}Z</w:t></w:r>`,
    });
    ankers.push(naam);
  }
  z.schrijf(d.pad, vervang(d.xml, wijzigingen));
  const naam = attr(kind(kind(toc.sdt, "sdtPr"), "alias"), "val");
  return { marker, opties: toc.opties, regels, ankers, naam };
}

function odfTekst(xml: string) {
  const root = leesXml(xml);
  const text = zoekAlle(root, "text").find(
    (e) =>
      namespaceVan(e, e.voorvoegsel) === OFFICE && e.ouder?.lokaal === "body",
  );
  if (!text) throw new Error("Missing OpenDocument text body");
  return text;
}

export function schrijfOdtInhoud(xml: string, bron: InhoudOverdracht): string {
  const { opties: o, marker, regels } = bron;
  const lichaam = odfTekst(xml);
  const plekken = kinderen(lichaam, "p").filter((p) => tekstVan(p) === marker);
  if (plekken.length !== 1)
    throw new Error("Could not locate the table of contents after conversion");
  const namen = new Set(kinderen(lichaam, "table-of-content").map(e => attrNs(e, T, "name")));
  const basisNaam = bron.naam || "Table of Contents";
  let naam = basisNaam;
  for (let i = 2; namen.has(naam); i++) naam = basisNaam + " " + i;
  naam = ontsnap(naam);
  // A distinct automatic paragraph style for each outline level keeps the
  // cache readable by external applications and the level recoverable on import.
  const root = lichaam.ouder!.ouder!;
  const groep = kind(root, "automatic-styles");
  const naamBasis = marker.replace("OOSTOC", "Index");
  const stijlen = Array.from(
    { length: o.niveaus },
    (_, i) =>
      `<style:style xmlns:style="${STYLE}" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" style:name="${naamBasis}${i + 1}" style:family="paragraph"><style:paragraph-properties fo:margin-left="${((i * 220) / 1440).toFixed(4)}in"/></style:style>`,
  ).join("");
  const stijlWijziging: Vervanging =
    groep && !groep.leeg
      ? { start: groep.inhoudEind, eind: groep.inhoudEind, tekst: stijlen }
      : {
          start: groep?.start ?? lichaam.ouder!.start,
          eind: groep?.eind ?? lichaam.ouder!.start,
          tekst: `<office:automatic-styles xmlns:office="${OFFICE}">${stijlen}</office:automatic-styles>`,
        };
  const punten = leiders[o.opvulteken];
  const tab = o.rechtsUitlijnen
    ? `<text:index-entry-tab-stop style:type="right"${punten ? ` style:leader-char="${punten}"` : ""}/>`
    : "<text:index-entry-span> </text:index-entry-span>";
  const sjablonen = Array.from(
    { length: o.niveaus },
    (_, i) =>
      `<text:table-of-content-entry-template text:outline-level="${i + 1}" text:style-name="${naamBasis}${i + 1}">${o.hyperlinks ? "<text:index-entry-link-start/>" : ""}<text:index-entry-text/>${o.paginanummers ? tab + "<text:index-entry-page-number/>" : ""}${o.hyperlinks ? "<text:index-entry-link-end/>" : ""}</text:table-of-content-entry-template>`,
  ).join("");
  const titel = ontsnap(o.titel);
  const cache = regels
    .map((r) => {
      const label =
        ontsnap(r.tekst) +
        (r.pagina === null
          ? ""
          : (o.rechtsUitlijnen ? "<text:tab/>" : "<text:s/>") +
            ontsnap(r.pagina));
      return `<text:p text:style-name="${naamBasis}${r.niveau}">${r.anker ? `<text:a xlink:type="simple" xlink:href="#${ontsnap(r.anker)}">${label}</text:a>` : label}</text:p>`;
    })
    .join("");
  const tekst = `<text:table-of-content xmlns:text="${T}" xmlns:style="${STYLE}" xmlns:xlink="${LINK}" text:name="${naam}"><text:table-of-content-source text:outline-level="${o.niveaus}" text:use-outline-level="true"><text:index-title-template>${titel}</text:index-title-template>${sjablonen}</text:table-of-content-source><text:index-body>${titel ? `<text:index-title text:name="${naam}-title"><text:p>${titel}</text:p></text:index-title>` : ""}${cache}</text:index-body></text:table-of-content>`;
  const metIndex = vervang(xml, [
    stijlWijziging,
    { start: plekken[0].start, eind: plekken[0].eind, tekst },
  ]);
  const ankers = bron.ankers ?? [];
  const gevonden = new Set<number>();
  const bestaand = new Set(
    zoekAlle(lichaam, "bookmark")
      .concat(zoekAlle(lichaam, "bookmark-start"))
      .map((e) => attrNs(e, T, "name")),
  );
  const metLinks = metIndex.replace(
    new RegExp(marker + "B([0-9]+)Z", "g"),
    (_, nummer) => {
      const i = Number(nummer);
      if (!ankers[i] || gevonden.has(i))
        throw new Error("Ambiguous table of contents destination");
      gevonden.add(i);
      return bestaand.has(ankers[i])
        ? ""
        : `<text:bookmark xmlns:text="${T}" text:name="${ontsnap(ankers[i])}"/>`;
    },
  );
  if (gevonden.size !== ankers.length)
    throw new Error("Missing table of contents destination after conversion");
  return metLinks;
}

export function bereidOdtInhoud(xml: string) {
  const lichaam = odfTekst(xml);
  const toc = kinderen(lichaam, "table-of-content").find(
    (e) => namespaceVan(e, e.voorvoegsel) === T,
  );
  if (!toc) return;
  const bron = kind(toc, "table-of-content-source"),
    body = kind(toc, "index-body");
  if (!bron || !body)
    throw new Error("Incomplete OpenDocument table of contents");
  const sjablonen = kinderen(bron, "table-of-content-entry-template");
  const stijlen = new Map(
    sjablonen.map((e) => [
      attrNs(e, T, "style-name"),
      Number(attrNs(e, T, "outline-level")),
    ]),
  );
  const tab = sjablonen
    .map((e) => kind(e, "index-entry-tab-stop"))
    .find(Boolean);
  const teken = attrNs(tab, STYLE, "leader-char");
  const opties: InhoudOpties = {
    niveaus: Math.max(
      1,
      Math.min(9, Number(attrNs(bron, T, "outline-level")) || 9),
    ),
    titel:
      tekstVan(kind(body, "index-title")) ||
      tekstVan(kind(bron, "index-title-template")),
    hyperlinks:
      sjablonen.some((e) => !!kind(e, "index-entry-link-start")) ||
      zoekAlle(body, "a").length > 0,
    paginanummers:
      !sjablonen.length ||
      sjablonen.some((e) => !!kind(e, "index-entry-page-number")),
    rechtsUitlijnen:
      !sjablonen.length || attrNs(tab, STYLE, "type") === "right",
    opvulteken:
      teken === "."
        ? "punt"
        : teken === "-"
          ? "streep"
          : teken === "_"
            ? "lijn"
            : "geen",
  };
  const marker = nieuweMarker(xml);
  const links = new Map<string, XmlElement | null>();
  for (const b of [...zoekAlle(lichaam, "bookmark"), ...zoekAlle(lichaam, "bookmark-start")]) {
    const naam = attrNs(b, T, "name");
    if (!naam || namespaceVan(b, b.voorvoegsel) !== T || (b.start >= toc.start && b.start < toc.eind)) continue;
    let p = b.ouder;
    while (p && !(namespaceVan(p, p.voorvoegsel) === T && ["h", "p"].includes(p.lokaal))) p = p.ouder;
    links.set(naam, links.has(naam) ? null : p);
  }
  const doelen = new Map<XmlElement, { marker: string; naam: string }>();
  const koppen = new Set(zoekAlle(lichaam, "h").map(tekstVan));
  const regels = kinderen(body, "p").map((p) => {
    const delen: string[] = [""];
    function lees(e: XmlElement) {
      for (const k of e.kinderen) {
        if (k.soort === "tekst") delen[delen.length - 1] += k.tekst;
        else if (k.lokaal === "tab") delen.push("");
        else if (k.lokaal === "s")
          delen[delen.length - 1] += " ".repeat(
            Math.max(1, Math.min(1024, Number(attrNs(k, T, "c")) || 1)),
          );
        else lees(k);
      }
    }
    lees(p);
    let pagina = delen.length > 1 ? delen.pop()! : null;
    if (pagina === null && opties.paginanummers && !opties.rechtsUitlijnen) {
      // Split only at an actual heading, which may itself end in a number.
      for (
        let i = delen[0].lastIndexOf(" ");
        i > 0;
        i = delen[0].lastIndexOf(" ", i - 1)
      ) {
        const kop = delen[0].slice(0, i);
        if (!koppen.has(kop)) continue;
        pagina = delen[0].slice(i + 1);
        delen[0] = kop;
        break;
      }
    }
    const href = attrNs(zoekAlle(p, "a")[0], LINK, "href");
    const doel = href?.startsWith("#") && links.get(href.slice(1));
    if (doel && !doelen.has(doel)) {
      const i = doelen.size.toString(36);
      doelen.set(doel, { marker: marker + "D" + i + "Z", naam: "_Toc" + marker.slice(6, 34) + i });
    }
    const niveau = stijlen.get(attrNs(p, T, "style-name")) ?? 1;
    return {
      tekst: delen.join("\t"),
      anker: doel ? doelen.get(doel)?.naam : undefined,
      niveau: niveau >= 1 && niveau <= 9 ? niveau : 1,
      pagina,
    };
  });
  return {
    xml: vervang(xml, [
      ...Array.from(doelen, ([p, doel]) => ({
        start: p.inhoudStart, eind: p.inhoudStart, tekst: doel.marker,
      })),
      {
        start: toc.start,
        eind: toc.eind,
        tekst: `<text:p xmlns:text="${T}">${marker}</text:p>`,
      },
    ]),
    inhoud: { marker, opties, regels, importDoelen: [...doelen.values()], naam: attrNs(toc, T, "name") },
  };
}

export function herstelDocxInhoud(bytes: Uint8Array, bron: InhoudOverdracht) {
  const z = new Pakket(bytes);
  const d = openDocument(z);
  if (
    kinderen(d.body, "p").filter((p) => alineaTekst(p) === bron.marker)
      .length !== 1
  )
    throw new Error("Could not locate the table of contents after conversion");
  if (bron.importDoelen?.length) {
    const wijzigingen: Vervanging[] = [];
    let id = hoogsteId(d.xml, "bookmarkStart") + 1;
    const doelen = new Map(bron.importDoelen.map(doel => [doel.marker, doel]));
    const patroon = new RegExp(bron.marker + "D[0-9a-z]+Z", "g");
    for (const p of zoekAlle(d.body, "p")) {
      for (const t of kinderen(p, "r").flatMap(r => kinderen(r, "t"))) {
        const tekst = tekstVan(t);
        const namen: string[] = [];
        const nieuw = tekst.replace(patroon, sleutel => {
          const doel = doelen.get(sleutel);
          if (!doel) throw new Error("Ambiguous imported index destination");
          doelen.delete(sleutel);
          namen.push(doel.naam);
          return "";
        });
        if (!namen.length) continue;
        wijzigingen.push({ start: t.inhoudStart, eind: t.inhoudEind, tekst: ontsnap(nieuw) });
        for (const naam of namen) {
          const begin = kind(p, "pPr")?.eind ?? p.inhoudStart;
          wijzigingen.push({ start: begin, eind: begin, tekst: `<w:bookmarkStart xmlns:w="${NS_W}" w:id="${id}" w:name="${naam}"/>` });
          wijzigingen.push({ start: p.inhoudEind, eind: p.inhoudEind, tekst: `<w:bookmarkEnd xmlns:w="${NS_W}" w:id="${id}"/>` });
          id++;
        }
      }
    }
    if (doelen.size) throw new Error("Missing imported index destination");
    z.schrijf(d.pad, vervang(d.xml, wijzigingen));
    bytes = z.inpakken();
  }
  return voegInhoudsopgaveIn(bytes, bron.marker, bron.regels, bron.opties, { naam: bron.naam });
}
