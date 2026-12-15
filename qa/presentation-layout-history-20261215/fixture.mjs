import assert from "node:assert/strict";
import crypto from "node:crypto";
import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";

export const TITLE = "Layout history title";
export const FIXTURE_SHA256 =
  "9c9b2aae6e2a51d6781f772886a3a745a794b6196232ac6846c601e0edd21091";
export const SOURCE_SHA256 =
  "08e6720f7820dae375fe7b39f26bd66698fdc8e0b4edee88ae28e561ccb8fca4";
/** Fixed fictional repository example plus an explicit title placeholder/unknown XML. */
export function makeFixture(source) {
  assert.equal(
    crypto.createHash("sha256").update(source).digest("hex"),
    SOURCE_SHA256,
  );
  const p = unzipSync(source),
    name = "ppt/slides/slide1.xml";
  let xml = strFromU8(p[name]);
  assert(!xml.includes('id="999"'));
  assert.equal(xml.split("</p:spTree>").length, 2);
  const sp = `<p:sp xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:nvSpPr><p:cNvPr id="999" name="Layout history title"/><p:cNvSpPr/><p:nvPr><p:ph type="title" idx="0"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="700000" y="800000"/><a:ext cx="4000000" cy="1000000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>${TITLE}</a:t></a:r></a:p></p:txBody></p:sp>`;
  p[name] = strToU8(xml.replace("</p:spTree>", sp + "</p:spTree>"));
  p["customXml/layout-history.xml"] = strToU8(
    '<preserve xmlns="urn:oos:history">unknown Ω</preserve>',
  );
  return zipSync(p, { mtime: new Date(2000, 0, 1, 0, 0, 0) });
}
