import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { vorigWoordBegin, isWoordWissen } from "./woordwissen";
import { herstelWoordWissen } from "../../../scripts/tekst-woordwissen";

const nativeWebKitUa = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15";
function context(platform = "Linux x86_64", userAgent = nativeWebKitUa, tauri = true) {
  vi.stubGlobal("window", tauri ? { __TAURI_INTERNALS__: {} } : {});
  vi.stubGlobal("navigator", { platform, userAgent });
}
afterEach(() => vi.unstubAllGlobals());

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

describe("native Linux WebKit word boundaries (#398)", () => {
  const sealed = JSON.parse(readFileSync("docs/tests/issue398-linux-boundaries-20261130/references.sealed.json", "utf8"));
  for (const r of sealed.references) it(`matches sealed WebKitGTK field vector ${r.name}`, () => {
    context();
    const {value:text,start,end} = r.before;
    const begin = start === end ? vorigWoordBegin(text,start) : start;
    expect(text.slice(0,begin) + text.slice(end)).toBe(r.after.value);
  });
  it.each([
    ["Linux Chromium browser", "Linux x86_64", "Mozilla/5.0 AppleWebKit/537.36 Chrome/151.0.0.0 Safari/537.36", false],
    ["Linux Chromium even with bridge marker", "Linux x86_64", "AppleWebKit/537.36 Chromium/151.0.0.0", true],
    ["Linux Edge even with bridge marker", "Linux x86_64", "AppleWebKit/537.36 Edg/151.0.0.0", true],
    ["Linux Firefox even with bridge marker", "Linux x86_64", "AppleWebKit/605.1.15 Firefox/145.0", true],
    ["Linux ordinary WebKit browser", "Linux x86_64", nativeWebKitUa, false],
    ["Linux unknown native backend", "Linux x86_64", "Unknown webview", true],
    ["Windows WebView2", "Win32", "AppleWebKit/537.36 Chrome/151.0.0.0 Edg/151.0.0.0", true],
    ["macOS native WebKit", "MacIntel", "AppleWebKit/605.1.15 Version/18.6 Safari/605.1.15", true],
  ])("preserves default boundary in %s", (_name, platform, userAgent, tauri) => {
    context(platform,userAgent,tauri);
    expect(vorigWoordBegin("woord!!!",8)).toBe(5);
    expect(vorigWoordBegin("Hoi 👩‍👩‍👧‍👦",15)).toBe(4);
  });
  it("does not enable the native policy without a window", () => {
    vi.stubGlobal("window",undefined);vi.stubGlobal("navigator",{platform:"Linux x86_64",userAgent:nativeWebKitUa});
    expect(vorigWoordBegin("woord!!!",8)).toBe(5);
  });
  it("keeps an unknown or worker context safe when navigator is absent", () => {
    vi.stubGlobal("window",{__TAURI_INTERNALS__:{}});vi.stubGlobal("navigator",undefined);
    expect(vorigWoordBegin("woord!!!",8)).toBe(5);
  });
  it("retains original Windows field vectors even with a native bridge", () => {
    context("Win32","AppleWebKit/537.36 Chrome/151.0.0.0 Safari/537.36");
    const windows = JSON.parse(readFileSync("docs/tests/ctrl-backspace-20261130/native-boundaries.json","utf8"));
    for (const r of windows.records) expect(r.before.text.slice(0,vorigWoordBegin(r.before.text,r.before.start))).toBe(r.after);
  });
  it("uses upstream alphanumeric UTF-16 starts for source-derived underscore/supplementary/decimal cases", () => {
    context();
    expect(vorigWoordBegin("Hoi _woord!!!",13)).toBe(0);
    expect(vorigWoordBegin("Hoi 𝔘nicode!!!",16)).toBe(0);
    expect(vorigWoordBegin("Hoi １２!!!",9)).toBe(4);
  });
  it("returns complete grapheme/UTF-16 boundaries at end, middle and story start", () => {
    context();
    const text="Hoi 👩‍👩‍👧‍👦";
    expect(text.length).toBe(15);expect(vorigWoordBegin(text,15)).toBe(0);
    expect(vorigWoordBegin("Een café́ woord",9)).toBe(4);
    expect(vorigWoordBegin("Een mooi woord",12)).toBe(9);
    expect(vorigWoordBegin("Een mooi woord",0)).toBe(0);
  });
});

