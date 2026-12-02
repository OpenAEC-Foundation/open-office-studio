import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { createYrsSession, type YrsSession } from "@betteroffice/docx/yrs";
import { leesGeldigeOpenAecSelectie } from "../../../node_modules/@betteroffice/docx-react/dist/openaec-selectie.mjs";

const bytes = new Uint8Array(readFileSync("docs/voorbeelden/Ontwerpnotitie.docx"));

describe("SDK-selectie lezen tijdens achterlopende weergave", () => {
  it("houdt de werkelijke nieuwe alinea vast als de kaart nog uitsluitend oude alinea's kent", async () => {
    const s = await createYrsSession(); s.openDocx(bytes, true);
    try {
      const oud = { paragraphs: s.paragraphSpans("body") }, laatste = oud.paragraphs.at(-1)!;
      const gesplitst = s.splitParagraph({ story: "body", paraId: laatste.paraId, offset: laatste.length });
      const punt = { story: "body", paraId: gesplitst.secondParaId, offset: 0 };
      s.setSelection(punt);
      expect(oud.paragraphs.some(p => p.paraId === punt.paraId)).toBe(false);
      const schrijven = vi.spyOn(s, "setSelection"), volledig = vi.spyOn(s, "paragraphSpans"), gericht = vi.spyOn(s, "paragraphIdCount");
      expect(leesGeldigeOpenAecSelectie(s, id => id === "body", () => oud)).toEqual({ anchor: punt, head: punt });
      expect(s.selection()).toEqual({ anchor: punt, head: punt });
      expect(schrijven).not.toHaveBeenCalled();
      expect(volledig).not.toHaveBeenCalled();
      expect(gericht).toHaveBeenCalledExactlyOnceWith("body", punt.paraId);
    } finally { s.destroy(); }
  });

  it("behoudt een selectie over oude en nieuwe alinea's zonder kaart of mutatie", async () => {
    const s = await createYrsSession(); s.openDocx(bytes, true);
    try {
      const p = s.paragraphSpans("body")[0], nieuw = s.splitParagraph({ story: "body", paraId: p.paraId, offset: 4 });
      const anchor = { story: "body", paraId: p.paraId, offset: 2 }, head = { story: "body", paraId: nieuw.secondParaId, offset: 3 };
      s.setSelection(anchor, head);
      expect(leesGeldigeOpenAecSelectie(s, () => true, () => null)).toEqual({ anchor, head });
      expect(leesGeldigeOpenAecSelectie(s, () => false, () => null)).toBeNull();
      expect(s.selection()).toEqual({ anchor, head });
    } finally { s.destroy(); }
  });

  it("leest bij een passende kaart zonder extra volledige alinealezing", async () => {
    const s = await createYrsSession(); s.openDocx(bytes, true);
    try {
      const kaart = { paragraphs: s.paragraphSpans("body") }, punt = { story: "body", paraId: kaart.paragraphs[0].paraId, offset: 3 };
      s.setSelection(punt);
      const lezen = vi.spyOn(s, "paragraphSpans");
      expect(leesGeldigeOpenAecSelectie(s, () => true, () => kaart)).toEqual({ anchor: punt, head: punt });
      expect(lezen).not.toHaveBeenCalled();
    } finally { s.destroy(); }
  });

  it("weigert ontbrekende cursor-id's zonder volledige alinealezing of cursormutatie", async () => {
    const s = await createYrsSession(); s.openDocx(bytes, true);
    try {
      const p = s.paragraphSpans("body")[0], echt = { story: "body", paraId: p.paraId, offset: 0 };
      s.setSelection(echt);
      const cursor = vi.spyOn(s, "selection"), schrijven = vi.spyOn(s, "setSelection"), volledig = vi.spyOn(s, "paragraphSpans");
      for (const [anchor, head] of [[echt, { ...echt, paraId: "ontbrekend" }], [{ ...echt, paraId: "ontbrekend" }, echt]]) {
        cursor.mockReturnValue({ anchor, head });
        expect(leesGeldigeOpenAecSelectie(s, () => true, () => null)).toBeNull();
      }
      expect(volledig).not.toHaveBeenCalled(); expect(schrijven).not.toHaveBeenCalled();
    } finally { s.destroy(); }
  });

  it("controleert beide alinea-id's bij een selectie over twee alinea's", async () => {
    const s = await createYrsSession(); s.openDocx(bytes, true);
    try {
      const [a, b] = s.paragraphSpans("body");
      const anchor = { story: "body", paraId: a.paraId, offset: 1 }, head = { story: "body", paraId: b.paraId, offset: 2 };
      s.setSelection(anchor, head);
      const gericht = vi.spyOn(s, "paragraphIdCount"), volledig = vi.spyOn(s, "paragraphSpans");
      expect(leesGeldigeOpenAecSelectie(s, () => true, () => null)).toEqual({ anchor, head });
      expect(gericht.mock.calls).toEqual([["body", a.paraId], ["body", b.paraId]]);
      expect(volledig).not.toHaveBeenCalled();
    } finally { s.destroy(); }
  });

  it("volgt een samengevoegde alinea-id bij Undo en Redo met een achterlopende kaart", async () => {
    const s = await createYrsSession(); s.openDocx(bytes, true);
    try {
      const p = s.paragraphSpans("body")[0]; s.addUndoBoundary();
      const nieuw = s.splitParagraph({ story: "body", paraId: p.paraId, offset: 2 });
      const punt = { story: "body", paraId: nieuw.secondParaId, offset: 0 }, selectie = { anchor: punt, head: punt };
      s.setSelection(punt); s.addUndoBoundary(); s.mergeParagraphs("body", p.paraId); s.addUndoBoundary();
      vi.spyOn(s, "selection").mockReturnValue(selectie);
      const volledig = vi.spyOn(s, "paragraphSpans"), schrijven = vi.spyOn(s, "setSelection");
      expect(leesGeldigeOpenAecSelectie(s, () => true, () => null)).toBeNull();
      expect(s.undo()).toBe(true);
      expect(leesGeldigeOpenAecSelectie(s, () => true, () => null)).toEqual(selectie);
      expect(s.redo()).toBe(true);
      expect(leesGeldigeOpenAecSelectie(s, () => true, () => null)).toBeNull();
      expect(volledig).not.toHaveBeenCalled(); expect(schrijven).not.toHaveBeenCalled();
    } finally { s.destroy(); }
  });

  for (const soort of ["ontbreekt", "gooit", "negatief", "geenGetal", "breuk"] as const) {
    it(`behoudt de oorspronkelijke fallback als de puntquery ${soort}`, async () => {
      const s = await createYrsSession(); s.openDocx(bytes, true);
      try {
        const p = s.paragraphSpans("body")[0], punt = { story: "body", paraId: p.paraId, offset: 1 };
        s.setSelection(punt);
        const volledig = vi.spyOn(s, "paragraphSpans");
        const query = soort === "ontbreekt" ? undefined : () => {
          if (soort === "gooit") throw new Error("Puntquery niet beschikbaar");
          return soort === "negatief" ? -1 : soort === "geenGetal" ? NaN : 0.5;
        };
        const zonder = { ...s, paragraphIdCount: query } as unknown as YrsSession;
        expect(leesGeldigeOpenAecSelectie(zonder, () => true, () => null)).toEqual({ anchor: punt, head: punt });
        expect(volledig).toHaveBeenCalledExactlyOnceWith("body");
      } finally { s.destroy(); }
    });
  }

});
