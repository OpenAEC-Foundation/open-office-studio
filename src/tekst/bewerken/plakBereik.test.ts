import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { DocxEditorRef } from "@betteroffice/docx-react";
import { createYrsSession, type YrsLoc } from "@betteroffice/docx/yrs";
import { exactePlakStukken, leesPlakStukken, onthoudPlakBron } from "./plakBereik";
import { meldTekstEditorFout, PlakBewaking } from "./plakBewaking";

const TEXT = "BOLD ITALIC tail";
const loc = (offset: number, paraId = "p"): YrsLoc => ({ story: "body", paraId, offset });
const paragraph = (text: string, paraId = "p") => ({ story: "body", paraId, text, atoms: [] as { offset: number; kind: string }[] });

describe("exact plaintext extent", () => {
  it("excludes a pending prefix rather than mapping HTML onto it", () => {
    expect(exactePlakStukken([paragraph("CONTROL: " + TEXT)], loc(25), TEXT))
      .toEqual([{ paraId: "p", begin: 9, eind: 25, tekst: TEXT }]);
  });
  it("preserves text following the insertion point", () => {
    expect(exactePlakStukken([paragraph("before bold after")], loc(11), "bold"))
      .toEqual([{ paraId: "p", begin: 7, eind: 11, tekst: "bold" }]);
  });
  it.each(["a\nb", "\na", "a\n", "\n", "\n\n", "a\n\nb", "😀\n👩‍💻"])("keeps exact boundaries for %j", text => {
    const parts = text.split("\n"), rows = parts.map((p, i) => paragraph((i === 0 ? "PREFIX " : "") + p, String(i)));
    const offset = parts.length === 1 ? 7 + parts[0].length : parts.at(-1)!.length;
    rows.at(-1)!.text += " AFTER";
    const result = exactePlakStukken(rows, loc(offset, String(parts.length - 1)), text);
    expect(result).not.toBeNull(); expect(result![0].begin).toBe(7);
    expect(result!.map(p => p.tekst).join("\n")).toBe(text);
  });
  it("never searches for identical text elsewhere or accepts invalid offsets", () => {
    expect(exactePlakStukken([paragraph(TEXT + " other")], loc(22), TEXT)).toBeNull();
    for (const end of [loc(-1), loc(0.5), loc(100), loc(1, "missing")])
      expect(exactePlakStukken([paragraph("abc")], end, "a")).toBeNull();
    expect(exactePlakStukken([paragraph("abc")], loc(3), "xabc")).toBeNull();
    expect(exactePlakStukken([paragraph("abc")], loc(3), "abd")).toBeNull();
    expect(exactePlakStukken([paragraph("abc")], loc(3), "")).toBeNull();
  });
});

function queued() {
  let version = "0", text = "", position = 0;
  const session = {
    version: () => version,
    selection: () => ({ anchor: loc(position), head: loc(position) }),
    paragraphSpans: () => [{ paraId: "p", length: text.length }],
    encodeStickyPosition: () => ({ story: "body", encoded: new Uint8Array([0]) }),
    resolveStickyPosition: () => loc(25),
  };
  const editor = { getYrsSession: () => session };
  const ref = {
    getEditorRef: () => editor,
    flushPendingInput: vi.fn(async () => { version = "1"; text = "CONTROL: " + TEXT; position = 25; }),
    readParagraphs: vi.fn(async () => ({ ok: true, version, view: "accepted", paragraphs: [paragraph(text)] })),
  };
  const api = ref as unknown as DocxEditorRef;
  return { ref, api, editor, session, bron: onthoudPlakBron(api, "body", TEXT)! };
}

