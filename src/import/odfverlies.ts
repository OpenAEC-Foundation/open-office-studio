import { strFromU8, unzipSync } from "fflate";
import { attrNs, elementen, leesXml, namespaceVan, zoekAlle, type XmlElement } from "../grafieken/xml";

export type OdfVerlies = "grafieken" | "draaitabellen" | "diamodellen";

const MANIFEST = "urn:oasis:names:tc:opendocument:xmlns:manifest:1.0";
const STYLE = "urn:oasis:names:tc:opendocument:xmlns:style:1.0";
const DRAW = "urn:oasis:names:tc:opendocument:xmlns:drawing:1.0";
const XML_GRENS = 4 * 1024 * 1024;

function isElement(el: XmlElement, ns: string) {
  return namespaceVan(el, el.voorvoegsel) === ns;
}

/** Kenmerken uit kleine metadata-onderdelen die het eigen filter weglaat. */
export function odfBronverlies(bytes: Uint8Array, ext: string): OdfVerlies[] {
  if (ext !== "ods" && ext !== "odp") return [];
  const pad = ext === "ods" ? "META-INF/manifest.xml" : "styles.xml";
  try {
    const bestand = unzipSync(bytes, {
      filter: (deel) => deel.name === pad && deel.originalSize <= XML_GRENS,
    })[pad];
    if (!bestand) return [];
    const xml = leesXml(strFromU8(bestand));
    if (ext === "ods") {
      const grafiek = zoekAlle(xml, "file-entry").some(
        (ingang) =>
          isElement(ingang, MANIFEST) &&
          attrNs(ingang, MANIFEST, "media-type") === "application/vnd.oasis.opendocument.chart",
      );
      return grafiek ? ["grafieken"] : [];
    }
    const modellen = zoekAlle(xml, "master-page").filter((el) => isElement(el, STYLE));
    const layouts = zoekAlle(xml, "presentation-page-layout").some(
      (el) => isElement(el, STYLE) && elementen(el).length > 0,
    );
    const achtergrondstijlen = new Set(zoekAlle(xml, "style").filter((el) =>
      isElement(el, STYLE) && elementen(el).some((eigenschap) => {
        if (eigenschap.lokaal !== "drawing-page-properties" || !isElement(eigenschap, STYLE)) return false;
        const vulling = attrNs(eigenschap, DRAW, "fill");
        return !!vulling && vulling !== "none";
      }),
    ).map((el) => attrNs(el, STYLE, "name")).filter(Boolean));
    return modellen.length > 1 || layouts || modellen.some((model) =>
      achtergrondstijlen.has(attrNs(model, DRAW, "style-name")) ||
      elementen(model).some((el) => isElement(el, DRAW)),
    ) ? ["diamodellen"] : [];
  } catch {
    // De conversieroute beoordeelt het bestand zelf. Dit is alleen signalering.
    return [];
  }
}
