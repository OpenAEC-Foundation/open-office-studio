import { afterEach, describe, expect, it, vi } from "vitest";
import { decodeerEntiteiten } from "./html-boom";
import { htmlNaarTekst } from "./sanitizer";

describe("HTML-entiteiten in e-mail zonder DOMParser", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("laat onbekende namen uit Object.prototype letterlijk in de berichttekst staan", () => {
    vi.stubGlobal("DOMParser", undefined);
    const tekst = "&constructor; &toString; &CONSTRUCTOR; &valueOf; &hasOwnProperty; &onbekend;";
    expect(htmlNaarTekst(`<p>${tekst}</p>`)).toBe(tekst);
  });

  it("behoudt ook onbekende namen zonder puntkomma in een linkadres", () => {
    vi.stubGlobal("DOMParser", undefined);
    const adres = "https://mail.test/?a=1&constructor=2&toString=3";
    expect(htmlNaarTekst(`<a href="${adres}">Link</a>`)).toBe(`Link <${adres}>`);
  });

  it("decodeert bekende namen en numerieke waarden zoals voorheen", () => {
    expect(decodeerEntiteiten("&amp; &AmP; &COPY &eacute; &Tab;&NewLine;")).toBe("& & © é \t\n");
    expect(decodeerEntiteiten("&#65; &#x1F642; &#X41; &#0; &#xD800;")).toBe("A 🙂 A � �");
  });
});
