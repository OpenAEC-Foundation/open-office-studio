/** De echte SDK-callbacks vernieuwen de projectie vóór afgeleide selectielezingen. */
import { readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const bron = readFileSync(process.env.OFFICE_CONTRACT_SDK ?? "node_modules/@betteroffice/docx-react/dist/index.mjs", "utf8");
const bestand = ts.createSourceFile("index.mjs", bron, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const callbacks = new Map<string, string>();
function bezoek(node: ts.Node) {
  if (ts.isVariableDeclaration(node) && ["jn", "Xn", "Ne", "_openaecVoorState"].includes(node.name.getText(bestand)) && node.initializer && ts.isCallExpression(node.initializer)) {
    const fn = node.initializer.arguments[0];
    if (fn && ts.isArrowFunction(fn)) {
      const naam = node.name.getText(bestand), tekst = fn.getText(bestand);
      if ((naam === "jn" && tekst.includes("Oe.incrementStateSeq")) || (naam === "Xn" && tekst.includes("r.inputPositionMap")) || (naam === "Ne" && tekst.includes("G.current.selectionChanged")) || naam === "_openaecVoorState") {
        if (callbacks.has(naam)) throw Error("Meer dan één passende projectiecallback");
        callbacks.set(naam, tekst);
      }
    }
  }
  ts.forEachChild(node, bezoek);
}
bezoek(bestand);
if (!callbacks.get("jn")?.includes("incrementStateSeq") || !callbacks.get("Xn")?.includes("r.inputPositionMap")) throw Error("De echte projectiecallbacks zijn niet uniek gevonden");

function proef() {
  let bronversie = "oud", gemaakt = 0;
  let cache = { epoch: 1, bronversie };
  const meldingen: string[] = [], afgelezen: string[] = [], vroegeLezingen: string[] = [], renders: (() => void)[] = [];
  const mt = { current: 1 };
  const lees = () => {
    if (cache.epoch !== mt.current) { cache = { epoch: mt.current, bronversie }; gemaakt++; }
    return cache;
  };
  const env = {
    mt, r: { session: { canUndo: () => true, canRedo: () => false, selection: () => null }, inputPositionMap: () => null },
    pt: { current: null }, c: null, kn: { current: null }, yt: "body", Vt: { current: null }, j: null,
    _n: { current: null }, Se: { current: null }, sn: { current: null }, Be: { current: null },
    Zn: () => { afgelezen.push(lees().bronversie); meldingen.push("selectie"); },
    Mn: () => meldingen.push("melding"),
    Oe: { incrementStateSeq: () => meldingen.push("status"), requestRender: () => { meldingen.push("renderverzoek"); renders.push(() => { lees(); }); } },
    fn: () => { meldingen.push("publicatie"); if (afgelezen.length) expect(afgelezen.at(-1)).toBe("nieuw"); },
    setTimeout: () => 1, clearTimeout: () => {},
    jn: undefined as unknown, D: undefined as unknown, _openaecBeforeStateRead: undefined as unknown,
    G: { current: null }, Jt: () => { vroegeLezingen.push(lees().bronversie); return { anchor: 4, head: 4 }; }, cr: () => {},
  };
  // Alleen de callbackfunctie uit de geïnstalleerde SDK; React en de editor blijven buiten deze contractproef.
  const maak = (tekst: string) => new Function("env", `with (env) { return (${tekst}); }`)(env);
  env.jn = maak(callbacks.get("jn")!);
  if (callbacks.has("_openaecVoorState")) env._openaecBeforeStateRead = maak(callbacks.get("_openaecVoorState")!);
  const sync = maak(callbacks.get("Xn")!) as (selectie: { anchor: number; head: number }, veranderd: boolean, reedsGemeld?: boolean, geenSelectie?: boolean, reden?: string) => void;
  env.D = sync;
  const invoerSync = maak(callbacks.get("Ne")!) as (veranderd: boolean, reedsGemeld?: boolean) => void;
  return { mt, meldingen, afgelezen, vroegeLezingen, lees, sync, invoerSync, jn: env.jn as (reden: string, veranderd: boolean) => void,
    wijzig: () => { bronversie = "nieuw"; }, publiceerInvoer: () => { bronversie = "nieuw"; mt.current++; },
    render: () => { for (const doe of renders.splice(0)) doe(); }, gemaakt: () => gemaakt,
  };
}

describe("projectie bij publicatie en renderaanmelding", () => {
  it("bouwt na invoer één verse projectie voor selectielezing en render, met behoud van beide epochs", () => {
    const p = proef(); p.publiceerInvoer(); p.sync({ anchor: 4, head: 4 }, true); p.render();
    expect(p.afgelezen).toEqual(["nieuw"]); expect(p.gemaakt()).toBe(1); expect(p.mt.current).toBe(3);
    expect(p.meldingen).toEqual(["selectie", "status", "renderverzoek", "publicatie", "melding"]);
  });
  it("neemt ook de eerdere displayselectielezing van de echte invoercomponent mee", () => {
    const p = proef(); p.publiceerInvoer(); p.invoerSync(true); p.render();
    expect(p.vroegeLezingen).toEqual(["nieuw"]); expect(p.afgelezen).toEqual(["nieuw"]);
    expect(p.gemaakt()).toBe(1); expect(p.mt.current).toBe(3);
    expect(p.meldingen).toEqual(["selectie", "status", "renderverzoek", "publicatie", "melding"]);
  });
  it("behoudt de al gemelde status door de invoercomponent heen", () => {
    const p = proef(); p.publiceerInvoer(); p.invoerSync(true, true); p.render();
    expect(p.vroegeLezingen).toEqual(["nieuw"]); expect(p.gemaakt()).toBe(1); expect(p.mt.current).toBe(2);
    expect(p.meldingen).toEqual(["selectie", "melding"]);
  });
  it("leest ook zonder voorafgaande invoerpublicatie meteen de gewijzigde bron", () => {
    const p = proef(); p.wijzig(); p.sync({ anchor: 4, head: 4 }, true, false, false, "remote"); p.render();
    expect(p.afgelezen).toEqual(["nieuw"]); expect(p.gemaakt()).toBe(1); expect(p.mt.current).toBe(2);
  });
  it("behoudt de zelfstandige invalidering bij een externe renderaanmelding", () => {
    const p = proef(); p.wijzig(); p.jn("remote", true); p.render();
    expect(p.lees().bronversie).toBe("nieuw"); expect(p.gemaakt()).toBe(1); expect(p.mt.current).toBe(2);
    expect(p.meldingen).toEqual(["status", "renderverzoek", "publicatie"]);
  });
  it("vernieuwt ook als de directe selectielezing bewust wordt overgeslagen", () => {
    const p = proef(); p.publiceerInvoer(); p.sync({ anchor: 4, head: 4 }, true, false, true); p.render();
    expect(p.lees().bronversie).toBe("nieuw"); expect(p.gemaakt()).toBe(1); expect(p.mt.current).toBe(3);
    expect(p.afgelezen).toEqual([]);
  });
  it("behoudt dezelfde projectie bij alleen selectie", () => {
    const p = proef(), oud = p.lees(); p.sync({ anchor: 4, head: 3 }, false); p.render();
    expect(p.lees()).toBe(oud); expect(p.gemaakt()).toBe(0); expect(p.mt.current).toBe(1);
    expect(p.meldingen).toEqual(["selectie", "melding"]);
  });
  it("verdubbelt een reeds gemelde verandering niet", () => {
    const p = proef(); p.publiceerInvoer(); p.sync({ anchor: 4, head: 4 }, true, true); p.render();
    expect(p.afgelezen).toEqual(["nieuw"]); expect(p.mt.current).toBe(2); expect(p.gemaakt()).toBe(1);
    expect(p.meldingen).toEqual(["selectie", "melding"]);
  });
});
