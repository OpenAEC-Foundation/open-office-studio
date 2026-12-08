import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { herstelToetsselectie } from "../../scripts/tekstengine-compatibiliteit";
import { Toetskop } from "./gedeeld/toetskop";

const bron = readFileSync(new URL("../../node_modules/@betteroffice/docx-react/dist/index.mjs", import.meta.url), "utf8");

function proef() {
  const invoer = {} as HTMLElement;
  const document = Object.assign(new EventTarget(), { activeElement: invoer as HTMLElement | null });
  const vlak = { scrollTop: 500, ownerDocument: document } as unknown as HTMLElement;
  const kop = { story: "body", paraId: "einde", offset: 1172 };
  const huidig = { kop };
  const meting = { scroller: vlak, scrollTop: 500, toetskop: kop };
  const sessie = { version: () => "v1" };
  const volger = new Toetskop();
  const venster = () => ({ top: 200, bottom: 950, zoom: 2 });
  function teken(nieuw: boolean, voorlopig: boolean, boven: number, behouden = false) {
    return volger.toon(nieuw ? meting : null, sessie, huidig.kop, vlak, invoer, behouden, voorlopig, boven, boven + 16, venster);
  }
  return { document, vlak, sessie, huidig, teken, volger };
}

describe("zichtbare kop van een toetsenbordselectie", () => {
  it("laat de voorlopige kop staan en volgt hem zodra de doelpagina echt is getekend", () => {
    const p = proef();
    expect(p.teken(true, true, 932)).toBe(true);
    expect(p.vlak.scrollTop).toBe(500);
    expect(p.teken(false, false, 1134)).toBe(true);
    expect(p.vlak.scrollTop).toBe(624);
    expect(p.teken(false, false, 1134)).toBe(false);
  });

  it("schuift ook naar boven bij een omgekeerde selectie en eerbiedigt de documentzoom", () => {
    const p = proef();
    expect(p.teken(true, false, 180)).toBe(true);
    expect(p.vlak.scrollTop).toBe(466);
  });

  it.each(["wheel", "touchstart", "pointerdown", "keydown", "focusout"])("stopt bij %s vóór het nieuwe frame", (naam) => {
    const p = proef();
    p.teken(true, true, 900);
    p.document.dispatchEvent(new Event(naam));
    expect(p.teken(false, false, 1200)).toBe(false);
    expect(p.vlak.scrollTop).toBe(500);
  });

  it("verwerpt een verplaatste selectie, oude versie, andere focus of gewijzigde schuifstand", () => {
    for (const onderbreek of [
      (p: ReturnType<typeof proef>) => { p.sessie.version = () => "v2"; },
      (p: ReturnType<typeof proef>) => { p.huidig.kop = { ...p.huidig.kop, offset: 1171 }; },
      (p: ReturnType<typeof proef>) => { p.document.activeElement = null; },
      (p: ReturnType<typeof proef>) => { p.vlak.scrollTop = 470; },
      (p: ReturnType<typeof proef>) => { p.volger.stop(); },
    ]) {
      const p = proef();
      p.teken(true, true, 900);
      onderbreek(p);
      const oud = p.vlak.scrollTop;
      expect(p.teken(false, false, 1200)).toBe(false);
      expect(p.vlak.scrollTop).toBe(oud);
    }
  });

  it("laat muisselectie en expliciet behoud van de positie aan de engine", () => {
    const p = proef();
    expect(p.teken(false, false, 1200)).toBe(false);
    expect(p.teken(true, true, 1200, true)).toBe(false);
    expect(p.vlak.scrollTop).toBe(500);
  });

  it("koppelt de paginameting aan toetsenbordnavigatie in de vastgezette engine", () => {
    const code = herstelToetsselectie(bron);
    expect(code).toContain('Tt(anker,kop,true,(H||z)&&kop.story==="body")');
    expect(code).toContain("kies(H?Xe.anchor:kn,kn)");
    expect(code).toContain("x.displayList?.pages[X.pageIndex]?.unbuilt===true,mt,mt+Xe,Ma$1");
    expect(() => herstelToetsselectie(bron + bron)).toThrow();
  });
});
