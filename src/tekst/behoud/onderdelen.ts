import { strFromU8, unzipSync } from "fflate";
import { Pakket } from "../../grafieken/pakket";
import { kinderen, leesXml } from "../../grafieken/xml";
import { BEKEND, BEKEND_INHOUDSTYPE } from "../../pakketcontrole";
import i18next from "../../i18n/config";

function inventaris(bytes: Uint8Array) {
  const pakket = new Pakket(bytes);
  const namen = pakket.namen();
  const delen = new Set(namen.filter(naam =>
    naam !== "[Content_Types].xml" && !/^(?:word|docProps|_rels|_xmlsignatures)\//.test(naam)));
  const typen = new Map<string, string>();
  const standaard = new Map<string, string>();
  const meta = unzipSync(bytes, { filter: f => f.name.endsWith(".rels") || f.name === "[Content_Types].xml" });
  for (const tag of leesXml(strFromU8(meta["[Content_Types].xml"])).kinderen) {
    if (tag.soort !== "element") continue;
    if (tag.lokaal === "Default") standaard.set(tag.attrs.Extension?.toLowerCase(), tag.attrs.ContentType);
    if (tag.lokaal === "Override") typen.set(tag.attrs.PartName?.replace(/^\//, ""), tag.attrs.ContentType);
  }
  for (const naam of namen) {
    const type = typen.get(naam) ?? standaard.get(naam.split(".").at(-1)!.toLowerCase());
    if (type) {
      typen.set(naam, type);
      if (!BEKEND_INHOUDSTYPE.test(type)) delen.add(naam);
    }
  }
  const verwijzingen: { pad: string; id: string; type: string; doel: string; extern: boolean }[] = [];
  for (const pad of namen.filter(n => n.endsWith(".rels"))) {
    const eigenaar = pad.replace(/(^|\/)_rels\//, "$1").slice(0, -5);
    for (const tag of kinderen(leesXml(strFromU8(meta[pad])), "Relationship")) {
      const { Type: type, Target: target, Id: id, TargetMode } = tag.attrs;
      const extern = TargetMode === "External";
      const doel = extern ? target : Pakket.doelPad(eigenaar, target);
      if (!extern && !BEKEND.test(type) && pakket.heeft(doel)) delen.add(doel);
      verwijzingen.push({ pad, id, type, doel, extern });
    }
  }
  // A generic XML or binary orphan under word/ can belong to another application.
  const doelen = new Set(verwijzingen.filter(r => !r.extern).map(r => r.doel));
  for (const naam of namen) {
    if (naam !== "[Content_Types].xml" && !naam.endsWith(".rels") && !doelen.has(naam)) delen.add(naam);
  }
  const relaties = new Map<string, Set<string>>();
  for (const { pad, id, type, doel, extern } of verwijzingen) {
    if (BEKEND.test(type) && !delen.has(doel)) continue;
    const regels = relaties.get(pad) ?? new Set<string>();
    regels.add(JSON.stringify([id, type, doel, extern]));
    relaties.set(pad, regels);
  }
  const inhoud = delen.size ? unzipSync(bytes, { filter: f => delen.has(f.name) }) : {};
  return { inhoud, delen, typen, relaties };
}

const bronnen = new WeakMap<Uint8Array, ReturnType<typeof inventaris>>();

/** Refuse the write before a serializer can silently discard opaque DOCX data. */
export function controleerDocumentbehoud(bron: Uint8Array, uitvoer: Uint8Array) {
  let origineel = bronnen.get(bron);
  if (!origineel) {
    origineel = inventaris(bron);
    bronnen.set(bron, origineel);
  }
  if (!origineel.delen.size && !origineel.relaties.size) return;
  const nieuw = inventaris(uitvoer);
  const weiger = (pad: string) => {
    throw new Error(i18next.t("shell:errors.documentSaveFailed") + " " +
      i18next.t("import:report.risks.unknownParts") + " (" + pad + ")");
  };
  for (const pad of origineel.delen) {
    const a = origineel.inhoud[pad];
    const b = nieuw.inhoud[pad];
    if (!b || a.length !== b.length || a.some((byte, i) => byte !== b[i]) ||
      origineel.typen.get(pad) !== nieuw.typen.get(pad)) weiger(pad);
  }
  for (const [pad, regels] of origineel.relaties) {
    const aanwezig = nieuw.relaties.get(pad);
    for (const regel of regels) if (!aanwezig?.has(regel)) weiger(pad);
  }
}
