import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { inspecteerOdfBron } from "./odfverlies";
import { bereidOpenen } from "./openen";
import { controleerPakket } from "../pakketcontrole";
import { beginToestand, tabbladReducer } from "../tabbladen";
import { opslagplan } from "../werkbestand";

const NS = "urn:oasis:names:tc:opendocument:xmlns:";
const GRENS = 4 * 1024 * 1024;
const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const kenmerken = {
  ods: { pad: "META-INF/manifest.xml", soort: "xlsx", verlies: "grafieken" },
  odp: { pad: "styles.xml", soort: "pptx", verlies: "diamodellen" },
} as const;
type Odf = keyof typeof kenmerken;
function metadata(ext: Odf, verlies = false) {
  return ext === "ods"
    ? `<m:manifest xmlns:m="${NS}manifest:1.0">${verlies ? '<m:file-entry m:full-path="Chart 1/" m:media-type="application/vnd.oasis.opendocument.chart"/>' : ''}</m:manifest>`
    : `<o:document-styles xmlns:o="${NS}office:1.0" xmlns:s="${NS}style:1.0"><o:master-styles><s:master-page s:name="Default"/>${verlies ? '<s:master-page s:name="Second"/>' : ''}</o:master-styles></o:document-styles>`;
}
function omvang(xml: string, lengte: number) {
  const at = xml.indexOf(">") + 1;
  return xml.slice(0, at) + "\n".repeat(lengte - strToU8(xml).length) + xml.slice(at);
}
const pakket = (ext: Odf, xml: string | Uint8Array) => zipSync({
  [kenmerken[ext].pad]: typeof xml === "string" ? strToU8(xml) : xml,
});

describe("begrensde ODF-broninspectie (#434)", () => {
  it.each(["ods", "odp"] as const)("onderscheidt een volledig onderzocht rustig %s van bekend verlies", (ext) => {
    expect(inspecteerOdfBron(pakket(ext, metadata(ext)), ext)).toEqual({ status: "volledig", verlies: [] });
    expect(inspecteerOdfBron(pakket(ext, metadata(ext, true)), ext)).toEqual({ status: "volledig", verlies: [kenmerken[ext].verlies] });
  });
  it.each(["ods", "odp"] as const)("leest %s tot en met de bestaande 4 MiB-grens", (ext) => {
    const bytes = pakket(ext, omvang(metadata(ext, true), GRENS));
    expect(unzipSync(bytes)[kenmerken[ext].pad].length).toBe(GRENS);
    expect(inspecteerOdfBron(bytes, ext)).toEqual({ status: "volledig", verlies: [kenmerken[ext].verlies] });
  });
  it.each(["ods", "odp"] as const)("slaat te grote %s-metadata over zonder die alsnog te ontleden", (ext) => {
    // This is oversized and invalid XML: size refusal must precede decoding.
    expect(inspecteerOdfBron(pakket(ext, "x".repeat(GRENS + 1)), ext)).toEqual({ status: "onbekend", reden: "te-groot" });
  });
  it.each(["ods", "odp"] as const)("meldt ontbrekende %s-metadata als onbekend", (ext) => {
    expect(inspecteerOdfBron(zipSync({ "content.xml": strToU8("<content/>") }), ext)).toEqual({ status: "onbekend", reden: "ontbreekt" });
  });
  it.each(["ods", "odp"] as const)("meldt onleesbare %s-XML, verkeerde wortels en naamruimten als onbekend", (ext) => {
    for (const xml of ["<broken>", "", "<other/>", metadata(ext).replace(`${NS}${ext === "ods" ? "manifest" : "office"}:1.0`, "urn:wrong")])
      expect(inspecteerOdfBron(pakket(ext, xml), ext)).toEqual({ status: "onbekend", reden: "onleesbaar" });
  });
  it.each(["ods", "odp"] as const)("behandelt beschadigde UTF-8 in %s niet als volledige inspectie", (ext) => {
    const good = strToU8(metadata(ext));
    const at = strFromU8(good).indexOf(">") + 1;
    const broken = new Uint8Array(good.length + 1);
    broken.set(good.subarray(0, at)); broken[at] = 0xff; broken.set(good.subarray(at), at + 1);
    expect(inspecteerOdfBron(pakket(ext, broken), ext)).toEqual({ status: "onbekend", reden: "onleesbaar" });
  });
  it.each(["ods", "odp"] as const)("weigert een eenduidige inspectie bij dubbele %s-metadatapaden", (ext) => {
    const pad = kenmerken[ext].pad;
    const alternatief = pad.replace(".xml", ".xmz");
    const bytes = Buffer.from(zipSync({ [pad]: strToU8(metadata(ext)), [alternatief]: strToU8(metadata(ext, true)) }));
    const van = Buffer.from(alternatief), naar = Buffer.from(pad);
    let start = 0, vervangen = 0;
    for (;;) {
      const at = bytes.indexOf(van, start); if (at < 0) break;
      naar.copy(bytes, at); start = at + van.length; vervangen++;
    }
    expect(vervangen).toBe(2); // local entry name and central-directory name
    expect(inspecteerOdfBron(bytes, ext)).toEqual({ status: "onbekend", reden: "onleesbaar" });
  });
  it("behoudt een onbekende uitkomst bij een onleesbaar ZIP-pakket", () => {
    expect(inspecteerOdfBron(new Uint8Array([0x50, 0x4b, 1]), "ods")).toEqual({ status: "onbekend", reden: "onleesbaar" });
  });
  it("past deze inspectie niet toe op ODT, eigen formaten of overige invoer", () => {
    for (const ext of ["odt", "xlsx", "pptx", "doc", "uop"])
      expect(inspecteerOdfBron(new Uint8Array([1]), ext)).toEqual({ status: "niet-van-toepassing" });
  });
  it("pakt een ongerelateerd groot onderdeel niet uit voor de verliesinspectie", () => {
    const bytes = zipSync({ "META-INF/manifest.xml": strToU8(metadata("ods")), "Other.xml": strToU8("x".repeat(GRENS + 1)) });
    expect(inspecteerOdfBron(bytes, "ods")).toEqual({ status: "volledig", verlies: [] });
  });
});

