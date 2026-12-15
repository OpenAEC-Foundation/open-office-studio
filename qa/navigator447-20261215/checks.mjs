// Pure request/OOXML/source checks only. No enabled browser call is made.
import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";
import { runNavigator447, validateRequest } from "./consumer.mjs";
import { readDocx } from "./oracle.mjs";

let checks = 0;
const spec = JSON.parse(
  await readFile(new URL("ui-fixture.json", import.meta.url)),
);
const bytes = await readFile(
  new URL("fixtures/three-headings.docx", import.meta.url),
);
const expected = {
  paragraphs: spec.paragraphs,
  headings: spec.headingIndices.map((index, i) => ({
    index,
    text: spec.headings[i],
    level: 0,
  })),
};
assert.deepEqual(readDocx(bytes), expected);
checks++;
const forbiddenBrowser = new Proxy(
  {},
  {
    get() {
      throw new Error("Browser must not be touched");
    },
  },
);
assert.deepEqual(await runNavigator447({ browser: forbiddenBrowser }), {
  status: "DISABLED",
  browserStarted: false,
});
checks++;
assert.deepEqual(
  await runNavigator447({
    browser: forbiddenBrowser,
    allocation: { runNavigator447: false },
  }),
  { status: "DISABLED", browserStarted: false },
);
checks++;
const now = Date.parse("2026-12-15T08:00:00Z");
const valid = {
  url: "http://127.0.0.1:1420/",
  fixture: { path: "own.docx", sha256: spec.sha256 },
  output: ".local/own-proof",
  budget: { workUntil: now + 60_000, cleanupUntil: now + 90_000 },
  allocation: {
    runNavigator447: true,
    build: {
      source: "a".repeat(40),
      tree: "b".repeat(40),
      cwd: process.cwd(),
      outDir: "dist",
      receiptPath: "receipt.json",
    },
  },
};
for (const route of ["/", "/office/"]) {
  assert.equal(
    validateRequest({ ...valid, url: "http://127.0.0.1:1420" + route }, now)
      .pathname,
    route,
  );
  checks++;
}
const refuse = (mutate) => {
  const request = structuredClone(valid);
  mutate(request);
  assert.throws(() => validateRequest(request, now));
  checks++;
};
refuse((r) => {
  r.allocation.runNavigator447 = false;
});
refuse((r) => {
  r.url = "https://example.com/";
});
refuse((r) => {
  r.url = "http://127.0.0.1:1420/other/";
});
refuse((r) => {
  r.url += "?override=1";
});
refuse((r) => {
  r.fixture.sha256 = "f".repeat(64);
});
refuse((r) => {
  r.budget.workUntil = now;
});
refuse((r) => {
  r.budget.workUntil = NaN;
});
refuse((r) => {
  r.budget.cleanupUntil = now;
});
refuse((r) => {
  r.budget.cleanupUntil = Date.parse("2026-12-15T14:00:00.001Z");
});
refuse((r) => {
  r.allocation.build.source = "unpinned";
});
refuse((r) => {
  delete r.allocation.build.receiptPath;
});
refuse((r) => {
  r.output = "dist/proof";
});
refuse((r) => {
  r.output = ".";
});
assert.throws(() => readDocx(Buffer.from("not a docx")));
checks++;
const changed = unzipSync(bytes);
changed["word/document.xml"] = strToU8(
  strFromU8(changed["word/document.xml"]).replace(
    "NAV447 BRAVO",
    "WRONG HEADING",
  ),
);
assert.notDeepEqual(readDocx(zipSync(changed)), expected);
checks++;
changed["word/document.xml"] = strToU8(
  strFromU8(changed["word/document.xml"])
    .replace("WRONG HEADING", "NAV447 BRAVO")
    .replace("<w:t>NAV447 ALPHA</w:t>", "<w:t>NAV447 ALPHA</w:t><w:tab/>"),
);
assert.notDeepEqual(readDocx(zipSync(changed)), expected);
checks++;
const consumer = await readFile(
  new URL("consumer.mjs", import.meta.url),
  "utf8",
);
assert.ok(consumer.includes(".nav-rij.is-huidig > .nav-label"));
assert.ok(
  !/\.focus\(|__app|__writer|\.launch\(|createServer|\.getEditorRef\(|\.getYrsSession\(|\.setSelection\(|\.insertText\(/.test(
    consumer,
  ),
);
checks++;
const result = { status: "PASS_PURE_REQUEST_XML_AND_SOURCE_CHECKS", checks, enabledBrowserRuns: 0 };
await mkdir(".local/navigator447-20261215", { recursive: true });
await writeFile(".local/navigator447-20261215/pure-result.json", JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(result));
