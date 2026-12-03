import { describe, expect, it } from "vitest";
import { beeldsoort, cssPunt, maakBeeldNeerzetten, type Punt } from "./neerzetBeelden";
import { ONDERSTEUNDE_BEELDEN } from "./tekst/afbeelding/logica";

const lees = (tekst: string) => async () => new TextEncoder().encode(tekst);

/** Een editor die bijhoudt wat hij kreeg. */
function editor(neemtAan = true) {
  const gekregen: { punt: Punt; namen: string[]; soorten: string[] }[] = [];
  return {
    gekregen,
    ontvanger: (punt: Punt) =>
      neemtAan
        ? (bestanden: File[]) =>
            void gekregen.push({ punt, namen: bestanden.map((b) => b.name), soorten: bestanden.map((b) => b.type) })
        : null,
  };
}

describe("afbeeldingen slepen in de desktopapp (#17)", () => {
  it("herkent de beeldsoorten die een document opneemt", () => {
    for (const naam of ["a.png", "B.JPG", "c.jpeg", "d.gif", "e.bmp", "f.webp"])
      expect(ONDERSTEUNDE_BEELDEN).toContain(beeldsoort(naam));
    expect(beeldsoort("tekening.SVG")).toBe("image/svg+xml");
    for (const naam of ["b.tiff", "c.docx", "png", "map.png/leesmij"]) expect(beeldsoort(naam)).toBeNull();
  });

  it("rekent het schermpunt van de schil om naar CSS-pixels", () => {
    expect(cssPunt({ x: 300, y: 150 }, 1.5)).toEqual({ x: 200, y: 100 });
    expect(cssPunt({ x: 300, y: 150 }, 0)).toEqual({ x: 300, y: 150 });
  });

  it("voegt alle beelden in één keer in, op het punt en op volgorde", async () => {
    const neerzetten = maakBeeldNeerzetten();
    const doel = editor();
    neerzetten.meldAan(doel.ontvanger);
    neerzetten.noteer(["C:\\Foto's\\een.png", "/home/ik/twee.JPG"], { x: 400, y: 200 }, 2, 0);
    expect(await neerzetten.neem("een.png", lees("1"), 10)).toBe(true);
    expect(doel.gekregen).toEqual([]);
    expect(await neerzetten.neem("twee.JPG", lees("2"), 20)).toBe(true);
    expect(doel.gekregen).toEqual([
      { punt: { x: 200, y: 100 }, namen: ["een.png", "twee.JPG"], soorten: ["image/png", "image/jpeg"] },
    ]);
    // De neerzetting is verbruikt: dezelfde naam opent daarna gewoon.
    expect(await neerzetten.neem("een.png", lees("1"), 30)).toBe(false);
  });

  it("laat de app openen als er iets anders dan een afbeelding bij zit", async () => {
    const neerzetten = maakBeeldNeerzetten();
    const doel = editor();
    neerzetten.meldAan(doel.ontvanger);
    neerzetten.noteer(["foto.png", "brief.docx"], { x: 1, y: 1 }, 1, 0);
    expect(await neerzetten.neem("foto.png", lees("1"), 1)).toBe(false);
    expect(doel.gekregen).toEqual([]);
  });

  it("laat de app openen als er geen document onder het punt ligt", async () => {
    const neerzetten = maakBeeldNeerzetten();
    neerzetten.noteer(["foto.png", "logo.gif"], { x: 1, y: 1 }, 1, 0);
    expect(await neerzetten.neem("foto.png", lees("1"), 1)).toBe(false);
    const weigert = editor(false);
    neerzetten.meldAan(weigert.ontvanger);
    neerzetten.noteer(["foto.png", "logo.gif"], { x: 1, y: 1 }, 1, 0);
    expect(await neerzetten.neem("foto.png", lees("1"), 1)).toBe(false);
    // Ook het tweede beeld van die neerzetting gaat de gewone weg.
    expect(await neerzetten.neem("logo.gif", lees("2"), 2)).toBe(false);
  });

  it("vergeet een afgemelde editor en een verlopen neerzetting", async () => {
    const neerzetten = maakBeeldNeerzetten();
    const doel = editor();
    const meldAf = neerzetten.meldAan(doel.ontvanger);
    neerzetten.noteer(["foto.png"], { x: 1, y: 1 }, 1, 0);
    expect(await neerzetten.neem("foto.png", lees("1"), 60_000)).toBe(false);
    meldAf();
    neerzetten.noteer(["foto.png"], { x: 1, y: 1 }, 1, 0);
    expect(await neerzetten.neem("foto.png", lees("1"), 1)).toBe(false);
    expect(doel.gekregen).toEqual([]);
  });

  it("voegt na een leesfout de overige beelden toch in", async () => {
    const neerzetten = maakBeeldNeerzetten();
    const doel = editor();
    neerzetten.meldAan(doel.ontvanger);
    neerzetten.noteer(["goed.png", "kapot.png"], { x: 10, y: 10 }, 1, 0);
    expect(await neerzetten.neem("goed.png", lees("1"), 1)).toBe(true);
    await expect(
      neerzetten.neem(
        "kapot.png",
        async () => {
          throw new Error("onleesbaar");
        },
        2,
      ),
    ).rejects.toThrow("onleesbaar");
    expect(doel.gekregen.map((g) => g.namen)).toEqual([["goed.png"]]);
  });
});
