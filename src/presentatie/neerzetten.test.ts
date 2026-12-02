import { describe, expect, it, vi } from "vitest";
import { beeldKader, zetBeeldenOpDia, type BeeldHandle, type NeergezetDiaBeeld } from "./neerzetten";

// Een dia van 16:9 in EMU.
const dia = { breedte: 12192000, hoogte: 6858000 };
const beeld = (naam: string, breedte = 200, hoogte = 100): NeergezetDiaBeeld => ({ src: `data:image/png;base64,${naam}`, naam, natuurlijk: { breedte, hoogte } });

function presentatie(dias = ["dia1", "dia2"]) {
  const stappen: string[] = [];
  const addPicture = vi.fn((slideId: string, ontwerp: { name: string }) => (stappen.push(`${slideId} ${ontwerp.name}`), { slideId, shapeId: ontwerp.name }));
  const handle = {
    snapshot: () => ({ widthEmu: dia.breedte, heightEmu: dia.hoogte, slides: dias.map((id) => ({ id })) }),
    addUndoBoundary: () => void stappen.push("grens"),
    addPicture,
  } as unknown as BeeldHandle;
  return { handle, stappen, addPicture };
}

describe("afbeelding op een presentatie slepen (#17)", () => {
  it("zet een klein beeld op ware grootte midden op de dia", () => {
    expect(beeldKader({ breedte: 200, hoogte: 100 }, dia)).toEqual({ x: 5143500, y: 2952750, width: 1905000, height: 952500 });
  });

  it("verkleint een groot beeld tot het past en behoudt de verhouding", () => {
    const breed = beeldKader({ breedte: 4000, hoogte: 1000 }, dia);
    expect(breed.width).toBe(dia.breedte * 0.8);
    expect(breed.width / breed.height).toBeCloseTo(4);
    expect(breed.x).toBe((dia.breedte - breed.width) / 2);
    const hoog = beeldKader({ breedte: 1000, hoogte: 4000 }, dia);
    expect(hoog.height).toBe(dia.hoogte * 0.8);
    expect(hoog.height / hoog.width).toBeCloseTo(4, 3);
    expect(hoog.y).toBe((dia.hoogte - hoog.height) / 2);
  });

  it("laat volgende beelden verspringen zonder buiten de dia te vallen", () => {
    const eerste = beeldKader({ breedte: 200, hoogte: 100 }, dia),
      tweede = beeldKader({ breedte: 200, hoogte: 100 }, dia, 1);
    expect(tweede.x - eerste.x).toBe(365760);
    expect(tweede.y - eerste.y).toBe(365760);
    const ver = beeldKader({ breedte: 4000, hoogte: 1000 }, dia, 50);
    expect(ver.x + ver.width).toBe(dia.breedte);
    expect(ver.y + ver.height).toBe(dia.hoogte);
  });

  it("voegt alle beelden op de huidige dia toe als één ongedaan-maakstap", () => {
    const { handle, stappen, addPicture } = presentatie();
    expect(zetBeeldenOpDia(handle, 1, [beeld("a.png"), { ...beeld("b.jpg"), src: "data:image/jpeg;base64,QUJD" }])).toBe(2);
    expect(stappen).toEqual(["grens", "dia2 a.png", "dia2 b.jpg", "grens"]);
    expect(addPicture.mock.calls[0][1]).toMatchObject({ contentType: "image/png", mediaBase64: "a.png", rect: beeldKader({ breedte: 200, hoogte: 100 }, dia) });
    expect(addPicture.mock.calls[1][1]).toMatchObject({ contentType: "image/jpeg", mediaBase64: "QUJD", rect: beeldKader({ breedte: 200, hoogte: 100 }, dia, 1) });
  });

  it("doet niets als de dia niet bestaat", () => {
    const { handle, stappen } = presentatie(["dia1"]);
    expect(zetBeeldenOpDia(handle, 3, [beeld("a.png")])).toBe(0);
    expect(stappen).toEqual([]);
  });
});
