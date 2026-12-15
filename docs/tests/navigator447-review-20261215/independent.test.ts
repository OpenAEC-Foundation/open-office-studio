import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { createYrsSession, type YrsSession } from "@betteroffice/docx/yrs";
import type { DocxEditorRef } from "@betteroffice/docx-react";
import { kopBijAlinea, koppen } from "../../../src/tekst/navigator/engine";
import type { Kop } from "../../../src/tekst/navigator/model";

function bytes() {
  const zip = unzipSync(readFileSync("public/templates/nieuw.docx"));
  const xml = strFromU8(zip["word/document.xml"]);
  const section = xml.match(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/)?.[0] ?? "";
  const p = (t: string, style = "") => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}<w:r><w:t>${t}</w:t></w:r></w:p>`;
  zip["word/document.xml"] = strToU8(xml.replace(/<w:body>[\s\S]*<\/w:body>/,
    `<w:body>${p("before")}${p("First", "Heading1")}${p("")}${p("A😀 é")}` +
    `<w:tbl><w:tr><w:tc>${p("Cell", "Heading2")}</w:tc></w:tr></w:tbl>` +
    `${p("Second", "Heading2")}${p("last")}${section}</w:body>`));
  return zipSync(zip);
}
const ref = (s: YrsSession) => ({getEditorRef: () => ({ getYrsSession: () => s })}) as unknown as DocxEditorRef;
const head = (id: string): Kop => ({ paraId: id, niveau: 0, tekst: id });
function oracle(s: YrsSession, id: string, hs: readonly Kop[]) {
  const order = s.paragraphs("body").map(p => p.paraId);
  const at = order.indexOf(id);
  return at < 0 ? null : hs.filter(h => order.includes(h.paraId) && order.indexOf(h.paraId) <= at).at(-1)?.paraId ?? null;
}

describe("independent #447 review: native order and unchanged caller contract", () => {
  it("joins actual heading IDs, body selection and cell paragraphs without offset-based ranking", async () => {
    const s = await createYrsSession();
    try {
      s.openDocx(bytes(), true);
      const r = ref(s), rows = s.paragraphs("body"), hs = koppen(r);
      expect(hs.length).toBeGreaterThanOrEqual(2);
      expect(s.paragraphSpans("body").map(p => p.paraId)).toEqual(rows.map(p => p.paraId));
      for (const row of rows) expect(kopBijAlinea(r, row.paraId, hs)).toBe(oracle(s, row.paraId, hs));
      const last = rows.at(-1)!;
      s.setSelection({ story: "body", paraId: last.paraId, offset: 2 });
      const selection = s.selection(), version = s.version();
      expect(kopBijAlinea(r, selection!.head.paraId, hs)).toBe(oracle(s, last.paraId, hs));
      expect(s.selection()).toEqual(selection);
      expect(s.version()).toBe(version);
      expect(kopBijAlinea(r, "unknown-paragraph", hs)).toBeNull();
      expect(kopBijAlinea(r, last.paraId, [])).toBeNull();
    } finally { s.destroy(); }
  });
  it("immediately removes remotely deleted heading IDs from order, including stale heading lists", async () => {
    const a = await createYrsSession(), peer = await createYrsSession();
    try {
      const input = bytes(), host = a.openDocx(input, true);
      peer.bootstrapPeer(a.encodeState(), a.encodePeerMetadata(), input, host);
      const rows = a.paragraphs("body"), first = rows[0], victim = rows[1], after = rows[2];
      const hs = [head(first.paraId), head(victim.paraId)];
      expect(kopBijAlinea(ref(a), after.paraId, hs)).toBe(victim.paraId);
      peer.deleteRange({story: "body", start: {paraId: first.paraId, offset: first.text.length}, end: {paraId: victim.paraId, offset: victim.text.length}});
      a.applyUpdate(peer.encodeStateAsUpdate(a.encodeStateVector()));
      expect(a.paragraphs("body").some(p => p.paraId === victim.paraId)).toBe(false);
      expect(kopBijAlinea(ref(a), victim.paraId, hs)).toBeNull();
      expect(kopBijAlinea(ref(a), after.paraId, hs)).toBe(first.paraId);
      expect(kopBijAlinea(ref(a), after.paraId, hs)).toBe(oracle(a, after.paraId, hs));
    } finally { a.destroy(); peer.destroy(); }
  });
  it("uses exactly one fresh native span read even for an empty heading list and preserves native error identity", async () => {
    const s = await createYrsSession();
    try {
      s.openDocx(bytes(), true);
      const id = s.paragraphs("body")[0].paraId, r = ref(s);
      const full = vi.spyOn(s, "paragraphs"), spans = vi.spyOn(s, "paragraphSpans");
      try {
        expect(kopBijAlinea(r, id, [])).toBeNull();
        expect(spans).toHaveBeenCalledTimes(1);
        expect(spans).toHaveBeenLastCalledWith("body");
        expect(full).not.toHaveBeenCalled();
        const sentinel = new Error("synthetic span reader failure");
        spans.mockImplementationOnce(() => { throw sentinel; });
        let caught: unknown;
        try { kopBijAlinea(r, id, []); } catch (e) { caught = e; }
        expect(caught).toBe(sentinel);
        expect(spans).toHaveBeenCalledTimes(2);
        expect(full).not.toHaveBeenCalled();
      } finally { full.mockRestore(); spans.mockRestore(); }
    } finally { s.destroy(); }
  });
  it("retains existing unready-ref error and does not ask a missing session for spans", () => {
    const missing = {getEditorRef: () => ({getYrsSession: () => null})} as unknown as DocxEditorRef;
    expect(() => kopBijAlinea(missing, "any", [])).toThrow();
    expect(() => kopBijAlinea(null as unknown as DocxEditorRef, "any", [])).toThrow();
  });
});
