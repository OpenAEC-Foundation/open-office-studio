import { deflateSync, strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { herkenOdfVersleuteling, ontsleutelOdf } from "./odfVersleuteling";
import { bereidOpenen } from "./openen";
import { VerkeerdWachtwoord } from "./versleuteling";

const MIMETYPE = "application/vnd.oasis.opendocument.text";
const NS = "urn:oasis:names:tc:opendocument:xmlns:manifest:1.0";
const inhoud = strToU8(
  "<office:document-content>" + "<text:p>Geheim</text:p>".repeat(400) + "</office:document-content>",
);
const stijlen = strToU8("<office:document-styles/>");

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));

interface Opties {
  begin?: "SHA-256" | "SHA-1";
  controle?: boolean;
  algoritme?: string;
}

/** Versleutelt één onderdeel zoals het formaat voorschrijft en geeft de manifestregel erbij. */
async function versleutelOnderdeel(
  pad: string,
  data: Uint8Array,
  wachtwoord: string,
  { begin = "SHA-256", controle = true, algoritme }: Opties,
) {
  const zout = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(16));
  const beginsleutel = await crypto.subtle.importKey(
    "raw",
    await crypto.subtle.digest(begin, strToU8(wachtwoord)),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  const sleutel = await crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-1", salt: zout, iterations: 1000 },
    beginsleutel,
    { name: "AES-CBC", length: 256 },
    false,
    ["encrypt"],
  );
  const gecomprimeerd = deflateSync(data);
  // De opvulling van WebCrypto eindigt op het aantal opvulbytes, zoals vereist.
  const versleuteld = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-CBC", iv }, sleutel, gecomprimeerd),
  );
  const som = new Uint8Array(
    await crypto.subtle.digest("SHA-256", gecomprimeerd.subarray(0, 1024)),
  );
  const regel =
    `<manifest:file-entry manifest:full-path="${pad}" manifest:media-type="text/xml" manifest:size="${data.length}">` +
    `<manifest:encryption-data${controle ? ` manifest:checksum-type="${NS}#sha256-1k" manifest:checksum="${b64(som)}"` : ""}>` +
    `<manifest:algorithm manifest:algorithm-name="${algoritme ?? "http://www.w3.org/2001/04/xmlenc#aes256-cbc"}" manifest:initialisation-vector="${b64(iv)}"/>` +
    `<manifest:key-derivation manifest:key-derivation-name="PBKDF2" manifest:key-size="32" manifest:iteration-count="1000" manifest:salt="${b64(zout)}"/>` +
    `<manifest:start-key-generation manifest:start-key-generation-name="${begin === "SHA-256" ? "http://www.w3.org/2000/09/xmldsig#sha256" : "SHA1"}" manifest:key-size="${begin === "SHA-256" ? 32 : 20}"/>` +
    `</manifest:encryption-data></manifest:file-entry>`;
  return { versleuteld, regel };
}

async function versleuteldPakket(wachtwoord: string, opties: Opties = {}) {
  const a = await versleutelOnderdeel("content.xml", inhoud, wachtwoord, opties);
  const b = await versleutelOnderdeel("styles.xml", stijlen, wachtwoord, opties);
  const manifest =
    `<?xml version="1.0" encoding="UTF-8"?>\n<manifest:manifest xmlns:manifest="${NS}" manifest:version="1.3">\n` +
    ` <manifest:file-entry manifest:full-path="/" manifest:media-type="${MIMETYPE}"/>\n` +
    ` ${a.regel}\n ${b.regel}\n</manifest:manifest>`;
  return zipSync({
    mimetype: [strToU8(MIMETYPE), { level: 0 }],
    "content.xml": [a.versleuteld, { level: 0 }],
    "styles.xml": [b.versleuteld, { level: 0 }],
    "META-INF/manifest.xml": strToU8(manifest),
  });
}

