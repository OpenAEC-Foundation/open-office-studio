import { unzipSync } from "fflate";
import { attrNs, elementen, leesXml, namespaceVan, zoekAlle, type XmlElement } from "../grafieken/xml";

export type OdfVerlies = "grafieken" | "draaitabellen" | "diamodellen";

const MANIFEST = "urn:oasis:names:tc:opendocument:xmlns:manifest:1.0";
const STYLE = "urn:oasis:names:tc:opendocument:xmlns:style:1.0";
const DRAW = "urn:oasis:names:tc:opendocument:xmlns:drawing:1.0";
const OFFICE = "urn:oasis:names:tc:opendocument:xmlns:office:1.0";
const XML_GRENS = 4 * 1024 * 1024;

/** Een niet onderzocht onderdeel is geen bewijs dat conversie verliesvrij is. */
export type OdfBroninspectie =
  | { status: "niet-van-toepassing" }
  | { status: "onbekend"; reden: "ontbreekt" | "te-groot" | "onleesbaar" }
  | { status: "volledig"; verlies: OdfVerlies[] };

function isElement(el: XmlElement, ns: string) {
  return namespaceVan(el, el.voorvoegsel) === ns;
}

/** Onderzoek uitsluitend begrensde metadata; onbekend vereist een losse kopie. */
export function inspecteerOdfBron(bytes: Uint8Array, ext: string): OdfBroninspectie {
  if (ext !== "ods" && ext !== "odp") return { status: "niet-van-toepassing" };
  const pad = ext === "ods" ? "META-INF/manifest.xml" : "styles.xml";
  try {
    let aantal = 0;
    let teGroot = false;
    const bestand = unzipSync(bytes, {
      filter: (deel) => {
        if (deel.name !== pad) return false;
        aantal++;
        teGroot ||= deel.originalSize > XML_GRENS;
        return aantal === 1 && !teGroot;
      },
    })[pad];
    if (!aantal) return { status: "onbekend", reden: "ontbreekt" };
    if (aantal !== 1) return { status: "onbekend", reden: "onleesbaar" };
    if (teGroot || (bestand && bestand.length > XML_GRENS)) return { status: "onbekend", reden: "te-groot" };
    if (!bestand) return { status: "onbekend", reden: "onleesbaar" };
    const xml = leesXml(new TextDecoder("utf-8", { fatal: true }).decode(bestand));
    if (xml.lokaal !== (ext === "ods" ? "manifest" : "document-styles") ||
      !isElement(xml, ext === "ods" ? MANIFEST : OFFICE))
      return { status: "onbekend", reden: "onleesbaar" };
    if (ext === "ods") {
      const grafiek = zoekAlle(xml, "file-entry").some(
        (ingang) =>
          isElement(ingang, MANIFEST) &&
          attrNs(ingang, MANIFEST, "media-type") === "application/vnd.oasis.opendocument.chart",
      );
      return { status: "volledig", verlies: grafiek ? ["grafieken"] : [] };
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
    const verlies = modellen.length > 1 || layouts || modellen.some((model) =>
      achtergrondstijlen.has(attrNs(model, DRAW, "style-name")) ||
      elementen(model).some((el) => isElement(el, DRAW)),
    );
    return { status: "volledig", verlies: verlies ? ["diamodellen"] : [] };
  } catch {
    // De converter kan dit bestand alsnog lezen. Verbind die onvolledig
    // onderzochte kopie nooit aan het pad van het origineel.
    return { status: "onbekend", reden: "onleesbaar" };
  }
}
