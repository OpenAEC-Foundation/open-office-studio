import { expect, it } from "vitest";
import { leesHtmlTabel } from "./klembordLogica";

it("behoudt onbekende HTML-entiteiten letterlijk, ook bij een geërfde objectnaam", () => {
  const html = "<table><tr><th>&constructor;</th><td>A &Constructor; &amp; &onbekend; B</td></tr></table>";
  expect(leesHtmlTabel(html)).toEqual([["&constructor;", "A &Constructor; & &onbekend; B"]]);
});

it("decodeert bekende namen en decimale en hexadecimale tekencodes precies één keer", () => {
  const html = "<table><tr><td>&lt;&AMP;&gt;&nbsp;&quot;&apos;&euro;&shy;</td><td>&#65;&#x1F600; &amp;lt;</td></tr></table>";
  expect(leesHtmlTabel(html)).toEqual([["<&> \"'€", "A😀 &lt;"]]);
});

it("behoudt de weergavetekst bij een afzonderlijke ruwe celwaarde", () => {
  const html = '<table><tr><td x:num="7">&constructor; &#55;</td></tr></table>';
  expect(leesHtmlTabel(html)).toEqual([["7"]]);
  expect(leesHtmlTabel(html, undefined, { weergavetekst: true })).toEqual([["&constructor; 7"]]);
});
