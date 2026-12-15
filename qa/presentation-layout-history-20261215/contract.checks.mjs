import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { execFileSync } from "node:child_process";
import { zipSync, strToU8 } from "fflate";
import {
  validateAllocation,
  packageParts,
  sameParts,
  sameTitleEdit,
  guardedChoose,
  titleStartShortcut,
  presentationFilePayload,
  layoutTarget,
  sameLayoutChange,
  titleText,
  runPresentationLayoutHistory,
} from "./case.mjs";
import { makeFixture, TITLE, FIXTURE_SHA256 } from "./fixture.mjs";

const now = Date.parse("2026-12-15T10:00:00Z"),
  budget = { expiresAt: now + 240000 };
const allocation = {
  executionApproved: true,
  source: "a".repeat(40),
  tree: "b".repeat(40),
  receiptSha256: "c".repeat(64),
  fixtureSha256: FIXTURE_SHA256,
  caseId: "presentation443-one-slide-layout-history",
  stopAtUTC: "2026-12-15T14:00:00Z",
};
const fixture = readFileSync("docs/voorbeelden/Ontwerpvisie.pptx");
test("import is passive and unapproved entry refuses before using browser/output", async () => {
  await assert.rejects(
    runPresentationLayoutHistory({ allocation: { executionApproved: false } }),
    /DISABLED/,
  );
});
test("explicit approved fixed-day root and hosted contract", () => {
  for (const route of ["/", "/office/"])
    validateAllocation(
      allocation,
      budget,
      "http://127.0.0.1:1234" + route,
      now,
    );
});
test("wrong purpose/hash/route/day/absolute deadline or lost reserve refuse", () => {
  for (const a of [
    { ...allocation, caseId: "another" },
    { ...allocation, source: "main" },
    { ...allocation, stopAtUTC: "2026-12-15T14:00:00.001Z" },
  ])
    assert.throws(() =>
      validateAllocation(a, budget, "http://127.0.0.1/", now),
    );
  assert.throws(() =>
    validateAllocation(allocation, budget, "https://example.com/", now),
  );
  assert.throws(() =>
    validateAllocation(allocation, budget, "http://localhost/other/", now),
  );
  assert.throws(() =>
    validateAllocation(
      allocation,
      { expiresAt: now + 301000 },
      "http://localhost/",
      now,
    ),
  );
  assert.throws(() =>
    validateAllocation(
      allocation,
      { expiresAt: now + 1000 },
      "http://localhost/",
      now,
    ),
  );
  assert.throws(() =>
    validateAllocation(allocation, budget, "http://localhost/", now - 86400000),
  );
});
test("real PPTX all-part control and layout target relationship", () => {
  sameParts(fixture, fixture);
  assert(layoutTarget(fixture).target.startsWith("ppt/slideLayouts/"));
});
test("fixed fixture adds an actual title placeholder and preserves every other original part", () => {
  const source = packageParts(fixture),
    prepared = packageParts(makeFixture(fixture));
  for (const k of Object.keys(source))
    if (k !== "ppt/slides/slide1.xml")
      assert.deepEqual(prepared[k], source[k], k);
  assert(
    Buffer.from(prepared["ppt/slides/slide1.xml"])
      .toString()
      .includes('<p:ph type="title" idx="0"/>'),
  );
  assert(
    Buffer.from(prepared["ppt/slides/slide1.xml"]).toString().includes(TITLE),
  );
  assert(
    Buffer.from(prepared["customXml/layout-history.xml"])
      .toString()
      .includes("unknown Ω"),
  );
  assert.throws(() => makeFixture(new Uint8Array([1, 2, 3])));
});
test("the actual fixed ZIP bytes/hash are independent of runner timezone", () => {
  const script =
    "import fs from 'node:fs';import c from 'node:crypto';import {makeFixture} from './qa/presentation-layout-history-20261215/fixture.mjs';const b=makeFixture(fs.readFileSync('docs/voorbeelden/Ontwerpvisie.pptx'));process.stdout.write(c.createHash('sha256').update(b).digest('hex'));";
  for (const TZ of ["UTC", "Europe/Amsterdam", "America/Los_Angeles"]) {
    assert.equal(
      execFileSync(process.execPath, ["--input-type=module", "-e", script], {
        env: { ...process.env, TZ },
        encoding: "utf8",
      }),
      FIXTURE_SHA256,
    );
  }
});
test("the actual title oracle requires the intended ID/type/index and exact saved text", () => {
  const bytes = makeFixture(fixture),
    parts = packageParts(bytes),
    name = "ppt/slides/slide1.xml";
  assert.equal(titleText(bytes), TITLE);
  const xml = Buffer.from(parts[name]).toString();
  for (const bad of [
    xml.replace('id="999"', 'id="998"'),
    xml.replace('<p:ph type="title" idx="0"/>', '<p:ph type="body" idx="0"/>'),
  ])
    assert.throws(() => titleText(zipSync({ ...parts, [name]: strToU8(bad) })));
  assert.notEqual(
    titleText(
      zipSync({
        ...parts,
        [name]: strToU8(xml.replace(TITLE + "</a:t>", "Other</a:t>")),
      }),
    ),
    TITLE,
  );
});
test("independent part oracle rejects content, unknown-part loss and additions", () => {
  const parts = packageParts(fixture),
    name = "ppt/slides/slide1.xml";
  assert.throws(() =>
    sameParts(fixture, zipSync({ ...parts, [name]: strToU8("<changed/>") })),
  );
  const unknown = zipSync({
    ...parts,
    "customXml/layout-history.xml": strToU8("<unknown/>"),
  });
  assert.throws(() => sameParts(unknown, fixture));
  assert.throws(() => sameParts(fixture, unknown));
});
test("only explicitly selected relationship part may differ", () => {
  const parts = packageParts(fixture),
    { rels } = layoutTarget(fixture);
  const updated = zipSync({
    ...parts,
    [rels]: strToU8(
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>',
    ),
  });
  assert.throws(() => sameParts(fixture, updated));
  sameParts(fixture, updated, [rels]);
  assert.throws(() => layoutTarget(updated));
});
test("external or ambiguous layout relations never qualify", () => {
  const parts = packageParts(fixture),
    { rels } = layoutTarget(fixture);
  const relation =
    '<Relationship Id="x" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="https://example.com/foreign.xml" TargetMode="External"/>';
  const pack = (content) =>
    zipSync({
      ...parts,
      [rels]: strToU8(
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          content +
          "</Relationships>",
      ),
    });
  assert.throws(() => layoutTarget(pack(relation)));
  assert.throws(() => layoutTarget(pack(relation + relation)));
});
test("layout mutation oracle rejects lost unknown relationships or changed relationship IDs", () => {
  const bytes = makeFixture(fixture),
    parts = packageParts(bytes),
    before = layoutTarget(bytes);
  const extra =
    '<Relationship Id="unknown-link" Type="urn:oos:link" Target="../../customXml/layout-history.xml"/>';
  const relXml = Buffer.from(parts[before.rels]).toString();
  const closing = relXml.match(/<\/[^>]*Relationships>/)?.[0];
  assert(closing);
  const enriched = relXml.replace(closing, extra + closing);
  const source = zipSync({ ...parts, [before.rels]: strToU8(enriched) });
  const next = "ppt/slideLayouts/slideLayout1.xml";
  const updated = enriched.replace(/slideLayout7\.xml/g, "slideLayout1.xml");
  const after = zipSync({ ...parts, [before.rels]: strToU8(updated) });
  sameLayoutChange(source, after, next);
  const lost = zipSync({
    ...parts,
    [before.rels]: strToU8(updated.replace(extra, "")),
  });
  assert.throws(() => sameLayoutChange(source, lost, next));
  const changedId = zipSync({
    ...parts,
    [before.rels]: strToU8(
      updated.replace('Id="unknown-link"', 'Id="other-link"'),
    ),
  });
  assert.throws(() => sameLayoutChange(source, changedId, next));
});

