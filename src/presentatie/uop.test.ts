import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { unzipSync } from "fflate";
import { initWasm, openPresentation } from "@betteroffice/pptx";
import { bereidOpenen } from "../import/openen";
import { attr, kinderen, leesXml, pad } from "../grafieken/xml";
import { Pakket } from "../grafieken/pakket";
import { diaPaden } from "./overgangen";

it("UOF1 behoudt de twee expliciete rechthoekvullingen na bewerken en heropenen (#375)", async () => {
  const delen = unzipSync(
    readFileSync("docs/tests/uop-2026-11-23/retained/uop-runtime-result.zip"),
    {
      filter: (f) => ["source.uop", "converted.pptx"].includes(f.name),
    },
  );
  const doc = await bereidOpenen("slides.uop", delen["source.uop"], {
    converteer: async () =>
      process.env.OPENAEC_TEST_LEGACY_DIR
        ? readFileSync(process.env.OPENAEC_TEST_LEGACY_DIR + "/source.pptx")
        : delen["converted.pptx"],
  });
  const kleuren = (bytes: Uint8Array) => {
    const pakket = new Pakket(bytes);
    const dia = leesXml(pakket.lees(diaPaden(pakket)[2]));
    return kinderen(pad(dia, "cSld", "spTree"), "sp")
      .slice(1, 3)
      .map((v) =>
        attr(pad(v, "spPr", "solidFill", "srgbClr"), "val")?.toUpperCase(),
      );
  };
  expect(kleuren(doc!.bytes)).toEqual(["14213D", "046EFF"]);
  await initWasm(
    readFileSync(
      "node_modules/@betteroffice/pptx/dist/generated/pptx_wasm_bg.wasm",
    ),
  );
  const deck = openPresentation(doc!.bytes);
  const titel = deck.snapshot().slides[0].shapes[0].textStories[0];
  deck.insertText(titel.id, 0, "Test ");
  deck.undo();
  expect(kleuren(deck.save())).toEqual(["14213D", "046EFF"]);
  deck.redo();
  const opgeslagen = deck.save();
  expect(kleuren(opgeslagen)).toEqual(kleuren(doc!.bytes));
  const opnieuw = openPresentation(opgeslagen);
  expect(
    opnieuw
      .snapshot()
      .slides[0].shapes[0].textStories[0].paragraphs[0].runs.map((r) => r.text)
      .join(""),
  ).toMatch(/^Test /);
});
