import { describe, it, expect, vi } from "vitest";
import { runInNewContext } from "node:vm";
import { openDocsBestand, bewaarDocsBestand, type DocsHost } from "./docsHost";

function werkplek() {
  const versies = new Map([["eerste", 1], ["tweede", 7]]);
  const host: DocsHost = {
    list: async () => [],
    open: async id => ({ id, version: versies.get(id)!, name: "Budget.xlsx", bytes: runInNewContext("new Uint8Array([0,5,9]).subarray(1)") }),
    save: vi.fn(async (_bytes, opties) => {
      const id = opties.id ?? "kopie";
      if (opties.id && opties.expectedVersion !== versies.get(id)) throw new Error("Conflict");
      const version = (versies.get(id) ?? 0) + 1;
      versies.set(id, version);
      return { id, version, name: opties.name ?? "Budget.xlsx" };
    }),
  };
  return host;
}

describe("Docs-bestanden", () => {
  it("houdt versies van gelijknamige bestanden uit elkaar en bewaart de juiste bytes uit het hostvenster", async () => {
    const host = werkplek();
    const a = await openDocsBestand(host, "eerste");
    const b = await openDocsBestand(host, "tweede");
    const bytes = new Uint8Array(await a.file.arrayBuffer());
    expect([...bytes]).toEqual([5, 9]);
    expect(await bewaarDocsBestand(host, a.docs, a.file.name, bytes)).toMatchObject({ id: "eerste", version: 2 });
    expect(await bewaarDocsBestand(host, b.docs, b.file.name, bytes)).toMatchObject({ id: "tweede", version: 8 });
    await expect(bewaarDocsBestand(host, a.docs, a.file.name, bytes)).rejects.toThrow("Conflict");
  });

  it("beschermt het origineel bij alleen lezen, formaatwijzigingen en Opslaan als", async () => {
    const host = werkplek();
    const { docs } = await openDocsBestand(host, "eerste");
    const bytes = new Uint8Array([1]);
    await expect(bewaarDocsBestand(host, { ...docs, readOnly: true }, docs.name, bytes)).rejects.toThrow("Read-only");
    await expect(bewaarDocsBestand(host, docs, "Nieuw.md", bytes)).rejects.toThrow("Save As");
    expect(host.save).not.toHaveBeenCalled();
    await expect(bewaarDocsBestand(host, undefined, "Nieuw.xlsx", bytes)).resolves.toMatchObject({ id: "kopie" });
    expect(host.save).toHaveBeenCalledWith(bytes, { name: "Nieuw.xlsx" });
  });
});
