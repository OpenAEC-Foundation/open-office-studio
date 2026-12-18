// Offline qualification of source/fixture gaps; never a browser consumer.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const folder = new URL("./", import.meta.url);
const preparation = JSON.parse(
  await readFile(new URL("preparation.json", folder)),
);
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
assert.equal(preparation.consumerImplemented, true);
assert.equal(preparation.executionEnabled, false);
for (const row of preparation.sourceFiles) {
  const text = (await readFile(row.path, "utf8")).replaceAll("\r\n", "\n");
  assert.equal(sha(Buffer.from(text)), row.sha256, row.path);
}
const navigator = await readFile("src/tekst/navigator/Navigator.tsx", "utf8");
assert.ok(navigator.includes("aria-selected={gekozen === k.paraId}"));
assert.ok(navigator.includes('huidig === k.paraId ? " is-huidig"'));
assert.ok(
  navigator.includes(
    "ref.getPositionAtPoint(r.left + r.width / 2, r.top + 80)",
  ),
);

const wasm = await readFile("vendor/tekstengine/docx_edit_bg.wasm");
assert.equal(sha(wasm), preparation.editWasmSha256);
const { preloadEditWasm } = await import(
  pathToFileURL(
    `${process.cwd()}/node_modules/@betteroffice/docx/dist/wasm-edit.mjs`,
  ).href
);
await preloadEditWasm(await WebAssembly.compile(wasm));
const { createYrsSession } = await import("@betteroffice/docx/yrs");
const fixtures = [];
for (const row of preparation.existingFixtures) {
  const bytes = await readFile(row.path);
  assert.equal(sha(bytes), row.sha256);
  const session = await createYrsSession();
  try {
    session.openDocx(bytes, true);
    const version = session.version();
    const paragraphs = session.paragraphSpans("body").length;
    const headings = session.headings("body").length;
    assert.equal(paragraphs, row.paragraphs);
    assert.equal(
      headings,
      0,
      "Existing performance fixture is not a real Navigator-heading fixture",
    );
    assert.equal(session.version(), version);
    fixtures.push({
      path: row.path,
      sha256: row.sha256,
      paragraphs,
      actualNativeHeadings: headings,
    });
  } finally {
    session.destroy();
  }
}
const realFixture = preparation.qualifiedFixture;
const bytes = await readFile(realFixture.path);
assert.equal(sha(bytes), realFixture.sha256);
const session = await createYrsSession();
try {
  session.openDocx(bytes, true);
  const paragraphs = session.paragraphs("body");
  const byId = new Map(paragraphs.map((p) => [p.paraId, p]));
  const actual = session
    .headings("body")
    .map((h) => ({
      text: byId.get(h.paraId)?.text,
      level: h.heading.outlineLevel,
    }));
  const expected = JSON.parse(
    await readFile(new URL("ui-fixture.json", folder)),
  );
  assert.deepEqual(
    actual,
    expected.headings.map((text) => ({ text, level: 0 })),
  );
  assert.deepEqual(
    paragraphs.map((p) => p.text),
    expected.paragraphs,
  );
  fixtures.push({
    path: realFixture.path,
    sha256: realFixture.sha256,
    paragraphs: paragraphs.length,
    actualNativeHeadings: actual.length,
  });
} finally {
  session.destroy();
}
const result = {
  kind: "OFFLINE_NAVIGATOR447_PREPARATION_CHECK",
  status: "REAL_HEADING_FIXTURE_QUALIFIED_CONSUMER_DISABLED",
  sourceFilesVerified: preparation.sourceFiles.length,
  fixtures,
  browserStarted: false,
  UIOrNativeAcceptance: false,
  sourceOrProductChanged: false,
};
await mkdir(".local/navigator447-20261215", { recursive: true });
await writeFile(
  ".local/navigator447-20261215/check-result.json",
  JSON.stringify(result, null, 2) + "\n",
);
console.log(JSON.stringify(result));
