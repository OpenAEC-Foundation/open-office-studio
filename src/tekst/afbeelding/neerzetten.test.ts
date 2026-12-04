import { describe, expect, it, vi } from "vitest";
import type { DocxEditorRef } from "@betteroffice/docx-react";
import { beeldInvoer, neergezetteBeelden, zetBeeldenNeer, type NeergezetBeeld } from "./neerzetten";

const beeld = (naam: string, breedte = 200, hoogte = 100): NeergezetBeeld => ({ src: `data:image/png;base64,${naam}`, naam, natuurlijk: { breedte, hoogte } });

function editor(plek: { region: string; position: number } | null, gelukt = true) {
  const stappen: string[] = [];
  const weergave = {
    getYrsSession: () => ({}),
    setSelection: (positie: number) => stappen.push(`cursor ${positie}`),
    applyYrsCommand: vi.fn((opdracht: { type: string; image: { alt: string } }) => {
      stappen.push(`${opdracht.type} ${opdracht.image.alt}`);
      return gelukt;
    }),
  };
  const ref = {
    getEditorRef: () => weergave,
    flushPendingInput: async () => void stappen.push("invoer klaar"),
    getPositionAtPoint: (x: number, y: number) => (stappen.push(`punt ${x},${y}`), plek),
    // A4 met marges van 2,54 cm: bijna 602 px tekstbreedte.
    getDocument: () => ({ package: { document: { finalSectionProperties: { pageWidth: 11906, marginLeft: 1440, marginRight: 1440 } } } }),
  } as unknown as DocxEditorRef;
  return { ref, stappen, weergave };
}

describe("afbeelding op een tekstdocument slepen (#17)", () => {
  it("neemt alleen een drop van uitsluitend ondersteunde afbeeldingen over", () => {
    const png = { type: "image/png" }, jpg = { type: "image/jpeg" };
    expect(neergezetteBeelden([png, jpg])).toEqual([png, jpg]);
    expect(neergezetteBeelden([png, { type: "application/pdf" }])).toBeNull();
    // SVG wordt bij het invoegen omgezet naar PNG.
    expect(neergezetteBeelden([{ type: "image/svg+xml" }])).toEqual([{ type: "image/svg+xml" }]);
    expect(neergezetteBeelden([{ type: "image/tiff" }])).toBeNull();
    expect(neergezetteBeelden([])).toBeNull();
  });

  it("maakt een beeld in lijn met de tekst en verkleint het tot de tekstbreedte", () => {
    expect(beeldInvoer(beeld("klein.png"), 450)).toMatchObject({ alt: "klein.png", width: 200, height: 100, wrapType: "inline", displayMode: "inline" });
    expect(beeldInvoer(beeld("groot.png", 1800, 900), 450)).toMatchObject({ width: 450, height: 225 });
  });

  it("zet de cursor op de plek van loslaten en voegt de beelden op volgorde in", async () => {
    const { ref, stappen, weergave } = editor({ region: "body", position: 42 });
    await zetBeeldenNeer(ref, { x: 10, y: 20 }, [beeld("a.png"), beeld("b.png", 1804, 902)]);
    expect(stappen).toEqual(["invoer klaar", "punt 10,20", "cursor 42", "insertImage a.png", "insertImage b.png"]);
    expect(weergave.applyYrsCommand.mock.calls[1][0].image).toMatchObject({ width: 602, height: 301 });
  });

  it("voegt bij de cursor in als de plek van loslaten geen hoofdtekst is", async () => {
    for (const plek of [null, { region: "header", position: 3 }]) {
      const { ref, stappen } = editor(plek);
      await zetBeeldenNeer(ref, { x: 1, y: 2 }, [beeld("a.png")]);
      expect(stappen).toEqual(["invoer klaar", "punt 1,2", "insertImage a.png"]);
    }
  });

  it("meldt het als er nergens een cursor staat", async () => {
    const { ref } = editor(null, false);
    await expect(zetBeeldenNeer(ref, { x: 1, y: 2 }, [beeld("a.png")])).rejects.toThrow();
  });
});
