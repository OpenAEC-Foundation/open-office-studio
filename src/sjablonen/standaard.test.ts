import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { isSjabloon } from "./pakket";
import { leesStandaard, nieuwMetStandaard, sjabloonKopie, standaardUitData } from "./standaard";
import { beginToestand, tabbladReducer } from "../tabbladen";

const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const fixture = (soort: "docx" | "xlsx" | "pptx") => new Uint8Array(readFileSync(`public/sjablonen/en/${{ docx: "memo", xlsx: "urenstaat", pptx: "thema-licht" }[soort]}.${soort}`));
const meta = (soort: "docx" | "xlsx" | "pptx") => ({ soort, id: `${soort}:test`, naam: "Personal default", datum: 1 });

describe("local default template copies (#27)", () => {
  for (const soort of ["docx", "xlsx", "pptx"] as const) {
    it(`${soort}: preserves source/snapshot and produces independent document copies`, async () => {
      const source = fixture(soort), before = sha(source), bytes = sjabloonKopie(source, soort), storedHash = sha(bytes);
      expect(sha(source)).toBe(before); expect(isSjabloon(bytes, soort)).toBe(true);
      const snapshot = { id: meta(soort).id, soort, bytes };
      const reader = async () => standaardUitData(soort, meta(soort), snapshot);
      const noBlank = async () => { throw Error("Should use local snapshot, not network blank"); };
      const a = await nieuwMetStandaard(soort, reader, noBlank), b = await nieuwMetStandaard(soort, reader, noBlank);
      expect(a.alsNieuw).toBe(true); expect(a.fallback).toBeUndefined(); expect(isSjabloon(a.bytes, soort)).toBe(false);
      const original = unzipSync(source), actual = unzipSync(a.bytes);
      for (const [path, data] of Object.entries(original)) if (path !== "[Content_Types].xml") expect(actual[path]).toEqual(data);
      expect(strFromU8(actual["[Content_Types].xml"])).not.toContain("template.main+xml");
      a.bytes.fill(0); expect(b.bytes[0]).toBe(0x50); expect(sha(bytes)).toBe(storedHash); expect(sha(source)).toBe(before);
    });
    it(`${soort}: makes a new unsaved tab without source token or fingerprint`, () => {
      const state = tabbladReducer(beginToestand, { type: "openDocument", soort, naam: `source.${soort}`, bytes: fixture(soort), alsNieuw: true, werkbestand: { token: "SOURCE", naam: `source.${soort}`, formaat: soort } as never, vingerafdruk: "SOURCE" });
      const tab = state.tabbladen[0]; expect(tab.type).toBe("document");
      if (tab.type !== "document") throw Error("Expected document");
      expect(tab.naam).not.toBe(`source.${soort}`); expect(tab.gewijzigd).toBe(true); expect(tab.werkbestand).toBeNull(); expect(tab.vingerafdruk).toBeNull();
    });
  }
  it("distinguishes no preference from missing snapshot", () => {
    expect(standaardUitData("docx", undefined, undefined)).toEqual({ status: "none" });
    expect(standaardUitData("docx", meta("docx"), undefined)).toEqual({ status: "missing", naam: "Personal default" });
  });
  it.each([null, {}, { ...meta("docx"), soort: "xlsx" }, { ...meta("docx"), id: "xlsx:other" }, { ...meta("docx"), naam: "" }])("rejects malformed/cross-module preference %j", raw => {
    expect(standaardUitData("docx", raw, undefined).status).toBe("invalid");
  });
  it.each([
    { id: "other", soort: "docx", bytes: fixture("docx") },
    { id: "docx:test", soort: "xlsx", bytes: fixture("xlsx") },
    { id: "docx:test", soort: "docx", bytes: fixture("xlsx") },
    { id: "docx:test", soort: "docx", bytes: [1, 2] },
    { id: "docx:test", soort: "docx", bytes: new Uint8Array([1, 2]) },
  ])("rejects damaged or wrong-module snapshot", snapshot => {
    expect(standaardUitData("docx", meta("docx"), snapshot).status).toBe("invalid");
  });
  it.each(["missing", "invalid", "unreadable"] as const)("opens a fresh blank with explicit %s reason", async status => {
    const blank = fixture("docx"), hash = sha(blank); let reads = 0;
    const result = await nieuwMetStandaard("docx", async () => ({ status }), async () => { reads++; return blank; });
    expect(result.fallback).toBe(status); expect(result.alsNieuw).toBe(false); expect(reads).toBe(1); expect(result.bytes).not.toBe(blank); expect(sha(blank)).toBe(hash);
  });
  it("does not warn when the user has no configured default", async () => {
    const result = await nieuwMetStandaard("xlsx", async () => ({ status: "none" }), async () => fixture("xlsx"));
    expect(result.fallback).toBeUndefined();
  });
  it("bounds storage errors to a reported blank fallback", async () => {
    expect(await leesStandaard("docx")).toEqual({ status: "unreadable" });
    const result = await nieuwMetStandaard("docx", async () => { throw Error("Storage denied"); }, async () => fixture("docx"));
    expect(result.fallback).toBe("unreadable");
  });
  it("does not accept an invalid blank or silently open the wrong module", async () => {
    await expect(nieuwMetStandaard("docx", async () => ({ status: "none" }), async () => fixture("xlsx"))).rejects.toThrow();
    expect(() => sjabloonKopie(fixture("xlsx"), "docx")).toThrow();
  });
  it("rejects unsupported macro payloads without changing source", () => {
    const parts = unzipSync(fixture("docx")); parts["word/vbaProject.bin"] = new Uint8Array([1]);
    const source = zipSync(parts), hash = sha(source); expect(() => sjabloonKopie(source, "docx")).toThrow(); expect(sha(source)).toBe(hash);
  });
  it.each([
    ["word/document.xml", '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'],
    ["word/document.xml", '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"/>'],
    ["[Content_Types].xml", '<Types><Override></Types>'],
    ["[Content_Types].xml", '<Types xmlns="urn:wrong"/>'],
  ])("reports damaged main XML or content types as invalid before opening: %s", (path, xml) => {
    const parts = unzipSync(fixture("docx")); parts[path] = strToU8(xml);
    const bytes = zipSync(parts), before = sha(bytes);
    expect(() => sjabloonKopie(bytes, "docx")).toThrow();
    expect(standaardUitData("docx", meta("docx"), { id: "docx:test", soort: "docx", bytes }).status).toBe("invalid");
    expect(sha(bytes)).toBe(before);
  });
});
