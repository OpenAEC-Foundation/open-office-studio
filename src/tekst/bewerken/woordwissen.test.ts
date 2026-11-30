import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { vorigWoordBegin, isWoordWissen } from "./woordwissen";
import { herstelWoordWissen } from "../../../scripts/tekst-woordwissen";

describe("woordwissen", () => {
  const native = JSON.parse(readFileSync("docs/tests/ctrl-backspace-20261130/native-boundaries.json", "utf8"));
  for (const r of native.records) it(`matches observed native deletion: ${JSON.stringify(r.before.text)}`, () => {
    expect(r.before.text.slice(0, vorigWoordBegin(r.before.text, r.before.start))).toBe(r.after);
  });
  it("uses the caret, not the end of the paragraph", () => {
    expect(vorigWoordBegin("Een mooi woord", 7)).toBe(4);
    expect(vorigWoordBegin("Een mooi woord", 0)).toBe(0);
  });
  it("recognizes the platform word modifier without AltGr or Command", () => {
    const ctrl = {ctrlKey:true,altKey:false,metaKey:false};
    const alt = {ctrlKey:false,altKey:true,metaKey:false};
    expect(isWoordWissen(ctrl,"Win32")).toBe(true);
    expect(isWoordWissen(ctrl,"Linux x86_64")).toBe(true);
    expect(isWoordWissen(alt,"MacIntel")).toBe(true);
    expect(isWoordWissen(ctrl,"MacIntel")).toBe(false);
    expect(isWoordWissen({...ctrl,altKey:true},"Win32")).toBe(false);
    expect(isWoordWissen({...alt,metaKey:true},"MacIntel")).toBe(false);
  });
  it("fails closed against a changed or already transformed engine", () => {
    const bron = readFileSync("node_modules/@betteroffice/docx-react/dist/index.mjs", "utf8");
    expect(() => herstelWoordWissen(bron)).not.toThrow();
    expect(() => herstelWoordWissen(bron.replace('let z={direction:h,count:1};','let z={direction:h,count:2};'))).toThrow();
    expect(() => herstelWoordWissen(herstelWoordWissen(bron))).toThrow();
  });
  it("keeps word/character batches separate and preserves the modifier in held replay", async () => {
    // Execute the actual transformed SDK callback, not a reimplementation of its queue.
    const bron = herstelWoordWissen(readFileSync("node_modules/@betteroffice/docx-react/dist/index.mjs", "utf8"));
    const begin = bron.indexOf("ve=useCallback(") + 3;
    const eind = bron.indexOf(",ye=useCallback", begin);
    expect(begin).toBeGreaterThan(3);
    expect(eind).toBeGreaterThan(begin);
    const queue: Array<() => Promise<void>> = [];
    const applied: unknown[][] = [];
    const held: unknown[] = [];
    let hold = false;
    const callback = new Function("useCallback", "Ee", "Ue", "Nt", "G", "W", "ct", "Se",
      `return ${bron.slice(begin, eind)};`)(
      (fn: unknown) => fn,
      (entry: unknown) => { if (hold) held.push(entry); return hold; },
      {current:{reset(){}}}, () => {}, {current:null},
      (fn: () => Promise<void>) => queue.push(fn), {current:null},
      async (...args: unknown[]) => { applied.push(args); },
    );
    callback("backward", true);
    callback("backward", true);
    callback("backward", false);
    callback("backward", true);
    for (const run of queue) await run();
    expect(applied).toEqual([["backward",2,true],["backward",1,false],["backward",1,true]]);
    hold = true;
    callback("backward", true);
    expect(held).toEqual([{kind:"delete",direction:"backward",byWord:true}]);
    const replay = bron.match(/h\.kind==="delete"\?([^:]+):h\.kind==="delete-selection"/)![1];
    expect(replay).toBeTruthy();
    const replayed: unknown[][] = [];
    new Function("h", "H", `return ${replay};`)(held[0], {deleteDirection(...args:unknown[]){replayed.push(args);}});
    expect(replayed).toEqual([["backward",true]]);
  });
});
