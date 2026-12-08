import { describe, expect, it } from "vitest";
import type { YrsSession, YrsStoryRange } from "@betteroffice/docx/yrs";
import { kopieerTekstHtml } from "./kopieerTekst";
import {
  tabelUitKlembord,
  cssGrootte,
  cssKleur,
  cssUitlijning,
  koppelAlineas,
  kopStijl,
  deltaUitHtml,
  heeftHtmlOpmaak,
  htmlUitKlembord,
  leesPlakTekst,
  koppelOpmaak,
  leesHtml,
  platteTekst,
  stukken,
  zelfdeDelta,
} from "./plakopties";
it("behoudt klembordopmaak bij CRLF, zonder tekstverschillen te negeren", () => {
  const ruweAlinea = (paraId: string, text: string, attributes = {}) => [
    { kind: "text", text, attributes },
    { kind: "pilcrow", paraId, properties: {} },
  ];
  const sessie = {
    paragraphSpans: () => [{ paraId: "p1" }, { paraId: "p2" }],
    storySegmentUnits: () => [ruweAlinea("p1", "Bold", { bold: true }), ruweAlinea("p2", "Italic", { italic: true })],
  } as unknown as YrsSession;
  const bereik = {
    story: "body",
    start: { paraId: "p1", offset: 0 },
    end: { paraId: "p2", offset: 6 },
  } as unknown as YrsStoryRange;
  const html = kopieerTekstHtml(sessie, bereik, "Bold\r\nItalic");
  expect(html).toBeTruthy();
  const inhoud = leesHtml(html!);
  expect(inhoud.tekst).toBe("Bold\nItalic");
  expect(inhoud.opmaak[0]).toMatchObject({ bold: true });
  expect(inhoud.opmaak[5]).toMatchObject({ italic: true });
  expect(kopieerTekstHtml(sessie, bereik, "Bold\r\nAnother")).toBeNull();
});

describe("plakopties: HTML lezen", () => {
  it("leest nadruk, kleur en grootte per teken", () => {
    const html =
      '<html><body><!--StartFragment--><p>Een <b>vet</b> en <span style="color:#c00000;font-size:16pt;font-family:&quot;Source Serif 4&quot;, serif">rood</span></p><!--EndFragment--></body></html>';
    const gelezen = leesHtml(html);
    expect(gelezen.tekst).toBe("Een vet en rood");
    expect(gelezen.opmaak[4]).toEqual({ bold: true });
    expect(gelezen.opmaak[11]).toEqual({ color: "C00000", fontSize: 16, fontFamily: "Source Serif 4" });
    expect(gelezen.opmaak[0]).toEqual({});
    expect(heeftHtmlOpmaak(gelezen)).toBe(true);
  });

  it("maakt van blokken regels en voegt witruimte samen", () => {
    const gelezen = leesHtml("<p>a\n  b</p><p><i>c</i><br>d</p><ul><li>e</li></ul>");
    expect(gelezen.tekst).toBe("a b\nc\nd\ne");
    expect(gelezen.opmaak[4]).toEqual({ italic: true });
  });

  it("slaat style- en scriptinhoud over en ontcijfert entiteiten", () => {
    const gelezen = leesHtml("<style>p{color:red}</style><p>A&amp;B&nbsp;&#8364;</p>");
    expect(gelezen.tekst).toBe("A&B €");
    expect(heeftHtmlOpmaak(gelezen)).toBe(false);
  });

  it("kent CSS-kleuren en -groottes", () => {
    expect(cssKleur("rgb(255, 0, 16)")).toBe("FF0010");
    expect(cssKleur("#abc")).toBe("AABBCC");
    expect(cssKleur("red")).toBe("FF0000");
    expect(cssKleur("var(--x)")).toBeUndefined();
    expect(cssGrootte("16px")).toBe(12);
    expect(cssGrootte("11pt")).toBe(11);
    expect(cssGrootte("2em")).toBe(22);
  });

  it("koppelt de opmaak aan de geplakte tekst, ook met andere witruimte", () => {
    const bron = leesHtml("<p><b>Kop</b></p><p>tekst <i>schuin</i></p>");
    const geplakt = "Kop\n\ntekst  schuin";
    const per = koppelOpmaak(geplakt, bron);
    expect(per[0]).toEqual({ bold: true });
    expect(per[2]).toEqual({ bold: true });
    expect(per[5]).toEqual({});
    expect(per[geplakt.length - 1]).toEqual({ italic: true });
  });

  it("maakt delta's: volledig voor ‘behouden’, alleen nadruk voor ‘samenvoegen’", () => {
    const o = { bold: true, color: "FF0000", fontSize: 14 };
    expect(deltaUitHtml(o)).toEqual({
      bold: true,
      italic: false,
      underline: false,
      strike: false,
      color: { rgb: "FF0000" },
      fontSize: 14,
    });
    expect(deltaUitHtml(o, true)).toEqual({ bold: true, italic: false, underline: false });
  });

  it("deelt een reeks op in stukken met gelijke opmaak", () => {
    const deltas = [{ bold: true }, { bold: true }, null, { italic: true }];
    expect(stukken(deltas, zelfdeDelta).map((s) => [s.begin, s.eind])).toEqual([
      [0, 2],
      [2, 3],
      [3, 4],
    ]);
  });

  it("normaliseert regeleinden", () => {
    expect(platteTekst("a\r\nb\rc")).toBe("a\nb\nc");
  });
});

