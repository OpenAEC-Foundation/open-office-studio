import { readFileSync } from "node:fs";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { initWasm, openPresentation, type PresentationHandle } from "@betteroffice/pptx";
import type { PptxEditorApi } from "@betteroffice/pptx-react";
import { DocumentOpslag, type BewaarUitkomst } from "./opslag";
import { metRijkeNotities, rijkeNotitieSessie } from "./presentatie/notitiesSessie";
import { legeNotities, notitieTekst, vervangNotitieTekst } from "./presentatie/notitiesModel";
import { leesRijkeNotities, schrijfRijkeNotities, notitieDiaPaden } from "./presentatie/notitiesPakket";
import { werkDianummersBij } from "./presentatie/dianummers";
import { Pakket } from "./grafieken/pakket";

const handles: PresentationHandle[] = [];
beforeAll(() => initWasm(readFileSync("node_modules/@betteroffice/pptx/dist/generated/pptx_wasm_bg.wasm")));
afterEach(() => handles.splice(0).forEach(handle => handle.dispose()));
const opgeslagen = { status: "opgeslagen", pad: "source.pptx" } as const;

describe("#403: behouden fout- en documentlevensduurgrenzen", () => {
  it.each(["serializer", "writer"] as const)("negeert een late %s-fout van een vervangen document zonder nieuwe edits schoon te maken", async fase => {
    const opslag = new DocumentOpslag();
    opslag.wijzig(opslag.wissel());
    let reject!: (error: Error) => void;
    const pending = new Promise<Uint8Array | BewaarUitkomst>((_, no) => { reject = no; });
    const bytes = new Uint8Array([1, 2, 3]);
    const bewaar = vi.fn(async () => fase === "writer" ? await pending as BewaarUitkomst : opgeslagen);
    const running = opslag.opslaan(
      async () => fase === "serializer" ? await pending as Uint8Array : bytes,
      bewaar,
    );
    if (fase === "writer") { await Promise.resolve(); expect(bewaar).toHaveBeenCalledOnce(); }
    opslag.wijzig(opslag.wissel());
    reject(new Error("Old document failed"));
    expect(await running).toEqual({ status: "mislukt", fout: "Old document failed", actueel: false });
    expect(opslag.gewijzigd).toBe(true);
    expect(opslag.bezig).toBe(false);
    if (fase === "serializer") expect(bewaar).not.toHaveBeenCalled();
    expect(await opslag.opslaan(async () => bytes, async () => opgeslagen)).toMatchObject({ schoon: true, actueel: true });
  });

  it("behoudt rijke notitieconcepten en laatste bytes na een serializerfout en bewaart ook verdere edits bij herstel", async () => {
    // Real pinned PPTX WASM/notes/package path; only the first API save error and editor flush are controlled.
    // This does not reproduce the intermittent WASM trap or prove physical Retry-button input.
    const notes = (text: string) => vervangNotitieTekst(legeNotities(), 0, 0, text);
    const source = schrijfRijkeNotities(new Uint8Array(readFileSync("public/templates/nieuw.pptx")), new Map([[0, notes("Old notes")]]));
    const unchanged = source.slice();
    const handle = openPresentation(source); handles.push(handle);
    const opslag = new DocumentOpslag(); const id = opslag.wissel();
    const rawSave = vi.fn(() => handle.save());
    const api = metRijkeNotities({ handle, save: rawSave, flushPendingInput: async () => {}, commands: { getState: () => ({ enabled: true }) } } as unknown as PptxEditorApi, source, () => opslag.wijzig(id));
    const session = rijkeNotitieSessie(api)!;
    const initial = session.lees(0);
    session.schrijf(initial.id, notes("Pending notes"));
    let lastSaved = source;
    const bewaar = vi.fn(async (bytes: Uint8Array) => { lastSaved = bytes; return opgeslagen; });
    const serialiseer = Object.assign(async () => werkDianummersBij(api.save(), true), { bereidVoor: () => api.flushPendingInput() });
    rawSave.mockImplementationOnce(() => { throw new Error("Controlled serializer failure"); });
    expect(await opslag.opslaan(serialiseer, bewaar)).toMatchObject({ status: "mislukt", actueel: true });
    expect(bewaar).not.toHaveBeenCalled();
    expect(lastSaved).toEqual(unchanged);
    expect(opslag.gewijzigd).toBe(true);
    expect(notitieTekst(session.huidig(initial.id).doc)).toBe("Pending notes");
    session.schrijf(initial.id, notes("Pending notes and further edits"));
    expect(await opslag.opslaan(serialiseer, bewaar)).toMatchObject({ status: "afgerond", schoon: true });
    const savedPackage = new Pakket(lastSaved);
    expect(notitieTekst(leesRijkeNotities(savedPackage, notitieDiaPaden(savedPackage)[0]))).toBe("Pending notes and further edits");
    expect(source).toEqual(unchanged);
    expect(bewaar).toHaveBeenCalledOnce();
  });
});
