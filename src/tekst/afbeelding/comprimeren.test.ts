import { describe, expect, it } from "vitest";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { comprimeerAfbeeldingen, doelmaat, leesAfmetingen } from "./comprimeren";

/** PNG-kop met alleen de maten; de rest is opvulling. */
function png(breedte: number, hoogte: number, extra = 0) {
  const b = new Uint8Array(24 + extra);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, breedte);
  new DataView(b.buffer).setUint32(20, hoogte);
  return b;
}

/** JPEG met een JFIF-segment, eventueel een Exif-oriëntatie, en een SOF0. */
function jpeg(breedte: number, hoogte: number, orientatie?: number) {
  const exif =
    orientatie === undefined
      ? []
      : [0xff, 0xe1, 0, 30, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientatie, 0, 0];
  return new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, ...exif,
    0xff, 0xc0, 0, 11, 8, hoogte >> 8, hoogte & 255, breedte >> 8, breedte & 255, 1, 1, 0x11, 0,
    ...new Array(64).fill(0),
  ]);
}

const TYPEN = `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="xml" ContentType="application/xml"/></Types>`;
const RELS = `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/></Relationships>`;

const document = (media: Record<string, Uint8Array>) =>
  zipSync({
    "[Content_Types].xml": strToU8(TYPEN),
    "word/document.xml": strToU8("<w:document/>"),
    "word/_rels/document.xml.rels": strToU8(RELS),
    ...media,
  });

describe("afmetingen en doelmaat", () => {
  it("leest de maten uit een PNG- en een JPEG-kop", () => {
    expect(leesAfmetingen(png(4000, 3000))).toEqual({ mime: "image/png", breedte: 4000, hoogte: 3000 });
    expect(leesAfmetingen(jpeg(3000, 1500))).toEqual({ mime: "image/jpeg", breedte: 3000, hoogte: 1500 });
    expect(leesAfmetingen(jpeg(3000, 1500, 1))).toMatchObject({ breedte: 3000 });
    expect(leesAfmetingen(new Uint8Array([1, 2, 3, 4]))).toBeNull();
  });

  it("slaat een via Exif gedraaide JPEG over", () => {
    expect(leesAfmetingen(jpeg(3000, 1500, 6))).toBeNull();
  });

  it("verkleint alleen boven de grens, met behoud van verhouding", () => {
    expect(doelmaat(2000, 1500)).toBeNull();
    expect(doelmaat(800, 600)).toBeNull();
    expect(doelmaat(4000, 3000)).toEqual({ breedte: 2000, hoogte: 1500 });
    expect(doelmaat(1000, 5000)).toEqual({ breedte: 400, hoogte: 2000 });
    expect(doelmaat(30000, 2)).toEqual({ breedte: 2000, hoogte: 1 });
    expect(doelmaat(0, 5000)).toBeNull();
  });
});

describe("afbeeldingen comprimeren in het pakket", () => {
  it("vervangt alleen grote afbeeldingen en laat namen, relaties en inhoudstypen staan", async () => {
    const klein = png(800, 600, 50);
    const gedraaid = jpeg(3000, 1500, 6);
    const bytes = document({
      "word/media/image1.png": png(4000, 3000, 500),
      "word/media/image2.jpeg": jpeg(3000, 1500),
      "word/media/image3.png": klein,
      "word/media/image4.jpeg": gedraaid,
      // Een JPEG met een PNG-extensie blijft staan: het inhoudstype zou niet meer kloppen.
      "word/media/image5.png": jpeg(3000, 1500),
      "word/embeddings/image6.png": png(4000, 3000, 500),
    });
    const gevraagd: string[] = [];
    const uit = await comprimeerAfbeeldingen(bytes, async (_b, mime, breedte, hoogte) => {
      gevraagd.push(`${mime} ${breedte}x${hoogte}`);
      return mime === "image/png" ? png(breedte, hoogte) : jpeg(breedte, hoogte).slice(0, 24);
    });
    expect(gevraagd).toEqual(["image/png 2000x1500", "image/jpeg 2000x1000"]);
    expect(uit.aantal).toBe(2);
    const delen = unzipSync(uit.bytes);
    expect(Object.keys(delen).sort()).toEqual(Object.keys(unzipSync(bytes)).sort());
    expect(leesAfmetingen(delen["word/media/image1.png"])).toEqual({ mime: "image/png", breedte: 2000, hoogte: 1500 });
    expect(leesAfmetingen(delen["word/media/image2.jpeg"])).toEqual({ mime: "image/jpeg", breedte: 2000, hoogte: 1000 });
    expect(delen["word/media/image3.png"]).toEqual(klein);
    expect(delen["word/media/image4.jpeg"]).toEqual(gedraaid);
    expect(leesAfmetingen(delen["word/media/image5.png"])).toMatchObject({ breedte: 3000 });
    expect(leesAfmetingen(delen["word/embeddings/image6.png"])).toMatchObject({ breedte: 4000 });
    expect(strFromU8(delen["[Content_Types].xml"])).toBe(TYPEN);
    expect(strFromU8(delen["word/_rels/document.xml.rels"])).toBe(RELS);
  });

  it("laat het bestand ongemoeid als er niets kleiner wordt of het verkleinen mislukt", async () => {
    const bytes = document({ "word/media/image1.png": png(4000, 3000), "word/media/image2.jpeg": jpeg(3000, 1500) });
    const uit = await comprimeerAfbeeldingen(bytes, async (b, mime) => {
      if (mime === "image/jpeg") throw new Error("geen canvas");
      return new Uint8Array(b.length + 1);
    });
    expect(uit).toEqual({ bytes, aantal: 0 });
    expect(uit.bytes).toBe(bytes);
    // Geen geldig pakket: opslaan gaat toch door.
    const kapot = new Uint8Array([1, 2, 3]);
    expect((await comprimeerAfbeeldingen(kapot, async () => null)).bytes).toBe(kapot);
  });
});
