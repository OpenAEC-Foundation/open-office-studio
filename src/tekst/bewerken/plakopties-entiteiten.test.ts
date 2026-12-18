import { expect, it } from "vitest";
import { leesHtml, leesPlakTekst } from "./plakopties";

it("behoudt onbekende namen letterlijk bij plakken met alleen HTML", () => {
  const html = "<p>A <b>&constructor;</b> &Constructor; &onbekend; &amp; B</p>";
  const inhoud = leesPlakTekst((soort) => soort === "text/html" ? html : undefined);
  expect(inhoud).toEqual({ html, tekst: "A &constructor; &Constructor; &onbekend; & B" });
  const rijk = leesHtml(inhoud.html);
  expect(rijk.tekst).toBe(inhoud.tekst);
  expect(rijk.opmaak).toHaveLength(inhoud.tekst.length);
  expect(rijk.opmaak.filter((stijl) => stijl.bold)).toHaveLength("&constructor;".length);
  expect(rijk.opmaak[inhoud.tekst.indexOf("&Constructor;")]).toEqual({});
});

it("decodeert bekende namen en numerieke codes één keer en respecteert losse platte tekst", () => {
  const html = "<p>&LT;&aMp;&gt; &mdash; &euro; &#65;&#X1F600; &amp;lt;</p>";
  const bron: Record<string, string> = { "text/html": html };
  expect(leesPlakTekst((soort) => bron[soort]).tekst).toBe("<&> — € A😀 &lt;");
  bron["text/plain"] = "platte &amp; tekst";
  expect(leesPlakTekst((soort) => bron[soort])).toEqual({ html, tekst: "platte &amp; tekst" });
});