test('new baseline sourcefloor rejects unknown loss; title edit allows only its text',()=>{
 const prepared=makeFixture(fixture),parts=packageParts(prepared),name='ppt/slides/slide1.xml';
 const lost={...parts};delete lost['customXml/layout-history.xml'];assert.throws(()=>sameParts(prepared,zipSync(lost)));
 const edit=zipSync({...parts,[name]:strToU8(Buffer.from(parts[name]).toString().replace(TITLE+'</a:t>','Q'+TITLE+'</a:t>'))});sameTitleEdit(prepared,edit,'Q'+TITLE);
 const mutated=packageParts(edit);mutated['customXml/layout-history.xml']=strToU8('<different/>');assert.throws(()=>sameTitleEdit(prepared,zipSync(mutated),'Q'+TITLE));
 mutated['customXml/layout-history.xml']=parts['customXml/layout-history.xml'];mutated[name]=strToU8(Buffer.from(mutated[name]).toString().replace('id="999"','id="998"'));assert.throws(()=>sameTitleEdit(prepared,zipSync(mutated),'Q'+TITLE));
});
test('selected Target is the sole relationship XML difference; invalid root/namespace/unknown nodes reject',()=>{
 const source=makeFixture(fixture),parts=packageParts(source),before=layoutTarget(source),xml=Buffer.from(parts[before.rels]).toString(),changed=xml.replace(/slideLayout7\.xml/g,'slideLayout1.xml'),next='ppt/slideLayouts/slideLayout1.xml';
 sameLayoutChange(source,zipSync({...parts,[before.rels]:strToU8(changed)}),next);
 for(const bad of[changed.replaceAll('Relationships','NotRelationships'),changed.replace('http://schemas.openxmlformats.org/package/2006/relationships','urn:wrong'),changed.replace('</Relationships>','<unknown/></Relationships>'),changed.replace('<Relationships ','<Relationships changed="true" ')])assert.throws(()=>sameLayoutChange(source,zipSync({...parts,[before.rels]:strToU8(bad)}),next));
});

