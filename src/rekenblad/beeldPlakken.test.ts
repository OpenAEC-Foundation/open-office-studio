import { describe, expect, it } from "vitest";
import { beeldObject, objectBeeldMaat } from "./beeldPlakken";

describe("rekenblad: geplakte afbeelding als object", () => {
  it("houdt een klein beeld op ware grootte", () => {
    expect(objectBeeldMaat(200, 100)).toEqual({ breedte: 200, hoogte: 100 });
  });

  it("verkleint een groot beeld met behoud van verhouding", () => {
    expect(objectBeeldMaat(1920, 1080)).toEqual({ breedte: 480, hoogte: 270 });
    expect(objectBeeldMaat(400, 1600)).toEqual({ breedte: 80, hoogte: 320 });
  });

  it("zet de linkerbovenhoek op de actieve cel", () => {
    const bytes = new Uint8Array([1, 2, 3]);
    expect(beeldObject("Afbeelding", bytes, { row: 4, col: 2 }, { breedte: 960, hoogte: 640 })).toEqual({
      naam: "Afbeelding",
      afbeelding: bytes,
      plek: { row: 4, col: 2, x: 0, y: 0, breedte: 480, hoogte: 320 },
    });
  });
});
