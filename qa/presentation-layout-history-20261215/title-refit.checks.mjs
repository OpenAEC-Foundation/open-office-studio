/** Pure actual-package controls; never initializes browser, SDK, WASM or a host. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import { zipSync, strToU8 } from "fflate";
import { sameTitleEdit, packageParts, sameParts, sameLayoutChange } from "./case.mjs";
import { makeFixture, TITLE, FIXTURE_SHA256 } from "./fixture.mjs";
const A = "http://schemas.openxmlformats.org/drawingml/2006/main", P = "http://schemas.openxmlformats.org/presentationml/2006/main", slide = "ppt/slides/slide1.xml";
const sha = b => createHash("sha256").update(b).digest("hex");
const evidence = JSON.parse(readFileSync(new URL("./refit-evidence.json", import.meta.url)));
const source = JSON.parse(readFileSync(new URL("./refit-source.json", import.meta.url)));
const baseline = Buffer.from(evidence.payloads.baseline.base64, "base64"), edited = Buffer.from(evidence.payloads.edited.base64, "base64");
const prepared = makeFixture(readFileSync(new URL("../../docs/voorbeelden/Ontwerpvisie.pptx", import.meta.url)));
const mutate = (operation, from = edited) => {
  const parts = packageParts(from), doc = new DOMParser().parseFromString(Buffer.from(parts[slide]).toString(), "application/xml");
  const title = [...doc.getElementsByTagNameNS(P, "sp")].find(s => s.getElementsByTagNameNS(P, "cNvPr")[0]?.getAttribute("id") === "999");
  const body = title.getElementsByTagNameNS(A, "bodyPr")[0];
  operation({ doc, title, body, parts });
  parts[slide] = strToU8(new XMLSerializer().serializeToString(doc));
  return zipSync(parts);
};
test("three actual R3 platform package pairs qualify only the preceding source-bound title refit", () => {
  assert.equal(sha(prepared), FIXTURE_SHA256);
  assert.equal(evidence.status, "RETAINED_ACTUAL_R3_FAILURES_NOT_RECLASSIFIED");
  assert.equal(evidence.platforms.length, 3);
  for (const platform of evidence.platforms) {
    assert.equal(platform.outputs.baseline.sha256, sha(baseline)); assert.equal(platform.outputs.edited.sha256, sha(edited));
    for (const key of ["baseline", "edited"]) { const b = key === "baseline" ? baseline : edited; assert.equal(b.length, evidence.payloads[key].bytes); assert.equal(sha(b), evidence.payloads[key].sha256); }
    const result = sameTitleEdit(baseline, edited, "Q" + TITLE, prepared);
    assert.deepEqual([result.refit.fontScale, result.refit.lnSpcReduction], [85000, 20000]);
    assert.equal(result.master, "ppt/slideMasters/slideMaster1.xml"); assert.equal(result.shapeId, "999");
    assert.equal(Object.keys(packageParts(baseline)).length, 48); sameParts(baseline, edited, [slide]);
  }
});
test("all exact source candidate pairs preserve a strict materialization boundary", () => {
  assert.equal(source.sourceQualificationReceiptSHA256,"bae5ead5241372f7ba0958213d19e2b6325e2001f6b6b2dda3d98ff640b72afd");
  assert.equal(source.upstream,"4e982c3aea0065578604c3fe7727938533888f66");
  const pairs = source.fitSteps; assert.equal(pairs.length,13);
  for (const [scale, reduction] of pairs) {
    const next = mutate(({ body }) => { const n=body.getElementsByTagNameNS(A,"normAutofit")[0];n.setAttribute("fontScale",String(scale));n.setAttribute("lnSpcReduction",String(reduction)); });
    if (scale === 100000 && reduction === 0) assert.throws(() => sameTitleEdit(baseline,next,"Q"+TITLE,prepared), /Inherited-default/);
    else assert.deepEqual(Object.values(sameTitleEdit(baseline,next,"Q"+TITLE,prepared).refit).slice(0,2),[scale,reduction]);
  }
  const noRefit = mutate(({body})=>body.removeChild(body.getElementsByTagNameNS(A,"normAutofit")[0]));
  assert.equal(sameTitleEdit(baseline,noRefit,"Q"+TITLE,prepared).refit,null);
});
test("wrong source, baseline, title or edit cannot authorize a refit", () => {
  assert.throws(()=>sameTitleEdit(baseline,edited,"Q"+TITLE));
  assert.throws(()=>sameTitleEdit(baseline,edited,"Other",prepared));
  assert.throws(()=>sameTitleEdit(edited,edited,"Q"+TITLE,prepared));
  const parts=packageParts(prepared);
  for (const name of ["ppt/slideLayouts/slideLayout7.xml","ppt/slideMasters/slideMaster1.xml","ppt/slideLayouts/_rels/slideLayout7.xml.rels"]) {
    const changed={...parts,[name]:strToU8("<unknown/>")};assert.throws(()=>sameTitleEdit(zipSync(changed),edited,"Q"+TITLE,prepared));
    assert.throws(()=>sameTitleEdit(baseline,edited,"Q"+TITLE,zipSync(changed)));
  }
  for(const operation of [
    ({title})=>title.getElementsByTagNameNS(P,"cNvPr")[0].setAttribute("id","998"),
    ({title})=>title.getElementsByTagNameNS(P,"ph")[0].setAttribute("type","body"),
    ({title})=>title.getElementsByTagNameNS(P,"ph")[0].setAttribute("idx","1"),
    ({title})=>title.getElementsByTagNameNS(A,"t")[0].textContent="QQ"+TITLE,
  ]) assert.throws(()=>sameTitleEdit(baseline,mutate(operation),"Q"+TITLE,prepared));
});
test("unknown autofit values, attributes, children, duplicates and other modes fail", () => {
  for(const operation of [
    ({body})=>body.getElementsByTagNameNS(A,"normAutofit")[0].setAttribute("fontScale","84999"),
    ({body})=>body.getElementsByTagNameNS(A,"normAutofit")[0].setAttribute("lnSpcReduction","19999"),
    ({body})=>body.getElementsByTagNameNS(A,"normAutofit")[0].setAttribute("fontScale","085000"),
    ({body})=>body.getElementsByTagNameNS(A,"normAutofit")[0].removeAttribute("fontScale"),
    ({body})=>body.getElementsByTagNameNS(A,"normAutofit")[0].setAttribute("unknown","preserve"),
    ({body,doc})=>body.getElementsByTagNameNS(A,"normAutofit")[0].appendChild(doc.createComment("unknown")),
    ({body})=>body.appendChild(body.getElementsByTagNameNS(A,"normAutofit")[0].cloneNode(true)),
    ({body,doc})=>body.appendChild(doc.createElementNS(A,"a:noAutofit")),
    ({body,doc})=>body.appendChild(doc.createElementNS(A,"a:spAutoFit")),
    ({body,doc})=>{const n=body.getElementsByTagNameNS(A,"normAutofit")[0];body.removeChild(n);const other=doc.createElementNS("urn:foreign","x:normAutofit");other.setAttribute("fontScale","85000");other.setAttribute("lnSpcReduction","20000");body.appendChild(other);},
  ]) assert.throws(()=>sameTitleEdit(baseline,mutate(operation),"Q"+TITLE,prepared));
});
test("authored geometry, style, unknown XML, other shapes and all other parts stay strict", () => {
  for(const operation of [
    ({title})=>title.getElementsByTagNameNS(A,"off")[0].setAttribute("x","700001"),
    ({title})=>title.getElementsByTagNameNS(A,"ext")[0].setAttribute("cy","1000001"),
    ({title,doc})=>title.getElementsByTagNameNS(A,"r")[0].insertBefore(doc.createElementNS(A,"a:rPr"),title.getElementsByTagNameNS(A,"t")[0]),
    ({title,doc})=>title.appendChild(doc.createElementNS("urn:unknown","u:changed")),
    ({body})=>body.setAttribute("unknown","changed"),
    ({doc})=>doc.documentElement.appendChild(doc.createComment("unknown-comment")),
    ({doc})=>doc.documentElement.appendChild(doc.createProcessingInstruction("unknown","data")),
    ({doc})=>[...doc.getElementsByTagNameNS(P,"sp")][0].setAttribute("unknown","changed"),
  ]) assert.throws(()=>sameTitleEdit(baseline,mutate(operation),"Q"+TITLE,prepared));
  for(const name of Object.keys(packageParts(edited)).filter(n=>n!==slide)) {
    const parts=packageParts(edited);parts[name]=strToU8("changed");assert.throws(()=>sameTitleEdit(baseline,zipSync(parts),"Q"+TITLE,prepared));
  }
});
test("declaration values and later layout checkpoints do not borrow the title exception", () => {
  const parts=packageParts(edited);
  for(const replacement of ["standalone=\"no\"","standalone=\"YES\""]) {
    const changed={...parts,[slide]:strToU8(Buffer.from(parts[slide]).toString().replace('standalone="yes"',replacement))};assert.throws(()=>sameTitleEdit(baseline,zipSync(changed),"Q"+TITLE,prepared));
  }
  const changed=mutate(({body})=>body.getElementsByTagNameNS(A,"normAutofit")[0].setAttribute("fontScale","77500"));
  assert.throws(()=>sameParts(edited,changed));assert.throws(()=>sameLayoutChange(edited,changed,"ppt/slideLayouts/slideLayout1.xml"));
});