/** Real transformed callback, with explicit in-memory session/range adapters.
 * This is not a Yrs/native/Undo/save acceptance test. */
function sdkDelete(text:string, anchor=text.length, head=anchor, tableTarget:unknown=null) {
  const source=herstelWoordWissen(readFileSync("node_modules/@betteroffice/docx-react/dist/index.mjs","utf8"));
  const start=source.indexOf("Se=useCallback("),end=source.indexOf(",ve=useCallback",start);
  const zStart=source.lastIndexOf("Z=useCallback(",start),zEnd=source.indexOf(",U=useCallback",zStart);
  const state={text,anchor,head};const ranges: Array<{start:{offset:number};end:{offset:number}}> = [];
  const setSelection=vi.fn((p:{offset:number})=>{state.anchor=state.head=p.offset;});
  const session={paragraphSpans:()=>[],storySegmentUnits:()=>[],paragraphs:()=>[{paraId:"p",text:state.text}],deleteRange:(range:typeof ranges[number])=>{ranges.push(range);state.text=state.text.slice(0,range.start.offset)+state.text.slice(range.end.offset);return {range:{story:"body",start:{paraId:"p",offset:range.start.offset}}};},setSelection,mergeParagraphs:vi.fn()};
  const ke=()=>({anchor:{story:"body",paraId:"p",offset:state.anchor},head:{story:"body",paraId:"p",offset:state.head}});
  const g=()=>({paragraphs:[{paraId:"p",length:state.text.length}]});
  const normalize=()=>({story:"body",start:{paraId:"p",offset:Math.min(state.anchor,state.head)},end:{paraId:"p",offset:Math.max(state.anchor,state.head)}});
  const selected=new Function("useCallback","u","ke","g","ea","vt",`return ${source.slice(zStart+2,zEnd)};`)((fn:unknown)=>fn,session,ke,g,normalize,()=>({}));
  const boundaries=vi.fn(vorigWoordBegin),alternate=vi.fn(async()=>false),refresh=vi.fn();
  const callback=new Function("useCallback","A","Z","ke","yt","dn","g","$","f","n","i","u","vt","G","Wl","tableBoundaryDeleteTarget","jp","qp","oosVorigWoord",`return ${source.slice(start+3,end)};`)(
    (fn:unknown)=>fn,alternate,selected,ke,refresh,()=>{},g,()=>true,false,false,undefined,session,()=>({}),{current:null},()=>true,()=>tableTarget,(_t:string,n:number)=>n-1,(_t:string,n:number)=>n+1,boundaries,
  );
  return {callback,state,ranges,boundaries,alternate,setSelection};
}

describe("unchanged SDK selection/table/ordinary route with Linux boundary helper", () => {
  it("deletes an existing selection once before any word boundary lookup",async()=>{
    context();const s=sdkDelete("Een mooi woord",12,14);await s.callback("backward",1,true);
    expect(s.state.text).toBe("Een mooi woo");expect(s.ranges).toHaveLength(1);expect(s.boundaries).not.toHaveBeenCalled();
  });
  it("keeps start-of-story and the original table-boundary early return",async()=>{
    context();const start=sdkDelete("Een mooi woord",0);await start.callback("backward",1,true);expect(start.ranges).toHaveLength(0);expect(start.boundaries).not.toHaveBeenCalled();
    const target={story:"body",paraId:"edge",offset:0};const table=sdkDelete("woord!!!",8,8,target);await table.callback("backward",1,true);expect(table.ranges).toHaveLength(0);expect(table.setSelection).toHaveBeenCalledWith(target);expect(table.boundaries).not.toHaveBeenCalled();
  });
  it("recomputes each requested word from the current text and bypasses the ordinary alternate",async()=>{
    context();const s=sdkDelete("een twee!!!");await s.callback("backward",2,true);expect(s.state.text).toBe("");expect(s.ranges).toHaveLength(2);expect(s.boundaries).toHaveBeenCalledTimes(2);expect(s.alternate).not.toHaveBeenCalled();
  });
  it("ordinary Backspace still takes the existing single-character route",async()=>{
    context();const s=sdkDelete("woord!!!");await s.callback("backward",1,false);expect(s.state.text).toBe("woord!!");expect(s.alternate).toHaveBeenCalledOnce();expect(s.boundaries).not.toHaveBeenCalled();
  });
});