test('actual choose emits no key after its click crosses workEnd',async()=>{let clock=0,keys=0;const select={locator(){return{async evaluateAll(){return ['a','b'];}};},async click(){clock=11;},async inputValue(){return 'b';}},page={keyboard:{async press(){keys++;}}},input=async action=>{assert(clock<10);const r=await action();assert(clock<10);return r;};await assert.rejects(guardedChoose(select,'b',page,input));assert.equal(keys,0);});

test("explicit Chromium native textarea document-start follows each platform",()=>{assert.equal(titleStartShortcut("darwin"),"Meta+ArrowUp");for(const p of["win32","linux"])assert.equal(titleStartShortcut(p),"Control+Home");});

test('actual upload seam returns Buffer; fixed fixture bytes/base64 survive exact view and reopen Buffer',()=>{
 const prepared=makeFixture(fixture),payload=presentationFilePayload(prepared,'Layout443.pptx');
 assert(prepared instanceof Uint8Array); assert(!Buffer.isBuffer(prepared));
 assert(Buffer.isBuffer(payload.buffer)); assert.equal(payload.buffer.length,37962);
 assert.deepEqual(payload.buffer,Buffer.from(prepared));
 assert.equal(payload.name,'Layout443.pptx'); assert.equal(payload.mimeType,'application/vnd.openxmlformats-officedocument.presentationml.presentation');
 const encoded=payload.buffer.toString('base64'),decoded=Buffer.from(atob(encoded),'binary'); assert.deepEqual(decoded,Buffer.from(prepared));
 assert.throws(()=>atob(prepared.toString('base64')),/Invalid character/i,'actual old Uint8Array buffer produces invalid base64 transport');
 const offset=new Uint8Array([99,1,2,3,88]).subarray(1,4),view=presentationFilePayload(offset,'view.pptx');assert.deepEqual([...view.buffer],[1,2,3]);offset[0]=77;assert.deepEqual([...view.buffer],[1,2,3],'payload owns its exact byte copy');
 const reopen=presentationFilePayload(payload.buffer,'reopened.pptx');assert(Buffer.isBuffer(reopen.buffer));assert.deepEqual(reopen.buffer,payload.buffer);
});
test('invalid upload payloads refuse before setInputFiles; actual open seam delegates once',()=>{
 for(const value of[null,undefined,[],[1,2],new ArrayBuffer(4),'PK',new Uint8Array()])assert.throws(()=>presentationFilePayload(value,'bad.pptx'));
 assert.throws(()=>presentationFilePayload(new Uint8Array([1]),'bad.docx'));
 const source=readFileSync(new URL('./case.mjs',import.meta.url),'utf8');assert.equal((source.match(/setInputFiles\(presentationFilePayload\(bytes, name\)\)/g)||[]).length,1);assert(!source.includes('buffer: bytes'));
});