describe("tabel uit het klembord", () => {
  const rekenblad =
    '<html><body><table><tr><td>Naam</td><td x:num="12">12</td></tr><tr><td>Peer &amp; appel</td><td>3,5</td></tr></table></body></html>';
  it("leest de cellen van een tabel", () => {
    expect(tabelUitKlembord(rekenblad)).toEqual([
      ["Naam", "12"],
      ["Peer & appel", "3,5"],
    ]);
  });
  it("keeps the displayed date and percentage with independent cell formatting", () => {
    const cells: {r:number; c:number; text:string; style:unknown}[] = [];
    const result = tabelUitKlembord('<table><tr><td x:num="45000" style="font-weight:bold">15 Mar</td><td sdval="0.125"><i>12.5%</i></td></tr></table>',
      (r, c, cel) => cells.push({r, c, text: cel.bron!.tekst, style: cel.bron!.opmaak[0]}));
    expect(result).toEqual([["15 Mar", "12.5%"]]);
    expect(cells).toMatchObject([{r:0,c:0,style:{bold:true}}, {r:0,c:1,style:{italic:true}}]);
  });
  it("één cel blijft tekst", () => {
    expect(tabelUitKlembord("<table><tr><td>42</td></tr></table>")).toBeNull();
  });
  it("tekst buiten de tabel: gewoon plakken (niets kwijt)", () => {
    expect(tabelUitKlembord("<p>Inleiding</p><table><tr><td>a</td><td>b</td></tr></table>")).toBeNull();
  });
  it("geen tabel", () => {
    expect(tabelUitKlembord("<p>a</p>")).toBeNull();
  });
});

