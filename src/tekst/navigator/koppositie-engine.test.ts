import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { createYrsSession, type YrsSession } from "@betteroffice/docx/yrs";
import type { DocxEditorRef } from "@betteroffice/docx-react";
import { kopBijAlinea } from "./engine";
import type { Kop } from "./model";

const template = readFileSync("public/templates/nieuw.docx");
const p = (text: string) => `<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`;
function fixture(table = false) {
  const zip = unzipSync(template);
  const xml = strFromU8(zip["word/document.xml"]);
  const section = xml.match(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/)?.[0] ?? "";
  const middle = table
    ? `<w:tbl><w:tr><w:tc>${p("Cell")}</w:tc></w:tr></w:tbl>`
    : "";
  zip["word/document.xml"] = strToU8(
    xml.replace(
      /<w:body>[\s\S]*<\/w:body>/,
      `<w:body>${p("Before heading")}${p("A😀 é")}${middle}${p("Last paragraph")}${section}</w:body>`,
    ),
  );
  return zipSync(zip);
}
const ref = (session: YrsSession) =>
  ({
    getEditorRef: () => ({ getYrsSession: () => session }),
  }) as unknown as DocxEditorRef;
const heads = (ids: string[]): Kop[] =>
  ids.map((paraId) => ({ paraId, niveau: 0, tekst: paraId }));

/** Independent previous-route oracle, using current full native paragraphs. */
function check(session: YrsSession, ids: string[]) {
  const order = session.paragraphs("body").map((p) => p.paraId);
  const headings = heads(ids);
  const targets = [...order, "missing-target"];
  const expected = targets.map((id) => {
    const position = order.indexOf(id);
    if (position < 0) return null;
    return (
      ids
        .filter(
          (heading) =>
            order.includes(heading) && order.indexOf(heading) <= position,
        )
        .at(-1) ?? null
    );
  });
  const version = session.version();
  const full = vi.spyOn(session, "paragraphs");
  const spans = vi.spyOn(session, "paragraphSpans");
  try {
    expect(
      targets.map((id) => kopBijAlinea(ref(session), id, headings)),
    ).toEqual(expected);
    expect(full).not.toHaveBeenCalled();
    expect(spans).toHaveBeenCalledTimes(targets.length);
    expect(session.version()).toBe(version);
  } finally {
    full.mockRestore();
    spans.mockRestore();
  }
}

describe("Navigator current heading without full body text (#447)", () => {
  it.each([false, true])(
    "preserves body order, missing targets and heading-list changes (table=%s)",
    async (table) => {
      const s = await createYrsSession();
      try {
        s.openDocx(fixture(table), true);
        const ids = s.paragraphs("body").map((p) => p.paraId);
        check(s, []);
        check(s, [ids[1]]);
        check(s, [ids[0], ids.at(-1)!]);
        check(s, [ids.at(-1)!, ids[0], "deleted-heading"]);
        expect(kopBijAlinea(ref(s), ids[0], heads([ids[1]]))).toBeNull();
      } finally {
        s.destroy();
      }
    },
  );

  it("uses fresh order after text edits, split/delete, Undo and Redo", async () => {
    const s = await createYrsSession();
    try {
      s.openDocx(fixture(), true);
      s.setUndoCaptureMode("manual");
      const id = s.paragraphs("body")[0].paraId;
      s.insertText({ story: "body", paraId: id, offset: 0 }, "New ");
      s.addUndoBoundary();
      const split = s.splitParagraph({ story: "body", paraId: id, offset: 3 });
      s.addUndoBoundary();
      check(s, [id, split.secondParaId]);
      s.deleteRange({
        story: "body",
        start: { paraId: id, offset: 3 },
        end: { paraId: split.secondParaId, offset: 0 },
      });
      s.addUndoBoundary();
      check(s, [id, split.secondParaId]);
      expect(kopBijAlinea(ref(s), split.secondParaId, heads([id]))).toBeNull();
      expect(s.undo()).toBe(true);
      check(s, [id, split.secondParaId]);
      expect(s.redo()).toBe(true);
      check(s, [id, split.secondParaId]);
    } finally {
      s.destroy();
    }
  });

  it("does not reuse paragraph order when the same ref switches sessions", async () => {
    const a = await createYrsSession(),
      b = await createYrsSession();
    try {
      a.openDocx(fixture(), true);
      b.openDocx(fixture(true), true);
      const headingA = a.paragraphs("body").at(-1)!.paraId;
      const headingB = b.paragraphs("body")[0].paraId;
      check(a, [headingA]);
      check(b, [headingB]);
      let current = a;
      const sharedRef = {
        getEditorRef: () => ({ getYrsSession: () => current }),
      } as unknown as DocxEditorRef;
      expect(kopBijAlinea(sharedRef, headingA, heads([headingA]))).toBe(
        headingA,
      );
      current = b;
      expect(kopBijAlinea(sharedRef, headingB, heads([headingB]))).toBe(
        headingB,
      );
      current = a;
      expect(kopBijAlinea(sharedRef, headingA, heads([headingA]))).toBe(
        headingA,
      );
      check(b, []);
    } finally {
      a.destroy();
      b.destroy();
    }
  });

  it("sees remote paragraph insertions immediately", async () => {
    const a = await createYrsSession(),
      peer = await createYrsSession();
    try {
      const bytes = fixture(),
        host = a.openDocx(bytes, true);
      peer.bootstrapPeer(a.encodeState(), a.encodePeerMetadata(), bytes, host);
      const first = peer.paragraphs("body")[0].paraId;
      const inserted = peer.splitParagraph({
        story: "body",
        paraId: first,
        offset: 2,
      }).secondParaId;
      a.applyUpdate(peer.encodeStateAsUpdate(a.encodeStateVector()));
      check(a, [first, inserted]);
      expect(kopBijAlinea(ref(a), inserted, heads([inserted]))).toBe(inserted);
    } finally {
      a.destroy();
      peer.destroy();
    }
  });

  it("keeps the previous raw paragraph order with tracked deletions and splits", async () => {
    const s = await createYrsSession();
    try {
      s.openDocx(fixture(true), true);
      const id = s.paragraphs("body")[0].paraId;
      const author = {
        name: "Synthetic reviewer",
        date: "2026-12-15T09:00:00Z",
      };
      s.deleteRange(
        {
          story: "body",
          start: { paraId: id, offset: 0 },
          end: { paraId: id, offset: 2 },
        },
        author,
      );
      const next = s.splitParagraph(
        { story: "body", paraId: id, offset: 3 },
        author,
      ).secondParaId;
      check(s, [id, next]);
      check(s, [s.paragraphs("body").at(-1)!.paraId]);
    } finally {
      s.destroy();
    }
  });
});
