import {
  Pakket,
  openDocument,
  elementen,
  kind,
  kinderen,
  ontsnap,
  tekstVan,
  vervang,
  zoekAlle,
  type XmlElement,
} from "../pagina/ooxml";
import { namespaceVan } from "../../grafieken/xml";
import { andereDelenGelijk } from "./tekenopmaak";

export interface RijWijziging {
  id: string;
  kind: "insertion" | "deletion";
  original: { text: string };
  revised: { text: string };
}

/** A consecutive insertion/deletion with unchanged surrounding table rows.
 * The caller checks both outcomes with the native compare engine before use. */
export function vergelijkTabelrijen(
  origineel: Uint8Array,
  gewijzigd: Uint8Array,
  auteur: string,
  datum: string,
) {
  const a = new Pakket(origineel),
    b = new Pakket(gewijzigd);
  const oud = openDocument(a),
    nieuw = openDocument(b);
  if (
    oud.pad !== nieuw.pad ||
    !andereDelenGelijk(origineel, gewijzigd, oud.pad)
  )
    return null;
  const tabellenA = kinderen(oud.body, "tbl"),
    tabellenB = kinderen(nieuw.body, "tbl");
  if (tabellenA.length !== tabellenB.length) return null;
  const afwijkend = tabellenA.flatMap((t, i) =>
    kinderen(t, "tr").length !== kinderen(tabellenB[i], "tr").length ? [i] : [],
  );
  if (afwijkend.length !== 1) return null;
  const index = afwijkend[0],
    ta = tabellenA[index],
    tb = tabellenB[index];
  const ra = kinderen(ta, "tr"),
    rb = kinderen(tb, "tr");
  const invoeging = rb.length > ra.length;
  const basis = invoeging ? b : a,
    doc = invoeging ? nieuw : oud;
  const basisRijen = invoeging ? rb : ra;
  const verschil = Math.abs(rb.length - ra.length);
  const inhoud = (xml: string, el: XmlElement) => xml.slice(el.start, el.eind);
  let start = 0;
  while (
    start < Math.min(ra.length, rb.length) &&
    inhoud(oud.xml, ra[start]) === inhoud(nieuw.xml, rb[start])
  )
    start++;
  const rijen = basisRijen.slice(start, start + verschil);
  if (rijen.length !== verschil || verschil > 128) return null;
  // Removing just these rows must yield the other entire document.
  const zonder = vervang(
    doc.xml,
    rijen.map((r) => ({ start: r.start, eind: r.eind, tekst: "" })),
  );
  if (zonder !== (invoeging ? oud.xml : nieuw.xml)) return null;
  if (zoekAlle(doc.wortel, "ins").length || zoekAlle(doc.wortel, "del").length)
    return null;
  const wijzigingen: RijWijziging[] = [];
  const bewerkingen = rijen.map((r, i) => {
    const attrs = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" w:id="${i + 1}" w:author="${ontsnap(auteur)}" w:date="${ontsnap(datum)}"`;
    const markering = `<w:${invoeging ? "ins" : "del"} ${attrs}/>`;
    const tekst = kinderen(r, "tc")
      .map((c) => zoekAlle(c, "t").map(tekstVan).join(""))
      .join("\t");
    wijzigingen.push({
      id: "row-" + (i + 1),
      kind: invoeging ? "insertion" : "deletion",
      original: { text: invoeging ? "" : tekst },
      revised: { text: invoeging ? tekst : "" },
    });
    const pr = kind(r, "trPr");
    if (pr && !pr.leeg)
      return { start: pr.inhoudEind, eind: pr.inhoudEind, tekst: markering };
    if (pr)
      return {
        start: pr.start,
        eind: pr.eind,
        tekst:
          inhoud(doc.xml, pr).replace(/\s*\/>$/, ">") +
          markering +
          `</${pr.naam}>`,
      };
    const plaats =
      elementen(r).find((e) => e.lokaal !== "tblPrEx")?.start ?? r.inhoudStart;
    return {
      start: plaats,
      eind: plaats,
      tekst: `<w:trPr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${markering}</w:trPr>`,
    };
  });
  basis.schrijf(doc.pad, vervang(doc.xml, bewerkingen));
  return { bytes: basis.inpakken(), wijzigingen, tabelrijen: true };
}

/** On deciding a row revision the native saver removes an empty row-property
 * element. Normalize only this equivalent representation in verification copies. */
export function zonderLegeRijEigenschappen(bytes: Uint8Array) {
  const z = new Pakket(bytes),
    d = openDocument(z);
  const leeg = zoekAlle(d.body, "trPr").filter(
    (e) =>
      e.ouder?.lokaal === "tr" &&
      namespaceVan(e, e.voorvoegsel) ===
        "http://schemas.openxmlformats.org/wordprocessingml/2006/main" &&
      Object.keys(e.attrs).every(
        (a) => a === "xmlns" || a.startsWith("xmlns:"),
      ) &&
      !elementen(e).length &&
      !tekstVan(e).trim(),
  );
  if (!leeg.length) return bytes;
  z.schrijf(
    d.pad,
    vervang(
      d.xml,
      leeg.map((e) => ({ start: e.start, eind: e.eind, tekst: "" })),
    ),
  );
  return z.inpakken();
}
