import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { createYrsSession, yrsToDocument } from "@betteroffice/docx/yrs";
import type { DocxEditorRef } from "@betteroffice/docx-react";
import { volgStijlen } from "./volgen";
import { gebruikteStijlen } from "./model";

afterEach(() => vi.useRealTimers());

describe("stijlenobserver op de echte bewerkbron", () => {
  it.each(["selectie-eerst", "inhoud-eerst"])("slaat navigatie over en behoudt echte stijlopmaak met %s", async volgorde => {
    const s = await createYrsSession({ clientId: 8127 });
    let stop = () => {};
    try {
      s.openDocx(readFileSync("docs/tests/writer-rust-plakbatch/bron-128-tabellen.docx"), true);
      const ps = s.paragraphs("body"), eerste = { story: "body", paraId: ps[0].paraId, offset: 0 };
      const laatste = { story: "body", paraId: ps.at(-1)!.paraId, offset: 0 };
      s.setSelection(eerste);
      const inhoud = new Set<() => void>(), selectie = new Set<() => void>();
      const basis = s.materializeDocx()!;
      const lees = vi.fn(() => yrsToDocument(s, basis));
      const ref = { getEditorRef: () => ({ getYrsSession: () => s }), getDocument: lees,
        onSelectionChange: (fn: () => void) => { selectie.add(fn); return () => selectie.delete(fn); },
        onDocumentChange: (fn: () => void) => { inhoud.add(fn); return () => inhoud.delete(fn); } };
      const documenten: ReturnType<typeof s.materializeDocx>[] = [];
      vi.useFakeTimers();
      stop = volgStijlen(() => ref as unknown as DocxEditorRef, d => documenten.push(d), () => {}, () => {});
      const gebruiktVoor = new Map(gebruikteStijlen(documenten[0]));
      const stijlenVoor = structuredClone(documenten[0]?.package.styles);
      const vector = s.encodeStateVector(), versie = s.version();
      s.setSelection(laatste);
      expect(s.version()).toBe(versie); expect(s.encodeStateVector()).toEqual(vector);
      for (const fn of selectie) fn();
      s.insertText(laatste, "x");
      expect(s.version()).not.toBe(versie);
      for (const fn of inhoud) fn();
      vi.advanceTimersByTime(1500);
      expect(lees).toHaveBeenCalledOnce();
      // De bron wijzigt echt: selectiepublicatie mag de nieuwe stijl niet verbergen.
      const range = { story: "body", start: laatste, end: laatste };
      const oudeVersie = s.version();
      s.applyParagraphStyle(range, "Heading1");
      expect(s.version()).not.toBe(oudeVersie);
      const a = () => { for (const fn of selectie) fn(); };
      const b = () => { for (const fn of inhoud) fn(); };
      if (volgorde === "selectie-eerst") { a(); b(); } else { b(); a(); }
      vi.advanceTimersByTime(1000);
      expect(lees).toHaveBeenCalledTimes(2);
      const huidig = yrsToDocument(s, basis);
      expect(documenten.at(-1)).toEqual(huidig);
      expect(documenten.at(-1)?.package.styles).toEqual(stijlenVoor);
      expect(gebruikteStijlen(documenten.at(-1)!)).toEqual(gebruikteStijlen(huidig));
      expect(gebruikteStijlen(huidig).get("Heading1")).toBeGreaterThan(gebruiktVoor.get("Heading1") ?? 0);
    } finally { stop(); s.destroy(); }
  }, 30000);
});
