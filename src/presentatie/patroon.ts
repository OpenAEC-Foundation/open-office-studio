/**
 * Patroonachtergronden voor de ingebouwde thema's (#78): een klein PNG-beeld
 * dat uit twee themawaarden wordt berekend, zodat een thema geen
 * afbeeldingsbestand hoeft mee te dragen.
 */
import { zlibSync } from "fflate";

export const PATRONEN = ["stippen", "diagonaal", "raster"] as const;
export type Patroon = (typeof PATRONEN)[number];

const CRC = (() => {
  const tabel = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tabel[n] = c >>> 0;
  }
  return tabel;
})();
function crc32(bytes: Uint8Array) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function blok(soort: string, data: Uint8Array) {
  const uit = new Uint8Array(12 + data.length),
    zicht = new DataView(uit.buffer);
  zicht.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) uit[4 + i] = soort.charCodeAt(i);
  uit.set(data, 8);
  zicht.setUint32(8 + data.length, crc32(uit.subarray(4, 8 + data.length)));
  return uit;
}
const rgb = (hex: string): [number, number, number] => {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error("kleur");
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** Een RGB-PNG van `breedte` × `hoogte`; `pixel` geeft per punt de kleur. */
export function maakPng(
  breedte: number,
  hoogte: number,
  pixel: (x: number, y: number) => [number, number, number],
) {
  const rij = breedte * 3 + 1,
    ruw = new Uint8Array(rij * hoogte);
  for (let y = 0; y < hoogte; y++)
    for (let x = 0; x < breedte; x++) ruw.set(pixel(x, y), y * rij + 1 + x * 3);
  const kop = new Uint8Array(13),
    zicht = new DataView(kop.buffer);
  zicht.setUint32(0, breedte);
  zicht.setUint32(4, hoogte);
  kop.set([8, 2, 0, 0, 0], 8);
  const delen = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    blok("IHDR", kop),
    blok("IDAT", zlibSync(ruw, { level: 9 })),
    blok("IEND", new Uint8Array()),
  ];
  const uit = new Uint8Array(delen.reduce((s, d) => s + d.length, 0));
  let pos = 0;
  for (const d of delen) {
    uit.set(d, pos);
    pos += d.length;
  }
  return uit;
}

/** Valt punt (x, y) op de lijnen of stippen van het patroon? Afmetingen voor een beeld van 640 breed. */
export function opPatroon(soort: Patroon, x: number, y: number, schaal = 1) {
  const s = (n: number) => n * schaal;
  if (soort === "stippen") {
    const dx = (x % s(32)) - s(16),
      dy = (y % s(32)) - s(16);
    return dx * dx + dy * dy <= s(3) * s(3);
  }
  if (soort === "diagonaal") return (x + y) % s(36) < s(3);
  return x % s(40) < s(2) || y % s(40) < s(2);
}

/** Het patroon als PNG voor een 16:9-dia: lijnen of stippen in `kleur` op `achtergrond`. */
export function patroonPng(
  soort: Patroon,
  achtergrond: string,
  kleur: string,
  breedte = 640,
) {
  const hoogte = Math.round((breedte * 9) / 16),
    schaal = breedte / 640,
    a = rgb(achtergrond),
    b = rgb(kleur);
  return maakPng(breedte, hoogte, (x, y) =>
    opPatroon(soort, x, y, schaal) ? b : a,
  );
}

/** Klein voorbeeld van het patroon als data-URL voor een themaknop. */
export function patroonDataUrl(
  soort: Patroon,
  achtergrond: string,
  kleur: string,
) {
  try {
    const png = patroonPng(soort, achtergrond, kleur, 160);
    let tekst = "";
    for (const b of png) tekst += String.fromCharCode(b);
    return `data:image/png;base64,${btoa(tekst)}`;
  } catch {
    return "";
  }
}
