/** Source callback regression only: no DOM, app, system clipboard or browser. */
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import vm from "node:vm";
import ts from "typescript";
import { expect, it, vi } from "vitest";
import { leesPlakTekst, platteTekst, tabelUitKlembord } from "../../src/tekst/bewerken/plakopties";

function callbacks() {
  const file = "src/tekst/bewerken/TekstBewerken.tsx";
  const raw = readFileSync(file, "utf8");
  expect(raw.replaceAll("\r\n", "\n")).toBe(execFileSync("git", ["show", "ba7df995831e25f3cce9d7881062e13718dbddc3:" + file], { encoding: "utf8" }).replaceAll("\r\n", "\n"));
  const source = ts.createSourceFile(file, raw, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const effects: ts.ArrowFunction[] = [];
  function visit(n: ts.Node) {
    if (ts.isCallExpression(n) && n.expression.getText(source) === "useEffect" && ts.isArrowFunction(n.arguments[0]) && n.arguments[0].getText(source).includes("plakAlsTekst.current = Date.now()")) effects.push(n.arguments[0]);
    ts.forEachChild(n, visit);
  }
  visit(source); expect(effects).toHaveLength(1);
  // Compile the actual unchanged production callback, not a copied timer rule.
  const js = ts.transpileModule(`(${effects[0].getText(source)})`, { compilerOptions: { target: ts.ScriptTarget.ESNext } }).outputText;
  const keys = new Map(), events = new Map(), pending: (() => unknown)[] = [];
  let now = 10000;
  class Input { classList = { contains: () => true }; }
  const naPlakken = vi.fn(async () => {});
  vm.runInNewContext(js, {
    zichtbaar: true, plakAlsTekst: { current: 0 }, Date: { now: () => now }, HTMLElement: Input,
    window: { addEventListener: (k: string, f: unknown) => keys.set(k, f), removeEventListener() {} },
    document: { addEventListener: (k: string, f: unknown) => events.set(k, f), removeEventListener() {} },
    past: (_: string, e: { plain: boolean }) => e.plain,
    recent: { current: { zichtbaar: true, bewerkbaar: true } }, api: () => ({}),
    huidigBereik: () => ({ range: { story: "body", start: { paraId: "p1", offset: 0 } } }),
    leesPlakTekst, platteTekst, tabelUitKlembord,
    klembordBestanden: () => [], plakbareBeelden: () => null, leesContext: () => null,
    naPlakken, setTimeout: (f: () => unknown) => pending.push(f),
  })();
  async function paste() {
    events.get("paste")({ target: new Input(), clipboardData: { getData: (mime: string) => mime === "text/plain" ? "Rich text" : mime === "text/html" ? "<b>Rich text</b>" : "" } });
    while (pending.length) await pending.shift()!();
  }
  return { key: (plain: boolean) => keys.get("keydown")({ plain }), time: (value: number) => { now = value; }, paste, mode: () => naPlakken.mock.calls.map(args => (args as unknown[])[4]) };
}
it("applies plain-text intent only to that paste, then restores normal rich paste at 200ms", async () => {
  const c = callbacks(); c.key(true); await c.paste(); c.time(10200); c.key(false); await c.paste();
  expect(c.mode()).toEqual([true, false]);
});
it("control: a normal rich paste after expiry is not marked plain", async () => {
  const c = callbacks(); c.key(true); await c.paste(); c.time(11601); c.key(false); await c.paste();
  expect(c.mode()).toEqual([true, false]);
});
