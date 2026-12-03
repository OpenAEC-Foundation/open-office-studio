import { describe, expect, it } from "vitest";
import { celOnderPunt, neergezetteObjecten, rekenbladBeeldMaat } from "./beeldNeerzetten";

const beeld = (naam: string, breedte = 200, hoogte = 100) => ({ naam, bytes: new Uint8Array([1, 2, 3]), breedte, hoogte });

describe("afbeelding op een rekenblad slepen (#17)", () => {
  it("verkleint een beeld tot het binnen 480 bij 320 past", () => {
    expect(rekenbladBeeldMaat(200, 100)).toEqual({ breedte: 200, hoogte: 100 });
    expect(rekenbladBeeldMaat(960, 320)).toEqual({ breedte: 480, hoogte: 160 });
    expect(rekenbladBeeldMaat(300, 640)).toEqual({ breedte: 150, hoogte: 320 });
  });

  it("verankert de beelden aan de cel onder de muis en laat volgende verspringen", () => {
    const [a, b] = neergezetteObjecten([beeld("a.png"), beeld("b.jpg", 50, 40)], { row: 4, col: 2 });
    expect(a).toMatchObject({ naam: "a.png", plek: { row: 4, col: 2, x: 0, y: 0, breedte: 200, hoogte: 100 } });
    expect(a.afbeelding).toEqual(new Uint8Array([1, 2, 3]));
    expect(b.plek).toEqual({ row: 4, col: 2, x: 16, y: 16, breedte: 50, hoogte: 40 });
  });

  it("zoekt de cel onder het schermpunt via de treftest van de engine", () => {
    const punten: string[] = [];
    const api = {
      getPositionAtPoint: (x: number, y: number) => (punten.push(`${x},${y}`), x > 0 ? { sheet: 1, row: 7, col: 3 } : null),
    } as unknown as Parameters<typeof celOnderPunt>[0];
    expect(celOnderPunt(api, { x: 120, y: 80 })).toEqual({ blad: 1, row: 7, col: 3 });
    expect(celOnderPunt(api, { x: -5, y: 80 })).toBeNull();
    expect(punten).toEqual(["120,80", "-5,80"]);
  });
});
