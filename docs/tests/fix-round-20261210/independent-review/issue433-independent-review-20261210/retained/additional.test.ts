/** Exercise the actual production effect, with only event/editor boundaries replaced. */
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { expect, it, vi } from "vitest";
import { past } from "../../src/lint/sneltoetsen";
import { leesPlakTekst, platteTekst, tabelUitKlembord } from "../../src/tekst/bewerken/plakopties";

function writer() {
  const file = "src/tekst/bewerken/TekstBewerken.tsx";
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const effects: ts.ArrowFunction[] = [];
  let initial: string | undefined;
  function visit(n: ts.Node) {
    if (ts.isVariableDeclaration(n) && n.name.getText(source) === "plakAlsTekst" && n.initializer && ts.isCallExpression(n.initializer)) initial = n.initializer.arguments[0]?.getText(source);
    if (ts.isCallExpression(n) && n.expression.getText(source) === "useEffect" && ts.isArrowFunction(n.arguments[0]) && n.arguments[0].getText(source).includes("plakAlsTekst.current")) effects.push(n.arguments[0]);
    ts.forEachChild(n, visit);
  }
  visit(source); expect(effects).toHaveLength(1); expect(["0", "null"]).toContain(initial);
  const js = ts.transpileModule(`(${effects[0].getText(source)})`, { compilerOptions: { target: ts.ScriptTarget.ESNext } }).outputText;
  const keys = new Map<string, (e: unknown) => void>(), events = new Map<string, (e: unknown) => void>();
  const pending: (() => unknown)[] = [], dispatched: Paste[] = [];
  const intent: { current: number | null } = { current: initial === "0" ? 0 : null };
  const recent = { current: { zichtbaar: true, bewerkbaar: true } };
  let now = 10000, ready = true;
  class Transfer {
    private data = new Map<string, string>();
    getData(mime: string) { return this.data.get(mime) ?? ""; }
    setData(mime: string, value: string) { this.data.set(mime, value); }
  }
  class Input {
    constructor(private editor = true) {}
    classList = { contains: (name: string) => this.editor && name === "paged-editor__yrs-input" };
    dispatchEvent(e: Paste) { e.target = this; dispatched.push(e); events.get("paste")?.(e); return !e.defaultPrevented; }
  }
  class Paste {
    target: Input | null = null; defaultPrevented = false;
    clipboardData: Transfer;
    constructor(_type: string, options: { clipboardData: Transfer }) { this.clipboardData = options.clipboardData; }
    preventDefault() { this.defaultPrevented = true; }
    stopImmediatePropagation() {}
  }
  const naPlakken = vi.fn(async (..._args: unknown[]) => {});
  const sandbox = {
    zichtbaar: true, recent, plakAlsTekst: intent, Date: { now: () => now }, HTMLElement: Input,
    DataTransfer: Transfer, ClipboardEvent: Paste, past,
    window: { addEventListener: (k: string, f: (e: unknown) => void) => keys.set(k, f), removeEventListener: (k: string) => keys.delete(k) },
    document: { addEventListener: (k: string, f: (e: unknown) => void) => events.set(k, f), removeEventListener: (k: string) => events.delete(k) },
    api: () => ready ? {} : null,
    huidigBereik: (ref: unknown) => ref ? { range: { story: "body", start: { paraId: "p1", offset: 0 } } } : null,
    leesPlakTekst, platteTekst, tabelUitKlembord,
    klembordBestanden: () => [], plakbareBeelden: () => null, leesContext: () => null,
    naPlakken, setTimeout: (f: () => unknown) => pending.push(f),
  };
  const effect = vm.runInNewContext(js, sandbox) as () => (() => void) | undefined;
  let cleanup = effect();
  const rich = { "text/plain": "Rich text", "text/html": "<b>Rich text</b>" };
  return {
    key(plain = false, editor = true, meta = false, insert = false) {
      keys.get("keydown")?.({ target: new Input(editor), key: insert ? "Insert" : "v", code: insert ? "Insert" : "KeyV", ctrlKey: !meta && !insert, metaKey: meta, shiftKey: plain || insert, altKey: false });
    },
    async paste(data: Record<string, string> = rich, editor = true) {
      const transfer = new Transfer(); for (const [mime, text] of Object.entries(data)) transfer.setData(mime, text);
      const e = new Paste("paste", { clipboardData: transfer }); e.target = new Input(editor); events.get("paste")?.(e);
      while (pending.length) await pending.shift()!();
    },
    time(value: number) { now = value; }, ready(value: boolean) { ready = value; },
    editable(value: boolean) { recent.current.bewerkbaar = value; },
    visible(value: boolean) { cleanup?.(); recent.current.zichtbaar = sandbox.zichtbaar = value; cleanup = effect(); },
    modes: () => naPlakken.mock.calls.map(args => args[4]), dispatches: () => dispatched.length,
  };
}

it.each([
 {"text/html":"<b>Rich text</b>"},
 {"application/rtf":String.raw`{\rtf1\ansi {\b Rich} text}`},
])("ordinary rich-only normalization retains rich mode without any intent: %j", async data=>{
 const w=writer();await w.paste(data);expect(w.dispatches()).toBe(1);expect(w.modes()).toEqual([false]);
});
it.each([
 {"text/html":"<b>Rich text</b>"},
 {"application/rtf":String.raw`{\rtf1\ansi {\b Rich} text}`},
])("normal shortcut cancels unconsumed plain intent before rich-only redispatch: %j", async data=>{
 const w=writer();w.key(true);w.key();await w.paste(data);expect(w.dispatches()).toBe(1);expect(w.modes()).toEqual([false]);
});
it("read-only paste discards a previously armed intent",async()=>{
 const w=writer();w.key(true);w.editable(false);await w.paste();w.editable(true);await w.paste();expect(w.modes()).toEqual([false]);
});
it("keyboard event on an unrelated field clears previously armed intent",async()=>{
 const w=writer();w.key(true);w.key(false,false);await w.paste();expect(w.modes()).toEqual([false]);
});
