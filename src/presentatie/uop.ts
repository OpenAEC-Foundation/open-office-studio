import { Pakket } from "../grafieken/pakket";
import {
  attr,
  attrNs,
  kinderen,
  kind,
  leesXml,
  namespaceVan,
  pad,
  tekstVan,
  vervang,
  type Vervanging,
  type XmlElement,
} from "../grafieken/xml";
import { diaPaden } from "./overgangen";

const U = "http://schemas.uof.org/cn/2003/uof";
const G = "http://schemas.uof.org/cn/2003/graph";

// Alleen rechtstreeks verankerde rechthoeken met een expliciete RGB-vulling in
// UOF 1.0; andere UOP-varianten blijven de bestaande importroute gebruiken.
export function herstelUopVullingen(bron: Uint8Array, pptx: Uint8Array) {
  const tekst = new TextDecoder().decode(bron);
  if (!tekst.trimStart().startsWith("<") || !tekst.slice(0, 8192).includes(U))
    return pptx;
  const root = leesXml(tekst);
  if (
    root.lokaal !== "UOF" ||
    namespaceVan(root, root.voorvoegsel) !== U ||
    attrNs(root, U, "version") !== "1.0" ||
    attrNs(root, U, "mimetype") !== "vnd.uof.presentation"
  )
    return pptx;
  const presentatie = kind(root, "演示文稿");
  if (tekstVan(pad(presentatie, "公用处理规则", "度量单位")).trim() !== "cm")
    return pptx;
  const objecten = new Map<string, string>();
  for (const vorm of kinderen(kind(root, "对象集"), "图形")) {
    const id = attrNs(vorm, G, "标识符");
    const figuur = kind(vorm, "预定义图形");
    const kleur = tekstVan(pad(figuur, "属性", "填充", "颜色")).trim();
    if (
      id &&
      tekstVan(kind(figuur, "名称")) === "Rectangle" &&
      /^#[\da-f]{6}$/i.test(kleur)
    )
      objecten.set(id, kleur.slice(1).toUpperCase());
  }
  if (!objecten.size) return pptx;
  const dias = kinderen(pad(presentatie, "主体", "幻灯片集"), "幻灯片");
  const pakket = new Pakket(pptx),
    paden = diaPaden(pakket);
  if (dias.length !== paden.length) return pptx;
  let gewijzigd = false;
  dias.forEach((dia, i) => {
    const kleuren = new Map<string, string | undefined>();
    for (const anker of kinderen(dia, "锚点")) {
      const afmetingen = ["x坐标", "y坐标", "宽度", "高度"].map((k) =>
        Number(attrNs(anker, U, k)),
      );
      if (!afmetingen.every(Number.isFinite)) continue;
      const sleutel = afmetingen.map((cm) => Math.round(cm * 360000)).join(",");
      // Twee objecten op dezelfde plek kunnen niet eenduidig gekoppeld worden.
      kleuren.set(
        sleutel,
        kleuren.has(sleutel)
          ? undefined
          : objecten.get(attrNs(anker, U, "图形引用") ?? ""),
      );
    }
    const xml = pakket.lees(paden[i]),
      wijzigingen: Vervanging[] = [];
    const vormen = kinderen(pad(leesXml(xml), "cSld", "spTree"), "sp");
    const sleutelVoor = (vorm: XmlElement) => {
      const t = pad(vorm, "spPr", "xfrm"),
        off = kind(t, "off"),
        ext = kind(t, "ext");
      return [
        attr(off, "x"),
        attr(off, "y"),
        attr(ext, "cx"),
        attr(ext, "cy"),
      ].join(",");
    };
    const aantallen = new Map<string, number>();
    for (const vorm of vormen) {
      const sleutel = sleutelVoor(vorm);
      aantallen.set(sleutel, (aantallen.get(sleutel) ?? 0) + 1);
    }
    for (const vorm of vormen) {
      const sleutel = sleutelVoor(vorm),
        kleur = kleuren.get(sleutel);
      if (
        !kleur ||
        aantallen.get(sleutel) !== 1 ||
        attr(pad(vorm, "spPr", "prstGeom"), "prst") !== "rect"
      )
        continue;
      const thema = pad(vorm, "spPr", "solidFill", "schemeClr");
      if (
        !thema ||
        namespaceVan(thema, thema.voorvoegsel) !==
          "http://schemas.openxmlformats.org/drawingml/2006/main"
      )
        continue;
      const naam = thema.voorvoegsel
        ? thema.voorvoegsel + ":srgbClr"
        : "srgbClr";
      wijzigingen.push({
        start: thema.start,
        eind: thema.eind,
        tekst: "<" + naam + ' val="' + kleur + '"/>',
      });
    }
    if (wijzigingen.length) {
      pakket.schrijf(paden[i], vervang(xml, wijzigingen));
      gewijzigd = true;
    }
  });
  return gewijzigd ? pakket.inpakken() : pptx;
}
