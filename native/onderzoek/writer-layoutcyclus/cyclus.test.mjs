import { test } from "node:test";
import assert from "node:assert/strict";
import { maakLayoutcyclus } from "./cyclus.mjs";
const generaties = [
  "load",
  "generatie",
  "bron",
  "omgeving",
  "fonts",
  "media",
  "preview",
  "reserveringen",
  "viewport",
];
function fixture(extra = {}) {
  const s = {
    document: {},
    sessie: {},
    worker: {},
    ...Object.fromEntries(generaties.map((k) => [k, Symbol(k)])),
    layoutInput: "{}",
    extras: "{}",
  };
  const layout = {},
    frame = { layout, inhoud: 1 };
  const gepubliceerd = [];
  const c = maakLayoutcyclus({
    lees: () => s,
    controleerLayout: (x) => x === layout,
    controleerFrame: (x, b, l) =>
      x === frame && x.layout === l && x.inhoud === 1,
    controleerPayload: (x, b, f) => x === f,
    ...extra,
  });
  const tot = (fase, t = c.begin()) => {
    if (fase === "font-wacht") return t;
    assert(c.fontKlaar(t));
    if (fase === "font-klaar") return t;
    assert(c.startLayout(t));
    if (fase === "layout-wacht") return t;
    assert(c.layoutKlaar(t, layout));
    if (fase === "layout-klaar") return t;
    assert(c.startFrame(t));
    if (fase === "frame-wacht") return t;
    assert(c.frameKlaar(t, frame));
    return t;
  };
  return {
    s,
    c,
    layout,
    frame,
    gepubliceerd,
    tot,
    pub: (t) =>
      c.publiceer(
        t,
        (x) => x,
        (x) => gepubliceerd.push(x),
      ),
  };
}
test("font-wacht registreert meteen; alleen volledige actuele cyclus publiceert eenmaal", () => {
  const f = fixture(),
    t = f.c.begin();
  assert.equal(f.c.status(t).fase, "font-wacht");
  f.tot("frame-klaar", t);
  assert(f.pub(t));
  assert(!f.pub(t));
  assert.equal(f.gepubliceerd.length, 1);
});
for (const fase of [
  "font-wacht",
  "font-klaar",
  "layout-wacht",
  "layout-klaar",
  "frame-wacht",
  "frame-klaar",
])
  for (const veld of [
    "document",
    "sessie",
    "worker",
    ...generaties,
    "layoutInput",
    "extras",
  ]) {
    test(`${veld} wisselt tijdens ${fase}: geen oud resultaat of herleving`, () => {
      const f = fixture(),
        t = f.tot(fase),
        oud = f.s[veld];
      f.s[veld] =
        typeof oud === "symbol"
          ? Symbol(veld)
          : typeof oud === "string"
            ? '{"anders":1}'
            : {};
      const acties = {
        "font-wacht": () => f.c.fontKlaar(t),
        "font-klaar": () => f.c.startLayout(t),
        "layout-wacht": () => f.c.layoutKlaar(t, f.layout),
        "layout-klaar": () => f.c.startFrame(t),
        "frame-wacht": () => f.c.frameKlaar(t, f.frame),
        "frame-klaar": () => f.pub(t),
      };
      assert.equal(acties[fase](), false);
      f.s[veld] = oud;
      assert.equal(acties[fase](), false);
      assert.equal(f.gepubliceerd.length, 0);
    });
  }
