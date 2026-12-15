import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";
import { bereidOpenen } from "../import/openen";
import { createYrsSession, saveYrsDocx } from "@betteroffice/docx/yrs";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

// The standard kernel test setup preloads the actual vendored edit/layout WASM.
// Run hostile import separately in a bounded child; a JS-only DOCX parse is not
// evidence that the editing WASM remains usable after the input.
const main = "word/document.xml";
function fixture(depth: number) {
  const parts = unzipSync(readFileSync("public/templates/nieuw.docx"));
  const starts = Array.from({ length: depth }, (_, i) =>
    `<w:sdt><w:sdtPr><w:id w:val="${i + 1}"/></w:sdtPr><w:sdtContent>`,
  ).join("");
  parts[main] = strToU8(strFromU8(parts[main]).replace(
    /<w:body>[\s\S]*?<\/w:body>/,
    `<w:body>${starts}<w:p><w:r><w:t>Nesting control</w:t></w:r></w:p>${"</w:sdtContent></w:sdt>".repeat(depth)}<w:sectPr/></w:body>`,
  ));
  return zipSync(parts);
}
const xml = (bytes: Uint8Array) => strFromU8(unzipSync(bytes)[main]);

it.each(["docx", "dotx", "docm"])("gives an actionable refusal for depth 40 before the %s engine route", async extension => {
  let converted = false;
  const input = fixture(40);
  const original = Uint8Array.from(input);
  await expect(bereidOpenen(`Nested.${extension}`, input, {
    converteer: async () => { converted = true; throw Error("Unexpected conversion"); },
  })).rejects.toThrow(/Maak in het bronprogramma een kopie/);
  expect(converted).toBe(false);
  expect(input).toEqual(original);
});

it.each([0, 26, 27])("preserves text and distinct controls through actual WASM at depth %i", async depth => {
  const session = await createYrsSession();
  try {
    session.openDocx(fixture(depth), true);
    expect(session.storyIds().flatMap(story => session.paragraphs(story).map(p => p.text)).join("\n")).toContain("Nesting control");
    const saved = (await saveYrsDocx(session)).bytes;
    expect([...xml(saved).matchAll(/<w:id w:val="(\d+)"/g)].map(m => Number(m[1])))
      .toEqual(Array.from({ length: depth }, (_, i) => i + 1));
    expect(xml(saved)).toContain("Nesting control");
    const reopened = await createYrsSession();
    try {
      reopened.openDocx(saved, true);
      expect(reopened.storyIds().flatMap(story => reopened.paragraphs(story).map(p => p.text)).join("\n")).toContain("Nesting control");
      const again = xml((await saveYrsDocx(reopened)).bytes);
      expect([...again.matchAll(/<w:id w:val="(\d+)"/g)].map(m => Number(m[1])))
        .toEqual(Array.from({ length: depth }, (_, i) => i + 1));
    } finally { reopened.destroy(); }
  } finally { session.destroy(); }
});

it("refuses raw depth 40 without a WASM trap and keeps the same module usable for a new editable/save/reopen session", async () => {
  // A regression must not poison this test worker or another engine test.
  const output = execFileSync(process.execPath, ["scripts/qa-400-core.mjs"], {
    timeout: 20_000, maxBuffer: 1024 * 1024, windowsHide: true,
  }).toString();
  const result = JSON.parse(output.trim().split(/\r?\n/).at(-1)!);
  expect(result).toMatchObject({ passed: true, depth: 40, wasmTrap: false,
    newSessionSameModuleEditSaveReopen: true, UI: false });
  expect(result.controlledRefusal).toMatch(/nestingDepth/);
}, 25_000);