describe("Versleuteld ODF-pakket", () => {
  it("ontsleutelt met het wachtwoord naar een gewoon pakket", async () => {
    const pakket = await versleuteldPakket("Geheim wachtwoord €");
    const herkend = herkenOdfVersleuteling(pakket)!;
    expect(herkend.onderdelen.map((o) => o.pad)).toEqual([
      "content.xml",
      "styles.xml",
    ]);
    const open = await ontsleutelOdf(herkend, "Geheim wachtwoord €");
    const bestanden = unzipSync(open);
    expect(Object.keys(bestanden)[0]).toBe("mimetype");
    expect(strFromU8(bestanden.mimetype)).toBe(MIMETYPE);
    expect(bestanden["content.xml"]).toEqual(inhoud);
    expect(bestanden["styles.xml"]).toEqual(stijlen);
    const manifest = strFromU8(bestanden["META-INF/manifest.xml"]);
    expect(manifest).not.toContain("encryption-data");
    expect(manifest).toContain('manifest:full-path="content.xml"');
    expect(herkenOdfVersleuteling(open)).toBeNull();
  });

  it("meldt een onjuist wachtwoord via de controlesom", async () => {
    const herkend = herkenOdfVersleuteling(await versleuteldPakket("goed"))!;
    await expect(ontsleutelOdf(herkend, "fout")).rejects.toBeInstanceOf(
      VerkeerdWachtwoord,
    );
  });

  it("werkt met een SHA-1-beginsleutel en zonder controlesom", async () => {
    const opties = { begin: "SHA-1", controle: false } as const;
    const herkend = herkenOdfVersleuteling(
      await versleuteldPakket("goed", opties),
    )!;
    expect(unzipSync(await ontsleutelOdf(herkend, "goed"))["content.xml"]).toEqual(
      inhoud,
    );
    await expect(ontsleutelOdf(herkend, "fout")).rejects.toBeInstanceOf(
      VerkeerdWachtwoord,
    );
  });

  it("geeft een duidelijke melding bij het oude schema", async () => {
    const pakket = await versleuteldPakket("goed", { algoritme: "Blowfish CFB" });
    expect(() => herkenOdfVersleuteling(pakket)).toThrow(/Blowfish CFB/);
  });

  it("laat onversleutelde pakketten en andere bestanden met rust", () => {
    const gewoon = zipSync({
      mimetype: strToU8(MIMETYPE),
      "content.xml": inhoud,
      "META-INF/manifest.xml": strToU8(
        `<manifest:manifest xmlns:manifest="${NS}"><manifest:file-entry manifest:full-path="content.xml"/></manifest:manifest>`,
      ),
    });
    expect(herkenOdfVersleuteling(gewoon)).toBeNull();
    expect(herkenOdfVersleuteling(zipSync({ "a.txt": strToU8("a") }))).toBeNull();
    expect(herkenOdfVersleuteling(strToU8("geen zip"))).toBeNull();
  });

  it("vraagt in de openroute om het wachtwoord, opnieuw na een fout", async () => {
    const pakket = await versleuteldPakket("goed");
    const docx = zipSync({
      "word/document.xml": strToU8("<w:document/>".repeat(900)),
    });
    const vragen: (string | undefined)[] = [];
    const antwoorden = ["fout", "goed"];
    let doorgegeven: Uint8Array | undefined;
    const resultaat = (await bereidOpenen("Brief.odt", pakket, {
      converteer: async (bytes) => {
        doorgegeven = bytes;
        return docx;
      },
      vraagWachtwoord: async (_naam, fout) => {
        vragen.push(fout);
        return antwoorden.shift() ?? null;
      },
    }))!;
    expect(vragen).toEqual([
      undefined,
      "Onjuist wachtwoord. Probeer het opnieuw.",
    ]);
    expect(unzipSync(doorgegeven!)["content.xml"]).toEqual(inhoud);
    expect(resultaat.bytes).toEqual(docx);
    expect(resultaat.bron).toEqual({ versleuteling: "odf" });
    expect(resultaat.rapport!.regels.map((r) => r.onderdeel)).toContain(
      "Wachtwoordbeveiliging",
    );
    const geannuleerd = await bereidOpenen("Brief.odt", pakket, {
      converteer: async () => docx,
      vraagWachtwoord: async () => null,
    });
    expect(geannuleerd).toBeNull();
  });
});
