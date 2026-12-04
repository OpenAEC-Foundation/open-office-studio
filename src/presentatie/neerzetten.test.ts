import { describe, expect, it, vi } from "vitest";
import { beeldKader, diaPunt, zetBeeldenOpDia, type BeeldHandle, type NeergezetDiaBeeld } from "./neerzetten";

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

  it("rekent het schermpunt om naar EMU op de getekende dia, ook ingezoomd", () => {
    // Dia op halve grootte getekend: 640 x 360 CSS-pixels vanaf (100, 50).
    const vlak = { left: 100, top: 50, width: 640, height: 360 };
    expect(diaPunt({ x: 100, y: 50 }, vlak, dia)).toEqual({ x: 0, y: 0 });
    expect(diaPunt({ x: 420, y: 230 }, vlak, dia)).toEqual({ x: dia.breedte / 2, y: dia.hoogte / 2 });
    expect(diaPunt({ x: 740, y: 410 }, vlak, dia)).toEqual({ x: dia.breedte, y: dia.hoogte });
    // Ingezoomd tot dubbele grootte: hetzelfde deel van de dia.
    expect(diaPunt({ x: 100 + 320, y: 50 + 90 }, { ...vlak, width: 1280, height: 720 }, dia)).toEqual({ x: dia.breedte / 4, y: dia.hoogte / 8 });
    expect(diaPunt({ x: 99, y: 200 }, vlak, dia)).toBeNull();
    expect(diaPunt({ x: 300, y: 411 }, vlak, dia)).toBeNull();
    expect(diaPunt({ x: 300, y: 200 }, { ...vlak, width: 0 }, dia)).toBeNull();
  });

  it("zet het midden van het beeld op het neerzetpunt en houdt het binnen de dia", () => {
    const op = beeldKader({ breedte: 200, hoogte: 100 }, dia, 0, { x: 3000000, y: 2000000 });
    expect(op).toEqual({ x: 3000000 - 952500, y: 2000000 - 476250, width: 1905000, height: 952500 });
    const hoek = beeldKader({ breedte: 200, hoogte: 100 }, dia, 0, { x: 0, y: dia.hoogte });
    expect(hoek).toMatchObject({ x: 0, y: dia.hoogte - 952500 });
    const volgende = beeldKader({ breedte: 200, hoogte: 100 }, dia, 1, { x: 3000000, y: 2000000 });
    expect(volgende.x - op.x).toBe(365760);
  });

  it("plaatst neergezette beelden op de plek van loslaten, of in het midden naast de dia", () => {
    const vlak = { left: 0, top: 0, width: 1219.2, height: 685.8 };
    const { handle, addPicture } = presentatie();
    zetBeeldenOpDia(handle, 0, [beeld("a.png")], { punt: { x: 300, y: 200 }, vlak });
    expect(addPicture.mock.calls[0][1]).toMatchObject({ rect: beeldKader({ breedte: 200, hoogte: 100 }, dia, 0, { x: 3000000, y: 2000000 }) });
    zetBeeldenOpDia(handle, 0, [beeld("b.png")], { punt: { x: 5000, y: 200 }, vlak });
    expect(addPicture.mock.calls[1][1]).toMatchObject({ rect: beeldKader({ breedte: 200, hoogte: 100 }, dia) });
  });
});
