import { afterEach, expect, it, vi } from "vitest";
import { leesBestand, onthoudBestand, vergeetBestand } from "./koppeling-bestanden";

afterEach(() => vi.unstubAllGlobals());

it.each(["blocked", "abort"] as const)("returns to the file picker when storage is %s", async (geval) => {
  const close = vi.fn();
  const tx = { objectStore: () => ({ get: () => ({}) }), onabort: () => {} };
  const open = {
    result: { transaction: () => tx, close },
    onblocked: () => {},
    onsuccess: () => {},
  };
  vi.stubGlobal("indexedDB", { open: () => open });
  const resultaat = leesBestand("forgotten-source", false);
  if (geval === "blocked") open.onblocked();
  else {
    open.onsuccess();
    tx.onabort();
  }
  await expect(resultaat).resolves.toBeNull();
  expect(close).toHaveBeenCalledTimes(geval === "abort" ? 1 : 0);
});

it("verwisselt een verlate bestandslezing niet met de gekozen vervanger", async () => {
  const verwijder = vi.fn(() => ({}));
  const open = {
    result: { transaction: () => ({ objectStore: () => ({ put: vi.fn(() => ({})), delete: verwijder }) }), close: vi.fn() },
    onsuccess: () => {},
  };
  vi.stubGlobal("indexedDB", { open: () => open });
  let vrij!: (bestand: File) => void;
  const wacht = new Promise<File>(resolve => { vrij = resolve; });
  onthoudBestand("swapped-source", { name: "Old.csv", getFile: () => wacht });
  open.onsuccess();
  const lezen = leesBestand("swapped-source", true);
  onthoudBestand("swapped-source", new File(["new"], "New.csv"));
  open.onsuccess();
  vrij(new File(["old"], "Old.csv"));
  expect(verwijder).toHaveBeenCalledWith("swapped-source");
  await expect(lezen).resolves.toBeNull();
  expect((await leesBestand("swapped-source", false))?.naam).toBe("New.csv");
  vergeetBestand("swapped-source");
  await expect(leesBestand("swapped-source", false)).resolves.toBeNull();
});
