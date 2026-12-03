import { test } from "node:test";
import assert from "node:assert/strict";
import { maakNativeBronvolger } from "./native-bron.mjs";
function bron() {
  const fns = new Set(),
    alles = [];
  let stops = 0;
  return {
    onUpdate(f) {
      fns.add(f);
      alles.push(f);
      return () => {
        stops++;
        fns.delete(f);
      };
    },
    zend(origin = "local") {
      for (const f of [...fns]) f(new Uint8Array([1]), origin);
    },
    laatste: () => alles.at(-1),
    stops: () => stops,
    aantal: () => fns.size,
  };
}
test("bronmutatie trekt direct in en levert per gebeurtenis een nieuwe generatie", () => {
  const s = bron(),
    r = [],
    v = maakNativeBronvolger({ annuleer: (x) => r.push(x) });
  assert(v.bind(s));
  const a = v.lees().bron;
  s.zend();
  const b = v.lees().bron;
  s.zend("remote");
  assert.notEqual(a, b);
  assert.notEqual(b, v.lees().bron);
  assert.deepEqual(r, ["native-bronmutatie", "native-bronmutatie"]);
});
test("sessie A-B-A en late oude callback herleven nooit", () => {
  const a = bron(),
    b = bron(),
    r = [],
    v = maakNativeBronvolger({ annuleer: (x) => r.push(x) });
  v.bind(a);
  const oud = a.laatste(),
    t = v.lees().bron;
  v.bind(b);
  v.bind(a);
  assert.notEqual(t, v.lees().bron);
  const voor = r.length;
  oud(null, "remote");
  assert.equal(r.length, voor);
  assert.equal(a.aantal(), 1);
  assert.equal(b.aantal(), 0);
});
test("opnieuw binden aan dezelfde sessie geeft nieuw token en exact één abonnement", () => {
  const s = bron(),
    v = maakNativeBronvolger({ annuleer: () => {} });
  v.bind(s);
  const t = v.lees().bron;
  v.bind(s);
  assert.notEqual(t, v.lees().bron);
  assert.equal(s.stops(), 1);
  assert.equal(s.aantal(), 1);
  v.stop();
  v.stop();
  assert.equal(s.stops(), 2);
  assert.equal(v.lees(), null);
});
test("onbekende bron en falende abonnementen vallen dicht terug", () => {
  const r = [],
    v = maakNativeBronvolger({ annuleer: (x) => r.push(x) });
  assert(!v.bind({}));
  assert.throws(
    () =>
      v.bind({
        onUpdate() {
          throw Error("primair");
        },
      }),
    /primair/,
  );
  assert.equal(v.lees(), null);
  assert.throws(() => v.bind({ onUpdate() {} }), TypeError);
  assert.equal(v.lees(), null);
});
test("synchrone callback tijdens abonneren en herintreding ruimt oude inschrijving op", () => {
  const b = bron();
  let v,
    stop = 0;
  v = maakNativeBronvolger({ annuleer: () => {}, gewijzigd: () => v.bind(b) });
  const a = {
    onUpdate(f) {
      f(null, "remote");
      return () => stop++;
    },
  };
  assert(!v.bind(a));
  assert.equal(v.lees().sessie, b);
  assert.equal(stop, 1);
});
test("intrekking mag herintreden zonder oud gewijzigdbericht", () => {
  const a = bron(),
    b = bron();
  let v,
    count = 0;
  v = maakNativeBronvolger({
    annuleer: (reden) => {
      if (reden === "native-bronmutatie") v.bind(b);
    },
    gewijzigd: () => count++,
  });
  v.bind(a);
  a.zend();
  assert.equal(v.lees().sessie, b);
  assert.equal(count, 0);
});
test("herintreding tijdens vervanging houdt de nieuwste binding", () => {
  const a = bron(),
    b = bron(),
    c = bron();
  let v,
    eenmaal = true;
  v = maakNativeBronvolger({
    annuleer: (r) => {
      if (r === "sessie-vervangen" && eenmaal) {
        eenmaal = false;
        v.bind(c);
      }
    },
  });
  v.bind(a);
  assert(!v.bind(b));
  assert.equal(v.lees().sessie, c);
  assert.equal(a.aantal(), 0);
  assert.equal(b.aantal(), 0);
});
test("opruimen gebeurt ook bij intrekkingsfout; primaire fout blijft behouden", () => {
  const s = bron(),
    fout = Error("primair"),
    v = maakNativeBronvolger({
      annuleer: () => {
        throw fout;
      },
    });
  v.bind(s);
  assert.throws(
    () => v.stop(),
    (e) => e === fout,
  );
  assert.equal(s.aantal(), 0);
  assert.equal(v.lees(), null);
});
test("ook false, nul en undefined als foutwaarde blijven behouden", () => {
  for (const fout of [false, 0, undefined]) {
    const s = bron(),
      v = maakNativeBronvolger({
        annuleer: () => {
          throw fout;
        },
      });
    v.bind(s);
    assert.throws(
      () => v.stop(),
      (e) => e === fout,
    );
    assert.equal(s.aantal(), 0);
  }
});
test("abonnementsfout blijft leidend bij een tweede intrekkingsfout", () => {
  const fout = Error("abonnement"),
    v = maakNativeBronvolger({
      annuleer: () => {
        throw Error("opruiming");
      },
    });
  assert.throws(
    () =>
      v.bind({
        onUpdate() {
          throw fout;
        },
      }),
    (e) => e === fout,
  );
  assert.equal(v.lees(), null);
});
