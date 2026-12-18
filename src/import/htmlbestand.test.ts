import { strFromU8, unzipSync } from "fflate";
import { expect, it } from "vitest";
import { decodeerEntiteiten } from "./htmlbestand";
import { zetTekstOm } from "./tekstimport";

it("behoudt onbekende HTML-entiteiten met namen van objecteigenschappen in DOCX", () => {
  const tekst =
    "&constructor; &toString; &CONSTRUCTOR; &valueOf; &hasOwnProperty; &onbekend; &constructor";
  const { bytes } = zetTekstOm(
    "html",
    new TextEncoder().encode(`<p>${tekst}</p>`),
  );
  const xml = strFromU8(unzipSync(bytes)["word/document.xml"]);
  expect(xml).toContain(tekst.replaceAll("&", "&amp;"));
});

it("behoudt de voorrang van exacte namen, kleine letters en numerieke HTML-entiteiten", () => {
  expect(
    decodeerEntiteiten(
      "&Eacute; &eacute; &EACUTE; &amp &#65; &#x1F600; &#0; &#xD800;",
    ),
  ).toBe("É é é & A 😀 � �");
});
