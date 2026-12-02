import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import ts from "typescript";

// Toets de echte vastgezette SDK-wachtrij en opdrachtgate. Bij een SDK-update
// moet de bronherkenning opnieuw worden beoordeeld; geen nagemaakte wachtrij.
const bron = readFileSync("node_modules/@betteroffice/docx-react/dist/index.mjs", "utf8");
const bestand = ts.createSourceFile("sdk.js", bron, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
let klasse = "", classificatie = "", invoercallback = "";
function bezoek(n: ts.Node) {
  if (ts.isVariableDeclaration(n) && n.name.getText(bestand) === "Xs" && n.initializer && ts.isClassExpression(n.initializer)) klasse = n.initializer.getText(bestand);
  if (ts.isFunctionDeclaration(n) && n.name?.text === "heeftMuterendeInvoer") classificatie = n.getText(bestand);
  if (ts.isVariableDeclaration(n) && n.name.getText(bestand) === "_openaecHistorieWacht" && n.initializer && ts.isCallExpression(n.initializer)) invoercallback = n.initializer.arguments[0].getText(bestand);
  ts.forEachChild(n, bezoek);
}
bezoek(bestand);
if (!klasse || !classificatie || !invoercallback) throw new Error("SDK-historiewachtrij niet herkenbaar");
type Wachtrij = {
  enqueue: (actie: () => unknown, mutatie?: boolean) => void;
  run: <T>(actie: (fout: boolean) => T, grens?: number) => Promise<T>;
  hasPending: () => boolean;
  hasPendingHistoryInput: () => boolean;
  failureCheckpoint: () => number;
  flush: (grens?: number) => Promise<void>;
  captureInteractionEpoch: () => number;
  advanceInteractionEpoch: () => void;
  isInteractionEpochCurrent: (epoch: number) => boolean;
};
const Queue = Function("b$1", `return (${klasse})`)((o: Record<string, unknown>, k: string, v: unknown) => { o[k] = v; }) as new (fout: (e: unknown) => void, melding?: (wacht: boolean) => void) => Wachtrij;
const kanMuteren = Function(`return (${classificatie})`)() as (e: { kind: string }) => boolean;
function uitstel() {
  let klaar!: () => void;
  const belofte = new Promise<void>(r => { klaar = r; });
  return { belofte, klaar };
}
const tick = () => new Promise<void>(r => setTimeout(r, 0));
function proef() {
  const fouten = vi.fn(), meldingen: [boolean, boolean, boolean][] = [];
  const q = new Queue(fouten, wacht => meldingen.push([wacht, q.hasPending(), q.hasPendingHistoryInput()]));
  return { q, fouten, meldingen };
}

describe("geschiedenis los van alleen wachtende selectie", () => {
  it("blijft selectie flushen zonder geschiedenis beschikbaar te verklaren", async () => {
    const { q, meldingen } = proef(), selectie = uitstel();
    q.enqueue(() => selectie.belofte, false);
    expect(q.hasPending()).toBe(true); expect(q.hasPendingHistoryInput()).toBe(false);
    let klaar = false; const flush = q.flush().then(() => { klaar = true; });
    await tick(); expect(klaar).toBe(false);
    selectie.klaar(); await flush;
    expect(meldingen).toEqual([[true, true, false], [false, false, false]]);
  });
  it("telt een mutatie achter navigatie mee voordat die wordt uitgevoerd", async () => {
    const { q, meldingen } = proef(), eerste = uitstel(), tekst = uitstel(), laatste = uitstel(), volgorde: string[] = [];
    q.enqueue(async () => { volgorde.push("selectie"); await eerste.belofte; }, false);
    q.enqueue(async () => { volgorde.push("tekst"); await tekst.belofte; });
    q.enqueue(async () => { volgorde.push("navigatie"); await laatste.belofte; }, false);
    expect(q.hasPendingHistoryInput()).toBe(true);
    await tick(); expect(volgorde).toEqual(["selectie"]);
    eerste.klaar(); await tick(); expect(volgorde).toEqual(["selectie", "tekst"]);
    tekst.klaar(); await tick(); expect(volgorde).toEqual(["selectie", "tekst", "navigatie"]);
    expect(q.hasPending()).toBe(true); expect(q.hasPendingHistoryInput()).toBe(false);
    laatste.klaar(); await q.flush();
    expect(meldingen).toEqual([[true, true, false], [true, true, true], [true, true, false], [false, false, false]]);
  });
  it("houdt geschiedenis beschikbaar tot ook de laatste mutatie klaar is", async () => {
    const { q } = proef(), a = uitstel(), b = uitstel();
    q.enqueue(() => a.belofte, true); q.enqueue(() => b.belofte, true);
    a.klaar(); await tick(); expect(q.hasPendingHistoryInput()).toBe(true);
    b.klaar(); await q.flush(); expect(q.hasPendingHistoryInput()).toBe(false);
  });
  it("behoudt invoerfouten, foutgrenzen en volgorde bij een volgende opdracht", async () => {
    const { q, fouten } = proef(), fout = new Error("Bewuste invoerfout"), grens = q.failureCheckpoint();
    q.enqueue(() => { throw fout; }, true);
    const opdracht = q.run(invoerFout => invoerFout, grens);
    expect(q.hasPendingHistoryInput()).toBe(true);
    await expect(opdracht).resolves.toBe(true);
    await expect(q.flush(grens)).rejects.toBe(fout);
    expect(fouten).toHaveBeenCalledExactlyOnceWith(fout);
    expect(q.hasPending()).toBe(false); expect(q.hasPendingHistoryInput()).toBe(false);
    await expect(q.run(e => e)).resolves.toBe(false);
  });
  it("telt een afgewezen opdracht af zonder die als invoerfout te registreren", async () => {
    const { q, fouten } = proef(), fout = new Error("Bewuste opdrachtfout");
    await expect(q.run(() => { throw fout; })).rejects.toBe(fout);
    await q.flush(); expect(q.hasPendingHistoryInput()).toBe(false); expect(fouten).not.toHaveBeenCalled();
  });
  it("behoudt interactie-epochs en blokkeert een oude selectie", () => {
    const { q } = proef(), epoch = q.captureInteractionEpoch();
    q.advanceInteractionEpoch(); expect(q.isInteractionEpochCurrent(epoch)).toBe(false);
    expect(q.isInteractionEpochCurrent(q.captureInteractionEpoch())).toBe(true);
  });
  for (const kind of ["selection", "navigation", "select-all", "copy", "undo-boundary"]) {
    it(`telt gehouden ${kind} niet als documentmutatie`, () => expect(kanMuteren({ kind })).toBe(false));
  }
  for (const kind of ["text", "composition", "split", "delete", "delete-selection", "tab", "onbekend"]) {
    it(`houdt ${kind} conservatief beschikbaar voor geschiedenis`, () => expect(kanMuteren({ kind })).toBe(true));
  }
  it("onderscheidt gehouden selectie, tabeltab, tekstbatch, IME en wachtrij", () => {
    const refs = { Qe: { current: { entries: [{ kind: "selection" }] } }, kt: { current: null as null | object }, K: { current: false }, R: { current: false }, q: { current: { hasPendingHistoryInput: () => false } } };
    const lees = Function("Qe", "kt", "K$1", "Re", "_", "heeftMuterendeInvoer", `return (${invoercallback})`)(refs.Qe, refs.kt, refs.K, refs.R, refs.q, kanMuteren) as () => boolean;
    expect(lees()).toBe(false);
    refs.Qe.current.entries.push({ kind: "tab" }); expect(lees()).toBe(true); refs.Qe.current.entries = [];
    refs.kt.current = {}; expect(lees()).toBe(true); refs.kt.current = null;
    refs.K.current = true; expect(lees()).toBe(true); refs.K.current = false;
    refs.R.current = true; expect(lees()).toBe(true); refs.R.current = false;
    refs.q.current.hasPendingHistoryInput = () => true; expect(lees()).toBe(true);
  });
});

const opdrachten = readFileSync("node_modules/@betteroffice/docx-react/dist/chunk-LZ2DPBZ6.mjs", "utf8");
const opdrachtBestand = ts.createSourceFile("opdrachten.js", opdrachten, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const gates: string[] = [];
function zoekGate(n: ts.Node) {
  if (ts.isFunctionDeclaration(n)) {
    const t = n.getText(opdrachtBestand);
    if (t.includes('case "undo"') && t.includes('"nothing-to-redo"')) gates.push(t);
  }
  ts.forEachChild(n, zoekGate);
}
zoekGate(opdrachtBestand);
if (gates.length !== 1) throw new Error("SDK-geschiedenisgate niet uniek herkenbaar");
const gate = Function("Ft", "df", `return (${gates[0]})`)((e: { blokkade?: string }) => e.blokkade ?? null, () => null) as (id: string, args: null, omgeving: object) => { gate: string | null };
describe("Undo/Redo-opdrachtbeschikbaarheid", () => {
  for (const id of ["undo", "redo"]) {
    it(`${id}: selectie alleen maakt geen geschiedenis beschikbaar`, () => {
      expect(gate(id, null, { canUndo: false, canRedo: false, pendingInput: true, pendingHistoryInput: false }).gate).toBe(`nothing-to-${id}`);
    });
    it(`${id}: wachtende mutatie blijft beschikbaar, ook vóór de eerste bronmutatie`, () => {
      expect(gate(id, null, { canUndo: false, canRedo: false, pendingInput: true, pendingHistoryInput: true }).gate).toBeNull();
    });
    it(`${id}: bestaande geschiedenis blijft beschikbaar zonder wachtende mutatie`, () => {
      expect(gate(id, null, { canUndo: true, canRedo: true, pendingInput: false, pendingHistoryInput: false }).gate).toBeNull();
    });
    it(`${id}: oudere brug zonder aparte telling houdt de bestaande terugval`, () => {
      expect(gate(id, null, { pendingInput: true }).gate).toBeNull();
      expect(gate(id, null, { pendingInput: false }).gate).toBe(`nothing-to-${id}`);
    });
    it(`${id}: hogere bewerkingsblokkade blijft leidend`, () => {
      expect(gate(id, null, { canUndo: true, canRedo: true, pendingHistoryInput: true, blokkade: "read-only" }).gate).toBe("read-only");
    });
  }
});
