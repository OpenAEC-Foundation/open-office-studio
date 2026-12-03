import { mkdir, readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { zipSync, unzipSync, strToU8, strFromU8 } from "fflate";
import * as xlsx from "@betteroffice/xlsx";
import * as pptx from "@betteroffice/pptx";
import { parseDocx, repackDocx } from "@betteroffice/docx/docx";
import { bereidOpenen } from "../src/import/openen";
import { bewaarInFormaat, standaardKeuze } from "../src/export/bewaar";
import { converteer } from "../src/formaten";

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
async function bewaar(ext, editor, data) {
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
      process.env.OPENAEC_ODF_TEST_OUTPUT + "/saved." + ext,
      opgeslagen,
    );
  }
  return opgeslagen;
}

describe.skipIf(!bin)("Desktop OpenDocument zonder conversieprogramma", () => {
  beforeAll(() => {
    vi.stubGlobal("window", {
      __TAURI_INTERNALS__: {
        invoke: async (cmd, bytes, { headers }) => {
          if (cmd === "bewaar_als") {
            opgeslagen = bytes;
            return { status: "opgeslagen", pad: headers["x-office-naam"] };
          }
          expect(cmd).toBe("converteer_document");
          const args = ["bron", "doel", "module"].map(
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
    const bron = fixture(
      "odp",
      '<draw:page draw:name="Overview"><draw:frame svg:x="2cm" svg:y="1cm" svg:width="8cm" svg:height="2cm"><draw:text-box><text:p>Slide title</text:p></draw:text-box></draw:frame><draw:frame svg:x="1cm" svg:y="3cm" svg:width="2cm" svg:height="2cm"><draw:image xlink:href="Pictures/pixel.png" xlink:type="simple"/></draw:frame><presentation:notes><draw:frame><draw:text-box><text:p>Speaker note</text:p></draw:text-box></draw:frame></presentation:notes></draw:page><draw:page draw:name="End"><draw:frame><draw:text-box><text:p>Second slide</text:p></draw:text-box></draw:frame></draw:page>',
      { "Pictures/pixel.png": pixel },
    );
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
