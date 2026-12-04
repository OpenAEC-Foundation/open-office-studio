import type { DocxComparedChange } from "@betteroffice/docx";
import {
  attr,
  attrTekst,
  elementen,
  namespaceVan,
  tekstVan,
  vervang,
} from "../../grafieken/xml";
import { NS_W, openDocument, Pakket, zoekAlle } from "../pagina/ooxml";

/** Link one native deletion and insertion when they move the same words. */
export function koppelVerplaatsing(
  bytes: Uint8Array,
  changes: DocxComparedChange[],
) {
  const telling = (teksten: string[]) => {
    const aantallen = new Map<string, number>();
    for (const tekst of teksten) aantallen.set(tekst, (aantallen.get(tekst) ?? 0) + 1);
    return aantallen;
  };
  const weg = telling(changes.filter(c => c.kind === "deletion").map(c => c.original.text.trim()));
  const bij = telling(changes.filter(c => c.kind === "insertion").map(c => c.revised.text.trim()));
  const kandidaten = [...weg].filter(([tekst, n]) => tekst && n === 1 && bij.get(tekst) === 1);
  if (kandidaten.length !== 1) return null;
  const [woorden] = kandidaten[0];
  const z = new Pakket(bytes), d = openDocument(z);
  const stukken = ["del", "ins"].map(soort => zoekAlle(d.body, soort)
    .filter(el => tekstVan(el).trim() === woorden));
  if (stukken.some(lijst => lijst.length !== 1)) return null;
  const paar = stukken.map(lijst => lijst[0]);
  if (
    paar.some(
      (el) =>
        el.ouder?.lokaal !== "p" ||
        namespaceVan(el, el.voorvoegsel) !== NS_W ||
        !elementen(el).every(
          (k) => k.lokaal === "r" && namespaceVan(k, k.voorvoegsel) === NS_W,
        ),
    )
  )
    return null;

  const ids = paar.map((el) => Number(attr(el, "id")));
  if (ids.some((id) => !Number.isSafeInteger(id) || id < 0)) return null;
  const bezet = new Set<number>();
  const namen = new Set<string>();
  const resterend = [d.body];
  while (resterend.length) {
    const el = resterend.pop()!;
    const id = attr(el, "id"),
      naam = attr(el, "name");
    if (id !== undefined && /^\d+$/.test(id)) bezet.add(Number(id));
    if (naam) namen.add(naam);
    for (const kind of elementen(el)) resterend.push(kind);
  }
  let begin = 0,
    volgnummer = 1;
  while (bezet.has(begin) || bezet.has(begin + 1)) begin++;
  while (namen.has("OfficeMove" + volgnummer)) volgnummer++;
  const naam = "OfficeMove" + volgnummer;
  const merk = paar.map((el, i) => {
    const tag = i === 0 ? "moveFrom" : "moveTo",
      id = begin + i;
    const basis = {
      "xmlns:w": NS_W,
      "w:author": attr(el, "author"),
      "w:date": attr(el, "date"),
    };
    const tekst =
      `<w:${tag}RangeStart${attrTekst({ ...basis, "w:id": id, "w:name": naam })}/>` +
      `<w:${tag}${attrTekst({ ...el.attrs, "xmlns:w": NS_W })}>${d.xml.slice(el.inhoudStart, el.inhoudEind)}</w:${tag}>` +
      `<w:${tag}RangeEnd${attrTekst({ "xmlns:w": NS_W, "w:id": id })}/>`;
    return { start: el.start, eind: el.eind, tekst };
  });
  z.schrijf(d.pad, vervang(d.xml, merk));
  return z.inpakken();
}
