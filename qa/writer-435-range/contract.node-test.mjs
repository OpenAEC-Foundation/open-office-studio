import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {execFileSync} from "node:child_process";
import { observeExistingPasteReads } from "./observe.mjs";
import { assertControl, readDocument } from "./case.mjs";

test("observer changes only three logging statements, using already-read values", () => {
  const source = execFileSync("git",["show","6b3affdc39376ae0d99e43db52381f40e791bf4e:src/tekst/bewerken/TekstBewerken.tsx"],{encoding:"utf8"});
  const observed = observeExistingPasteReads(source);
  const statements = /\n\(globalThis as any\)\.__writer435Stage\?\.\([^\n]+\);/g;
  assert.equal([...observed.matchAll(statements)].length, 3);
  assert.equal(observed.replace(statements, ""), source);
  assert.equal((observed.match(/await ref\.flushPendingInput\(\)/g) ?? []).length,
    (source.match(/await ref\.flushPendingInput\(\)/g) ?? []).length);
});

test("observer refuses missing or repeated markers", () => {
  const source = execFileSync("git",["show","6b3affdc39376ae0d99e43db52381f40e791bf4e:src/tekst/bewerken/TekstBewerken.tsx"],{encoding:"utf8"});
  assert.throws(() => observeExistingPasteReads(source.replace("const begin = huidigBereik(ref);", "")));
  assert.throws(() => observeExistingPasteReads(source + source));
});

test("production oracle rejects shifted formatting even when all text is present", () => {
  const text = "CONTROL: BOLD ITALIC tail";
  const chars = Array.from(text, (_, i) => ({ bold: i >= 9 && i < 13, italic: i >= 14 && i < 20 }));
  assertControl([{ text, chars }]);
  chars[0] = { bold: true, italic: false };
  assert.throws(() => assertControl([{ text, chars }]));
  assert.throws(() => assertControl([{ text, chars: chars.map(() => ({ bold: false, italic: false })) }]));
});

test("original blank fixture is qualified independently", () => {
  const p = readDocument(readFileSync("public/templates/nieuw.docx"));
  assert.deepEqual(p, [{ text: "", chars: [] }]);
});

test("immediate input pair has no intervening application/read/save action", () => {
  const source = readFileSync("qa/writer-435-range/case.mjs", "utf8");
  assert.match(source, /await page\.keyboard\.type\('CONTROL: '\);\s*await page\.keyboard\.press\(`\$\{accelerator\}\+v`\);/);
  assert(source.indexOf("const control=await save('immediate')") < source.indexOf("assertControl(report.projection)"));
});
