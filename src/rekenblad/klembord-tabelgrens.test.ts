import { describe, expect, it } from "vitest";
import { KlembordTabelTeGroot, leesHtmlTabel } from "./klembordLogica";

it("negeert onzichtbare rijen en ruwe getallen in tabelcommentaar", () => {
  const getallen: unknown[] = [];
  expect(leesHtmlTabel(
    '<table><!-- <tr><td x:num="99">Verborgen</td></tr> -->' +
    '<tr><td x:num="2">2</td><td>Voor<!-- onzichtbaar -->na</td></tr></table>',
    (...cel) => getallen.push(cel),
  )).toEqual([["2", "Voorna"]]);
  expect(getallen).toEqual([[0, 0, 2]]);
});

it("laat commentaar met sluitende tabeltags de echte cellen niet afbreken", () => {
  expect(leesHtmlTabel(
    '<table><tr><td>A<!-- </td></tr></table><table><tr><td>Fout -->B</td><td>C</td></tr></table>',
  )).toEqual([["AB", "C"]]);
});

describe("één klembordtabel per plakbewerking (#20)", () => {
  it("plakt geen tweede tabel onder de eerste en leest daarvan geen ruwe getallen", () => {
    const getallen: unknown[] = [];
    const html =
      '<table><tr><td x:num="2">2</td><td>Eerste</td></tr></table>' +
      '<p>Tussenstuk</p><table><tr><td x:num="99">99</td><td>Tweede</td></tr></table>';
    expect(leesHtmlTabel(html, (...cel) => getallen.push(cel))).toEqual([
      ["2", "Eerste"],
    ]);
    expect(getallen).toEqual([[0, 0, 2]]);
  });
  it("begrenst ook een sluit-tag met witruimte en hoofdletters", () => {
    expect(
      leesHtmlTabel(
        "<TABLE><TR><TD>Eerste</TD></TR></TABLE >" +
          "<TABLE><TR><TD>Tweede</TD></TR></TABLE>",
      ),
    ).toEqual([["Eerste"]]);
  });
});

it("negeert tabelvoorbeelden in commentaar en attribuutwaarden bij het bepalen van de grens", () => {
  expect(
    leesHtmlTabel(
      "<!-- <table><tr><td>voorbeeld</td></tr></table> -->" +
        '<div title="<table>"></div><table><tr><td>Echte waarde</td></tr></table>' +
        "<table><tr><td>Tweede</td></tr></table>",
    ),
  ).toEqual([["Echte waarde"]]);
});

it("houdt geneste tabellen en attribuuttekst in de oorspronkelijke cel", () => {
  expect(leesHtmlTabel(
    '<table><tr title="<tr>"><td title="x > y">Voor <table><tr><td>binnen</td></tr></table> na</td>' +
    '<td title="<td>">Tweede</td></tr><tr><th>Volgende</th><td>Laatste</td></tr></table>',
  )).toEqual([["Voor binnen na", "Tweede"], ["Volgende", "Laatste"]]);
});

it("begrensde plakroutes weigeren het uitgevouwen bereik vóór het vullen van cellen", () => {
  const bron = '<table><tr><td rowspan="10" colspan="10" x:num="7">7</td></tr></table>';
  const getallen: number[] = [];
  expect(() => leesHtmlTabel(bron, (_, __, n) => getallen.push(n), { maxCellen: 90 }))
    .toThrow(KlembordTabelTeGroot);
  expect(getallen).toEqual([]);
  expect(leesHtmlTabel(bron, undefined, { maxCellen: 100 })?.at(-1)).toHaveLength(10);
});
