import { mkdir, readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { zipSync, unzipSync, strToU8, strFromU8 } from "fflate";
import * as xlsx from "@betteroffice/xlsx";
import * as pptx from "@betteroffice/pptx";
import { parseDocx, repackDocx } from "@betteroffice/docx/docx";
import { bereidOpenen } from "../src/import/openen";
import { bewaarInFormaat, standaardKeuze } from "../src/export/bewaar";
import { koppelingSoort, leesGekoppeld, leesKoppelbytes } from "../packages/database/src/ui/koppeling-logica";
import { converteer } from "../src/formaten";

import { leesInhoudsopgave, werkInhoudsopgaveBij } from "../src/tekst/pagina/inhoudsopgave";
import { attr, leesXml, zoekAlle, tekstVan } from "../src/grafieken/xml";
import { beginToestand, tabbladReducer } from "../src/tabbladen";
import { opslagplan } from "../src/werkbestand";

const bin = process.env.OPENAEC_ODF_TEST_BIN;
const ns = "urn:oasis:names:tc:opendocument:xmlns:";
const families = { ods: "spreadsheet", odt: "text", odp: "presentation" };
function fixture(ext, inhoud, extra = {}) {
  const soort = families[ext];
  const mime = "application/vnd.oasis.opendocument." + soort;
  const namespaces = [
    "office",
    "table",
    "text",
    "draw",
    "presentation",
    "svg",
    "of",
  ]
    .map(
      (p) =>
        `xmlns:${p}="${ns}${{ svg: "svg-compatible", draw: "drawing" }[p] ?? p}:1.0"`,
    )
    .join(" ");
  return zipSync({
    mimetype: [strToU8(mime), { level: 0 }],
    ...extra,
    "content.xml": strToU8(
      `<office:document-content ${namespaces} xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.3"><office:body><office:${soort}>${inhoud}</office:${soort}></office:body></office:document-content>`,
    ),
    "META-INF/manifest.xml": strToU8(
      `<manifest:manifest xmlns:manifest="${ns}manifest:1.0" manifest:version="1.3"><manifest:file-entry manifest:full-path="/" manifest:media-type="${mime}"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>${Object.keys(
        extra,
      )
        .map(
          (p) =>
            '<manifest:file-entry manifest:full-path="' +
            p +
            '" manifest:media-type="image/png"/>',
        )
        .join("")}</manifest:manifest>`,
    ),
  });
}

let opgeslagen;
const runtimeBeschikbaar = vi.fn(() => {
  throw new Error("External converter lookup");
});
async function open(ext, data) {
  const bestand = await bereidOpenen("Document." + ext, data, {
    converteer,
    runtimeBeschikbaar,
  });
  expect(bestand.exportFormaat).toBe(ext);
  return bestand.bytes;
}
async function bewaar(ext, editor, data, bestandsnaam = "saved") {
  const keuze = standaardKeuze(editor, "Document." + ext, ext);
  expect(keuze.route).toBe("native-odf");
  opgeslagen = undefined;
  await bewaarInFormaat(editor, data, keuze);
  expect(strFromU8(unzipSync(opgeslagen).mimetype)).toBe(
    "application/vnd.oasis.opendocument." + families[ext],
  );
  if (process.env.OPENAEC_ODF_TEST_OUTPUT) {
    await mkdir(process.env.OPENAEC_ODF_TEST_OUTPUT, { recursive: true });
    await writeFile(
      process.env.OPENAEC_ODF_TEST_OUTPUT + "/" + bestandsnaam + "." + ext,
      opgeslagen,
    );
  }
  return opgeslagen;
}

describe.skipIf(!bin)("Desktop OpenDocument zonder conversieprogramma", () => {
  beforeAll(() => {
    vi.stubGlobal("window", {
      __TAURI_INTERNALS__: {
        invoke: async (cmd, bytes, { headers } = {}) => {
          if (cmd === "bewaar_als") {
            opgeslagen = bytes;
            return { status: "opgeslagen", pad: headers["x-office-naam"] };
          }
          expect(["database_lees_ods", "converteer_document"]).toContain(cmd);
          const args = cmd === "database_lees_ods" ? ["ods", "xlsx", "xlsx"] : ["bron", "doel", "module"].map(
            (k) => headers["x-office-" + k],
          );
          return Uint8Array.from(
            execFileSync(bin, args, {
              input: bytes,
              maxBuffer: 32 * 1024 * 1024,
              env: {
                ...process.env,
                PATH: "",
                OPENAEC_CONVERSIE_PROGRAMMA: "/absent/soffice",
              },
            }),
          ).buffer;
        },
      },
    });
  });
  afterAll(() => {
    vi.unstubAllGlobals();
    expect(runtimeBeschikbaar).not.toHaveBeenCalled();
  });

  it.each(["ods", "odp"])("keeps the original %s independent after actual conversion with large or small loss metadata (#434)", async (ext) => {
    const pad = ext === "ods" ? "META-INF/manifest.xml" : "styles.xml";
    const soort = ext === "ods" ? "xlsx" : "pptx";
    const groot = new Uint8Array(await readFile(`src/import/fixtures/odf-inspection-434/large.${ext}`));
    const delen = unzipSync(groot);
    expect(delen[pad].length).toBe(4 * 1024 * 1024 + 1);
    // The small control differs only in whitespace, not chart/master content.
    delen[pad] = strToU8(strFromU8(delen[pad]).replace(/>\n+</, "><"));
    const klein = zipSync(delen);
    for (const [label, bron, rapportId] of [
      ["large", groot, "native-odf-inspection-incomplete"],
      ["small", klein, ext === "ods" ? "native-odf-grafieken" : "native-odf-diamodellen"],
    ]) {
      const origineel = bron.slice();
      // Uses the existing exact Rust example binary through the production
      // conversion route; external converter lookup is disabled by this suite.
      const resultaat = await bereidOpenen(`Protected.${ext}`, bron, { converteer, runtimeBeschikbaar });
      expect(resultaat).toMatchObject({ alsNieuw: true, exportFormaat: soort });
      expect(resultaat.rapport.regels.some((r) => r.id === rapportId)).toBe(true);
      expect(bron).toEqual(origineel);
      const uitvoer = unzipSync(resultaat.bytes);
      if (ext === "ods") expect(strFromU8(uitvoer["xl/worksheets/sheet1.xml"])).toContain("<v>42</v>");
      else expect(strFromU8(uitvoer["ppt/slides/slide1.xml"])).toContain("Preserve masters");
      const toestand = tabbladReducer(beginToestand, {
        ...resultaat, type: "openDocument", vingerafdruk: "original-source",
        werkbestand: { token: "original-source", naam: `Protected.${ext}` },
      });
      const tab = toestand.tabbladen[0];
      expect(tab.type).toBe("document");
      expect(tab.werkbestand).toBeNull();
      expect(tab.vingerafdruk).toBeNull();
      expect(opslagplan({ ...tab, heeftKeuze: false })).toEqual({ route: "opslaanAls" });
      if (process.env.OPENAEC_ODF_TEST_OUTPUT) {
        const uit = process.env.OPENAEC_ODF_TEST_OUTPUT;
        await mkdir(uit, { recursive: true });
        await writeFile(`${uit}/inspection434-${ext}-${label}.${ext}`, bron);
        await writeFile(`${uit}/inspection434-${ext}-${label}.${soort}`, resultaat.bytes);
        await writeFile(`${uit}/inspection434-${ext}-${label}.json`, JSON.stringify({
          scope: "Actual Rust adapter acceptance and production destination policy; no native UI or disk overwrite",
          sourceFormat: ext, metadataBytes: unzipSync(bron)[pad].length,
          sourceSha256: createHash("sha256").update(bron).digest("hex"),
          outputSha256: createHash("sha256").update(resultaat.bytes).digest("hex"),
          alsNieuw: resultaat.alsNieuw, exportFormaat: resultaat.exportFormaat,
          workFile: tab.werkbestand, plan: opslagplan({ ...tab, heeftKeuze: false }),
          reportIds: resultaat.rapport.regels.map((r) => r.id), originalUnchanged: true,
        }, null, 2));
      }
    }
  });

  it("ODS bewaart de bewerkte cel, de formule en haar herberekende waarde", async () => {
    await xlsx.initWasm(
      await readFile(
        "node_modules/@betteroffice/xlsx/dist/generated/xlsx_wasm_bg.wasm",
      ),
    );
    const bron = fixture(
      "ods",
      `<table:table table:name="Data"><table:table-row><table:table-cell office:value-type="float" office:value="12"/><table:table-cell office:value-type="float" office:value="30"/><table:table-cell table:formula="of:=SUM([.A1:.B1])" office:value-type="float" office:value="42"/></table:table-row></table:table>`,
    );
    const boek = xlsx.openWorkbook(await open("ods", bron));
    expect(boek.cell(0, 0, 2).input).toBe("=SUM(A1:B1)");
    boek.editCell(0, 0, 0, "20");
    const bewaard = await bewaar("ods", "xlsx", boek.save());
    boek.dispose();
    const xml = strFromU8(unzipSync(bewaard)["content.xml"]);
    expect(xml).toContain('office:value="50"');
    const opnieuw = xlsx.openWorkbook(await open("ods", bewaard));
    expect(opnieuw.cell(0, 0, 0).input).toBe("20");
    expect(opnieuw.cell(0, 0, 2).input).toBe("=SUM(A1:B1)");
    opnieuw.dispose();
  });

  it("opent cellen uit ODS met een ingesloten grafiek als aparte XLSX-kopie", async () => {
    const delen = unzipSync(fixture("ods", `<table:table table:name="Data"><table:table-row><table:table-cell office:value-type="float" office:value="42"/></table:table-row><table:shapes><draw:frame><draw:object xlink:href="./Object 1" xlink:type="simple"/></draw:frame></table:shapes></table:table>`));
    const manifest = "META-INF/manifest.xml";
    delen[manifest] = strToU8(strFromU8(delen[manifest]).replace("</manifest:manifest>",
      '<manifest:file-entry manifest:full-path="Object 1/" manifest:media-type="application/vnd.oasis.opendocument.chart"/><manifest:file-entry manifest:full-path="Object 1/content.xml" manifest:media-type="text/xml"/></manifest:manifest>',
    ));
    delen["Object 1/content.xml"] = strToU8(`<office:document-content xmlns:office="${ns}office:1.0" xmlns:chart="${ns}chart:1.0"><office:body><office:chart><chart:chart chart:class="chart:bar"/></office:chart></office:body></office:document-content>`);
    const bron = zipSync(delen);
    const origineel = bron.slice();
    const resultaat = await bereidOpenen("Grafiek.ods", bron, { converteer, runtimeBeschikbaar });
    expect(resultaat).toMatchObject({ alsNieuw: true, exportFormaat: "xlsx" });
    expect(resultaat.rapport.regels).toContainEqual(expect.objectContaining({ id: "native-odf-grafieken" }));
    const boek = xlsx.openWorkbook(resultaat.bytes);
    expect(boek.cell(0, 0, 0).input).toBe("42");
    boek.dispose();
    expect(Object.keys(unzipSync(resultaat.bytes)).some((pad) => pad.startsWith("xl/charts/"))).toBe(false);
    expect(bron).toEqual(origineel);
  });

  it.each(["line", "scatter", "stacked"])("neemt een ODS-%s-grafiek met levende celverwijzingen mee naar XLSX", async (soort) => {
    const spreiding = soort === "scatter";
    const gestapeld = soort === "stacked";
    const type = gestapeld ? "bar" : soort;
    const plotStijl = gestapeld ? 'chart:style-name="chart1"' : "";
    const stijl = gestapeld ? '<office:automatic-styles><style:style style:name="chart1" style:family="chart"><style:chart-properties chart:stacked="true"/></style:style></office:automatic-styles>' : "";
    const cellen = '<table:table-row><table:table-cell office:value-type="string"><text:p>Maand</text:p></table:table-cell><table:table-cell office:value-type="string"><text:p>Omzet</text:p></table:table-cell></table:table-row>' +
      ['Jan', 'Feb'].map((maand, i) => `<table:table-row>${spreiding ? `<table:table-cell office:value-type="float" office:value="${i * 3 + 1}"/>` : `<table:table-cell office:value-type="string"><text:p>${maand}</text:p></table:table-cell>`}<table:table-cell office:value-type="float" office:value="${12 + i * 7}"/></table:table-row>`).join("");
    const delen = unzipSync(fixture("ods", `<table:table table:name="Test Data">${cellen}<table:shapes><draw:frame svg:x="5cm" svg:y="2cm" svg:width="8cm" svg:height="6cm"><draw:object xlink:href="./Chart 1" xlink:type="simple"/></draw:frame></table:shapes></table:table>`));
    const manifest = "META-INF/manifest.xml";
    delen[manifest] = strToU8(strFromU8(delen[manifest]).replace("</manifest:manifest>",
      '<manifest:file-entry manifest:full-path="Chart 1/" manifest:media-type="application/vnd.oasis.opendocument.chart"/><manifest:file-entry manifest:full-path="Chart 1/content.xml" manifest:media-type="text/xml"/></manifest:manifest>',
    ));
    const categories = 'table:cell-range-address="$\'Test Data\'.$A$2:.$A$3"';
    const xAxis = spreiding ? "" : `<chart:categories ${categories}/>`;
    const domain = spreiding ? `<chart:domain ${categories}/>` : "";
    delen["Chart 1/content.xml"] = strToU8(`<office:document-content xmlns:office="${ns}office:1.0" xmlns:chart="${ns}chart:1.0" xmlns:text="${ns}text:1.0" xmlns:table="${ns}table:1.0" xmlns:style="${ns}style:1.0">${stijl}<office:body><office:chart><chart:chart chart:class="chart:${type}"><chart:title><text:p>Omzet per maand</text:p></chart:title><chart:plot-area ${plotStijl}><chart:axis chart:dimension="x">${xAxis}</chart:axis><chart:axis chart:dimension="y" chart:name="primary-y"/><chart:series chart:attached-axis="primary-y" chart:label-cell-address="$'Test Data'.$B$1" chart:values-cell-range-address="$'Test Data'.$B$2:.$B$3">${domain}</chart:series></chart:plot-area></chart:chart></office:chart></office:body></office:document-content>`);
    const bron = zipSync(delen);
    const resultaat = await bereidOpenen("Verkoop.ods", bron, { converteer, runtimeBeschikbaar });
    expect(resultaat).toMatchObject({ alsNieuw: true, exportFormaat: "xlsx" });
    expect(resultaat.rapport.regels.find((r) => r.id === "native-odf-grafieken")?.gevolg).toContain("bewerkbare kopie");
    const pakket = unzipSync(resultaat.bytes);
    const grafiek = strFromU8(pakket["xl/charts/chart1.xml"]);
    expect(grafiek).toContain(`<c:${type}Chart>`);
    if (gestapeld) expect(grafiek).toContain('<c:grouping val="stacked"/>');
    if (spreiding) expect(grafiek).toMatch(/<c:xVal><c:numRef>[\s\S]*?<c:v>4<\/c:v>/);
    expect(grafiek).toContain("Omzet per maand");
    expect(grafiek).toContain("$A$2:$A$3");
    expect(grafiek).toContain("$B$2:$B$3");
    expect(grafiek).toContain("<c:v>19</c:v>");
    expect(strFromU8(pakket["xl/drawings/drawing1.xml"])).toContain("<xdr:col>2</xdr:col>");
    const boek = xlsx.openWorkbook(resultaat.bytes);
    expect(boek.cell(0, 2, 1).input).toBe("19");
    boek.editCell(0, 2, 1, "23");
    const gewijzigd = boek.save();
    boek.dispose();
    const opnieuw = xlsx.openWorkbook(gewijzigd);
    expect(opnieuw.cell(0, 2, 1).input).toBe("23");
    const bewaardeGrafiek = strFromU8(unzipSync(gewijzigd)["xl/charts/chart1.xml"]);
    expect(bewaardeGrafiek).toContain("$B$2:$B$3");
    if (gestapeld) expect(bewaardeGrafiek).toContain('<c:grouping val="stacked"/>');
    opnieuw.dispose();
  });

  it("opent ODP met twee diamodellen als aparte PPTX-kopie", async () => {
    const bron = fixture("odp", '<draw:page draw:name="Overview" draw:master-page-name="Studio"><draw:frame><draw:text-box><text:p>Slide title</text:p></draw:text-box></draw:frame></draw:page>', {
      "styles.xml": strToU8(`<office:document-styles xmlns:office="${ns}office:1.0" xmlns:style="${ns}style:1.0" xmlns:draw="${ns}drawing:1.0" xmlns:text="${ns}text:1.0"><office:master-styles><style:master-page style:name="Studio"><draw:frame><draw:text-box><text:p>Master artwork</text:p></draw:text-box></draw:frame></style:master-page><style:master-page style:name="Research"/></office:master-styles></office:document-styles>`),
    });
    const origineel = bron.slice();
    const resultaat = await bereidOpenen("Modellen.odp", bron, { converteer, runtimeBeschikbaar });
    expect(resultaat).toMatchObject({ alsNieuw: true, exportFormaat: "pptx" });
    expect(resultaat.rapport.regels).toContainEqual(expect.objectContaining({ id: "native-odf-diamodellen" }));
    const delen = unzipSync(resultaat.bytes);
    expect(strFromU8(delen["ppt/slides/slide1.xml"])).toContain("Slide title");
    expect(Object.values(delen).some((deel) => strFromU8(deel).includes("Master artwork"))).toBe(false);
    expect(bron).toEqual(origineel);
  });

  it("behoudt een effen masterachtergrond en een dia-overschrijving bij ODP–PPTX–ODP", async () => {
    const dia = (naam, extra = "") => `<draw:page draw:name="${naam}" draw:master-page-name="Studio" ${extra}><draw:frame><draw:text-box><text:p>${naam}</text:p></draw:text-box></draw:frame></draw:page>`;
    const stijl = (naam, kleur) => `<style:style style:name="${naam}" style:family="drawing-page"><style:drawing-page-properties draw:fill="solid" draw:fill-color="#${kleur}"/></style:style>`;
    const namespaces = `xmlns:style="${ns}style:1.0" xmlns:draw="${ns}drawing:1.0"`;
    const delen = unzipSync(fixture("odp", dia("Master colour") + dia("Slide colour", 'draw:style-name="Own"'), {
      "styles.xml": strToU8(`<office:document-styles xmlns:office="${ns}office:1.0" ${namespaces}><office:automatic-styles>${stijl("Master", "245a9a")}</office:automatic-styles><office:master-styles><style:master-page style:name="Studio" draw:style-name="Master"/></office:master-styles></office:document-styles>`),
    }));
    delen["content.xml"] = strToU8(strFromU8(delen["content.xml"])
      .replace("<office:body>", `<office:automatic-styles xmlns:style="${ns}style:1.0">${stijl("Own", "da6633")}</office:automatic-styles><office:body>`));
    const resultaat = await bereidOpenen("Kleuren.odp", zipSync(delen), { converteer, runtimeBeschikbaar });
    expect(resultaat.exportFormaat).toBe("pptx");
    const pptxDelen = unzipSync(resultaat.bytes);
    expect(strFromU8(pptxDelen["ppt/slides/slide1.xml"])).toMatch(/<p:bg>[\s\S]*?val="245A9A"/i);
    expect(strFromU8(pptxDelen["ppt/slides/slide2.xml"])).toMatch(/<p:bg>[\s\S]*?val="DA6633"/i);
    const opgeslagen = await bewaar("odp", "pptx", resultaat.bytes);
    const xml = strFromU8(unzipSync(opgeslagen)["content.xml"]);
    expect(xml).toMatch(/style:name="Dia1"[^<]*><style:drawing-page-properties[^>]*draw:fill-color="#245A9A"/i);
    expect(xml).toMatch(/style:name="Dia2"[^<]*><style:drawing-page-properties[^>]*draw:fill-color="#DA6633"/i);
    const terug = unzipSync(await open("odp", opgeslagen));
    expect(strFromU8(terug["ppt/slides/slide1.xml"])).toMatch(/<p:bg>[\s\S]*?val="245A9A"/i);
    expect(strFromU8(terug["ppt/slides/slide2.xml"])).toMatch(/<p:bg>[\s\S]*?val="DA6633"/i);
  });

  it("refreshes a Database ODS link from the current sheet, preserving typed numeric values", async () => {
    const naam = "Ledger.ODS";
    const instellingen = { soort: koppelingSoort(naam), blad: "Ledger", scheiding: "", kop: true };
    expect(instellingen.soort).toBe("xlsx");
    for (const waarde of [12, 27.5]) {
      const origineel = fixture("ods", `<table:table table:name="Other"/><table:table table:name="Ledger"><table:table-row><table:table-cell office:value-type="string"><text:p>Amount</text:p></table:table-cell></table:table-row><table:table-row><table:table-cell office:value-type="float" office:value="${waarde}"/></table:table-row></table:table>`);
      const bytes = await leesKoppelbytes(naam, origineel);
      const tabel = leesGekoppeld(bytes, instellingen);
      expect(tabel.velden[0].naam).toBe("Amount");
      expect(tabel.rijen).toEqual([[waarde]]);
    }
  });

  it("ODT bewaart de gewijzigde alinea in Writer", async () => {
    const bron = fixture("odt", "<text:p>Original paragraph</text:p>");
    const doc = await parseDocx(await open("odt", bron), {
      preloadFonts: false,
    });
    const tekst = doc.package.document.content[0].content[0].content[0];
    expect(tekst.text).toBe("Original paragraph");
    tekst.text = "Edited paragraph";
    const bewaard = await bewaar(
      "odt",
      "docx",
      new Uint8Array(await repackDocx(doc)),
    );
    const opnieuw = await parseDocx(await open("odt", bewaard), {
      preloadFonts: false,
    });
    expect(opnieuw.package.document.content[0].content[0].content[0].text).toBe(
      "Edited paragraph",
    );
  });

  it("ODT reopens an editable outline index with its title, position, levels and updated page labels", async () => {
    const source = fixture("odt", `<text:p>Before the index</text:p>
      <text:table-of-content text:name="Contents"><text:table-of-content-source text:outline-level="2">
      <text:index-title-template>Contents</text:index-title-template>
      <text:table-of-content-entry-template text:outline-level="2" text:style-name="Level2"><text:index-entry-link-start/><text:index-entry-text/><text:index-entry-tab-stop xmlns:style="${ns}style:1.0" style:type="right" style:leader-char="."/><text:index-entry-page-number/><text:index-entry-link-end/></text:table-of-content-entry-template>
      </text:table-of-content-source><text:index-body><text:index-title text:name="Title"><text:p>Contents</text:p></text:index-title>
      <text:p text:style-name="Level2">Transport<text:tab/>iv</text:p></text:index-body></text:table-of-content>
      <text:h text:outline-level="2">Transport</text:h><text:p>After the index</text:p>`);
    const opened = await open("odt", source);
    expect(leesInhoudsopgave(opened)).toMatchObject({ titel: "Contents", niveaus: 2, hyperlinks: true, opvulteken: "punt" });
    const updated = werkInhoudsopgaveBij(opened, [{ tekst: "Transport", niveau: 2, pagina: "vii" }], "paginas");
    expect(updated.gewijzigd).toBe(true);
    const saved = await bewaar("odt", "docx", updated.bytes, "outline-index");
    const content = strFromU8(unzipSync(saved)["content.xml"]);
    const root = leesXml(content);
    const index = zoekAlle(root, "table-of-content");
    expect(index).toHaveLength(1);
    expect(content.indexOf("Before the index")).toBeLessThan(index[0].start);
    expect(content.indexOf("After the index")).toBeGreaterThan(index[0].eind);
    expect(tekstVan(zoekAlle(index[0], "index-body")[0])).toContain("Transportvii");
    const link = attr(zoekAlle(index[0],"a")[0], "href");
    expect(link).toMatch(/^#_Toc/);
    const targets = zoekAlle(root,"bookmark").concat(zoekAlle(root,"bookmark-start")).map(e => attr(e,"name"));
    expect(targets).toContain(link.slice(1));
    expect(content).not.toContain("OOSTOC");
    const reopened = await open("odt",saved);
    expect(leesInhoudsopgave(reopened)).toEqual(leesInhoudsopgave(opened));
    expect(strFromU8(unzipSync(reopened)["word/document.xml"])).toContain("vii");
  });

  it("keeps out-of-order internal links to identically named headings when a cached label differs", async () => {
    const source = fixture("odt", `<text:table-of-content text:name="Routes"><text:table-of-content-source text:outline-level="1">
      <text:index-title-template>Routes</text:index-title-template></text:table-of-content-source><text:index-body>
      <text:p><text:a xlink:href="#south">Second route<text:tab/>7</text:a></text:p>
      <text:p><text:a xlink:href="#north">First route<text:tab/>2</text:a></text:p>
      </text:index-body></text:table-of-content>
      <text:h text:outline-level="1"><text:bookmark text:name="north"/>Overview</text:h><text:p>North details</text:p>
      <text:h text:outline-level="1"><text:bookmark text:name="south"/>Overview</text:h><text:p>South details</text:p>`);
    const first = await open("odt", source);
    const saved = await bewaar("odt", "docx", first, "explicit-index-destinations");
    const content = leesXml(strFromU8(unzipSync(saved)["content.xml"]));
    const links = zoekAlle(zoekAlle(content, "index-body")[0], "a");
    expect(links.map(tekstVan)).toEqual(["Second route7", "First route2"]);
    const destinations = [...zoekAlle(content, "bookmark"), ...zoekAlle(content, "bookmark-start")];
    expect(links.map(link => {
      const target = destinations.find(b => attr(b, "name") === attr(link, "href").slice(1));
      let heading = target?.ouder;
      while (heading && heading.lokaal !== "h") heading = heading.ouder;
      expect(tekstVan(heading)).toBe("Overview");
      const siblings = heading?.ouder?.kinderen.filter(k => k.soort === "element") ?? [];
      return tekstVan(siblings[siblings.indexOf(heading) + 1]);
    })).toEqual(["South details", "North details"]);
    const reopened = leesXml(strFromU8(unzipSync(await open("odt", saved))["word/document.xml"]));
    const again = zoekAlle(reopened, "hyperlink");
    expect(again).toHaveLength(2);
    expect(attr(again[0], "anchor")).not.toBe(attr(again[1], "anchor"));
    expect(tekstVan(reopened)).not.toContain("OOSTOC");
  });

  it("keeps both outline indexes in place when an external ODT has two", async () => {
    const index = (name,label) => `<text:table-of-content text:name="${name}"><text:table-of-content-source text:outline-level="1">
      <text:index-title-template>${name}</text:index-title-template></text:table-of-content-source><text:index-body><text:p>${label}<text:tab/>1</text:p></text:index-body></text:table-of-content>`;
    const src = fixture("odt", index("First index","Alpha") + '<text:h text:outline-level="1">Alpha</text:h>' + index("Second index","Beta") + '<text:h text:outline-level="1">Beta</text:h>');
    const opened = await open("odt",src);
    const saved = await bewaar("odt","docx",opened,"two-indexes");
    const indexes = zoekAlle(leesXml(strFromU8(unzipSync(saved)["content.xml"])),"table-of-content");
    expect(indexes).toHaveLength(2);
    expect(indexes.map(i => attr(i,"name"))).toEqual(["First index","Second index"]);
    expect(indexes.map(i => tekstVan(zoekAlle(i,"index-title-template")[0]))).toEqual(["First index","Second index"]);
    const reopened = await open("odt",saved);
    expect(zoekAlle(leesXml(strFromU8(unzipSync(reopened)["word/document.xml"])),"docPartGallery").filter(g => attr(g,"val")==="Table of Contents")).toHaveLength(2);
  });

  it("ODP bewaart de gewijzigde diatekst in Presentation", async () => {
    await pptx.initWasm(
      await readFile(
        "node_modules/@betteroffice/pptx/dist/generated/pptx_wasm_bg.wasm",
      ),
    );
    const pixel = Uint8Array.from(
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
        "base64",
      ),
    );
    const bronDelen = unzipSync(fixture(
      "odp",
      '<draw:page draw:name="Overview"><draw:frame svg:x="2cm" svg:y="1cm" svg:width="8cm" svg:height="2cm"><draw:text-box><text:p>Slide title</text:p></draw:text-box></draw:frame><draw:frame svg:x="1cm" svg:y="3cm" svg:width="2cm" svg:height="2cm"><draw:image xlink:href="Pictures/pixel.png" xlink:type="simple"/></draw:frame><presentation:notes><draw:frame><draw:text-box><text:p>Speaker note</text:p></draw:text-box></draw:frame></presentation:notes></draw:page><draw:page draw:name="End"><draw:frame><draw:text-box><text:p>Second slide</text:p></draw:text-box></draw:frame></draw:page>',
      { "Pictures/pixel.png": pixel },
    ));
    // This case exercises the ordinary ODP round trip. Missing metadata has a
    // separate copy-protection control; it must not be hidden by this fixture.
    bronDelen["styles.xml"] = strToU8(`<office:document-styles xmlns:office="${ns}office:1.0" office:version="1.3"/>`);
    bronDelen["META-INF/manifest.xml"] = strToU8(strFromU8(bronDelen["META-INF/manifest.xml"]).replace(
      "</manifest:manifest>",
      '<manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/></manifest:manifest>',
    ));
    const bron = zipSync({ ...bronDelen, mimetype: [bronDelen.mimetype, { level: 0 }] });
    const deck = pptx.openPresentation(await open("odp", bron));
    const vorm = deck.snapshot().slides[0].shapes[0];
    const story = vorm.textStories[0];
    expect(vorm.x).toBeGreaterThan(0);
    expect(vorm.y).toBeGreaterThan(0);
    expect(story.paragraphs[0].runs.map((r) => r.text).join("")).toBe(
      "Slide title",
    );
    deck.insertText(story.id, 0, "Edited ");
    const bewaard = await bewaar("odp", "pptx", deck.save());
    const opnieuw = pptx.openPresentation(await open("odp", bewaard));
    const slides = opnieuw.snapshot().slides;
    expect(slides).toHaveLength(2);
    expect(slides[1].shapes[0].textStories[0].paragraphs[0].runs[0].text).toBe(
      "Second slide",
    );
    const delen = unzipSync(bewaard);
    expect(delen["Pictures/image1.png"]).toEqual(pixel);
    expect(strFromU8(delen["content.xml"])).toContain("Speaker note");
    for (const k of ["x", "y", "width", "height"])
      expect(slides[0].shapes[0][k]).toBeCloseTo(vorm[k], 2);
    expect(
      slides[0].shapes[0].textStories[0].paragraphs[0].runs
        .map((r) => r.text)
        .join(""),
    ).toBe("Edited Slide title");
  });
});