describe("document, position and error witnesses", () => {
  it("reads only after committed input and exposes a final synchronous check", async () => {
    const f = queued(), result = await leesPlakStukken(f.api, f.bron, () => true);
    expect(result?.stukken).toEqual([{ paraId: "p", begin: 9, eind: 25, tekst: TEXT }]);
    expect(result?.nogGeldig()).toBe(true);
    f.session.selection = () => ({ anchor: loc(9), head: loc(9) });
    expect(result?.nogGeldig()).toBe(false);
  });
  it("rejects movement to identical text even without a DOM keyboard event", async () => {
    const f = queued();
    f.ref.readParagraphs.mockImplementation(async () => ({ ok: true, version: "1", view: "accepted", paragraphs: [paragraph(TEXT + " CONTROL: " + TEXT)] }));
    f.session.selection = () => ({ anchor: loc(41), head: loc(41) });
    expect(await leesPlakStukken(f.api, f.bron, () => true)).toBeNull();
  });
  it("does not format a matching typed prefix when paste was stopped before the SDK", async () => {
    const f = queued(), guard = new PlakBewaking(), event = new Event("paste", { cancelable: true });
    const current = guard.begin(event); event.preventDefault(); // No window-bubble delivery.
    expect(await leesPlakStukken(f.api, f.bron, current)).toBeNull();
    expect(f.ref.flushPendingInput).not.toHaveBeenCalled();
  });
  it("rejects an error reported before the later flush checkpoint", async () => {
    const f = queued(), error = new Error("Rejected native paste");
    meldTekstEditorFout(f.api, error, () => {});
    expect(await leesPlakStukken(f.api, f.bron, () => true)).toBeNull();
    expect(f.ref.flushPendingInput).not.toHaveBeenCalled();
  });
  it("checks identity before flushing and again after reading", async () => {
    const f = queued(); f.ref.getEditorRef = () => ({ getYrsSession: () => ({ ...f.session }) });
    expect(await leesPlakStukken(f.api, f.bron, () => true)).toBeNull();
    expect(f.ref.flushPendingInput).not.toHaveBeenCalled();
    const g = queued(), read = g.ref.readParagraphs;
    g.ref.readParagraphs = vi.fn(async () => { const result = await read(); g.session.version = () => "changed"; return result; });
    expect(await leesPlakStukken(g.api, g.bron, () => true)).toBeNull();
  });
  it("keeps the same document when normal layout renders renew the paged-editor handle", async () => {
    const f = queued();
    f.ref.getEditorRef = () => ({ getYrsSession: () => f.session });
    const result = await leesPlakStukken(f.api, f.bron, () => true);
    expect(result?.stukken).toEqual([{ paraId: "p", begin: 9, eind: 25, tekst: TEXT }]);
    expect(result?.nogGeldig()).toBe(true);
    meldTekstEditorFout({ getEditorRef: () => ({ getYrsSession: () => f.session }) } as unknown as DocxEditorRef,
      new Error("Same session, renewed handle"), () => {});
    expect(result?.nogGeldig()).toBe(false);
  });
  it("rejects hidden raw offsets and inline objects in the apparent payload", async () => {
    const f = queued(); f.session.paragraphSpans = () => [{ paraId: "p", length: 27 }];
    expect(await leesPlakStukken(f.api, f.bron, () => true)).toBeNull();
    const g = queued(), read = g.ref.readParagraphs;
    g.ref.readParagraphs = vi.fn(async () => { const result = await read(); result.paragraphs[0].atoms.push({ offset: 13, kind: "field" }); return result; });
    expect(await leesPlakStukken(g.api, g.bron, () => true)).toBeNull();
  });
  it("does not qualify an unchanged document or revive an invalidated request", async () => {
    const f = queued(); f.session.version = () => "0";
    expect(await leesPlakStukken(f.api, f.bron, () => true)).toBeNull();
    const g = queued(); let valid = true;
    const flush = g.ref.flushPendingInput;
    g.ref.flushPendingInput = vi.fn(async () => { await flush(); valid = false; });
    expect(await leesPlakStukken(g.api, g.bron, () => valid)).toBeNull();
  });
});

