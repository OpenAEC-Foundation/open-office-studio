import { afterEach, expect, it, vi } from "vitest";
import { leesBestand } from "./koppeling-bestanden";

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
