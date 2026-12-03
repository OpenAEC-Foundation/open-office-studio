import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { maakLayoutcyclus } from "./cyclus.mjs";
const root = process.cwd(),
  p = path.resolve(".local/integratiecontrole/layoutcyclus"),
  basis = path.resolve(".local/integratiecontrole"),
  sha = (x) => crypto.createHash("sha256").update(x).digest("hex");
const { verzegelFrame } = await import(
  pathToFileURL(path.join(basis, "bronbinding-adapter/adapter.mjs"))
);
const corpus = JSON.parse(
    fs.readFileSync(
      path.join(basis, "replica-paragraaf/corpus-met-projectie.json"),
    ),
  ),
  wasm = fs.readFileSync(process.argv[2]);
assert.equal(sha(wasm), process.argv[3]);
const label = process.argv[4];
assert.match(label, /^[a-z-]+$/);
const { preloadEditWasm, createEditSession } = await import(
  pathToFileURL(
    path.resolve("node_modules/@betteroffice/docx/dist/wasm-edit.mjs"),
  )
);
await preloadEditWasm(wasm);
const load = (x) => {
  const f = path.join(basis, x.origin ?? "replica-paragraaf", x.file),
    b = fs.readFileSync(f);
  assert.equal(sha(b), x.sha256);
  return b;
};
const req = JSON.stringify({ bodyStory: "body", renderEnv: {} }),
  extras = "{}",
  uit = [];
let id = 5100;
for (const kind of [
  "latin",
  "unicode",
  "alleen-delete",
  "alleen-opmaak",
  "acht-opeenvolgend",
]) {
  const sample = corpus.gevallen.find((x) => x.kind === kind);
  for (let i = 0; i < sample.stappen.length; i++)
    for (const fase of [
      "font-wacht",
      "layout-wacht",
      "frame-wacht",
      "frame-klaar",
    ]) {
      const s = createEditSession(++id);
      try {
        s.load(load(sample.initial));
        s.set_local_lowering(true);
        for (let j = 0; j < i; j++)
          s.apply_update_with_inference(load(sample.stappen[j].update));
        const context = {
          document: {},
          sessie: s,
          worker: {},
          ...Object.fromEntries(
            [
              "load",
              "generatie",
              "bron",
              "omgeving",
              "fonts",
              "media",
              "preview",
              "reserveringen",
              "viewport",
            ].map((k) => [k, Symbol(k)]),
          ),
          layoutInput: req,
          extras,
        };
        const bekend = new WeakMap(),
          maakBewijs = () => {
            const q = verzegelFrame(s, req, extras, () => "component-omgeving");
            bekend.set(q, { bytes: sha(q.bytes), bron: context.bron });
            return q;
          };
        const geldig = (q) => {
          const b = q && bekend.get(q);
          return (
            !!b &&
            b.bron === context.bron &&
            b.bytes === sha(q.bytes) &&
            sha(q.staat) === sha(s.encode_state()) &&
            sha(q.vector) === sha(s.encode_state_vector())
          );
        };
        const c = maakLayoutcyclus({
            lees: () => context,
            controleerLayout: geldig,
            controleerFrame: (q, b, l) => q === l && geldig(q),
            controleerPayload: (q, b, f) => q === f && geldig(q),
          }),
          sink = [];
        const oudWarm = maakBewijs();
        const t = c.begin();
        let oud = oudWarm;
        if (fase !== "font-wacht") {
          s.layout_font_requirements_json(req);
          assert(c.fontKlaar(t));
          assert(c.startLayout(t));
        }
        if (["frame-wacht", "frame-klaar"].includes(fase)) {
          oud = maakBewijs();
          assert(c.layoutKlaar(t, oud));
          assert(c.startFrame(t));
        }
        if (fase === "frame-klaar") assert(c.frameKlaar(t, oud));
        const voor = {
          staat: sha(s.encode_state()),
          vector: sha(s.encode_state_vector()),
        };
        // De adapter moet dit token voor elke echte mutatie vervangen, ook bij gelijke vector.
        context.bron = Symbol("mutatie");
        s.apply_update_with_inference(load(sample.stappen[i].update));
        const e = sample.stappen[i];
        assert.equal(sha(s.encode_state()), e.state_sha256);
        assert.equal(sha(s.encode_state_vector()), e.vector_sha256);
        assert.equal(sha(s.story_segments("body")), e.body_sha256);
        const na = {
          staat: sha(s.encode_state()),
          vector: sha(s.encode_state_vector()),
        };
        const actie = {
          "font-wacht": () => c.fontKlaar(t),
          "layout-wacht": () => c.layoutKlaar(t, oud),
          "frame-wacht": () => c.frameKlaar(t, oud),
          "frame-klaar": () =>
            c.publiceer(
              t,
              (x) => x,
              (x) => sink.push(x),
            ),
        }[fase];
        assert.equal(actie(), false);
        assert.equal(sink.length, 0);
        // Een rauw frame zonder een bekende, verse layoutproducent krijgt geen bewijs.
        const rauw = {
          bytes: Uint8Array.from(s.build_display_list_frame(extras, 0)),
          staat: s.encode_state(),
          vector: s.encode_state_vector(),
        };
        const afgewezen = c.begin();
        assert(c.fontKlaar(afgewezen));
        assert(c.startLayout(afgewezen));
        assert.equal(c.layoutKlaar(afgewezen, rauw), false);
        const nieuw = c.begin();
        s.layout_font_requirements_json(req);
        assert(c.fontKlaar(nieuw));
        assert(c.startLayout(nieuw));
        const q = maakBewijs();
        assert(c.layoutKlaar(nieuw, q));
        assert(c.startFrame(nieuw));
        assert(c.frameKlaar(nieuw, q));
        assert(
          c.publiceer(
            nieuw,
            (x) => x,
            (x) => sink.push(x),
          ),
        );
        assert.equal(sink.length, 1);
        assert(
          !c.publiceer(
            nieuw,
            (x) => x,
            (x) => sink.push(x),
          ),
        );
        assert.equal(sha(s.encode_state()), na.staat);
        assert.equal(sha(s.encode_state_vector()), na.vector);
        uit.push({
          kind,
          stap: i,
          fase,
          oude_cyclus_afgewezen: true,
          onbekend_rauw_frame_afgewezen: true,
          nieuwe_cyclus_eenmaal_gepubliceerd: true,
          voor,
          na,
        });
      } finally {
        s.free();
      }
    }
}
const dels = uit.filter((x) => x.kind === "alleen-delete");
assert.equal(dels.length, 4);
assert(
  dels.every(
    (x) => x.voor.vector === x.na.vector && x.voor.staat !== x.na.staat,
  ),
);
fs.writeFileSync(
  path.join(p, label + ".json"),
  JSON.stringify(
    {
      geslaagd: true,
      wasm_sha256: sha(wasm),
      local_lowering: true,
      gevallen: uit.length,
      delete_zelfde_vector_andere_bron: true,
      uit,
      grens:
        "Echte Wasm-bronmutaties en expliciete verse layout/frameproducent in componentproef. Generatietokens/bewijsregister door proefadapter geleverd; geen native workerproducer of visuele/snelheidsacceptatie.",
    },
    null,
    2,
  ) + "\n",
);
console.log({ geslaagd: true, gevallen: uit.length });
