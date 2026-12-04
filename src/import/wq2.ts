import { kolomLetters } from "../grafieken/model";
import { Pakket } from "../grafieken/pakket";
import {
  attr,
  kind,
  leesXml,
  ontsnap,
  tekstVan,
  vervang,
  zoekAlle,
  type Vervanging,
} from "../grafieken/xml";
import { werkbladDeel, xmlAttribuut } from "../rekenblad/pakket";

interface Zoekformule {
  oud: string;
  nieuw: string;
  resultaat?: number | string;
}

// DOS 5, één werkblad, VLOOKUP met absolute lokale verwijzingen en een geheel
// kolomnummer. Vergelijk met de oorspronkelijke instructies zodat een converter
// die dit al corrigeert nooit nogmaals één bij het kolomnummer krijgt (#381).
function bronformules(bytes: Uint8Array) {
  const uit = new Map<string, Zoekformule>();
  const tekst = new Map<string, string>();
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (p: number) => v.getUint16(p, true);
  if (bytes.length < 10 || u16(0) !== 0 || u16(2) !== 2 || u16(4) !== 0x5121)
    return uit;
  const absoluut = (p: number) =>
    "$" + kolomLetters(u16(p)) + "$" + (u16(p + 2) + 1);
  let p = 0;
  while (p + 4 <= bytes.length) {
    const id = u16(p),
      lengte = u16(p + 2),
      b = p + 4;
    p = b + lengte;
    if (p > bytes.length) return new Map<string, Zoekformule>();
    if (id === 1 && lengte === 0 && p === bytes.length) {
      for (const [adres, waarde] of tekst) {
        const f = uit.get(adres);
        if (f) f.resultaat = waarde;
      }
      return uit;
    }
    if (lengte < 7 || bytes[b + 1] !== 0) continue;
    const adres = kolomLetters(bytes[b]) + (u16(b + 2) + 1);
    if (id === 51 && lengte === 7 + bytes[b + 6]) {
      const waarde = bytes.subarray(b + 7, p);
      if (waarde.every((n) => n >= 32 && n <= 126))
        tekst.set(adres, String.fromCharCode(...waarde));
    }
    if (id !== 16 || lengte !== 47 || u16(b + 14) !== 31 || u16(b + 16) !== 9)
      continue;
    if (
      bytes[b + 18] !== 1 ||
      bytes[b + 19] !== 2 ||
      bytes[b + 20] !== 5 ||
      bytes[b + 23] !== 0x55 ||
      bytes[b + 24] !== 3 ||
      u16(b + 25) !== 0 ||
      u16(b + 33) !== 0x1000 ||
      [31, 39, 45].some((off) => u16(b + off) !== 0x8000) ||
      [27, 35, 41].some((off) => u16(b + off) > 255) ||
      [29, 37, 43].some((off) => u16(b + off) >= 8192)
    )
      continue;
    const index = v.getInt16(b + 21, true);
    if (index < 0 || index > u16(b + 41) - u16(b + 35)) continue;
    const begin =
      "VLOOKUP(" +
      absoluut(b + 27) +
      "," +
      absoluut(b + 35) +
      ":" +
      absoluut(b + 41) +
      ",";
    const cache = v.getFloat64(b + 6, true);
    uit.set(adres, {
      oud: begin + index + ")",
      nieuw: begin + (index + 1) + ")",
      resultaat: Number.isFinite(cache) ? cache : undefined,
    });
  }
  return new Map<string, Zoekformule>();
}

export function herstelWq2Zoekkolom(bron: Uint8Array, xlsx: Uint8Array) {
  const formules = bronformules(bron);
  if (!formules.size) return xlsx;
  const pakket = new Pakket(xlsx);
  const { pad } = werkbladDeel(pakket, 0);
  const xml = pakket.lees(pad);
  const wijzigingen: Vervanging[] = [];
  for (const cel of zoekAlle(leesXml(xml), "c")) {
    const match = formules.get(attr(cel, "r") ?? "");
    const f = kind(cel, "f"),
      v = kind(cel, "v");
    if (!match || !f || !v || tekstVan(f) !== match.oud) continue;
    const resultaat = match.resultaat;
    const oorsprong = xml.slice(cel.start, cel.eind);
    const delen = [
      {
        start: f.inhoudStart - cel.start,
        eind: f.inhoudEind - cel.start,
        tekst: match.nieuw,
      },
    ];
    if (resultaat === undefined)
      delen.push({
        start: v.start - cel.start,
        eind: v.eind - cel.start,
        tekst: "",
      });
    else
      delen.push({
        start: v.inhoudStart - cel.start,
        eind: v.inhoudEind - cel.start,
        tekst: ontsnap(String(resultaat)),
      });
    wijzigingen.push({
      start: cel.start,
      eind: cel.eind,
      tekst: xmlAttribuut(
        vervang(oorsprong, delen),
        "t",
        typeof resultaat === "string" ? "str" : "n",
      ),
    });
  }
  if (!wijzigingen.length) return xlsx;
  pakket.schrijf(pad, vervang(xml, wijzigingen));
  return pakket.inpakken();
}