describe("plakopties: RTF van het klembord", () => {
  const klembord = (inhoud: Record<string, string>) => (soort: string) => inhoud[soort];
  const rtf =
    String.raw`{\rtf1\ansi\ansicpg1252{\colortbl;\red192\green0\blue0;}` +
    String.raw`\pard Een {\b vet} {\i cursief} {\ul onder}\ulnone  {\cf1\fs32 rood} caf\'e9 a<b\par ` +
    String.raw`\pard {\listtext\'95\tab}punt\par }` +
    "\0";

  it("zet RTF om als er geen HTML is; de opmaak blijft per teken behouden", () => {
    const html = htmlUitKlembord(klembord({ "text/rtf": rtf, "text/plain": "x" }));
    const gelezen = leesHtml(html);
    expect(gelezen.tekst.split("\n")[0]).toBe("Een vet cursief onder rood café a<b");
    expect(gelezen.opmaak[4]).toEqual({ bold: true });
    expect(gelezen.opmaak[8]).toEqual({ italic: true });
    expect(gelezen.opmaak[16]).toEqual({ underline: true });
    expect(gelezen.opmaak[22]).toEqual({ color: "C00000", fontSize: 16 });
    expect(gelezen.tekst).toContain("punt");
    expect(heeftHtmlOpmaak(gelezen)).toBe(true);
  });

  it("levert de engine bij uitsluitend RTF ook de invoertekst", () => {
    const { html, tekst } = leesPlakTekst(klembord({ "application/rtf": String.raw`{\rtf1\ansi {\b Hallo} wereld}` }));
    expect(tekst).toBe("Hallo wereld");
    expect(heeftHtmlOpmaak(leesHtml(html))).toBe(true);
    expect(leesPlakTekst(klembord({ "text/plain": "andere tekst", "text/html": "<b>rijk</b>" })).tekst).toBe("andere tekst");
  });

  it("verkiest de HTML van het klembord boven RTF", () => {
    expect(htmlUitKlembord(klembord({ "text/html": "<p>a</p>", "text/rtf": rtf }))).toBe("<p>a</p>");
  });

  it("geeft niets zonder HTML en RTF, of bij onleesbare RTF", () => {
    expect(htmlUitKlembord(klembord({ "text/plain": "a" }))).toBe("");
    expect(htmlUitKlembord(klembord({ "text/rtf": "geen rtf" }))).toBe("");
  });

  it("maakt van een RTF-tabel een tabel om te plakken", () => {
    const tabel =
      String.raw`{\rtf1\ansi\trowd\cellx1000\cellx2000\pard\intbl A1\cell {\b B1}\cell\row ` +
      String.raw`\trowd\cellx1000\cellx2000\pard\intbl A2\cell B2\cell\row}`;
    expect(tabelUitKlembord(htmlUitKlembord(klembord({ "text/rtf": tabel })))).toEqual([
      ["A1", "B1"],
      ["A2", "B2"],
    ]);
  });
});

describe("plakopties: alineaopmaak uit HTML", () => {
  it("leest koppen, opsommingen, nummering en uitlijning per regel", () => {
    const bron = leesHtml(
      '<h1>Titel</h1><p style="text-align:center">Midden</p><ul><li>Een</li><li>Twee<ol><li>Sub</li></ol></li></ul><p align="right">Rechts</p><h3 style="text-align: justify">Kop drie</h3>',
    );
    expect(bron.tekst).toBe("Titel\nMidden\nEen\nTwee\nSub\nRechts\nKop drie");
    expect(bron.alineas).toEqual([
      { kop: 1 },
      { uitlijning: "center" },
      { lijst: "bullet", lijstNiveau: 0 },
      { lijst: "bullet", lijstNiveau: 0 },
      { lijst: "decimal", lijstNiveau: 1 },
      { uitlijning: "right" },
      { kop: 3, uitlijning: "both" },
    ]);
  });

  it("geeft uitlijning door aan blokken in een uitgelijnd blok en een lijst aan alinea's in een lijstpunt", () => {
    const bron = leesHtml('<div style="text-align:center"><p>A</p><p>B</p></div><ol><li><p>C</p></li></ol>');
    expect(bron.alineas).toEqual([
      { uitlijning: "center" },
      { uitlijning: "center" },
      { lijst: "decimal", lijstNiveau: 0 },
    ]);
  });

  it("alleen alineaopmaak telt ook als opmaak", () => {
    expect(heeftHtmlOpmaak(leesHtml("<ul><li>punt</li></ul>"))).toBe(true);
    expect(heeftHtmlOpmaak(leesHtml("<p>gewoon</p>"))).toBe(false);
    expect(heeftHtmlOpmaak(leesHtml('<p style="text-align:left">links</p>'))).toBe(false);
  });

  it("koppelt geplakte alinea's op tekst aan de HTML-regels", () => {
    const bron = leesHtml("<h2>Kop</h2><p></p><ul><li>Een  punt</li></ul>");
    expect(koppelAlineas(["Kop", "", "Een punt", "onbekend"], bron)).toEqual([
      { kop: 2 },
      undefined,
      { lijst: "bullet", lijstNiveau: 0 },
      undefined,
    ]);
  });

  it("zet CSS-uitlijning en kopniveaus om", () => {
    expect(cssUitlijning("justify")).toBe("both");
    expect(cssUitlijning("END")).toBe("right");
    expect(cssUitlijning("inherit")).toBeUndefined();
    expect(kopStijl(2)).toBe("Heading2");
    expect(kopStijl(9)).toBe("Heading6");
  });
});