test("bron A-B-A krijgt nieuwe gebeurtenistokens, ook zonder tussentijdse lezing", () => {
  const f = fixture(),
    t = f.tot("frame-klaar");
  f.s.bron = Symbol("B");
  f.s.bron = Symbol("A");
  assert(!f.pub(t));
});
test("nieuw begin en expliciete annulering verwerpen late font-, layout- en frameantwoorden", () => {
  for (const fase of [
    "font-wacht",
    "layout-wacht",
    "frame-wacht",
    "frame-klaar",
  ]) {
    const f = fixture(),
      t = f.tot(fase);
    f.c.annuleer("load");
    const n = f.c.begin();
    assert(!f.c.fontKlaar(t));
    assert(!f.c.layoutKlaar(t, f.layout));
    assert(!f.c.frameKlaar(t, f.frame));
    assert(!f.pub(t));
    assert(f.c.fontKlaar(n));
  }
});
test("eenzelfde binding na nieuw begin herleeft het oude token niet", () => {
  const f = fixture(),
    oud = f.tot("frame-klaar"),
    nieuw = f.c.begin();
  assert(!f.pub(oud));
  f.tot("frame-klaar", nieuw);
  assert(f.pub(nieuw));
});
test("verkeerde fase, vreemd token en gedupliceerde aflevering veranderen actieve cyclus niet", () => {
  const f = fixture(),
    t = f.c.begin();
  assert(!f.c.startFrame(t));
  assert(!f.c.fontKlaar({}));
  assert(!f.c.fontKlaar(null));
  assert(f.c.fontKlaar(t));
  assert(!f.c.fontKlaar(t));
  assert(f.c.startLayout(t));
  assert(!f.c.layoutKlaar(t, {}));
  assert(!f.c.layoutKlaar(t, f.layout));
  assert.equal(f.gepubliceerd.length, 0);
});
test("geen fallback zonder beide controles of met onbekende generatiewaarden", () => {
  assert.throws(() => maakLayoutcyclus({ lees: () => ({}) }), TypeError);
  const f = fixture();
  f.s.fonts = {};
  assert.equal(f.c.begin(), null);
});
test("gewijzigd framebewijs vóór commit wordt opnieuw geweigerd", () => {
  const f = fixture(),
    t = f.tot("frame-klaar");
  f.frame.inhoud = 2;
  assert(!f.pub(t));
  assert.equal(f.gepubliceerd.length, 0);
});
test("voorbereiding die bron of frame wijzigt publiceert niets", () => {
  for (const wijzig of [
    (f) => {
      f.s.bron = Symbol("nieuw");
    },
    (f) => {
      f.frame.inhoud = 3;
    },
  ]) {
    const f = fixture(),
      t = f.tot("frame-klaar");
    assert(
      !f.c.publiceer(
        t,
        (x) => {
          wijzig(f);
          return x;
        },
        () => {
          throw Error("Geen commit verwacht");
        },
      ),
    );
  }
});
test("asynchrone voorbereiding en async verifier tellen niet als bewijs", () => {
  const f = fixture(),
    t = f.tot("frame-klaar");
  assert(
    !f.c.publiceer(
      t,
      () => Promise.resolve(1),
      () => {
        throw Error("Geen commit verwacht");
      },
    ),
  );
  const g = fixture({ controleerLayout: async () => true }),
    u = g.tot("layout-wacht");
  assert(!g.c.layoutKlaar(u, g.layout));
});
test("verifier die herintreedt kan geen nieuwe cyclus overschrijven", () => {
  let f;
  f = fixture({
    controleerLayout: () => {
      f.c.begin();
      return true;
    },
  });
  const t = f.tot("layout-wacht");
  assert(!f.c.layoutKlaar(t, f.layout));
  assert(!f.c.status(t).actief);
});
test("leesfout faalt dicht; primaire bewijs-/voorbereidings-/commitfout blijft behouden", () => {
  const fout = Error("oorspronkelijke fout");
  assert.equal(
    fixture({
      lees: () => {
        throw fout;
      },
    }).c.begin(),
    null,
  );
  const f = fixture({
      controleerLayout: () => {
        throw fout;
      },
    }),
    t = f.tot("layout-wacht");
  assert.throws(
    () => f.c.layoutKlaar(t, f.layout),
    (x) => x === fout,
  );
  assert(!f.c.status(t).actief);
  for (const waar of ["voorbereiden", "commit"]) {
    const g = fixture(),
      u = g.tot("frame-klaar");
    assert.throws(
      () =>
        g.c.publiceer(
          u,
          () => {
            if (waar === "voorbereiden") throw fout;
            return g.frame;
          },
          () => {
            throw fout;
          },
        ),
      (x) => x === fout,
    );
    assert(!g.pub(u));
  }
});
test("publicatie mag herintreden maar consumeert oud token vóór callback", () => {
  const f = fixture(),
    t = f.tot("frame-klaar");
  let nieuw;
  assert(
    f.c.publiceer(
      t,
      (x) => x,
      () => {
        assert(!f.pub(t));
        nieuw = f.c.begin();
      },
    ),
  );
  assert(f.c.fontKlaar(nieuw));
});
test("herintreding in publicatieverifier stopt vóór verdere bewijslezing", () => {
  let herintreed = false,
    frames = 0,
    f;
  f = fixture({
    controleerLayout: () => {
      if (herintreed) f.c.begin();
      return true;
    },
    controleerFrame: () => {
      frames++;
      return true;
    },
  });
  const t = f.tot("frame-klaar");
  frames = 0;
  herintreed = true;
  assert(!f.pub(t));
  assert.equal(frames, 0);
});
test("fout in then-getter behoudt fout en verbruikt publicatiepoging", () => {
  const f = fixture(),
    t = f.tot("frame-klaar"),
    fout = Error("then-getter");
  assert.throws(
    () =>
      f.c.publiceer(
        t,
        () =>
          Object.defineProperty({}, "then", {
            get() {
              throw fout;
            },
          }),
        () => {
          throw Error("Geen commit verwacht");
        },
      ),
    (x) => x === fout,
  );
  assert(!f.pub(t));
});
test("andere voorbereide framepayload mag niet onder geldig framebewijs publiceren", () => {
  const f = fixture(),
    t = f.tot("frame-klaar");
  assert(
    !f.c.publiceer(
      t,
      () => ({ anderFrame: true }),
      () => {
        throw Error("Geen commit verwacht");
      },
    ),
  );
  assert(!f.pub(t));
});
test("payloadverifier die bron wijzigt of herintreedt stopt publicatie", () => {
  for (const wijzigen of [
    (f) => {
      f.s.bron = Symbol("nieuw");
    },
    (f) => {
      f.c.begin();
    },
  ]) {
    let f;
    f = fixture({
      controleerPayload: () => {
        wijzigen(f);
        return true;
      },
    });
    const t = f.tot("frame-klaar");
    assert(!f.pub(t));
    assert.equal(f.gepubliceerd.length, 0);
  }
});
