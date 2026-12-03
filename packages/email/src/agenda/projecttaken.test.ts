import { expect, it, vi } from "vitest";
import { bewaarProjectTaak } from "./projecttaken";
const taak = { id: "t1", titel: "Review", heleDag: true, begin: "2026-12-03", eind: "2026-12-03", gewijzigd: "" };

it("gebruikt de vaste taaksleutel en het gekozen project", async () => {
  const host = { projects: async () => [], save: vi.fn(async () => [{ key: "t1", kind: "taak", taskId: "T1" }]) };
  await bewaarProjectTaak(host, "p2", taak);
  expect(host.save).toHaveBeenCalledWith([{ kind: "taak", key: "t1", title: "Review", data: { description: "" }, task: { end: "2026-12-03", progress: 0 } }], { project: "p2" });
  host.save.mockResolvedValue([]);
  await expect(bewaarProjectTaak(host, "p2", taak)).rejects.toThrow();
});