// A boundary stub returning genuine, package-qualified repository templates.
// These tests prove routing/destination protection, not native Rust conversion.
function converter(ext: Odf, chart = false) {
  const soort = kenmerken[ext].soort;
  let converted: Uint8Array = readFileSync(`public/templates/nieuw.${soort}`);
  if (chart) converted = zipSync({ ...unzipSync(converted), "xl/charts/chart1.xml": strToU8('<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart/></c:chartSpace>') });
  expect(() => controleerPakket(converted, soort)).not.toThrow();
  return vi.fn(async () => converted);
}
async function open(ext: Odf, bytes: Uint8Array, chart = false) {
  const original = bytes.slice();
  const converteer = converter(ext, chart);
  const result = (await bereidOpenen(`Original.${ext}`, bytes, { converteer }))!;
  expect(converteer).toHaveBeenCalledOnce(); expect(bytes).toEqual(original);
  const state = tabbladReducer(beginToestand, {
    ...result, type: "openDocument", vingerafdruk: "original-fingerprint",
    werkbestand: { token: "original-source", naam: `Original.${ext}` },
  });
  const tab = state.tabbladen[0];
  if (tab.type !== "document") throw new Error("Documenttabblad verwacht");
  return { result, tab, plan: opslagplan({ ...tab, heeftKeuze: false }) };
}
function expectCopy(ext: Odf, result: Awaited<ReturnType<typeof open>>) {
  expect(result.result).toMatchObject({ alsNieuw: true, exportFormaat: kenmerken[ext].soort, gewijzigd: true });
  expect(result.tab.werkbestand).toBeNull(); expect(result.tab.vingerafdruk).toBeNull();
  expect(result.plan).toEqual({ route: "opslaanAls" });
  expect(result.result.rapport?.regels.some((r) => r.id === "omzetting")).toBe(true);
}
describe("ODF-doelbeveiliging na geslaagde conversie (#434)", () => {
  it.each([
    ["ods", "2d91aafcea5318e5d7e71012df4e0064f88a9a0d686dfcf87fabc9df8d506497"],
    ["odp", "31e5ae56ebe8092de3e9d8551b8fdcbac0441447be8b4a9b9acc8fdfd20ed1ed"],
  ] as const)("maakt de oorspronkelijk rode %s-bron groter dan 4 MiB nu echt onafhankelijk", async (ext, hash) => {
    const bytes = readFileSync(`src/import/fixtures/odf-inspection-434/large.${ext}`);
    expect(sha(bytes)).toBe(hash);
    const opened = await open(ext, bytes);
    expectCopy(ext, opened);
    expect(opened.result.rapport?.regels).toContainEqual(expect.objectContaining({ id: "native-odf-inspection-incomplete" }));
    expect(opened.result.rapport?.regels.some((r) => r.id === `native-odf-${kenmerken[ext].verlies}`)).toBe(false);
  });
  it.each(["ods", "odp"] as const)("maakt ontbrekende of onleesbare %s-metadata veilig onafhankelijk", async (ext) => {
    for (const bytes of [zipSync({ "content.xml": strToU8("<content/>") }), pakket(ext, "<broken>"), pakket(ext, "<other/>")]) {
      const opened = await open(ext, bytes); expectCopy(ext, opened);
      expect(opened.result.rapport?.regels.some((r) => r.id === "native-odf-inspection-incomplete")).toBe(true);
    }
  });
  it.each(["ods", "odp"] as const)("behoudt de gewone %s-route bij volledig onderzochte rustige metadata", async (ext) => {
    const opened = await open(ext, pakket(ext, metadata(ext)));
    expect(opened.result.alsNieuw).toBeUndefined(); expect(opened.result.exportFormaat).toBe(ext);
    expect(opened.tab.werkbestand?.token).toBe("original-source");
    expect(opened.plan).toEqual({ route: "terugschrijven", ext, bevestigen: true });
    expect(opened.result.rapport?.regels.some((r) => r.id === "native-odf-inspection-incomplete")).toBe(false);
  });
  it.each(["ods", "odp"] as const)("behoudt de bekende %s-verliesroute en benoemt geen onbekende inspectie", async (ext) => {
    const opened = await open(ext, pakket(ext, metadata(ext, true))); expectCopy(ext, opened);
    expect(opened.result.rapport?.regels.some((r) => r.id === `native-odf-${kenmerken[ext].verlies}`)).toBe(true);
    expect(opened.result.rapport?.regels.some((r) => r.id === "native-odf-inspection-incomplete")).toBe(false);
  });
  it("behoudt de bewerkbare-grafiekkopie en de bestaande grafiekuitleg", async () => {
    const opened = await open("ods", pakket("ods", metadata("ods", true)), true); expectCopy("ods", opened);
    expect(opened.result.rapport?.regels.find((r) => r.id === "native-odf-grafieken")?.gevolg).toContain("bewerkbare kopie");
    expect(controleerPakket(opened.result.bytes, "xlsx").risicos).toContain("grafieken");
  });
  it.each(["ods", "odp"] as const)("houdt de bijbehorende %s-sjabloonroute altijd onafhankelijk zonder globale extensienormalisatie", async (ext) => {
    const sjabloon = ext === "ods" ? "ots" : "otp";
    // Filename policy only: actual template conversion is not claimed here.
    for (const naam of [`Template.${sjabloon}`, `Template.${sjabloon.toUpperCase()}`]) {
      const bytes = readFileSync(`src/import/fixtures/odf-inspection-434/large.${ext}`);
      const converteer = converter(ext);
      const result = (await bereidOpenen(naam, bytes, { converteer }))!;
      expect(converteer).toHaveBeenCalledWith(bytes, sjabloon, kenmerken[ext].soort, kenmerken[ext].soort);
      expect(result).toMatchObject({ alsNieuw: true, exportFormaat: kenmerken[ext].soort });
      const state = tabbladReducer(beginToestand, {
        ...result, type: "openDocument", werkbestand: { token: "template-original", naam },
      });
      const tab = state.tabbladen[0];
      if (tab.type !== "document") throw new Error("Documenttabblad verwacht");
      expect(tab.werkbestand).toBeNull();
      expect(opslagplan({ ...tab, heeftKeuze: false })).toEqual({ route: "opslaanAls" });
    }
  });
  it("maakt een mislukte conversie niet alsnog tot een geopend document", async () => {
    const converteer = vi.fn(async () => { throw new Error("native rejection"); });
    await expect(bereidOpenen("Original.ods", pakket("ods", "<broken>"), { converteer })).rejects.toThrow("native rejection");
    expect(converteer).toHaveBeenCalledOnce();
  });
});
