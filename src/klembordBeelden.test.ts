import { describe, expect, it, vi } from "vitest";
import { beeldNaam, klembordBestanden, leesKlembordItems, plakbareBeelden } from "./klembordBeelden";

const bestand = (type: string, name = "image.png") => ({ type, name }) as File;

describe("klembord: afbeeldingen plakken", () => {
  it("plakt een beeld als er geen tekst bij staat", () => {
    const png = bestand("image/png");
    expect(plakbareBeelden([png], "", "")).toEqual([png]);
    // Een browser zet bij een gekopieerde afbeelding alleen een <img> in de HTML.
    expect(
      plakbareBeelden([png], "", '<html><body><!--StartFragment--><img src="x.png"><!--EndFragment--></body></html>'),
    ).toEqual([png]);
  });

  it("laat tekst voorgaan op een meegegeven afbeelding", () => {
    const png = bestand("image/png");
    expect(plakbareBeelden([png], "Hallo", "")).toBeNull();
    expect(plakbareBeelden([png], "", "<p>Hallo</p>")).toBeNull();
  });

  it("negeert soorten die niet ingevoegd kunnen worden", () => {
    expect(plakbareBeelden([bestand("image/tiff")], "")).toBeNull();
    expect(plakbareBeelden([bestand("image/tiff"), bestand("image/jpeg")], "")).toHaveLength(1);
    expect(plakbareBeelden([], "")).toBeNull();
  });

  it("haalt beelden uit files, anders uit items", () => {
    const png = bestand("image/png");
    expect(klembordBestanden({ files: [png, bestand("text/plain")] })).toEqual([png]);
    const items = [
      { kind: "string", type: "text/plain", getAsFile: () => null },
      { kind: "file", type: "image/jpeg", getAsFile: () => bestand("image/jpeg", "foto.jpg") },
    ];
    expect(klembordBestanden({ files: [], items }).map((b) => b.name)).toEqual(["foto.jpg"]);
    expect(klembordBestanden(null)).toEqual([]);
  });

  it("geeft een geplakt beeld zonder naam een naam met de juiste extensie", () => {
    expect(beeldNaam({ type: "image/jpeg" })).toBe("afbeelding.jpg");
    expect(beeldNaam({ type: "image/png", name: "image.png" })).toBe("afbeelding.png");
    expect(beeldNaam({ type: "image/png", name: "schets.png" })).toBe("schets.png");
  });
});

it("behoudt afzonderlijke items en kiest één leesbare codering per beeld", async () => {
  const item = (types: string[], ontbreekt = "") => ({
    types,
    getType: async (type: string) => {
      if (type === ontbreekt) throw new Error("Onbeschikbaar");
      return new Blob([type], { type });
    },
  });
  vi.stubGlobal("navigator", { clipboard: { read: async () => [
    item(["image/jpeg", "image/png", "text/plain"]), item(["image/png", "image/jpeg"], "image/png"),
  ] } });
  try {
    const inhoud = await leesKlembordItems();
    expect(inhoud?.beelden.map((b) => b.type)).toEqual(["image/png", "image/jpeg"]);
    expect(plakbareBeelden(inhoud!.beelden, inhoud!.tekst)).toBeNull();
  } finally {
    vi.unstubAllGlobals();
  }
});
