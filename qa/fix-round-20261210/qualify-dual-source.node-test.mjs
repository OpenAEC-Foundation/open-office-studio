import { test } from "node:test";
import assert from "node:assert/strict";
import { qualifyTrees } from "./qualify-dual-source.mjs";
const original = new Map([["src/OfficeStudio.tsx", "100644 blob a"], ["vendor/edit.wasm", "100644 blob b"], ["package.json", "100644 blob c"], ["scripts/writer-proefbuild.mjs", "100644 blob d"], ["qa/dialog-keyboard-20261210/entry.mjs", "100644 blob e"], [".github/workflows/office-tab-focus.yml", "100644 blob f"]]);
test("only a separate reviewed QA change leaves every application blob unchanged", () => {
  const next = new Map(original); next.set("qa/dialog-keyboard-20261210/entry.mjs", "100644 blob g"); next.set("qa/fix-round-20261210/new.mjs", "100644 blob h");
  assert.equal(qualifyTrees(original, next).productChanged, false);
});
for (const file of original.keys()) if (!file.startsWith("qa/") && !file.startsWith(".github/")) test(`refuses changed/deleted/mode-drift app input ${file}`, () => {
  const changed = new Map(original); changed.set(file, "100755 blob changed"); assert.throws(() => qualifyTrees(original, changed));
  const deleted = new Map(original); deleted.delete(file); assert.throws(() => qualifyTrees(original, deleted));
});
for (const file of ["src/new.ts", "public/input.docx", "qa/unreviewed-family/new.mjs", ".github/workflows/release.yml"])
  test(`refuses new path outside the bounded QA delta ${file}`, () => { const changed = new Map(original); changed.set(file, "100644 blob x"); assert.throws(() => qualifyTrees(original, changed)); });