describe("real production kernel offset contracts", () => {
  async function check(prepare: (s: Awaited<ReturnType<typeof createYrsSession>>, at: (offset: number) => YrsLoc) => void,
    insert: (s: Awaited<ReturnType<typeof createYrsSession>>, at: (offset: number) => YrsLoc) => void,
    payload: string, expected: number | null) {
    const s = await createYrsSession();
    try {
      s.openDocx(readFileSync("public/templates/nieuw.docx"), true);
      const paraId = s.paragraphs("body")[0].paraId, at = (offset: number) => loc(offset, paraId);
      s.setSelection(at(0)); prepare(s, at);
      const editor = { getYrsSession: () => s };
      const ref = { getEditorRef: () => editor, flushPendingInput: async () => insert(s, at), readParagraphs: async (q: Parameters<typeof s.readParagraphs>[0]) => s.readParagraphs(q) } as unknown as DocxEditorRef;
      const bron = onthoudPlakBron(ref, "body", payload)!;
      const result = await leesPlakStukken(ref, bron, () => true);
      if (expected === null) expect(result).toBeNull();
      else { expect(result?.stukken[0].begin).toBe(expected); expect(result?.stukken.map(p => p.tekst).join("\n")).toBe(payload); }
    } finally { s.destroy(); }
  }
  it("handles pending prefix, committed prefix and a selected replacement", async () => {
    await check(() => {}, (s, at) => { s.insertText(at(0), "CONTROL: " + TEXT); s.setSelection(at(25)); }, TEXT, 9);
    await check(() => {}, (s, at) => {
      s.insertText(at(0), "CONTROL: "); s.setSelection(at(9));
      s.insertText(at(9), TEXT); s.setSelection(at(25));
    }, TEXT, 9);
    await check((s, at) => { s.insertText(at(0), "CONTROL: "); s.setSelection(at(9)); },
      (s, at) => { s.insertText(at(9), TEXT); s.setSelection(at(25)); }, TEXT, 9);
    await check((s, at) => { s.insertText(at(0), "before SELECT after"); s.setSelection(at(13), at(7)); },
      (s, at) => { const r = s.replaceRange({ story: "body", start: { paraId: at(0).paraId, offset: 7 }, end: { paraId: at(0).paraId, offset: 13 } }, TEXT); s.setSelection({ story: "body", ...r.range!.end }); }, TEXT, 7);
  });
  it("handles new paragraphs, emoji, and an existing soft line break", async () => {
    await check(() => {}, (s, at) => {
      s.insertText(at(0), "CONTROL: BOLD"); const p = s.splitParagraph(at(13)).secondParaId;
      s.insertText(loc(0, p), "ITALIC tail"); s.setSelection(loc(11, p));
    }, "BOLD\nITALIC tail", 9);
    await check(() => {}, (s, at) => { const text = "Pré 😀: 🧪 BOLD"; s.insertText(at(0), text); s.setSelection(at(text.length)); }, "🧪 BOLD", "Pré 😀: ".length);
    await check((s, at) => { s.insertText(at(0), "A😀"); s.insertLineBreak(at(3)); s.setSelection(at(4)); },
      (s, at) => { s.insertText(at(4), TEXT); s.setSelection(at(4 + TEXT.length)); }, TEXT, 4);
  });
  it("refuses the proven raw/accepted mismatch after a tracked deletion", async () => {
    await check((s, at) => {
      s.insertText(at(0), "D🧪EF"); s.deleteRange({ story: "body", start: { paraId: at(0).paraId, offset: 1 }, end: { paraId: at(0).paraId, offset: 3 } }, { name: "Synthetic test", date: "2026-12-11T08:45:00.000Z" }); s.setSelection(at(5));
    }, (s, at) => { s.insertText(at(5), TEXT); s.setSelection(at(5 + TEXT.length)); }, TEXT, null);
  });
});
