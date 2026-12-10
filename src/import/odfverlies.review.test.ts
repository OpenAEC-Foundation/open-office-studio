import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { bereidOpenen } from "./openen";
import { odfBronverlies } from "./odfverlies";
import { controleerPakket } from "../pakketcontrole";
import { beginToestand, tabbladReducer } from "../tabbladen";
import { opslagplan } from "../werkbestand";
import { blokkeerBijVerlies, verliesrapport } from "../export/bewaar";
import { uitvoerformaat } from "../formaten";

const ns = "urn:oasis:names:tc:opendocument:xmlns:";
const limit = 4 * 1024 * 1024;
const feature = {
  ods: { part: "META-INF/manifest.xml", loss: "grafieken", kind: "xlsx", family: "spreadsheet" },
  odp: { part: "styles.xml", loss: "diamodellen", kind: "pptx", family: "presentation" },
} as const;

// Small, structurally complete ODF sources following the existing native ODF
// chart/master fixtures. Whitespace is XML-legal and changes only part length.
function source(ext: "ods" | "odp", large: boolean) {
  const { family, part } = feature[ext];
  const mime = `application/vnd.oasis.opendocument.${family}`;
  const namespaces = `xmlns:office="${ns}office:1.0" xmlns:table="${ns}table:1.0" xmlns:text="${ns}text:1.0" xmlns:draw="${ns}drawing:1.0" xmlns:style="${ns}style:1.0" xmlns:presentation="${ns}presentation:1.0" xmlns:chart="${ns}chart:1.0" xmlns:svg="${ns}svg-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink"`;
  const body = ext === "ods"
    ? '<table:table table:name="Data"><table:table-row><table:table-cell office:value-type="float" office:value="42"/></table:table-row><table:shapes><draw:frame svg:x="1cm" svg:y="1cm" svg:width="8cm" svg:height="6cm"><draw:object xlink:href="./Chart 1" xlink:type="simple"/></draw:frame></table:shapes></table:table>'
    : '<draw:page draw:name="Slide 1" draw:master-page-name="Studio"><draw:frame><draw:text-box><text:p>Preserve masters</text:p></draw:text-box></draw:frame></draw:page>';
  const manifest = `<manifest:manifest xmlns:manifest="${ns}manifest:1.0" manifest:version="1.3"><manifest:file-entry manifest:full-path="/" manifest:media-type="${mime}"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>${ext === "ods" ? '<manifest:file-entry manifest:full-path="Chart 1/" manifest:media-type="application/vnd.oasis.opendocument.chart"/><manifest:file-entry manifest:full-path="Chart 1/content.xml" manifest:media-type="text/xml"/>' : '<manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>'}</manifest:manifest>`;
  const styles = `<office:document-styles ${namespaces} office:version="1.3"><office:master-styles><style:master-page style:name="Studio"/><style:master-page style:name="Research"/></office:master-styles></office:document-styles>`;
  const parts: Record<string, Uint8Array> = {
    mimetype: strToU8(mime),
    "content.xml": strToU8(`<office:document-content ${namespaces} office:version="1.3"><office:body><office:${family}>${body}</office:${family}></office:body></office:document-content>`),
    "META-INF/manifest.xml": strToU8(manifest),
    ...(ext === "odp" ? { "styles.xml": strToU8(styles) } : {
      "Chart 1/content.xml": strToU8(`<office:document-content ${namespaces} office:version="1.3"><office:body><office:chart><chart:chart chart:class="chart:stock"><chart:plot-area/></chart:chart></office:chart></office:body></office:document-content>`),
    }),
  };
  if (large) {
    const xml = strFromU8(parts[part]);
    const at = xml.indexOf(">") + 1;
    parts[part] = strToU8(xml.slice(0, at) + "\n".repeat(limit + 1 - parts[part].length) + xml.slice(at));
    expect(parts[part].length).toBe(limit + 1);
  }
  // Store mimetype uncompressed as ODF requires.
  return zipSync({ ...parts, mimetype: [parts.mimetype, { level: 0 }] });
}

describe("ODF original preservation independent review", () => {
  it.each(["ods", "odp"] as const)("keeps %s chart/master original independent for small metadata (control)", async (ext) => {
    const { kind, loss } = feature[ext];
    const converted = readFileSync(`public/templates/nieuw.${kind}`);
    expect(() => controleerPakket(converted, kind)).not.toThrow();
    const bytes = source(ext, false);
    mkdirSync(".local/review-odf", { recursive: true });
    writeFileSync(`.local/review-odf/small.${ext}`, bytes);
    const result = await bereidOpenen(`Source.${ext}`, bytes, { converteer: vi.fn(async () => converted) });
    expect(result).toMatchObject({ alsNieuw: true, exportFormaat: kind });
    expect(result?.rapport?.regels.some((r) => r.id === `native-odf-${loss}`)).toBe(true);
  });

  it.each(["ods", "odp"] as const)("also protects the same %s original when valid metadata exceeds the 4 MiB scan cap", async (ext) => {
    const { kind, loss, part } = feature[ext];
    const bytes = source(ext, true);
    const original = bytes.slice();
    const converted = readFileSync(`public/templates/nieuw.${kind}`);
    expect(() => controleerPakket(converted, kind)).not.toThrow();
    expect(unzipSync(bytes)[part].length).toBe(limit + 1);
    // This is a successful-converter boundary stub, not native Rust execution.
    const converter = vi.fn(async () => converted);
    const result = (await bereidOpenen(`Source.${ext}`, bytes, { converteer: converter }))!;
    expect(converter).toHaveBeenCalledOnce();
    expect(bytes).toEqual(original);
    const state = tabbladReducer(beginToestand, { ...result, type: "openDocument", werkbestand: { token: "original-source", naam: `Source.${ext}` } });
    const tab = state.tabbladen[0];
    if (tab.type !== "document") throw new Error("Document expected");
    expect(() => blokkeerBijVerlies(converted, kind, false)).not.toThrow();
    const observed = { detected: odfBronverlies(bytes, ext), alsNieuw: result.alsNieuw, exportFormaat: result.exportFormaat,
      lossWarning: result.rapport?.regels.some((r) => r.id === `native-odf-${loss}`),
      workFile: tab.werkbestand, plan: opslagplan({ ...tab, heeftKeuze: false }) };
    mkdirSync(".local/review-odf", { recursive: true });
    writeFileSync(`.local/review-odf/large.${ext}`, bytes);
    writeFileSync(`.local/review-odf/${ext}-observed.json`, JSON.stringify({
      observed, compressedSourceBytes: bytes.length, metadataBytes: unzipSync(bytes)[part].length,
      sourceSha256: createHash("sha256").update(bytes).digest("hex"),
      convertedSha256: createHash("sha256").update(converted).digest("hex"),
      converter: "Explicit successful-conversion boundary stub returning qualified repository OOXML template; no actual native conversion",
      exportHardGuard: "No exception from actual blokkeerBijVerlies",
      exportWarning: verliesrapport(converted, kind, uitvoerformaat(kind, ext)!, "native-odf"),
    }, null, 2));
    // The full returned destination and writeback plan is asserted, not just
    // the best-effort detector's return value.
    expect(observed).toEqual({
      detected: [loss], alsNieuw: true, exportFormaat: kind, lossWarning: true,
      workFile: null, plan: { route: "opslaanAls" },
    });
  });
});
